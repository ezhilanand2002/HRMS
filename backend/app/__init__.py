"""Flask application factory for QoroLabs HRMS."""
from pathlib import Path
from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException
from app.config import get_config
from app.config.database import verify_and_ensure_mysql_database
from app.extensions import REVOKED_JTIS, cors, db, jwt, limiter, migrate
from app.routes import ALL_BLUEPRINTS


def create_app(env_name: str | None = None, verify_db: bool = True) -> Flask:
    config_cls = get_config(env_name)
    if verify_db:
        verify_and_ensure_mysql_database(config_cls)

    app = Flask(__name__)
    app.config.from_object(config_cls)

    Path(app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)

    # Initialize extensions
    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )
    limiter.init_app(app)

    # Ensure all models are imported for SQLAlchemy / Alembic metadata discovery
    from app import models as _models  # noqa: F401

    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(_jwt_header, jwt_payload):
        jti = jwt_payload.get("jti")
        if not jti:
            return False
        if jti in REVOKED_JTIS:
            return True
        from app.models.auth import RevokedToken
        return RevokedToken.query.filter_by(jti=jti).first() is not None

    @jwt.unauthorized_loader
    def handle_missing_jwt(err):
        return jsonify({"error": "Authentication token required.", "details": err}), 401

    @jwt.invalid_token_loader
    def handle_invalid_jwt(err):
        return jsonify({"error": "Invalid authentication token.", "details": err}), 401

    @jwt.expired_token_loader
    def handle_expired_jwt(_header, _payload):
        return jsonify({"error": "Authentication token has expired. Please sign in again."}), 401

    @jwt.revoked_token_loader
    def handle_revoked_jwt(_header, _payload):
        return jsonify({"error": "Token has been revoked. Please sign in again."}), 401

    for bp in ALL_BLUEPRINTS:
        app.register_blueprint(bp)

    @app.get("/api/health")
    def health_check():
        db_ok = False
        try:
            db.session.execute(db.text("SELECT 1"))
            db_ok = True
        except Exception:
            db_ok = False
        status_code = 200 if db_ok else 503
        return jsonify({"status": "healthy" if db_ok else "degraded", "database": "mysql", "db_connected": db_ok}), status_code

    @app.errorhandler(HTTPException)
    def handle_http_exception(err):
        return jsonify({"error": err.description or err.name}), err.code

    @app.errorhandler(Exception)
    def handle_unexpected_error(err):
        db.session.rollback()
        app.logger.exception("Unhandled exception: %s", err)
        return jsonify({"error": "An internal server error occurred."}), 500

    return app
