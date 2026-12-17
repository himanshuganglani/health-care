# Implementation Traceability

This table ties core architecture claims to current source and test evidence. A mocked-controller test establishes code-path behavior, not PostgreSQL or production readiness.

| Claim | Source evidence | Test / validation |
|---|---|---|
| Database-backed user/session/record/consent model | [`server/prisma.service.ts`](../../server/prisma.service.ts), [`prisma/schema.prisma`](../../prisma/schema.prisma), [`prisma.config.ts`](../../prisma.config.ts) | Fresh isolated PostgreSQL migration/seed, migration status, and DB-backed HTTP suite passed |
| Opaque hashed session cookie and global guard | [`server/auth.ts`](../../server/auth.ts), login/logout/session routes in [`server/main.ts`](../../server/main.ts) | Mocked forged-header test plus real HTTP cookie/session tests in [`tests/api.integration.test.ts`](../../tests/api.integration.test.ts) |
| Patient timeline requires patient ownership | `GET /patients/:id/records` in [`server/main.ts`](../../server/main.ts) | HTTP/PostgreSQL test denies another patient ID and doctor/clinic timeline access |
| Doctor lookup returns minimal patient identity | `GET /patients/:id` in [`server/main.ts`](../../server/main.ts) | Search helper test plus HTTP assertion that response contains only ID/name |
| Access request binds provider and clinic from database | `POST /access-requests` and `requireMembership` in [`server/main.ts`](../../server/main.ts) | HTTP/PostgreSQL test verifies active and suspended membership behavior |
| Explicit approval creates exact selected grant scope transactionally | `POST /access-requests/:id/approve` in [`server/main.ts`](../../server/main.ts) | DB-backed HTTP test approves one record from a wider requested scope |
| Doctor record read rechecks persisted grant, clinic, purpose, expiry, scope and sensitivity | `authorizedSharedRecords` in [`server/main.ts`](../../server/main.ts); [`server/privacy.ts`](../../server/privacy.ts) | HTTP/PostgreSQL tests cover exact scope, sensitive exclusion, clinic membership and purpose; expiry also has mocked policy coverage |
| Revocation blocks subsequent reads; no cache bypass | `POST /consents/:id/revoke`, `authorizedSharedRecords` in [`server/main.ts`](../../server/main.ts) | DB-backed HTTP test retries immediately after revocation; revoked status remained available after one API-container restart; Redis is not used by runtime |
| Login OTP is separate from consent and never grants it | `POST /auth/passwordless/*` in [`server/main.ts`](../../server/main.ts) | HTTP test verifies a real login challenge/session leaves persisted consent-grant count unchanged |
| Email delivery is not claimed without provider confirmation | [`server/email.ts`](../../server/email.ts), request/login endpoints | No real provider credentials/test; demo status explicitly does not send |
| Clinical correction preserves earlier content and adds a version | `POST /records/:id/correction-request` in [`server/main.ts`](../../server/main.ts), `RecordVersion`/`RecordCorrection` in Prisma schema | DB-backed HTTP test checks immutable prior content, new version, and denial for another provider |
| Incident categories distinguish error types without assigning liability | `POST /incidents`, `PATCH /incidents/:id/resolve` in [`server/main.ts`](../../server/main.ts) | DB-backed HTTP test covers patient report and responsible-provider-only resolution; broader investigation workflow is absent |
| Initial migration and fictional seed exist | [`prisma/migrations/20261217000000_initial/migration.sql`](../../prisma/migrations/20261217000000_initial/migration.sql), [`prisma/seed.ts`](../../prisma/seed.ts) | Clean isolated PostgreSQL migration and seed succeeded; Compose migration path is configured |
| Compose migration/startup and service rewrite are configured | [`docker-compose.yml`](../../docker-compose.yml), [`Dockerfile.api`](../../Dockerfile.api), [`Dockerfile.web`](../../Dockerfile.web), [`next.config.mjs`](../../next.config.mjs) | Images built; local containers healthy; migration/seed/health and HTTP proxy flow passed |
| Current test count and builds | [`tests/`](../../tests/) | `npm test` with `TEST_DATABASE_URL`: 4 suites / 30 passed; typecheck/API build/Next build passed |

## Important remaining gaps

1. Database-container restart/backup-restore, multi-process revocation, and concurrent transaction behavior remain unverified; one API-container restart preserved existing patient and consent data.
2. No automated browser end-to-end test covers portal rendering/accessibility.
3. Approval, revocation, and correction outbox events have no background dispatcher; no SMS adapter exists.
4. No separate clinical correction approver policy is configured.
5. General password-login rate limiting, production TLS/secrets, DB backup/restore, retention, and independent security review remain.
6. Prisma/DB code was typechecked and unit/controller tested with mocks; this does not prove deployment, clinical, or regulatory readiness.

## Validation snapshot

The current validation completed successfully: `npm test` with `TEST_DATABASE_URL` (4 suites / 30 tests), `npm run typecheck`, `npm run build:api`, and `npm run build`. A clean isolated PostgreSQL database accepted the migration and seed; `prisma migrate status`, `prisma validate`, and `docker compose config` passed. The HTTP integration suite exercised login, patient ownership, consent approval, exact record access, revocation, corrections, and incident authorization against PostgreSQL. After one Compose API-container restart, readiness succeeded and patient timeline/consent history remained available through the web proxy. Database-container restart/backup-restore, production email, and automated browser testing remain unverified.
