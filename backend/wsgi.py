"""Production WSGI entry point for Gunicorn / Render / Railway."""
import os
from app import create_app
from app.config.settings import ProductionConfig

env_name = os.getenv("FLASK_ENV", "production")
if env_name == "production":
    ProductionConfig.validate()

app = create_app(env_name, verify_db=False)
