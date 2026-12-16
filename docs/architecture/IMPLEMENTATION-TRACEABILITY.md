# Implementation Traceability

This table ties core architecture claims to current source and test evidence. A mocked-controller test establishes code-path behavior, not PostgreSQL or production readiness.

| Claim | Source evidence | Test / validation |
|---|---|---|
| Database-backed user/session/record/consent model | [`server/prisma.service.ts`](../../server/prisma.service.ts), [`prisma/schema.prisma`](../../prisma/schema.prisma), [`prisma.config.ts`](../../prisma.config.ts) | Prisma validate/generate and local migration/seed passed; no automated DB suite |
| Opaque hashed session cookie and global guard | [`server/auth.ts`](../../server/auth.ts), login/logout/session routes in [`server/main.ts`](../../server/main.ts) | `tests/backend-security.test.ts`: forged demo identity header rejected |
| Patient timeline requires patient ownership | `GET /patients/:id/records` in [`server/main.ts`](../../server/main.ts) | Controller/policy tests; mocked Prisma |
| Doctor lookup returns minimal patient identity | `GET /patients/:id` in [`server/main.ts`](../../server/main.ts) | [`tests/patient-search.test.ts`](../../tests/patient-search.test.ts); no HTTP integration |
| Access request binds provider and clinic from database | `POST /access-requests` and `requireMembership` in [`server/main.ts`](../../server/main.ts) | Build/typecheck; no database integration |
| Explicit approval creates exact selected grant scope transactionally | `POST /access-requests/:id/approve` in [`server/main.ts`](../../server/main.ts) | `tests/backend-security.test.ts` plus local PostgreSQL HTTP flow |
| Doctor record read rechecks persisted grant, clinic, purpose, expiry, scope and sensitivity | `authorizedSharedRecords` in [`server/main.ts`](../../server/main.ts); [`server/privacy.ts`](../../server/privacy.ts) | Controller/policy tests with mocked persistence plus local exact-scope read/revoke HTTP flow |
| Revocation blocks subsequent reads; no cache bypass | `POST /consents/:id/revoke`, `authorizedSharedRecords` in [`server/main.ts`](../../server/main.ts) | Mocked revoked-grant test; Redis is not used by runtime |
| Login OTP is separate from consent and never grants it | `POST /auth/passwordless/*` in [`server/main.ts`](../../server/main.ts) | Controller test asserts OTP verification creates session, not a consent grant |
| Email delivery is not claimed without provider confirmation | [`server/email.ts`](../../server/email.ts), request/login endpoints | No real provider credentials/test; demo status explicitly does not send |
| Clinical correction preserves earlier content and adds a version | `POST /records/:id/correction-request` in [`server/main.ts`](../../server/main.ts), `RecordVersion`/`RecordCorrection` in Prisma schema | Mocked-controller test verifies new version and prior content unchanged |
| Incident categories distinguish error types without assigning liability | `POST /incidents`, `PATCH /incidents/:id/resolve` in [`server/main.ts`](../../server/main.ts) | No dedicated incident lifecycle test |
| Initial migration and fictional seed exist | [`prisma/migrations/20261217000000_initial/migration.sql`](../../prisma/migrations/20261217000000_initial/migration.sql), [`prisma/seed.ts`](../../prisma/seed.ts) | Generated from valid schema; local Compose migration and seed succeeded |
| Compose migration/startup and service rewrite are configured | [`docker-compose.yml`](../../docker-compose.yml), [`Dockerfile.api`](../../Dockerfile.api), [`Dockerfile.web`](../../Dockerfile.web), [`next.config.mjs`](../../next.config.mjs) | Images built; local containers healthy; migration/seed/health and HTTP proxy flow passed |
| Current test count and builds | [`tests/`](../../tests/) | `npm test`: 3 suites / 26 passed; typecheck/API build/Next build passed |

## Important remaining gaps

1. No automated PostgreSQL integration or restart-persistence test exists; one manual local HTTP flow passed.
2. No automated browser end-to-end test covers portal rendering/accessibility.
3. Approval, revocation, and correction outbox events have no background dispatcher; no SMS adapter exists.
4. No separate clinical correction approver policy is configured.
5. General password-login rate limiting, production TLS/secrets, DB backup/restore, retention, and independent security review remain.
6. Prisma/DB code was typechecked and unit/controller tested with mocks; this does not prove deployment, clinical, or regulatory readiness.

## Validation snapshot

The current local commands completed successfully: Jest (3 suites / 26 tests), `npm run typecheck`, `npm run build:api`, `npm run build`, Prisma format/validate/generate, and `docker compose config`. Compose images built, PostgreSQL migration/seed ran, and a manual login/request/approval/read/revoke flow passed against the local database via the Next.js proxy. Restart persistence, production email, and automated browser testing remain unverified.
