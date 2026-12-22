from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.models.registration import BuyerRegistration, SellerRegistration
from app.services.google_sheets import (
    BUYER_HEADERS,
    BUYERS_SHEET_NAME,
    SELLER_HEADERS,
    SELLERS_SHEET_NAME,
)

HEADER_FILL = PatternFill(start_color="1B4332", end_color="1B4332", fill_type="solid")
HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
BODY_FONT = Font(name="Calibri", size=10, color="1A1E1A")
HEADER_BORDER = Border(
    bottom=Side(style="thin", color="133124"),
)
HEADER_ALIGNMENT = Alignment(horizontal="left", vertical="center", wrap_text=True)
BODY_ALIGNMENT = Alignment(horizontal="left", vertical="top", wrap_text=True)

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _safe_excel_text(value: str | None) -> str:
    """Neutralise strings starting with formula triggers so Excel keeps them as text."""
    if value is None:
        return ""
    text = str(value)
    if not text:
        return ""
    if text[0] in FORMULA_PREFIXES or text.lstrip().startswith(FORMULA_PREFIXES):
        return f"'{text}"
    return text


def _naive_utc_datetime(value: datetime) -> datetime:
    dt = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def _format_categories(categories: list[str] | None) -> str:
    if not categories:
        return ""
    return ", ".join(str(item) for item in categories)


def _write_cell(
    ws: Worksheet,
    row_idx: int,
    col_idx: int,
    value: Any,
    *,
    is_datetime: bool = False,
    is_number: bool = False,
) -> int:
    """Write a cell with proper type/formatting and return display length for sizing."""
    cell = ws.cell(row=row_idx, column=col_idx)
    cell.font = BODY_FONT
    cell.alignment = BODY_ALIGNMENT

    if is_datetime and isinstance(value, datetime):
        cell.value = _naive_utc_datetime(value)
        cell.number_format = "yyyy-mm-dd hh:mm:ss"
        return 20

    if is_number and isinstance(value, (int, float)):
        cell.value = value
        cell.number_format = "#,##0.##"
        return len(f"{value:,.2f}")

    safe_str = _safe_excel_text("" if value is None else str(value))
    cell.value = safe_str
    cell.data_type = "s"
    return min(len(safe_str), 48)


def _populate_worksheet(
    ws: Worksheet,
    headers: list[str],
    records: list[Any],
    row_builder: Any,
) -> None:
    """Populate a worksheet with styled headers, freeze pane, filters, and column widths."""
    ws.views.sheetView[0].showGridLines = True
    ws.row_dimensions[1].height = 28

    col_widths: list[int] = []
    for col_idx, header in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=col_idx, value=header)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = HEADER_ALIGNMENT
        cell.border = HEADER_BORDER
        col_widths.append(max(len(header) + 4, 14))

    for row_idx, record in enumerate(records, start=2):
        row_specs = row_builder(record)
        for col_idx, (value, kwargs) in enumerate(row_specs, start=1):
            display_len = _write_cell(ws, row_idx, col_idx, value, **kwargs)
            col_widths[col_idx - 1] = max(
                col_widths[col_idx - 1],
                min(display_len + 3, 46),
            )

    ws.freeze_panes = "A2"
    last_col = get_column_letter(len(headers))
    last_row = max(len(records) + 1, 1)
    ws.auto_filter.ref = f"A1:{last_col}{last_row}"

    for col_idx, width in enumerate(col_widths, start=1):
        ws.column_dimensions[get_column_letter(col_idx)].width = min(width, 46)


def _buyer_row_specs(record: BuyerRegistration) -> list[tuple[Any, dict[str, bool]]]:
    return [
        (record.registration_id, {}),
        (record.status, {}),
        (record.submitted_at, {"is_datetime": True}),
        (record.company_name, {}),
        (record.business_type, {}),
        (record.industry_sector, {}),
        (record.company_website, {}),
        (record.contact_name, {}),
        (record.designation, {}),
        (record.business_email, {}),
        (record.phone_number, {}),
        (record.alternate_phone_number, {}),
        (_format_categories(record.material_categories), {}),
        (record.other_material_details, {}),
        (record.material_specifications, {}),
        (record.required_quantity, {"is_number": True}),
        (record.unit, {}),
        (record.purchase_frequency, {}),
        (record.target_price_range, {}),
        (record.additional_material_requirements, {}),
        (record.state, {}),
        (record.city, {}),
        (record.pin_code, {}),
        (record.delivery_address, {}),
        (record.additional_information, {}),
    ]


def _seller_row_specs(record: SellerRegistration) -> list[tuple[Any, dict[str, bool]]]:
    return [
        (record.registration_id, {}),
        (record.status, {}),
        (record.submitted_at, {"is_datetime": True}),
        (record.company_name, {}),
        (record.business_type, {}),
        (record.other_business_type, {}),
        (record.industry_sector, {}),
        (record.company_website, {}),
        (record.contact_name, {}),
        (record.designation, {}),
        (record.business_email, {}),
        (record.phone_number, {}),
        (record.alternate_phone_number, {}),
        (_format_categories(record.material_categories), {}),
        (record.other_material_details, {}),
        (record.material_specifications, {}),
        (record.available_quantity, {"is_number": True}),
        (record.unit, {}),
        (record.minimum_order_quantity, {"is_number": True}),
        (record.supply_frequency, {}),
        (record.indicative_price, {}),
        (record.certifications, {}),
        (record.additional_material_info, {}),
        (record.state, {}),
        (record.city, {}),
        (record.pin_code, {}),
        (record.facility_address, {}),
        (record.additional_information, {}),
    ]


def _workbook_to_bytes(wb: Workbook) -> BytesIO:
    buffer = BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer


def build_buyers_workbook(buyers: list[BuyerRegistration]) -> BytesIO:
    """Create an in-memory .xlsx workbook containing only buyer registrations."""
    wb = Workbook()
    ws = wb.active
    ws.title = BUYERS_SHEET_NAME
    _populate_worksheet(ws, BUYER_HEADERS, buyers, _buyer_row_specs)
    return _workbook_to_bytes(wb)


def build_sellers_workbook(sellers: list[SellerRegistration]) -> BytesIO:
    """Create an in-memory .xlsx workbook containing only seller registrations."""
    wb = Workbook()
    ws = wb.active
    ws.title = SELLERS_SHEET_NAME
    _populate_worksheet(ws, SELLER_HEADERS, sellers, _seller_row_specs)
    return _workbook_to_bytes(wb)


def build_combined_workbook(
    buyers: list[BuyerRegistration],
    sellers: list[SellerRegistration],
) -> BytesIO:
    """Create an in-memory .xlsx workbook with Buyers and Sellers worksheets."""
    wb = Workbook()
    buyers_ws = wb.active
    buyers_ws.title = BUYERS_SHEET_NAME
    _populate_worksheet(buyers_ws, BUYER_HEADERS, buyers, _buyer_row_specs)

    sellers_ws = wb.create_sheet(title=SELLERS_SHEET_NAME)
    _populate_worksheet(sellers_ws, SELLER_HEADERS, sellers, _seller_row_specs)
    return _workbook_to_bytes(wb)
