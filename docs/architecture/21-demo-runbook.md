# SehatLink Demo Runbook

## Start the demo

Use fictional local data only. With Docker Desktop running:

```bash
cp .env.example .env
# Replace OTP_HMAC_PEPPER with a random value of at least 32 characters.
docker compose up --build
```

Compose waits for PostgreSQL, runs the initial migration and idempotent demo seed, then starts the API and web app. Open `http://localhost:${WEB_PORT:-3000}`; Swagger is at `http://localhost:4000/docs`. Set `WEB_PORT` if port 3000 is already in use.
Compose disables the cookie `Secure` attribute for this local HTTP demo (`SESSION_COOKIE_SECURE=false`) so browser sessions work on localhost. Use HTTPS and set it to `true` in any deployed environment.
The default stack only starts PostgreSQL, API, and web. Unused Redis, Kafka, MinIO, Prometheus, and Grafana services are behind the optional `infrastructure` profile and are not dependencies of the current application.

For npm-based local development, provide a running PostgreSQL database in `.env`, then run:

```bash
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

## Demo accounts

| Role | Username | Password |
|---|---|---|
| Patient | `sunita` | `sunita123` |
| Doctor A | `doctor-a` | `doctor123` |
| Doctor B | `doctor-b` | `doctor123` |
| Clinic | `clinic` | `clinic123` |
| Lab | `lab` | `lab123` |

These are public fictional demo credentials. Do not reuse them outside the demo.

## Ten-minute scenario

| Minute | Action | Expected outcome |
|---:|---|---|
| 0–1 | Sign in as clinic; register a fictional patient | The clinic can create a patient profile; no medical timeline is exposed |
| 1–2 | Sign in as lab; submit a report summary for `SL-10024` | A new private, versioned laboratory record is stored; no file upload is implied |
| 2–3 | Sign in as doctor B; search `SL-10024` or `Sunita Devi` | Search returns patient identity only; timeline is empty |
| 3–4 | Request access | Select a purpose, categories/date range, and duration. The request is pending until patient action |
| 4–6 | Sign in as Sunita; review scope, select exact records, then approve or reject | Consent is recorded transactionally. No OTP is sent or required for approval |
| 6–7 | Return as doctor; use **View approved records** | API checks session, active clinic membership, grant, purpose, expiry, and exact record scope on each read |
| 7–8 | Approve a request that includes `HIV_RELATED`, but do not select the HIV record | The doctor cannot retrieve that record. Selecting it explicitly grants that exact record only |
| 8–9 | As patient, revoke the grant; as doctor, retrieve records again | The next database-authorized read is denied; no Redis cache is used |
| 9–10 | Review a record's version history or submit an incident | Corrections create a new persisted version; incident report does not assign liability |

## Login OTP and notifications

The sign-in page offers passwordless email login. With `DEMO_EMAIL_INBOX=true`, the API returns a randomly generated, short-lived test code and the UI clearly labels it **demo only**. No email is sent in demo mode. Login OTP is a separate authentication challenge and cannot grant consent.

To attempt real email delivery, set `DEMO_EMAIL_INBOX=false`, `EMAIL_PROVIDER_URL`, `EMAIL_PROVIDER_API_KEY`, and `EMAIL_FROM`. The API reports delivery as confirmed only when the configured provider responds successfully with `accepted: true`. Access-request email is sent only to a verified patient email. A pending request remains visible in-app if no verified email/provider is available; delivery failure is surfaced to the doctor.

Consent approval, revocation, and clinical-correction notification events are written to the database outbox. A background outbox dispatcher is not included, so do not claim those external notifications were delivered. There is no SMS adapter.

## Useful checks

```bash
npm test -- --runInBand
npm run typecheck
npm run build:api
npm run build
```

Unit/controller tests use mocked Prisma persistence. Run migrations and the scenario against a disposable PostgreSQL instance before making any deployment-readiness claim.

## Known demo limitations

No live clinical use, verified provider credentials, external ABDM/FHIR connection, SMS, background notification dispatcher, independent correction approver policy, file upload, prescription dispensing workflow, or incident investigation queue. Existing demo statistics in clinic/lab dashboards are illustrative, not queried from PostgreSQL.
