# Green Permits Buyer–Seller Registration Portal

B2B registration portal connecting Indian industrial buyers of recycled materials with registered suppliers.

## Project Structure

- `src/` — React + TypeScript + Vite + Tailwind CSS v4 frontend
- `backend/` — Python + FastAPI + SQLAlchemy + SQLite backend API
- `.env.example` — Frontend environment variable template (`VITE_API_BASE_URL`)
- `backend/.env.example` — Backend environment variable template

## Environment Configuration

During local development (`npm run dev`), Vite proxies `/api/*` same-origin to `http://127.0.0.1:8000` so HttpOnly employee session cookies work out of the box on `http://localhost:5173`.

If you want to point the frontend at an explicit backend origin instead, copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

*(Note: when setting `VITE_API_BASE_URL` locally with HttpOnly cookies, use a matching hostname such as `http://localhost:8000` if opening the frontend on `http://localhost:5173`.)*

## Running Both Services Locally (Windows PowerShell)

### 1. Start the Backend (Terminal 1)

```powershell
cd backend
.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

- Health check: `http://127.0.0.1:8000/api/health`
- Swagger API docs: `http://127.0.0.1:8000/docs`

*(See [backend/README.md](./backend/README.md) for Google Sheets and employee login environment variables.)*

### 2. Start the Frontend (Terminal 2)

From the project root (`greenpermitsreg`):

```powershell
npm run dev
```

- Public portal URL: `http://localhost:5173`
- Employee login URL: `http://localhost:5173/employee/login`
- Employee dashboard URL: `http://localhost:5173/employee/dashboard`
