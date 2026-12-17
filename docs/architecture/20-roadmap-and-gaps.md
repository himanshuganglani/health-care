# Product Roadmap and Implementation Gaps

Status distinguishes code and test evidence from production readiness. Mocked controller tests do not establish PostgreSQL or deployment behavior.

| Priority | Feature | Status | Current evidence | Remaining gap |
|---|---|---|---|---|
| P0 | Authenticated API sessions | IMPLEMENTED_AND_TESTED | Hashed opaque cookie sessions and global guard; mocked guard test plus HTTP session/ownership integration cases | General password-login rate limit, production deployment review |
| P0 | Patient and clinic authorization | IMPLEMENTED_AND_TESTED | Patient-owned timeline, minimal doctor lookup, active clinic/professional membership; real HTTP/PostgreSQL role and IDOR checks | Full route matrix, identity proofing |
| P0 | Durable consent and revocation | IMPLEMENTED_AND_TESTED | Transactional patient-selected exact records, grant checked on each PostgreSQL read; HTTP tests cover scope, inactive/cross-clinic membership, and immediate revocation | Concurrent/multi-process revocation test |
| P0 | Database migration/seed | IMPLEMENTED_AND_TESTED | Fresh isolated PostgreSQL migration and seed; migration status up to date; DB-backed HTTP tests; data survived one API-container restart | Database backup/restore, database-container restart |
| P0 | Clinical correction integrity | IMPLEMENTED_AND_TESTED | Real HTTP/PostgreSQL correction creates a new version, preserves original content, and denies another provider | Independent approval policy and notification worker |
| P0 | Audit and privacy | PARTIALLY_IMPLEMENTED | Persisted minimized audit entries, patient-only audit routes | Append-only DB permissions, retention, full endpoint completeness review |
| P1 | Doctor access request form | IMPLEMENTED | Purpose, categories, date range, duration, clinic membership | Specific record-request identifiers are not selected by doctor; patient chooses exact records |
| P1 | Patient consent review | IMPLEMENTED_AND_TESTED | Request identity/scope/duration, patient-selected records, approval/rejection/revocation; PostgreSQL-backed HTTP coverage | Browser accessibility/E2E testing |
| P1 | Patient timeline and correction history | IMPLEMENTED | Patient-owned timeline and correction history; timeline route exercised against PostgreSQL | Browser UX/accessibility and correction-history UI verification |
| P1 | Email OTP login | PARTIALLY_IMPLEMENTED | Separate DB challenge, HMAC, expiry, attempt/send limits, demo and configurable HTTP adapter | Real provider credentials/delivery test; no SMS provider |
| P1 | Consent request notifications | PARTIALLY_IMPLEMENTED | Verified-email direct send attempt with explicit provider status; in-app request visible | Demo does not send; approval/revoke/correction outbox dispatcher and retries absent |
| P1 | Incident lifecycle | PARTIALLY_IMPLEMENTED | Distinct incident types, reporting, responsible-provider resolution, audit | Investigation assignment, patient status view, notifications and independent review |
| P1 | Prescription lifecycle | PARTIALLY_IMPLEMENTED | Versioned prescription record | Structured medicine data, signature, dispensing and cancellation workflow |
| P1 | Lab lifecycle | PARTIALLY_IMPLEMENTED | Lab role/membership and versioned report summary | Verified lab credentials, attachments, order/result lifecycle, external validation |
| P2 | ABDM/FHIR connectivity | NOT_IMPLEMENTED | Public status endpoint only | Partner onboarding, profiles, consent exchange and conformance testing |
| P2 | Kafka event processing | NOT_IMPLEMENTED | Compose broker and outbox schema/write only | Producer, worker, topic contracts, idempotency, retry/DLQ |
| P2 | Private object storage | NOT_IMPLEMENTED | MinIO service scaffold | Secure attachment model, scanning, encryption, retention and authorization |
| P3 | Guardian, emergency access, offline sync | NOT_IMPLEMENTED | No routes | Define legal/policy rules, audit and reconciliation before implementation |

## Recommended sequencing

1. Add database-container restart/backup-restore and concurrent/multi-process revocation coverage.
2. Verify browser login, cookie handling, consent request/approval/revoke, correction, and role boundaries end-to-end.
3. Implement an outbox dispatcher with verified delivery/retry state before claiming approval/revocation/correction notification.
4. Define clinical approval and incident governance with qualified owners.
5. Add external interoperability, document workflows, or service decomposition only after requirements and operational ownership are established.

Use only fictional records until these gaps are closed and independently reviewed.
