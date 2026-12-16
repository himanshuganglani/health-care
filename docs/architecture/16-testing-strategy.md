# Testing Strategy

## Current test inventory

| Suite | Coverage |
|---|---|
| `tests/consent.test.ts` | Unit tests for policy helper: no consent, OTP != consent, exact scope, HIV-sensitive rule, clinic, expiry, revocation, cache bypass; correction-helper authorization/original preservation |
| `tests/patient-search.test.ts` | ID/full-name lookup, case/whitespace, duplicate names, blank/partial/unknown query |
| API integration | No HTTP/controller integration suite found |
| Database/migration | No DB migration tests found |
| Browser E2E | No browser automation suite found |
| Kafka/provider | No producer, consumer, email/SMS or ABDM integration tests found |
| Load/security | No load, penetration, or fuzz tests found |

## Commands

```bash
npm test
npm run typecheck
npm run build:api
npm run build
```

Current observed verification for the repository code during this documentation task: `npm test` passed 2 suites / 13 tests; `npm run typecheck` passed; `npm run build:api` passed. The frontend production build was not rerun during the documentation task. Prior test output warns that `ts-jest` configuration under Jest `globals` is deprecated.

## Requirement traceability

| Requirement | Existing evidence | Remaining test |
|---|---|---|
| Doctor denied before consent | `authorizeRecordRead` unit test | API route test with no grant |
| OTP does not grant consent | Policy helper test uses `OTP_VERIFIED` | Send/verify API integration + confirm no grant |
| Approved-record scope | Policy helper exact-record test | Approve via API then assert response records |
| Sensitive HIV record hidden | Policy helper test | Full API/UI category disclosure test |
| Cross-clinic denial | Policy helper test | Authenticated route integration with real membership |
| Expired/revoked denial | Policy helper tests; prior runtime revoke check | Route test at exact expiry boundary and multi-instance semantics |
| Cache cannot bypass revoke | Policy helper test | Test actual cache path; currently no cache-read path |
| Correction preserves original | Helper test | Controller persistence and original-version integration test |
| Another author cannot correct | Helper test | HTTP controller test for doctor/lab actor |
| Name lookup | Helper unit tests | Controller HTTP test for 404/409 and encoding |

## Recommended additions

Prioritize controller-level integration tests with isolated stores, then migrations against a disposable PostgreSQL instance, browser journey tests for request/approval/revoke, and role/tenant matrix tests. Add event, provider, rate-limit, concurrency, and load tests only after those systems exist. Do not treat helper unit tests as proof that all API routes enforce the same policy.
