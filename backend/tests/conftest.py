"""Pytest fixtures using isolated MySQL test database (never SQLite)."""
import pytest
from app import create_app
from app.extensions import REVOKED_JTIS, db
from app.seed import seed_database


@pytest.fixture(scope="session")
def app():
    application = create_app("testing", verify_db=True)
    with application.app_context():
        db.drop_all()
        db.create_all()
        seed_database()
        db.session.remove()

    yield application

    with application.app_context():
        db.session.remove()
        db.drop_all()


@pytest.fixture(autouse=True)
def clean_revoked():
    REVOKED_JTIS.clear()


@pytest.fixture()
def client(app):
    return app.test_client()


def login_as(client, email: str, password: str) -> str:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, f"Login failed for {email}: {resp.get_json()}"
    return resp.get_json()["access_token"]


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
