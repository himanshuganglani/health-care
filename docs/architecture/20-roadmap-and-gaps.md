# Product Roadmap and Implementation Gaps

Status definitions are in [00 index](00-index.md). “Test” refers to focused tests in this repository; helper coverage is not equivalent to API integration coverage.

| Priority | Feature | Status | Source / tests | Gap and next step |
|---|---|---|---|---|
| P0 | Real authentication/session enforcement | PARTIALLY_IMPLEMENTED | `server/main.ts`; no route integration tests | Replace hard-coded headers and plaintext demo credentials; protect every route |
| P0 | Patient/tenant access boundaries | PARTIALLY_IMPLEMENTED | `server/privacy.ts`, `tests/consent.test.ts` | Apply identity and clinic authorization consistently to list/search/write/audit/AI |
| P0 | Durable consent and revocation | PARTIALLY_IMPLEMENTED | `server/main.ts`; policy tests | Repair migrations; transact grant/decision; prove cross-instance revoke |
| P0 | Database migration correctness | NOT_IMPLEMENTED | `prisma/migrations/` | Reconcile Prisma schema and SQL; add clean-install and upgrade tests |
| P0 | Clinical correction integrity | PARTIALLY_IMPLEMENTED | correction route/helper; helper tests | Use durable append-only versions, separate approval policy, notify affected users |
| P0 | Audit integrity and access | PARTIALLY_IMPLEMENTED | audit array; no persistence test | Protect endpoint, persist safely, minimize details, test completeness |
| P1 | Doctor configurable access request | PARTIALLY_IMPLEMENTED | `app/doctor/page.tsx` | UI hardcodes purpose/categories/duration; add form for intended scope and dates |
| P1 | Patient consent review | IMPLEMENTED_AND_TESTED (demo) | `app/patient/page.tsx`; policy tests | Improve accessible dialog, loading/error states, and route-level tests |
| P1 | Patient name search | IMPLEMENTED_AND_TESTED (helper) | `server/patient-search.ts`, `tests/patient-search.test.ts` | Add auth, data minimization, better duplicate-resolution workflow |
| P1 | Prescription lifecycle | PARTIALLY_IMPLEMENTED | prescription route/UI | Structured medication/prescription, signature, cancellation, pharmacy workflow |
| P1 | Lab order/report lifecycle | PARTIALLY_IMPLEMENTED | lab page and route | Orders, verified lab identity, attachment upload, result correction/publication |
| P1 | Incident investigation/resolution | PARTIALLY_IMPLEMENTED | incidents route | Status transitions, assignments, notifications, link validation; no automatic liability |
| P1 | Email OTP login | PARTIALLY_IMPLEMENTED | OTP API only | Production email adapter, delivery status, UI integration, rate limiting, secure session |
| P1 | Patient notifications | NOT_IMPLEMENTED | in-app demo response only | Verified email/mobile adapter, retry, receipts, preference management |
| P2 | ABDM/ABHA integration | NOT_IMPLEMENTED | `GET /abdm/status` | Official onboarding, sandbox flow, conformance, FHIR/resource mapping |
| P2 | FHIR interoperability | NOT_IMPLEMENTED | No FHIR model/test | Select profiles and terminology, build mappings and validation |
| P2 | Kafka event processing | NOT_IMPLEMENTED | dependency/Compose/schema only | Outbox, topic contract, consumers, idempotency, retries and tests |
| P2 | Redis cache | NOT_IMPLEMENTED | dependency/Compose only | Define cache need; never use cache as consent authority |
| P2 | Private object storage | NOT_IMPLEMENTED | MinIO scaffold, no upload route | Define attachment security, retention, scan and access policy |
| P3 | Guardian/caregiver, break-glass, offline sync | NOT_IMPLEMENTED | No route/test | Define authorization and reconciliation before implementation |
| P3 | Analytics and capacity controls | PARTIALLY_IMPLEMENTED | Prometheus metrics/config | Add meaningful route metrics, dashboards, limits and load tests |

## Recommended sequencing

1. P0 identity, route authorization, migration/data correctness, and clinical audit.
2. P1 end-to-end patient/provider workflow with delivery and accessible UX.
3. P2 external interoperability after data model and partner contracts stabilize.
4. P3 advanced and exceptional workflows with explicit policy and clinical governance.

Do not prioritize adding broker or microservice complexity before persistence and authorization boundaries are real.
