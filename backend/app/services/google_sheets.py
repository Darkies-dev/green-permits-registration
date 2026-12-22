from __future__ import annotations

import logging
import threading
from datetime import datetime, timezone
from typing import Any

from google.auth.exceptions import GoogleAuthError
from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from sqlalchemy.exc import SQLAlchemyError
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

# In-process lock serialises worksheet reads/appends within a single Python process.
# Note: This does not coordinate across multiple independent OS processes (e.g.
# multi-worker Uvicorn or a concurrent CLI run); column-A existence checks provide
# idempotency per operation, and production multi-worker setups should use a single
# sync worker or external lock.
_SHEETS_WRITE_LOCK = threading.Lock()


class GoogleSheetsSyncError(Exception):
    """Sanitised error raised when Google Sheets synchronisation fails."""


def _sanitize_error(exc: Exception) -> str:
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

    def check_connectivity(self) -> list[str]:
        """Verify spreadsheet access and return existing worksheet titles."""
        service = self._create_client()
        metadata = (
            service.spreadsheets()
            .get(spreadsheetId=self._spreadsheet_id, fields="sheets.properties.title")
            .execute()
        )
        return [
            sheet["properties"]["title"]
            for sheet in metadata.get("sheets", [])
            if "properties" in sheet and "title" in sheet["properties"]
        ]

    def _ensure_worksheet_and_headers(
        self, service: Any, sheet_name: str, headers: list[str]
    ) -> None:
        metadata = (
            service.spreadsheets()
            .get(spreadsheetId=self._spreadsheet_id, fields="sheets.properties.title")
            .execute()
        )
        existing_titles = {
            sheet["properties"]["title"]
            for sheet in metadata.get("sheets", [])
            if "properties" in sheet and "title" in sheet["properties"]
        }

        if sheet_name not in existing_titles:
            (
                service.spreadsheets()
                .batchUpdate(
                    spreadsheetId=self._spreadsheet_id,
                    body={"requests": [{"addSheet": {"properties": {"title": sheet_name}}}]},
                )
                .execute()
            )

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

    def _registration_exists_in_sheet(
        self, service: Any, sheet_name: str, registration_id: str
    ) -> bool:
        column_a_range = f"'{sheet_name}'!A2:A"
        resp = (
            service.spreadsheets()
            .values()
            .get(spreadsheetId=self._spreadsheet_id, range=column_a_range)
            .execute()
        )
        rows = resp.get("values", [])
        existing_ids = {row[0].strip() for row in rows if row and isinstance(row[0], str)}
        return registration_id in existing_ids

    def _append_row_idempotent(
        self,
        sheet_name: str,
        headers: list[str],
        registration_id: str,
        row: list[str | int | float],
    ) -> bool:
        """Ensure tab + headers exist, then append row only if registration_id is absent.

        Returns True when a new row was appended, or False when it already existed.
        """
        with _SHEETS_WRITE_LOCK:
            service = self._create_client()
            self._ensure_worksheet_and_headers(service, sheet_name, headers)
            if self._registration_exists_in_sheet(service, sheet_name, registration_id):
                return False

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
            return True

    def sync_buyer(self, record: BuyerRegistration) -> bool:
        return self._append_row_idempotent(
            sheet_name=BUYERS_SHEET_NAME,
            headers=BUYER_HEADERS,
            registration_id=record.registration_id,
            row=_build_buyer_row(record),
        )

    def sync_seller(self, record: SellerRegistration) -> bool:
        return self._append_row_idempotent(
            sheet_name=SELLERS_SHEET_NAME,
            headers=SELLER_HEADERS,
            registration_id=record.registration_id,
            row=_build_seller_row(record),
        )


def sync_single_record(db: Session, sync_record: GoogleSheetsSyncRecord) -> bool:
    """Attempt Google Sheets sync for one tracking record and update SQLite sync state.

    Returns True if synced (or already present in Google Sheets), False otherwise.
    Never raises on Sheets/SQLite update errors so primary registration persistence stays intact.
    """
    if sync_record.sync_status == "synced":
        return True

    if not settings.google_sheets_enabled:
        return False

    now = datetime.now(timezone.utc)
    sync_record.attempt_count += 1
    sync_record.last_attempt_at = now

    try:
        sheets_service = GoogleSheetsService()
        if sync_record.registration_type == "buyer":
            buyer = (
                db.query(BuyerRegistration)
                .filter(BuyerRegistration.registration_id == sync_record.registration_id)
                .first()
            )
            if buyer is None:
                raise GoogleSheetsSyncError("Matching buyer record not found in SQLite.")
            sheets_service.sync_buyer(buyer)
        elif sync_record.registration_type == "seller":
            seller = (
                db.query(SellerRegistration)
                .filter(SellerRegistration.registration_id == sync_record.registration_id)
                .first()
            )
            if seller is None:
                raise GoogleSheetsSyncError("Matching seller record not found in SQLite.")
            sheets_service.sync_seller(seller)
        else:
            raise GoogleSheetsSyncError("Unknown registration type for sync.")

        sync_record.sync_status = "synced"
        sync_record.synced_at = datetime.now(timezone.utc)
        sync_record.last_error = None
    except Exception as exc:
        sync_record.sync_status = "failed"
        sync_record.last_error = _sanitize_error(exc)
        logger.warning(
            "Google Sheets sync failed for %s: %s",
            sync_record.registration_id,
            sync_record.last_error,
        )

    try:
        db.commit()
        db.refresh(sync_record)
    except SQLAlchemyError:
        db.rollback()
        logger.warning(
            "Failed to persist Google Sheets sync status update for %s.",
            sync_record.registration_id,
        )
        return False

    return sync_record.sync_status == "synced"


def sync_pending_records(db: Session) -> list[dict[str, str | int | None]]:
    """Retry all pending or failed sync records without modifying already-synced entries."""
    pending_records = (
        db.query(GoogleSheetsSyncRecord)
        .filter(GoogleSheetsSyncRecord.sync_status.in_(["pending", "failed"]))
        .order_by(GoogleSheetsSyncRecord.created_at.asc())
        .all()
    )

    results: list[dict[str, str | int | None]] = []
    for sync_record in pending_records:
        sync_single_record(db, sync_record)
        results.append(
            {
                "registrationId": sync_record.registration_id,
                "registrationType": sync_record.registration_type,
                "syncStatus": sync_record.sync_status,
                "attemptCount": sync_record.attempt_count,
                "lastError": sync_record.last_error,
            }
        )

    return results
