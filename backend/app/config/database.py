"""MySQL connection verification and automatic database creation."""
import sys
import pymysql


class DatabaseConnectionError(RuntimeError):
    """Raised when MySQL Server cannot be reached or authenticated."""


def verify_and_ensure_mysql_database(config) -> None:
    """
    Verify MySQL connectivity and create the target database if it does not exist.
    Never falls back to SQLite.
    """
    host = config.DB_HOST
    port = int(config.DB_PORT)
    user = config.DB_USER
    password = config.DB_PASSWORD
    db_name = config.DB_NAME
    charset = config.DB_CHARSET

    if not user or not db_name:
        raise DatabaseConnectionError(
            "DB_USER and DB_NAME must be configured in backend/.env. SQLite fallback is disabled."
        )

    try:
        conn = pymysql.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            charset=charset,
            connect_timeout=5,
        )
    except pymysql.err.OperationalError as exc:
        code = exc.args[0] if exc.args else None
        if code == 1045:
            msg = (
                f"MySQL authentication failed for user '{user}' at {host}:{port}. "
                "Verify DB_USER and DB_PASSWORD in backend/.env."
            )
        elif code in (2002, 2003):
            msg = (
                f"Cannot connect to MySQL Server at {host}:{port}. "
                "Ensure MySQL Server 8.x is running (e.g., Windows service 'MySQL80')."
            )
        else:
            msg = f"MySQL connection error ({code}): {exc}"
        raise DatabaseConnectionError(msg) from exc
    except Exception as exc:
        raise DatabaseConnectionError(
            f"Unexpected MySQL connection error at {host}:{port}: {exc}"
        ) from exc

    try:
        with conn.cursor() as cursor:
            safe_db = db_name.replace("`", "")
            cursor.execute(
                f"CREATE DATABASE IF NOT EXISTS `{safe_db}` "
                f"CHARACTER SET {charset} COLLATE {charset}_unicode_ci"
            )
        conn.commit()
    except pymysql.err.ProgrammingError as exc:
        raise DatabaseConnectionError(
            f"Connected to MySQL, but failed to ensure database '{db_name}': {exc}"
        ) from exc
    finally:
        conn.close()


def cli_verify_or_exit(config) -> None:
    """Verify MySQL connectivity or print an actionable error and exit."""
    try:
        verify_and_ensure_mysql_database(config)
    except DatabaseConnectionError as exc:
        print(f"\n[DATABASE STARTUP ERROR]\n{exc}\n", file=sys.stderr)
        sys.exit(1)
