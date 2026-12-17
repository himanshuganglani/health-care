# Low-Level Design

## Code organization

| Path | Responsibility |
|---|---|
| `app/page.tsx` | Password and passwordless email login UI; browser does not store bearer tokens |
| `app/patient/page.tsx` | Patient timeline, requests, exact-record approval, revocation, correction history, incident report |
| `app/doctor/page.tsx` | Minimal patient search, scope/date/duration request, approved reads, version history and incident report |
| `app/clinic/page.tsx` | Patient profile registration for authenticated clinic role |
| `app/lab/page.tsx` | Versioned lab-summary creation for authenticated lab role |
| `server/main.ts` | NestJS routes, session/bootstrap, authorization orchestration, transactional workflows |
| `server/auth.ts` | Public-route marker and global database-backed session guard |
| `server/prisma.service.ts` | Prisma 7 PostgreSQL adapter lifecycle |
| `server/email.ts` | Demo-only email adapter and configurable provider adapter |
| `server/privacy.ts` | Shared doctor-read policy and correction policy types |
| `server/patient-search.ts` | ID/full-name lookup helper |
| `prisma/schema.prisma` | PostgreSQL entity and relationship model |
| `prisma/migrations/` | Generated initial PostgreSQL migration |
| `prisma/seed.ts` | Idempotent fictional demo accounts, memberships, patient, records and versions |

## Authentication and authorization

The global `SessionAuthGuard` reads an HttpOnly cookie, hashes the opaque token, and resolves a non-revoked, unexpired database session and user. It ignores `x-demo-user-id` and other client-supplied identity headers. Controller routes then enforce patient ownership, active clinic membership, and professional registration as applicable.

The shared-record sequence is:

1. Load a grant by grant/request ID from PostgreSQL.
2. Verify active membership and professional registration for the grant clinic.
3. Check active/revoked/expiry state and exact `x-purpose`.
4. Build policy input from the grant's exact record IDs.
5. Apply `authorizeRecordRead()` to each record and return current versions only.
6. Persist an audit event. No record read uses Redis or an in-memory cache.

## Clinical transaction patterns

Record creation creates a `MedicalRecord`, first `RecordVersion`, current-version pointer, audit, and outbox event within a transaction. Correction creates a new content-hashed version, marks the former version superseded, changes the current pointer, creates `RecordCorrection`, and writes audit/outbox entries without overwriting prior title/summary. Consent approval similarly creates the grant, exact grant-record joins, request status, audit, and outbox work transactionally.

## Validation and error handling

Controllers use inline body types plus explicit checks; no global class-validator pipe is installed. NestJS exceptions return HTTP errors. The email adapter distinguishes demo-only from provider-confirmed delivery. Provider failure is surfaced in request notification status; other external notification delivery is not implemented.

`tests/api.integration.test.ts` starts the Nest application against a dedicated PostgreSQL database and exercises authenticated HTTP requests, patient ownership, minimal doctor search, consent scope and revocation, inactive/cross-clinic membership, immutable correction versions, and incident authorization. It is opt-in via `TEST_DATABASE_URL`; it must point to a dedicated test database that has been migrated and seeded.

## Runtime and dependencies

The API uses NestJS/Express, Prisma/PostgreSQL, bcryptjs, Node `crypto`, Helmet, Swagger, and prom-client. Redis, KafkaJS, and MinIO dependencies are not instantiated in runtime code. See [API documentation](07-api-documentation.md) and [service architecture](05-service-architecture.md).
