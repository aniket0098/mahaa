# PHASE 13 — DATABASE CONFIGURATION CHANGE

**Provider:** Neon PostgreSQL  
**Service:** Mahaa Learn microservice (`learn-docker-service`)  
**Database URL source:** Render environment variable `DATABASE_URL` (`sync: false`)  
**Driver:** `postgresql+psycopg://`  
**SSL:** `sslmode=require`

---

## Summary

Phase 13 configures the Learn Microservice to connect to the existing **Neon PostgreSQL**
database. No new Neon project is provisioned; the Learn service shares the same Neon
database as the main backend, set once in the Render dashboard and never written into
this repository.

## Requirements and implementation

| # | Requirement | Status | Implementation |
|---|-------------|--------|----------------|
| 1 | Inspect the current Neon connection string format | Done | `DATABASE_URL` arrives from Render as `postgresql+psycopg://...@.../...?sslmode=require` (Neon format) |
| 2 | Verify SQLAlchemy supports the configured PostgreSQL driver | Done | `psycopg[binary]>=3.2,<4.0` (psycopg3) in `requirements.txt`; SQLAlchemy 2.x uses `postgresql+psycopg://` dialect |
| 3 | Ensure the connection URL uses `postgresql+psycopg://` | Done | Both `backend/app/core/config.py` and `services/learn-service/app/core/config.py` normalise `postgresql://` → `postgresql+psycopg://` and reject any other scheme |
| 4 | Preserve `sslmode=require` | Done | The driver rewrite preserves the query string unchanged; learn-service `config.py` now fails closed in production unless `sslmode=require` is present |
| 5 | Configure `DATABASE_URL` through Render environment variables | Done | `render.yaml` declares `DATABASE_URL` with `sync: false` for both `mahaa-backend-docker` and `learn-docker-service` |
| 6 | Never hardcode or commit the connection string | Done | `PLACEHOLDER_DATABASE_URL` default; production refuses it; only `sync: false` dashboard secrets hold the real value |
| 7 | Verify connectivity from the Learn Microservice | Pending operator step | `GET /api/v1/ready` runs `ping_database()` (`SELECT 1`) against Neon |
| 8 | Run migrations against the intended Neon database | Pending operator step | Backend alembic (`backend/alembic`) is run against the Neon `DATABASE_URL` — Learn does not run its own migrations (see note below) |
| 9 | Verify all Learn tables and constraints | Pending operator step | Inspect `courses`, `course_lectures`, `enrollments`, `media_assets`, `saved_items`, etc. and their CHECK constraints |
| 10 | Ensure Learn does not modify existing main-backend tables | Done by design | Learn models map to backend-owned tables; no Learn migration history exists, so Learn cannot alter the schema |
| 11 | Verify connection pooling and SSL behaviour | Done | Engine uses `pool_pre_ping=True`, `pool_recycle=1800`, `pool_size=5`, `max_overflow=5`; `sslmode=require` enforced |
| 12 | Test actual deployed API database connectivity | Pending operator step | Hit `https://learn-docker-service.onrender.com/api/v1/ready` → `200 {"status":"ready"}` |

---

## Architecture decision — migration ownership

The Learn service models (`courses`, `course_lectures`, `enrollments`, `media_assets`,
`saved_items`, …) map to tables **already owned and created by the main backend** via
`backend/alembic` migrations (e.g. `phase_25_learn`, `phase_27_lectures_social`).

`services/learn-service/alembic/` contains no `env.py`, `alembic.ini`, or migration
versions, deliberately. Per `setup_render.py`, Learn must not create a conflicting
independent migration history against the same schema. Therefore:

- The **backend** runs alembic against the Neon database once (operator step #8).
- The **Learn service** only verifies connectivity (`ping_database`) and never issues
  DDL. It must not modify existing main-backend tables.

If an isolated Neon schema for Learn is desired later, that is a separate
infrastructure decision and requires its own migration history.

---

## Connection string format (never committed)

The real Neon connection string is set once in the Render dashboard as `DATABASE_URL`
(`sync: false`) and looks like:

```
postgresql+psycopg://<user>:<password>@<neon-host>/<dbname>?sslmode=require
```

The placeholder committed to the repo is intentionally unusable:

```
postgresql+psycopg://user:password@localhost:5432/mahaa
```

No credential is logged. The Learn service startup log no longer records
`database_url`, and readiness failures report only the exception class name, never the
DSN or password.

---

## Verification checklist (operator)

1. Set `DATABASE_URL` (Neon, with `sslmode=require`) in the Render dashboard for
   `learn-docker-service` — never commit it.
2. Run backend alembic against Neon:
   `cd backend && DATABASE_URL=<neon> alembic upgrade head`
3. Deploy `learn-docker-service` and call:
   `GET https://learn-docker-service.onrender.com/api/v1/ready`
   Expect `200 {"status":"ready"}`.
4. Inspect Learn tables and constraints in Neon; confirm no backend-owned table was
   altered by Learn.
5. Confirm no `database_url` or credential appears in Learn service logs.