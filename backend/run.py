"""Application entry point for QoroLabs HRMS Flask Backend."""
import os
import click
from app import create_app
from app.extensions import db
from app.seed import seed_database

app = create_app()


@app.cli.command("init-db")
def init_db_command():
    """Create tables (if not migrated) and seed initial data."""
    with app.app_context():
        db.create_all()
        res = seed_database()
        click.echo(res["message"])


@app.cli.command("seed")
def seed_command():
    """Seed sample data into MySQL."""
    with app.app_context():
        res = seed_database()
        click.echo(res["message"])


if __name__ == "__main__":
    host = os.getenv("FLASK_HOST", "0.0.0.0")
    port = int(os.getenv("FLASK_PORT", "5000"))
    debug = os.getenv("DEBUG", "True").lower() in ("true", "1", "yes")
    app.run(host=host, port=port, debug=debug)
