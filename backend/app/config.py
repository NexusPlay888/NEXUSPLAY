from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    bot_token: str = ""
    webapp_url: str = "https://schasliviy-market-1.onrender.com"
    database_url: str = "sqlite:///./dark-market.db"
    admin_telegram_ids: str = ""  # Legacy bot-admin allow-list; no longer grants marketplace moderator access.
    nexus_owner_account_ids: str = ""  # Set one trusted NEXUS account ID in backend/.env.

    # Browser authentication providers
    auth_secret_key: str = ""
    auth_session_ttl_seconds: int = 86400
    telegram_init_data_ttl_seconds: int = 3600
    google_client_id: str = ""
    telegram_login_client_id: str = ""
    telegram_login_client_secret: str = ""
    telegram_login_redirect_uri: str = ""
    frontend_url: str = "http://localhost:5173"
    cors_origins_raw: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Optional SMTP delivery for email-based two-factor authentication
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_use_tls: bool = True

    # Optional Steam supplier REST adapter. Disabled until a real supplier contract/API is configured.
    steam_supplier_base_url: str = ""
    steam_supplier_api_key: str = ""
    steam_supplier_quote_path: str = "/v1/quote"
    steam_supplier_order_path: str = "/v1/orders"
    steam_supported_regions: str = ""
    steam_currency: str = "RUB"
    steam_payment_webhook_secret: str = ""
    steam_supplier_webhook_secret: str = ""

    model_config = SettingsConfigDict(
        env_file=(
            PROJECT_ROOT / "backend" / ".env",
            PROJECT_ROOT / ".env",
            PROJECT_ROOT / ".env.local",
        ),
        extra="ignore",
    )

    @property
    def owner_account_ids(self) -> set[int]:
        """Server-configured root owners. Empty means fail closed (no panel access)."""
        return {
            int(value.strip())
            for value in self.nexus_owner_account_ids.split(",")
            if value.strip().isdigit()
        }

    @property
    def admin_ids(self) -> set[int]:
        return {
            int(x.strip())
            for x in self.admin_telegram_ids.split(",")
            if x.strip().isdigit()
        }

    @property
    def cors_origins(self) -> list[str]:
        # Never allow a wildcard origin for an API that accepts bearer tokens.
        configured = [x.strip().rstrip("/") for x in self.cors_origins_raw.split(",") if x.strip()]
        configured = [x for x in configured if x != "*"]
        local = [
            "http://localhost:5173", "http://127.0.0.1:5173",
            "http://localhost:5174", "http://127.0.0.1:5174",
            "http://localhost:5175", "http://127.0.0.1:5175",
        ]
        return list(dict.fromkeys(local + configured))


settings = Settings()
