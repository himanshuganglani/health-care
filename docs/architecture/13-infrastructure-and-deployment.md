# Infrastructure and Deployment

## Local development

The API requires PostgreSQL. Create `.env` from `.env.example`, replace `OTP_HMAC_PEPPER` with a random value of at least 32 characters, and configure `DATABASE_URL`. With a database running:

```bash
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

`npm run dev` starts the API with `DEMO_EMAIL_INBOX=true` and Next.js on port 3000. The API defaults to port 4000; Next rewrites `/api/*` to it. Prisma persists core app data in PostgreSQL.

## Docker Compose

Run `cp .env.example .env`, replace the placeholder OTP pepper, then `docker compose up --build`. Compose waits for the PostgreSQL health check. The API container runs `prisma migrate deploy` and the idempotent demo seed before starting. The web image builds its Next.js rewrite with `INTERNAL_API_URL=http://api:4000`; requests from the web container do not target its own `127.0.0.1`.

Compose exposes the web app on port 3000 and API/Swagger on port 4000. Redis, Kafka, MinIO, Prometheus, and Grafana are declared as auxiliary services, but the running API does not connect to Redis/Kafka/MinIO. Do not infer use from their presence in Compose.

The API's Compose email adapter is explicitly demo-only and sends no email. To use the configured HTTP provider, disable demo mode and supply the email provider URL, key, and sender in the API environment.

## Topology

```mermaid
flowchart LR
  Browser --> Next["Next.js :3000"]
  Next -->|rewrite /api to api:4000 in Compose| API["NestJS API :4000"]
  API -->|Prisma PostgreSQL adapter| DB[(PostgreSQL)]
  API --> Email["Optional configured HTTP email provider"]
  API --> Outbox[(PostgreSQL outbox)]
  Outbox -. no dispatcher .-> Notifications["Approval/revocation/correction notifications"]
```

## Container and Kubernetes status

`Dockerfile.api` compiles the API and runs migrations/seeding before the API process. `Dockerfile.web` builds Next with the service DNS target for the API. Compose configuration parses successfully.

The Kubernetes manifests are not updated to include PostgreSQL, migration jobs, secrets, or the web tier. Do not deploy the current API image to that manifest and expect it to run.

## Validation status and operational gaps

Compose configuration was validated and the local web, API, and PostgreSQL services were running. A separate fresh PostgreSQL database successfully applied the migration and demo seed; the PostgreSQL-backed HTTP suite passed. After restarting the Compose API container, readiness returned `ready`; password login through the Next.js proxy returned HTTP 201, and the patient's four-record timeline plus one revoked consent request remained accessible. This verifies persistence across one API restart, not a PostgreSQL-container restart or backup/restore. Automated browser testing and production deployment have not been verified.

Production deployment still needs TLS and origin policy, secret manager integration, backups/restore tests, production database credentials/roles, migration rollout strategy, background outbox dispatch, alerting, and a verified deployment topology. Only fictional seed data is suitable for the current prototype.
