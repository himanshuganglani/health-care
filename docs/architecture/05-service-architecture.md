# Service Architecture

## Runtime units

| Runtime unit | Responsibility | Owns data | Dependencies | State |
|---|---|---|---|---|
| Next.js web | Patient, doctor, clinic, lab, login portals | Browser UI state | NestJS through `/api` rewrite | Runs on port 3000 |
| NestJS API | Auth/session, patient lookup, medical records, consent, correction, incident and audit routes | No domain state in process | PostgreSQL through Prisma | Runs on port 4000 |
| PostgreSQL | Users, sessions, memberships, records/versions, consent, audit, outbox | Authoritative app data | Prisma PostgreSQL adapter | Local Compose migration, seed and flow smoke-test succeeded |
| Email provider adapter | Login OTP and verified patient access-request email | Provider-owned delivery | Configured HTTP endpoint | Demo adapter by default; real provider optional |
| Prometheus | Scrapes API metrics | Metrics time series | `/metrics` | Compose scrape target configured |
| Grafana | Dashboard UI | Grafana volume | Prometheus is not provisioned automatically | Scaffold |
| Redis, Kafka, MinIO | Optional future services | None in API runtime | Compose dependencies only | Not connected to API code |

There is no background outbox dispatcher, Kafka producer/consumer, document upload service, or external ABDM/FHIR adapter.

## Technology stack

| Layer | Technology | Runtime use |
|---|---|---|
| Web | Next.js `^15.5.31`, React `^19.3.1`, TypeScript `^5.9.3` | Portal pages and server rewrite |
| API | NestJS `^11.2.13`, Express `^5.3.0`, Node.js | Controllers, lifecycle, global session guard |
| UI | Tailwind CSS `^3.4.19`, global CSS, lucide-react `^1.93.0` | Portal styling/icons |
| Authentication | bcryptjs, Node `crypto`, HttpOnly cookie | Password hash verification, OTP HMAC, opaque session token |
| Data | Prisma Client/CLI `^7.10.1`, `@prisma/adapter-pg`, PostgreSQL `pg` | Persistent database reads/writes and migration |
| Email | Native `fetch` provider adapter | Provider-confirmed HTTP delivery; demo sends no messages |
| Metrics/docs | prom-client, Prometheus, Nest Swagger, Helmet | Metrics, API docs, security headers |
| Tests | Jest, ts-jest | Policy, search, mocked session/controller authorization |
| Containers | Dockerfiles and Compose | Migration/seed/API startup and web-to-API service routing |

Package or Compose presence alone does not mean a component is used. Redis/Kafka/MinIO dependencies and services are not used in runtime logic.

## Request and data flow

The browser sends same-origin `/api/*` requests through Next.js to NestJS. A global guard resolves the HttpOnly session cookie against PostgreSQL and attaches the database user. The API then verifies role and current clinic membership as required. Medical record reads load the current consent grant and exact grant-record rows from PostgreSQL; no in-memory identity or Redis consent state participates.

Consent decisions and important clinical mutations use Prisma transactions. The same transactions write audit/outbox entries where applicable. Request-email delivery is attempted directly after a request transaction; approval, revocation, and correction outbox events currently have no dispatcher.

## Deployment and failure boundaries

Compose runs PostgreSQL health check, migration deployment, seed, API, and web. The Next.js rewrite targets `http://api:4000` in the Compose build, and `127.0.0.1:4000` for local development. PostgreSQL errors fail protected reads/writes; the app does not fall back to in-memory consent.

The Kubernetes manifests are not updated with PostgreSQL, secrets or a migration job and cannot run the current API image as-is. Local Compose images, migration/seed startup, health and a scripted flow were exercised; deployment and restart behavior remain unverified.

## Current versus future

**Current:** Next.js web, one modular NestJS API, PostgreSQL/Prisma persistence, cookie sessions, direct provider-email adapter, synchronous requests.

**Future proposal:** background transactional-outbox dispatcher, purpose-built attachment storage, optional event broker after requirements are established, and stronger deployment isolation. These must not make cache or event delivery authoritative for consent.
