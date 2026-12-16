# Testing Strategy

## Current test inventory

| Suite | Coverage |
|---|---|
| `tests/consent.test.ts` | Consent policy, sensitive categories, expiry/revocation, OTP-not-consent, and correction helper behavior |
| `tests/backend-security.test.ts` | Session guard rejects demo identity headers; controller tests for no grant, approved exact records, sensitive record selection, clinic mismatch, expiry/revocation, OTP/session separation, correction versioning and author checks |
| `tests/patient-search.test.ts` | ID/full-name lookup, case/whitespace, duplicate names, blank/partial/unknown query |
| PostgreSQL integration | Not available; controller tests mock Prisma |
| Browser end-to-end | No browser automation suite |
| Provider/outbox integration | No real email, SMS, or outbox-dispatcher tests |

## Commands

```bash
npm test -- --runInBand
npm run typecheck
npm run build:api
npm run build
```

In the current workspace, 3 Jest suites / 26 tests passed, TypeScript typecheck passed, API compilation passed, and the Next.js production build passed. Prisma schema validation and client generation passed. Docker Compose built and started locally; migration and seed completed, API readiness returned 200, and a manual HTTP flow through the web proxy verified login, identity-only search, patient-selected grant, scoped read, and immediate revocation. This is not an automated integration or browser test; restart persistence and real provider delivery remain untested.

The Jest controller tests call application methods with mocked Prisma models. A separate local HTTP smoke flow exercised a real PostgreSQL database and cookie proxy, but does not establish broad PostgreSQL constraints/transaction behavior or production deployment readiness.

## Requirement traceability

| Requirement | Test evidence | Important limitation |
|---|---|---|
| Doctor denied before consent | Controller test for absent grant | Mocked Prisma; no live DB |
| OTP does not grant consent | Passwordless verification test asserts no consent grant is created | Does not exercise browser HTTP cookie flow |
| Doctor reads only approved records | Controller test uses exact grant record | Mocked database relation |
| Sensitive record requires explicit selection | Patient approval test persists selected HIV-related ID; shared-read test checks exact grant | No browser test of warning/accessibility |
| Cross-clinic grant denial | Controller test rejects missing membership for grant clinic | Membership rows mocked |
| Expired consent denies access | Controller test asserts denial and expiry update | No real transaction |
| Revoked consent denies subsequent read | Controller test denies revoked grant and verifies no cache read | API currently has no Redis read path |
| Original record preserved | Correction controller test checks prior content and new version creation | Persistence transaction mocked |
| Other provider cannot amend | Controller authorization test | No HTTP role/session matrix |
| Patient search does not return records | Search helper plus API design | No end-to-end request test |

## Next validation work

Before any production-readiness claim, add a disposable PostgreSQL integration suite that applies migrations, seeds data, authenticates sessions through HTTP, creates/approves/revokes consent, checks immediate post-revocation reads, corrects records, and verifies persistence after API restart. Also test concurrent OTP use, OTP send limits, provider failure/confirmation, outbox retry behavior, and browser request/approval/revocation.
