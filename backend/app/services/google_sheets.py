from __future__ import annotations

import logging
import threading
from datetime import datetime, timezone
from typing import Any

from google.auth.exceptions import GoogleAuthError
from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from sqlalchemy.orm import Session

from app.config import settings
from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
)

logger = logging.getLogger(__name__)

SHEETS_SCOPES = ["https://www.googleapis.com/auth/spreadsheets"]

BUYERS_SHEET_NAME = "Buyers"
SELLERS_SHEET_NAME = "Sellers"

BUYER_HEADERS = [
    "Registration ID",
    "Registration Status",
    "Submission Timestamp (UTC)",
    "Company / Organisation Name",
    "Business Type",
    "Industry / Sector",
    "Company Website",
    "Contact Person Name",
    "Designation",
    "Business Email",
    "Phone Number",
    "Alternate Phone Number",
    "Material Categories",
    "Other Material Details",
    "Material Specifications / Grade",
    "Required Quantity",
    "Unit",
    "Purchase Frequency",
    "Target Price Range",
    "Additional Material Requirements",
    "State",
    "City",
    "PIN Code",
    "Delivery Location / Address",
    "Additional Information",
]

SELLER_HEADERS = [
    "Registration ID",
    "Registration Status",
    "Submission Timestamp (UTC)",
    "Company / Organisation Name",
    "Business Type",
    "Other Business Type",
    "Industry / Sector",
    "Company Website",
    "Contact Person Name",
    "Designation",
    "Business Email",
    "Phone Number",
    "Alternate Phone Number",
    "Material Categories",
    "Other Material Details",
    "Material Specifications / Grade",
    "Available Quantity",
    "Unit",
    "Minimum Order Quantity",
    "Supply Frequency",
    "Indicative Selling Price",
    "Certifications / Supporting Documentation",
    "Additional Material Information",
    "State",
    "City",
    "PIN Code",
    "Facility / Warehouse Address",
    "Additional Information",
]

# In-process lock serialises worksheet writes within a single worker process.
# Across multiple worker processes, PostgreSQL FOR UPDATE SKIP LOCKED ensures each
# registration_id is claimed by at most one worker at a time, and column-A checks
# ensure idempotency on Google Sheets writes.
_SHEETS_WRITE_LOCK = threading.Lock()


class GoogleSheetsSyncError(Exception):
    """Sanitised error raised when Google Sheets synchronisation fails."""


def sanitize_sheets_error(exc: Exception) -> str:
    """Return a safe, short error description without paths, keys, or PII."""
    if isinstance(exc, GoogleSheetsSyncError):
        return str(exc)[:300]
    if isinstance(exc, HttpError):
        status_code = getattr(exc.resp, "status", "unknown")
        return f"Google Sheets API HTTP error ({status_code})."
    if isinstance(exc, GoogleAuthError):
        return "Google service-account authentication failed."
    if isinstance(exc, FileNotFoundError):
        return "Google service-account credential file was not found."
    if isinstance(exc, OSError):
        return "Network or transport error while reaching Google Sheets."
    return f"Google Sheets sync error ({type(exc).__name__})."


_sanitize_error = sanitize_sheets_error


def _format_timestamp_utc(value: datetime) -> str:
    dt = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def _format_material_categories(categories: list[str] | None) -> str:
    if not categories:
        return ""
    return ", ".join(str(item) for item in categories)


def _cell_value(value: Any) -> str | int | float:
    if value is None:
        return ""
    return value


def _build_buyer_row(record: BuyerRegistration) -> list[str | int | float]:
    return [
        record.registration_id,
        record.status,
        _format_timestamp_utc(record.submitted_at),
        record.company_name,
        record.business_type,
        record.industry_sector,
        _cell_value(record.company_website),
        record.contact_name,
        _cell_value(record.designation),
        record.business_email,
        record.phone_number,
        _cell_value(record.alternate_phone_number),
        _format_material_categories(record.material_categories),
        _cell_value(record.other_material_details),
        record.material_specifications,
        record.required_quantity,
        record.unit,
        record.purchase_frequency,
        _cell_value(record.target_price_range),
        _cell_value(record.additional_material_requirements),
        record.state,
        record.city,
        record.pin_code,
        record.delivery_address,
        _cell_value(record.additional_information),
    ]


def _build_seller_row(record: SellerRegistration) -> list[str | int | float]:
    return [
        record.registration_id,
        record.status,
        _format_timestamp_utc(record.submitted_at),
        record.company_name,
        record.business_type,
        _cell_value(record.other_business_type),
        record.industry_sector,
        _cell_value(record.company_website),
        record.contact_name,
        _cell_value(record.designation),
        record.business_email,
        record.phone_number,
        _cell_value(record.alternate_phone_number),
        _format_material_categories(record.material_categories),
        _cell_value(record.other_material_details),
        record.material_specifications,
        record.available_quantity,
        record.unit,
        record.minimum_order_quantity,
        record.supply_frequency,
        _cell_value(record.indicative_price),
        _cell_value(record.certifications),
        _cell_value(record.additional_material_info),
        record.state,
        record.city,
        record.pin_code,
        record.facility_address,
        _cell_value(record.additional_information),
    ]


class GoogleSheetsService:
    """Client wrapper for idempotent Green Permits Google Sheets synchronisation."""

    def __init__(self) -> None:
        self._spreadsheet_id = settings.google_sheets_spreadsheet_id.strip()

    def _create_client(self) -> Any:
        if not settings.google_sheets_enabled:
            raise GoogleSheetsSyncError("Google Sheets integration is disabled.")
        if not self._spreadsheet_id:
            raise GoogleSheetsSyncError("Spreadsheet ID is not configured.")

        cred_path = settings.resolved_service_account_path
        if cred_path is None or not cred_path.is_file():
            raise GoogleSheetsSyncError(
                "Service-account credential file is not configured or missing."
            )

        credentials = service_account.Credentials.from_service_account_file(
            str(cred_path),
            scopes=SHEETS_SCOPES,
        )
        return build("sheets", "v4", credentials=credentials, cache_discovery=False)

    def _get_sheet_map(self, service: Any) -> dict[str, int]:
        metadata = (
            service.spreadsheets()
            .get(
                spreadsheetId=self._spreadsheet_id,
                fields="sheets.properties(sheetId,title)",
            )
            .execute()
        )
        return {
            sheet["properties"]["title"]: int(sheet["properties"]["sheetId"])
            for sheet in metadata.get("sheets", [])
            if "properties" in sheet
            and "title" in sheet["properties"]
            and "sheetId" in sheet["properties"]
        }

    def check_connectivity(self) -> list[str]:
        """Verify spreadsheet access and return existing worksheet titles."""
        service = self._create_client()
        return list(self._get_sheet_map(service).keys())

    def _ensure_worksheet_and_headers(
        self, service: Any, sheet_name: str, headers: list[str]
    ) -> int:
        sheet_map = self._get_sheet_map(service)

        if sheet_name not in sheet_map:
            resp = (
                service.spreadsheets()
                .batchUpdate(
                    spreadsheetId=self._spreadsheet_id,
                    body={"requests": [{"addSheet": {"properties": {"title": sheet_name}}}]},
                )
                .execute()
            )
            replies = resp.get("replies", [])
            if replies and "addSheet" in replies[0]:
                sheet_id = int(replies[0]["addSheet"]["properties"]["sheetId"])
            else:
                sheet_id = self._get_sheet_map(service)[sheet_name]
        else:
            sheet_id = sheet_map[sheet_name]

        header_range = f"'{sheet_name}'!1:1"
        header_resp = (
            service.spreadsheets()
            .values()
            .get(spreadsheetId=self._spreadsheet_id, range=header_range)
            .execute()
        )
        existing_row = header_resp.get("values", [])
        if not existing_row or not existing_row[0] or existing_row[0][0] != headers[0]:
            (
                service.spreadsheets()
                .values()
                .update(
                    spreadsheetId=self._spreadsheet_id,
                    range=f"'{sheet_name}'!A1",
                    valueInputOption="RAW",
                    body={"values": [headers]},
                )
                .execute()
            )
        return sheet_id

    def _find_registration_row_numbers(
        self, service: Any, sheet_name: str, registration_id: str
    ) -> list[int]:
        """Return 1-indexed spreadsheet row numbers matching registration_id in column A."""
        column_a_range = f"'{sheet_name}'!A2:A"
        resp = (
            service.spreadsheets()
            .values()
            .get(spreadsheetId=self._spreadsheet_id, range=column_a_range)
            .execute()
        )
        rows = resp.get("values", [])
        matches: list[int] = []
        for idx, row in enumerate(rows):
            if row and isinstance(row[0], str) and row[0].strip() == registration_id:
                matches.append(idx + 2)
        return matches

    def _upsert_row_idempotent(
        self,
        sheet_name: str,
        headers: list[str],
        registration_id: str,
        row: list[str | int | float],
    ) -> str:
        """Ensure tab + headers exist, then update existing row or append if absent."""
        with _SHEETS_WRITE_LOCK:
            service = self._create_client()
            self._ensure_worksheet_and_headers(service, sheet_name, headers)
            row_numbers = self._find_registration_row_numbers(
                service, sheet_name, registration_id
            )

            if row_numbers:
                target_row = row_numbers[0]
                (
                    service.spreadsheets()
                    .values()
                    .update(
                        spreadsheetId=self._spreadsheet_id,
                        range=f"'{sheet_name}'!A{target_row}",
                        valueInputOption="RAW",
                        body={"values": [row]},
                    )
                    .execute()
                )
                return "updated"

            (
                service.spreadsheets()
                .values()
                .append(
                    spreadsheetId=self._spreadsheet_id,
                    range=f"'{sheet_name}'!A:A",
                    valueInputOption="RAW",
                    insertDataOption="INSERT_ROWS",
                    body={"values": [row]},
                )
                .execute()
            )
            return "appended"

    def delete_registration_row(self, sheet_name: str, registration_id: str) -> bool:
        """Idempotently delete matching row(s) from the target worksheet by registration ID."""
        with _SHEETS_WRITE_LOCK:
            service = self._create_client()
            sheet_map = self._get_sheet_map(service)
            if sheet_name not in sheet_map:
                return False

            sheet_id = sheet_map[sheet_name]
            row_numbers = self._find_registration_row_numbers(
                service, sheet_name, registration_id
            )
            if not row_numbers:
                return False

            # Delete from bottom to top so earlier 0-based indices remain valid.
            requests = [
                {
                    "deleteDimension": {
                        "range": {
                            "sheetId": sheet_id,
                            "dimension": "ROWS",
                            "startIndex": row_num - 1,
                            "endIndex": row_num,
                        }
                    }
                }
                for row_num in sorted(row_numbers, reverse=True)
            ]
            (
                service.spreadsheets()
                .batchUpdate(
                    spreadsheetId=self._spreadsheet_id,
                    body={"requests": requests},
                )
                .execute()
            )
            return True

    def list_sheet_registration_ids(self) -> dict[str, set[str]]:
        """Read column-A registration IDs from Buyers and Sellers tabs safely."""
        with _SHEETS_WRITE_LOCK:
            service = self._create_client()
            sheet_map = self._get_sheet_map(service)
            result: dict[str, set[str]] = {
                BUYERS_SHEET_NAME: set(),
                SELLERS_SHEET_NAME: set(),
            }
            for sheet_name in (BUYERS_SHEET_NAME, SELLERS_SHEET_NAME):
                if sheet_name not in sheet_map:
                    continue
                resp = (
                    service.spreadsheets()
                    .values()
                    .get(
                        spreadsheetId=self._spreadsheet_id,
                        range=f"'{sheet_name}'!A2:A",
                    )
                    .execute()
                )
                rows = resp.get("values", [])
                result[sheet_name] = {
                    row[0].strip()
                    for row in rows
                    if row and isinstance(row[0], str) and row[0].strip()
                }
            return result

    def sync_buyer(self, record: BuyerRegistration) -> str:
        return self._upsert_row_idempotent(
            sheet_name=BUYERS_SHEET_NAME,
            headers=BUYER_HEADERS,
            registration_id=record.registration_id,
            row=_build_buyer_row(record),
        )

    def sync_seller(self, record: SellerRegistration) -> str:
        return self._upsert_row_idempotent(
            sheet_name=SELLERS_SHEET_NAME,
            headers=SELLER_HEADERS,
            registration_id=record.registration_id,
            row=_build_seller_row(record),
        )


def sync_single_record(db: Session, sync_record: GoogleSheetsSyncRecord) -> bool:
    """Synchronise one specific outbox record immediately (used for direct/inline calls)."""
    from app.services.worker import default_worker_id, process_claimed_job, utc_now

    if sync_record.sync_status == "synced":
        return True
    if not settings.google_sheets_enabled:
        return False

    worker_id = default_worker_id()
    sync_record.sync_status = "processing"
    sync_record.locked_by = worker_id
    sync_record.attempt_count += 1
    sync_record.last_attempt_at = utc_now()
    db.commit()

    result = process_claimed_job(db, job_id=sync_record.id, worker_id=worker_id)
    db.refresh(sync_record)
    return result.get("syncStatus") == "synced"


def sync_pending_records(
    db: Session, ignore_backoff: bool = True
) -> list[dict[str, str | int | None]]:
    """Process all pending/failed/expired-lease records via the shared outbox processor."""
    from app.services.worker import default_worker_id, run_worker_batch

    worker_id = default_worker_id()
    all_results: list[dict[str, str | int | None]] = []
    while True:
        batch = run_worker_batch(
            db,
            worker_id=worker_id,
            batch_size=25,
            ignore_backoff=ignore_backoff,
        )
        if not batch:
            break
        all_results.extend(batch)
    return all_results
