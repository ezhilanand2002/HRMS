"""Environment-driven application configuration for QoroLabs HRMS."""
import os
import re
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote_plus
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")


def _build_mysql_uri(db_name_override: str | None = None) -> str:
    host = os.getenv("DB_HOST", "localhost")
    port = os.getenv("DB_PORT", "3306")
    name = db_name_override or os.getenv("DB_NAME", "qorolabs_hrms")
    user = os.getenv("DB_USER")
    password = os.getenv("DB_PASSWORD", "")
    charset = os.getenv("DB_CHARSET", "utf8mb4")

    if not user or not name:
        raise RuntimeError(
            "Database configuration incomplete. Ensure DB_USER and DB_NAME are set in backend/.env."
        )

    encoded_user = quote_plus(user)
    encoded_pass = quote_plus(password)
    return f"mysql+pymysql://{encoded_user}:{encoded_pass}@{host}:{port}/{name}?charset={charset}"


class BaseConfig:
    SECRET_KEY = os.getenv("SECRET_KEY") or "dev-fallback-secret-override-in-env"
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY") or "dev-fallback-jwt-override-in-env"
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=8)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=30)
    JWT_TOKEN_LOCATION = ["headers"]

    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
        "pool_recycle": int(os.getenv("DB_POOL_RECYCLE", "180")),
        "pool_size": int(os.getenv("DB_POOL_SIZE", "2")),
        "max_overflow": int(os.getenv("DB_MAX_OVERFLOW", "1")),
        "pool_timeout": int(os.getenv("DB_POOL_TIMEOUT", "30")),
    }

    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
    _AUTO_VERCEL_ORIGINS = [
        f"https://{host}"
        for host in (os.getenv("VERCEL_URL"), os.getenv("VERCEL_PROJECT_PRODUCTION_URL"))
        if host
    ]
    CORS_ORIGINS = [
        o.strip().rstrip("/")
        for o in os.getenv(
            "CORS_ORIGINS",
            f"{os.getenv('FRONTEND_URL', 'http://localhost:5173')},http://127.0.0.1:5173,http://localhost:8081,http://localhost:19006",
        ).split(",")
        if o.strip()
    ] + _AUTO_VERCEL_ORIGINS + [re.compile(r"^https://[a-zA-Z0-9-]+\.vercel\.app$")]

    _DEFAULT_UPLOAD_DIR = "/tmp/hrms_uploads" if os.getenv("VERCEL") else str(BASE_DIR / "uploads")
    UPLOAD_FOLDER = os.getenv("UPLOAD_FOLDER", _DEFAULT_UPLOAD_DIR)
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10 MB
    ALLOWED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg", "doc", "docx", "csv"}

    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_HEADERS_ENABLED = True

    # Outbound SMTP / Demo Request Email Settings
    DEMO_RECIPIENT_EMAIL = os.getenv("DEMO_RECIPIENT_EMAIL", "sales@qorolabs.com").strip() or "sales@qorolabs.com"
    SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
    SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip()
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL = (
        os.getenv("SMTP_FROM_EMAIL", "").strip()
        or os.getenv("SMTP_USERNAME", "").strip()
        or "noreply@qorolabs.com"
    )
    SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "True").lower() in ("true", "1", "yes")
    SMTP_USE_SSL = os.getenv("SMTP_USE_SSL", "False").lower() in ("true", "1", "yes")

    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = int(os.getenv("DB_PORT", "3306"))
    DB_NAME = os.getenv("DB_NAME", "qorolabs_hrms")
    DB_USER = os.getenv("DB_USER", "")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    DB_CHARSET = os.getenv("DB_CHARSET", "utf8mb4")


class DevelopmentConfig(BaseConfig):
    DEBUG = os.getenv("DEBUG", "True").lower() in ("true", "1", "yes")
    SQLALCHEMY_DATABASE_URI = _build_mysql_uri()


class TestingConfig(BaseConfig):
    TESTING = True
    DEBUG = True
    DB_NAME = os.getenv("TEST_DB_NAME", f"{os.getenv('DB_NAME', 'qorolabs_hrms')}_test")
    SQLALCHEMY_DATABASE_URI = _build_mysql_uri(DB_NAME)
    RATELIMIT_ENABLED = False


class ProductionConfig(BaseConfig):
    DEBUG = False
    SQLALCHEMY_DATABASE_URI = _build_mysql_uri()

    @classmethod
    def validate(cls):
        if "change_this" in cls.SECRET_KEY or "change_this" in cls.JWT_SECRET_KEY:
            raise RuntimeError("Production secrets must be changed from default values.")


def get_config(env_name: str | None = None):
    env = (env_name or os.getenv("FLASK_ENV", "development")).lower()
    if env == "production":
        return ProductionConfig
    if env == "testing":
        return TestingConfig
    return DevelopmentConfig
