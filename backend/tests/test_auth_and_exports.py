from __future__ import annotations

from io import BytesIO

from openpyxl import load_workbook

from tests.conftest import login_admin, make_buyer_payload, make_seller_payload


def test_employee_login_me_logout_revocation_and_csrf(client) -> None:
    bad_login = client.post(
        "/api/v1/employee/login",
        json={"username": "testadmin", "password": "wrong-password"},
        headers={"Origin": "http://localhost:5173"},
    )
    assert bad_login.status_code == 401

    login_admin(client)
    me = client.get("/api/v1/employee/me")
    assert me.status_code == 200
    assert me.json()["username"] == "testadmin"
    assert me.json()["role"] == "admin"

    # Cross-origin POST logout must be rejected by CSRF origin check.
    bad_origin_logout = client.post(
        "/api/v1/employee/logout",
        headers={"Origin": "https://evil.example.com"},
    )
    assert bad_origin_logout.status_code == 403

    # Save cookie to verify replay rejection after logout.
    session_cookie = client.cookies.get("gp_employee_session")
    assert session_cookie

    logout = client.post(
        "/api/v1/employee/logout",
        headers={"Origin": "http://localhost:5173"},
    )
    assert logout.status_code == 200

    # Replaying revoked cookie must return 401.
    client.cookies.set("gp_employee_session", session_cookie)
    replay = client.get("/api/v1/employee/dashboard")
    assert replay.status_code == 401


def test_excel_exports_require_auth_exclude_archived_and_neutralize_formulas(client) -> None:
    unauth_export = client.get("/api/v1/employee/exports/all.xlsx")
    assert unauth_export.status_code == 401

    b1 = client.post(
        "/api/v1/registrations/buyers",
        json=make_buyer_payload(
            companyName="=CMD|' /C calc'!A0",
            additionalInformation="+SUM(1,2)",
        ),
    ).json()["registrationId"]
    b2 = client.post(
        "/api/v1/registrations/buyers",
        json=make_buyer_payload(companyName="Archived Export Buyer"),
    ).json()["registrationId"]
    client.post("/api/v1/registrations/sellers", json=make_seller_payload())

    login_admin(client)
    client.delete(
        f"/api/v1/admin/registrations/buyer/{b2}",
        headers={"Origin": "http://localhost:5173"},
    )

    all_xlsx = client.get("/api/v1/employee/exports/all.xlsx")
    assert all_xlsx.status_code == 200
    assert (
        "spreadsheetml.sheet" in all_xlsx.headers.get("Content-Type", "")
    )

    wb = load_workbook(BytesIO(all_xlsx.content))
    assert wb.sheetnames == ["Buyers", "Sellers"]
    buyers_ws = wb["Buyers"]
    sellers_ws = wb["Sellers"]

    # Header + 1 active buyer (b2 archived must be excluded)
    assert buyers_ws.max_row == 2
    assert sellers_ws.max_row == 2
    assert buyers_ws["A2"].value == b1
    # Formula injection neutralization prefix
    company_cell = str(buyers_ws["D2"].value)
    assert company_cell.startswith("'")
