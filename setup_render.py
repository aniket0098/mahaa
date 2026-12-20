import os
import sys

BASE = r"C:\mahaa\services\learn-service"

# Write render.yaml learn service block
render_block = """  # ---------------------------------------------------------------------------
  # Learn service (learn-docker-service) — independent Docker service for the
  # Learn section of the MAHAJOB application. Shares the same Neon PostgreSQL
  # database as the main backend and the same JWT credentials, but has its own
  # Docker image, process, and deployment lifecycle.
  # ---------------------------------------------------------------------------
  # Build context notes (Render builds from the repository root):
  #   rootDir:        services/learn-service   (build context = that directory)
  #   dockerfilePath: Dockerfile              (services/learn-service/Dockerfile)
  # The image copies only services/learn-service/app,
  # alembic, alembic.ini, pyproject.toml and requirements.txt — never
  # backend/ or any .env file.
  #
  # Health: liveness GET /api/v1/health (never touches PostgreSQL).
  # Readiness GET /api/v1/ready exists for operators but is NOT the Render
  # health check, for the same reason as the backend (see above).
  #
  # Database: the same Neon PostgreSQL the backend uses (managed outside
  # Render). No Render Postgres resource is created here. The Learn service
  # owns its own tables (courses, lectures, saved_items, etc.) with its own
  # Alembic migration history (alembic_version_learn_service). Do not run
  # migrations automatically at startup — run explicitly by an operator.
  # Do not create conflicting independent migration histories against the same
  # schema. Learn table ownership is documented in the service docs.
  #
  # Auth: the mobile app signs in once against mahaa-backend-docker and sends
  # the same bearer token here, so JWT_SECRET / JWT_ISSUER / JWT_AUDIENCE MUST
  # be byte-identical to mahaa-backend-docker's values. They are sync: false
  # below — copy them in the dashboard, never into this file.
  #
  # Storage: permanent uploaded files must NOT use Render's ephemeral filesystem.
  # Configure persistent object storage (Cloudflare R2 or AWS S3).
  # - VIDEO_STORAGE_KIND=s3  (or `local` for dev-only, never production)
  # - S3_BUCKET            (your R2/MinIO/AWS bucket name)
  # - S3_ACCESS_KEY_ID     (S3 compatible access key)
  # - S3_SECRET_ACCESS_KEY (S3 compatible secret key)
  # - S3_ENDPOINT          (optional; e.g. https://<account>.r2.cloudflarestorage.com for R2,
  #                          or left empty for AWS)
  # - S3_REGION            (e.g. `us-east-1`, `us-west-2`, or the R2 region)
  # - VIDEO_STORAGE_DIR    (optional; default: `video_work`, only used
  #                          with VIDEO_STORAGE_KIND=local)
  - type: web
    name: learn-docker-service
    runtime: docker
    region: singapore
    plan: free
    rootDir: services/learn-service
    dockerfilePath: Dockerfile
    healthCheckPath: /api/v1/health
    envVars:
      - key: PORT
        value: "8001"

      # production checks
      - key: APP_ENV
        value: production
      - key: DEBUG
        value: "false"

      # Neon PostgreSQL connection string
      - key: DATABASE_URL
        sync: false

      # JWT auth (shared credentials with main backend)
      - key: JWT_SECRET
        sync: false
      - key: JWT_ALGORITHM
        value: "HS256"
        sync: false
      - key: JWT_ISSUER
        value: "mahaa-api"
        sync: false
      - key: JWT_AUDIENCE
        value: "mahaa-mobile"
        sync: false

      # CORS
      - key: CORS_ORIGINS
        sync: false

      # Storage config
      - key: VIDEO_STORAGE_KIND
        value: "s3"
      - key: S3_BUCKET
        sync: false
      - key: S3_ACCESS_KEY_ID
        sync: false
      - key: S3_SECRET_ACCESS_KEY
        sync: false
      - key: S3_ENDPOINT
        sync: false
      - key: S3_REGION
        sync: false
      - key: VIDEO_STORAGE_DIR
        value: "video_work"
"""

# Read existing render.yaml and append
render_path = r"C:\mahaa\render.yaml"
with open(render_path, "r") as f:
    content = f.read()

# Check if learn-docker-service is already there
if "learn-docker-service" not in content:
    # Find the message-docker-service block and add after it
    marker = "- type: web\n    name: message-docker-service"
    if marker in content:
        idx = content.index(marker)
        # Add two newlines then the learn service block, then the existing rest
        new_content = content[:idx] + marker + "\n" + render_block + content[idx:]
    else:
        # Just append at the end
        new_content = content + "\n" + render_block
    
    with open(render_path, "w") as f:
        f.write(new_content)
    print("render.yaml updated with learn-docker-service block")
else:
    print("learn-docker-service block already in render.yaml")

# Verify the file was written correctly
with open(render_path, "r") as f:
    lines = f.readlines()
    # Count service blocks
    service_count = sum(1 for l in lines if l.strip().startswith("- type: web"))
    print(f"Total services in render.yaml: {service_count}")
"