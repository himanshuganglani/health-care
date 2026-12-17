# Testing Strategy

## Current test inventory

| Suite | Coverage |
|---|---|
| `tests/consent.test.ts` | Consent policy, sensitive categories, expiry/revocation, OTP-not-consent, and correction helper behavior |
| `tests/backend-security.test.ts` | Session guard rejects demo identity headers; controller tests for no grant, approved exact records, sensitive record selection, clinic mismatch, expiry/revocation, OTP/session separation, correction versioning and author checks |
| `tests/patient-search.test.ts` | ID/full-name lookup, case/whitespace, duplicate names, blank/partial/unknown query |
| `tests/api.integration.test.ts` | Opt-in real HTTP/PostgreSQL tests for auth, patient ownership, minimal search, no-consent denial, exact consent scope, sensitive-record exclusion, cross-clinic and inactive membership, immediate revocation, correction immutability/authorization, and incident authorization |
| Browser end-to-end | No browser automation suite |
| Provider/outbox integration | No real email, SMS, or outbox-dispatcher tests |

## Commands

```bash
npm test -- --runInBand
npm run typecheck
npm run build:api
npm run build
```

In the current workspace, `npm test` passed 4 suites / 30 tests with `TEST_DATABASE_URL` set to the isolated PostgreSQL database. `npm run typecheck`, `npm run build:api`, and `npm run build` passed. A fresh PostgreSQL migration and seed succeeded; `prisma migrate status`, `prisma validate`, and `docker compose config` passed.

The controller tests call application methods with mocked Prisma models; the new HTTP suite uses real PostgreSQL persistence and real session cookies. It is opt-in and must target a dedicated test database that has been migrated and seeded. A separate check confirmed patient/consent data remained accessible after one API-container restart. These checks do not establish database-container restart, concurrent/multi-process revocation, production deployment readiness, or real provider delivery.

## Requirement traceability

| Requirement | Test evidence | Important limitation |
|---|---|---|
| Doctor denied before consent | HTTP test reads a pending request and receives denial | Real Nest HTTP and PostgreSQL |
| OTP does not grant consent | Passwordless login HTTP test verifies grant count is unchanged | Real challenge/session persistence; no consent OTP endpoint exists |
| Doctor reads only approved records | HTTP test approves one of multiple requested categories and reads only that exact record | Real PostgreSQL grant and record joins |
| Sensitive record remains hidden unless selected | HTTP response excludes the HIV-related seed record when it was not patient-selected | Real PostgreSQL and HTTP |
| Cross-clinic grant denial | HTTP test uses a doctor with membership only in another clinic | Real membership rows |
| Inactive membership denial | HTTP test suspends the grant-clinic membership and verifies read/request denial | Real membership update |
| Expired consent denies access | Controller/policy tests assert denial and expiry update | Mocked Prisma; no live expiry integration case |
| Revoked consent denies subsequent read | HTTP test retries immediately after revocation; existing revoked history also remains after an API restart | Real PostgreSQL; no Redis path exists |
| Original record preserved | HTTP test checks both stored versions and prior content after correction | Real PostgreSQL transaction path |
| Other provider cannot amend | HTTP test rejects a different provider's correction | Real session, membership, and record author |
| Incident authorization | HTTP test allows patient report and restricts resolution to responsible provider | Real PostgreSQL |
| Patient search does not return records | HTTP test asserts doctor response is only ID/name | Real HTTP response shape |

## Next validation work

Before any production-readiness claim, add database-container restart/backup-restore and concurrent/multi-process revocation tests. Also test concurrent OTP use, provider failure/confirmation, outbox retry behavior, and browser request/approval/revocation. Use only a dedicated test database for the current integration suite; never run its migration/seed against the demo database.
