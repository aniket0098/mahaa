from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory


BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_revision_ids_fit_alembic_version_column() -> None:
    script = ScriptDirectory.from_config(Config(str(BACKEND_ROOT / "alembic.ini")))
    revisions = list(script.walk_revisions())

    assert len(script.get_heads()) == 1
    assert all(len(revision.revision) <= 32 for revision in revisions)


def test_full_migration_chain_generates_postgresql_sql_offline() -> None:
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "alembic",
            "-x",
            "db_url=postgresql+psycopg://test:test@127.0.0.1:5432/test",
            "upgrade",
            "head",
            "--sql",
        ],
        cwd=BACKEND_ROOT,
        check=False,
        capture_output=True,
        text=True,
        timeout=30,
    )

    assert result.returncode == 0, result.stderr
    assert "ADD COLUMN read_receipts_enabled" in result.stdout
    assert "DROP CONSTRAINT ck_notifications_notification_type" in result.stdout
    assert "ck_notifications_ck_notifications_type" not in result.stdout
    assert "version_num='008_phase41_multipart_parts'" in result.stdout
