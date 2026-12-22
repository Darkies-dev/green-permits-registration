# Green Permits Registration API

FastAPI + SQLAlchemy (SQLite) backend for the Green Permits Buyer–Seller Registration Portal, with reliable database-first Google Sheets synchronisation.

## Local Setup (Windows PowerShell)

1. Navigate to the `backend` directory and create a Python virtual environment:

```powershell
cd backend
python -m venv .venv
```

2. Activate the virtual environment in Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

*(If PowerShell blocks script execution, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in the current terminal first, or invoke `.\.venv\Scripts\python.exe` directly.)*

3. Install dependencies inside the virtual environment:

```powershell
python -m pip install -r requirements.txt
```

4. Copy `.env.example` to `.env` and update values as needed:

```powershell
Copy-Item .env.example .env
```

5. Start the FastAPI development server:

```powershell
uvicorn app.main:app --reload --port 8000
```

## API Documentation & Health Check

- Interactive Swagger UI: `http://127.0.0.1:8000/docs`
- Alternative ReDoc UI: `http://127.0.0.1:8000/redoc`
- Health check: `GET http://127.0.0.1:8000/api/health`

## Registration Endpoints

### 1. Create Buyer Registration

`POST /api/registrations/buyers`

Example request payload:

```json
{
  "companyName": "Sample Packaging Pvt. Ltd.",
  "businessType": "Packaging Company",
  "industrySector": "FMCG Packaging",
  "companyWebsite": "https://www.samplepackaging.example",
  "contactName": "Rohan Verma",
  "designation": "Procurement Manager",
  "businessEmail": "rohan@samplepackaging.example",
  "phoneNumber": "+91 98765 43210",
  "alternatePhoneNumber": "",
  "materialCategories": ["Recycled Plastics", "Paper & Cardboard"],
  "otherMaterialDetails": "",
  "materialSpecifications": "Washed clear PET flakes, <2% moisture, jumbo bags",
  "requiredQuantity": 45,
  "unit": "Tonnes per Month",
  "purchaseFrequency": "Monthly",
  "targetPriceRange": "₹45,000 - ₹52,000 per tonne",
  "additionalMaterialRequirements": "Pre-dispatch sample required",
  "state": "Maharashtra",
  "city": "Pune",
  "pinCode": "411001",
  "deliveryAddress": "Plot 14, Chakan MIDC Phase II, Pune",
  "additionalInformation": "Daytime unloading between 9 AM and 5 PM"
}
```

Example `201 Created` response:

```json
{
  "registrationId": "GP-BUY-A1B2C3D4E5F6",
  "registrationType": "buyer",
  "submittedAt": "2026-12-22T06:15:00Z",
  "status": "received"
}
```

### 2. Create Seller Registration

`POST /api/registrations/sellers`

Example request payload:

```json
{
  "companyName": "Sample Polymer Recovery Pvt. Ltd.",
  "businessType": "Registered Recycler",
  "otherBusinessType": "",
  "industrySector": "Polymer Recycling",
  "companyWebsite": "",
  "contactName": "Meera Nair",
  "designation": "Commercial Lead",
  "businessEmail": "sales@samplepolymers.example",
  "phoneNumber": "9820123456",
  "alternatePhoneNumber": "",
  "materialCategories": ["Recycled Plastics", "Other"],
  "otherMaterialDetails": "Reclaimed LDPE film scrap",
  "materialSpecifications": "Hot-washed clear PET flake and sorted LDPE film bales",
  "availableQuantity": 120,
  "unit": "Tonnes per Month",
  "minimumOrderQuantity": 10,
  "supplyFrequency": "Ongoing",
  "indicativePrice": "₹48,000 ex-works",
  "certifications": "SPCB consent, CPCB EPR registration",
  "additionalMaterialInfo": "Container and truck loading available",
  "state": "Gujarat",
  "city": "Ahmedabad",
  "pinCode": "382445",
  "facilityAddress": "Plot 42, Vatva GIDC, Ahmedabad",
  "additionalInformation": "Samples available upon request"
}
```

Example `201 Created` response:

```json
{
  "registrationId": "GP-SEL-F6E5D4C3B2A1",
  "registrationType": "seller",
  "submittedAt": "2026-12-22T06:16:00Z",
  "status": "received"
}
```

## Google Sheets Synchronisation Setup

SQLite (`greenpermits.db`) is the primary database and source of truth. Google Sheets acts as an employee-facing synchronised copy across two worksheets (`Buyers` and `Sellers`).

### 1. Google Cloud & Service Account Setup

1. Create or open a project in the [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Google Sheets API** for the project.
3. Go to **IAM & Admin → Service Accounts** and create a service account (e.g. `greenpermits-sheets-sync`).
4. Open the service account's **Keys** tab, choose **Add Key → Create new key → JSON**, and download the JSON key file.
5. Save the JSON key file **outside** this repository (for example `C:\secrets\greenpermits-service-account.json`). Never commit it to Git.

### 2. Spreadsheet Sharing Instructions

1. Create a Google Spreadsheet (or open the target spreadsheet) and copy its Spreadsheet ID from the URL (`https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`).
2. Click **Share** in the top-right corner of the Google Spreadsheet.
3. Share the spreadsheet with the service account's `client_email` address as **Editor**.
4. The backend automatically creates the `Buyers` and `Sellers` tabs and writes row-1 headers if they do not exist yet.

### 3. Required Environment Variables (`backend/.env`)

```env
APP_ENV=development
DATABASE_URL=sqlite:///./greenpermits.db
FRONTEND_ORIGIN=http://localhost:5173

GOOGLE_SHEETS_ENABLED=true
GOOGLE_SHEETS_SPREADSHEET_ID=your_google_spreadsheet_id_here
GOOGLE_SERVICE_ACCOUNT_FILE=C:\path\to\service-account-credentials.json
```

### 4. Worksheet Column Structure

All values are written using `RAW` input mode (preventing formula injection), and `Material Categories` are formatted as a comma-separated string.

#### `Buyers` Tab Columns
1. `Registration ID`
2. `Registration Status`
3. `Submission Timestamp (UTC)`
4. `Company / Organisation Name`
5. `Business Type`
6. `Industry / Sector`
7. `Company Website`
8. `Contact Person Name`
9. `Designation`
10. `Business Email`
11. `Phone Number`
12. `Alternate Phone Number`
13. `Material Categories`
14. `Other Material Details`
15. `Material Specifications / Grade`
16. `Required Quantity`
17. `Unit`
18. `Purchase Frequency`
19. `Target Price Range`
20. `Additional Material Requirements`
21. `State`
22. `City`
23. `PIN Code`
24. `Delivery Location / Address`
25. `Additional Information`

#### `Sellers` Tab Columns
1. `Registration ID`
2. `Registration Status`
3. `Submission Timestamp (UTC)`
4. `Company / Organisation Name`
5. `Business Type`
6. `Other Business Type`
7. `Industry / Sector`
8. `Company Website`
9. `Contact Person Name`
10. `Designation`
11. `Business Email`
12. `Phone Number`
13. `Alternate Phone Number`
14. `Material Categories`
15. `Other Material Details`
16. `Material Specifications / Grade`
17. `Available Quantity`
18. `Unit`
19. `Minimum Order Quantity`
20. `Supply Frequency`
21. `Indicative Selling Price`
22. `Certifications / Supporting Documentation`
23. `Additional Material Information`
24. `State`
25. `City`
26. `PIN Code`
27. `Facility / Warehouse Address`
28. `Additional Information`

### 5. What Happens When Google Sheets Is Unavailable

- Every registration is saved to SQLite (`buyer_registrations` / `seller_registrations`) together with a `pending` row in `google_sheets_sync_records` in the same transaction.
- If Google Sheets is unreachable, misconfigured, or times out, the API **still returns HTTP 201** and preserves the registration in SQLite (`status="received"`), marking the sync record `failed` with a sanitised error summary and incremented attempt count.
- On subsequent retries, the sync service checks column A (`Registration ID`) of the target tab before appending so already-written rows are never duplicated (protected in-process via a threading lock; multi-worker deployments should run a single sync worker or external lock).

### 6. Retrying Pending / Failed Syncs

Pending and failed sync records are retried automatically on FastAPI startup (when Google Sheets is configured), or manually via the CLI from `backend/`:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.sync_pending
```

The CLI prints only registration IDs, types, attempt counts, and sanitised sync statuses (never personal contact data or credentials).

## Employee Portal Authentication & Excel Exports

Internal employee access is configured through `backend/.env` with no public signup endpoint:

```env
EMPLOYEE_USERNAME=replace_with_employee_username
EMPLOYEE_PASSWORD=replace_with_strong_employee_password
EMPLOYEE_ROLE=admin
JWT_SECRET_KEY=replace_with_a_long_random_secret_key_at_least_32_chars
JWT_EXPIRY_MINUTES=60
```

- Generate a strong `JWT_SECRET_KEY` in PowerShell:
  ```powershell
  .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
  ```
- In production, set `APP_ENV=production` and serve behind HTTPS so session cookies are marked `Secure`.
- Protected endpoints:
  - `POST /api/employee/login` — Issues an `HttpOnly`, `SameSite=Lax` signed JWT cookie (`gp_employee_session`).
  - `POST /api/employee/logout` — Revokes the JWT (`revoked_employee_tokens`) and clears the cookie.
  - `GET /api/employee/me` — Validates and returns the active employee session.
  - `GET /api/employee/dashboard` — Returns aggregate SQLite registration and Google Sheets sync counts (no PII).
  - `GET /api/employee/exports/buyers.xlsx` — Downloads buyer registrations (25 columns).
  - `GET /api/employee/exports/sellers.xlsx` — Downloads seller registrations (28 columns).
  - `GET /api/employee/exports/all.xlsx` — Downloads a combined workbook with `Buyers` and `Sellers` tabs.

## SQLite Database Location, Backup & Production Deployment

- **Default database file**: `backend/greenpermits.db` (configured via `DATABASE_URL=sqlite:///./greenpermits.db`; relative SQLite paths resolve against `backend/`).
- Tables (`buyer_registrations`, `seller_registrations`, `google_sheets_sync_records`, and `revoked_employee_tokens`) are created automatically on FastAPI startup if they do not exist; existing records are preserved across restarts.
- SQLite runs with `WAL` journal mode and a `5000ms` busy timeout for safe concurrent reads during dashboard and export requests.
- **Persistent storage requirement**: Deploy the backend on a host with a persistent disk/volume mounted for `DATABASE_URL` (never on ephemeral container filesystems).
- **Single-worker recommendation**: Run FastAPI with a single Uvicorn worker (`uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`) so SQLite writes, `_SHEETS_WRITE_LOCK`, and the in-memory rate limiter stay consistent without multi-process write contention.
- **Safe online SQLite backup**:
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe -c "import sqlite3; src = sqlite3.connect('greenpermits.db'); dst = sqlite3.connect('greenpermits-backup.db'); src.backup(dst); dst.close(); src.close()"
  ```
- **Production checklist (`APP_ENV=production`)**:
  - Set `FRONTEND_ORIGIN` to your exact HTTPS frontend origin (startup fails if `localhost` or `127.0.0.1` is left configured).
  - Set a 32+ character `JWT_SECRET_KEY`, `EMPLOYEE_USERNAME`, and strong `EMPLOYEE_PASSWORD` (startup fails safely if missing or weak).
  - Swagger `/docs`, `/redoc`, and `/openapi.json` are automatically disabled when `APP_ENV=production`.
  - Serve behind HTTPS so `HttpOnly` cookies receive `Secure=True`. Set `TRUST_PROXY_HEADERS=true` only when running behind a trusted reverse proxy (e.g. Nginx/Cloudflare).
- Inspect stored records and sync states from PowerShell:

```powershell
cd backend
.\.venv\Scripts\python.exe -c "import sqlite3; conn = sqlite3.connect('greenpermits.db'); print('Buyers:', conn.execute('SELECT registration_id, company_name, status, submitted_at FROM buyer_registrations').fetchall()); print('Sellers:', conn.execute('SELECT registration_id, company_name, status, submitted_at FROM seller_registrations').fetchall()); print('Sync:', conn.execute('SELECT registration_id, registration_type, sync_status, attempt_count, last_error FROM google_sheets_sync_records').fetchall())"
```
