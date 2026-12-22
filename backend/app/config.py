from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    app_name: str = "Green Permits Registration API"
    app_version: str = "0.1.0"
    app_env: str = "development"
    database_url: str = "sqlite:///./greenpermits.db"
    frontend_origin: str = "http://localhost:5173"

    # Google Sheets integration settings
    google_sheets_enabled: bool = False
    google_sheets_spreadsheet_id: str = ""
    google_service_account_file: str = ""

    # Employee portal authentication settings
    employee_username: str = ""
    employee_password: str = ""
    employee_role: str = "admin"
    jwt_secret_key: str = ""
    jwt_expiry_minutes: int = 60
    employee_cookie_name: str = "gp_employee_session"
    employee_cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    # Request hardening & in-memory rate limiting
    max_request_body_bytes: int = 65536
    trust_proxy_headers: bool = False
    login_rate_limit_max_attempts: int = 10
    login_rate_limit_window_seconds: int = 300
    registration_rate_limit_max_attempts: int = 20
    registration_rate_limit_window_seconds: int = 300

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated allowed origins without wildcard entries."""
        origins = [
            origin.strip().rstrip("/")
            for origin in self.frontend_origin.split(",")
            if origin.strip() and origin.strip() != "*"
        ]
        return origins or ["http://localhost:5173"]

    @property
    def resolved_service_account_path(self) -> Path | None:
        """Resolve the configured service-account JSON path without exposing it."""
        raw = self.google_service_account_file.strip()
        if not raw:
            return None
        candidate = Path(raw)
        if candidate.is_absolute():
            return candidate
        backend_relative = BACKEND_DIR / candidate
        return backend_relative if backend_relative.exists() else candidate

    @property
    def google_sheets_configured(self) -> bool:
        """Return True when Sheets sync is enabled and required non-empty config exists."""
        if not self.google_sheets_enabled:
            return False
        if not self.google_sheets_spreadsheet_id.strip():
            return False
        cred_path = self.resolved_service_account_path
        return cred_path is not None and cred_path.is_file()

    @property
    def employee_auth_configured(self) -> bool:
        """Return True when employee login credentials and JWT secret are set."""
        return bool(
            self.employee_username.strip()
            and self.employee_password
            and self.jwt_secret_key.strip()
            and self.jwt_expiry_minutes > 0
        )

    @property
    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"

    @property
    def resolved_employee_role(self) -> str:
        return self.employee_role.strip().lower() or "employee"

    def validate_production_config(self) -> None:
        """Fail fast at startup if APP_ENV=production lacks required security settings."""
        if not self.is_production:
            return
        if not self.employee_auth_configured:
            raise RuntimeError(
                "Production startup blocked: EMPLOYEE_USERNAME, EMPLOYEE_PASSWORD, and JWT_SECRET_KEY must be configured."
            )
        if len(self.jwt_secret_key.strip()) < 32:
            raise RuntimeError(
                "Production startup blocked: JWT_SECRET_KEY must be at least 32 characters."
            )
        if any(
            "localhost" in origin or "127.0.0.1" in origin
            for origin in self.cors_origins
        ):
            raise RuntimeError(
                "Production startup blocked: FRONTEND_ORIGIN must not point to localhost or 127.0.0.1."
            )


settings = Settings()
