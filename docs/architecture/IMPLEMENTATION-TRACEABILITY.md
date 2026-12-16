# Implementation Traceability

This table ties central claims in this documentation package to repository evidence. A source location proves code presence, not production readiness.

| Claim | Source evidence | Test / validation |
|---|---|---|
| One NestJS controller and in-memory domain store | [`server/main.ts`](../../server/main.ts), `SehatLinkController`, `SehatLinkStore` | `npm run build:api` |
| Patient search by ID or exact full name; duplicate names remain ambiguous | [`server/patient-search.ts`](../../server/patient-search.ts), `GET /patients/:id` in [`server/main.ts`](../../server/main.ts) | [`tests/patient-search.test.ts`](../../tests/patient-search.test.ts); live ID/name HTTP smoke check |
| Patient timeline requires matching patient demo actor | `GET /patients/:id/records` in [`server/main.ts`](../../server/main.ts) | `tests/consent.test.ts` covers policy helper, not controller |
| Doctor shared-read policy evaluates grant, clinic, requester, purpose, expiry, scope and sensitivity | [`server/privacy.ts`](../../server/privacy.ts), `GET /shared-records/:consentId` in [`server/main.ts`](../../server/main.ts) | [`tests/consent.test.ts`](../../tests/consent.test.ts) |
| Consent approval is direct; OTP verification alone is not consent | `POST /access-requests/:id/approve` in [`server/main.ts`](../../server/main.ts) | Policy unit test; prior runtime workflow smoke test; no OTP consent endpoint |
| Revocation is rechecked on next same-process read | `POST /consents/:id/revoke`, `GET /shared-records/:consentId` in [`server/main.ts`](../../server/main.ts) | Policy test and prior runtime revoke smoke check |
| Login OTP is separate and demo-only | `POST /auth/passwordless/*` in [`server/main.ts`](../../server/main.ts); [`app/page.tsx`](../../app/page.tsx) remains password login | No HTTP auth integration test |
| Clinical correction appends an in-memory copy and supersedes old status | `POST /records/:id/correction-request` in [`server/main.ts`](../../server/main.ts) | Policy helper tests only; no controller test |
| Incident categories exist; no resolution route | `POST /incidents` in [`server/main.ts`](../../server/main.ts) | No incident tests |
| Prisma declares 19 models | [`prisma/schema.prisma`](../../prisma/schema.prisma) | No generated-client/runtime integration |
| Migrations are incomplete/inconsistent | [`initial migration`](../../prisma/migrations/20261216000000_initial/migration.sql), [`privacy migration`](../../prisma/migrations/20261216000001_privacy/migration.sql) | No migration test; SQL review |
| No PostgreSQL/Redis/Kafka/MinIO client in API | [`package.json`](../../package.json), [`server/`](../../server/) | Source inventory; no service integration suite |
| Compose/Kubernetes are scaffolds | [`docker-compose.yml`](../../docker-compose.yml), [`kubernetes manifest`](../../kubernetes/sehatlink.yaml), [`next.config.mjs`](../../next.config.mjs) | No deployment validation |
| Prometheus metrics are partially wired | Metrics declarations/bootstrap in [`server/main.ts`](../../server/main.ts); scrape target in [`prometheus.yml`](../../observability/prometheus.yml) | No metrics assertion |
| Current test count | [`tests/consent.test.ts`](../../tests/consent.test.ts), [`tests/patient-search.test.ts`](../../tests/patient-search.test.ts) | `npm test`: 2 suites, 13 tests passed in this inspection |
| Type safety check | [`tsconfig.json`](../../tsconfig.json), [`tsconfig.server.json`](../../tsconfig.server.json) | `npm run typecheck` passed in this inspection |

## API route count

The controller exposes 26 decorated application routes, plus Swagger UI and a custom Prometheus handler. The route inventory is in [07 API documentation](07-api-documentation.md); route behaviors were checked against `server/main.ts`.

## Important discrepancies

1. Runtime data is in memory, while Prisma declares PostgreSQL models.
2. Migration SQL does not create the declared schema and contains malformed `NOT NOT NULL`.
3. Demo identity headers and UI hard-coding are not production authentication.
4. Login OTP API has no verified delivery adapter and is not used by the login page; consent does not use OTP.
5. Login OTP audit text says “delivered” without a configured provider; failed verification outcomes are not audited.
6. Several patient lookup/list, record-write, AI, and audit endpoints do not enforce authentication consistently.
7. Kafka, Redis, MinIO, ABDM, SMS, and real email integrations are absent.
8. Kubernetes has two in-memory API replicas but no shared state, web deployment, DB, or TLS configuration.
9. Clinical correction is not durable or immutable; incident resolution and notifications are absent.

## Validation notes

Documentation paths and local links are checked separately after authoring. `npm test`, `npm run typecheck`, and `npm run build:api` are code checks; no documentation parser or Mermaid renderer is configured in the project.
