# Threat Model and Risk Register

This is a repository-grounded, high-level risk register, not a penetration test. A clean isolated PostgreSQL migration/seed and a PostgreSQL-backed HTTP authorization suite passed. One API-container restart preserved patient and consent data; production deployment security and concurrent revocation behavior are not established.

| Threat | Existing mitigation | Residual risk / next step |
|---|---|---|
| Unauthorized record read | Global session guard; patient-owned timeline; consent+membership rechecked from PostgreSQL for each doctor read; unauthorized attempts audited | Run full HTTP/database authorization matrix and independent security review |
| Forged client identity | User identity comes from an opaque session cookie and database session; demo headers are ignored | Add production cookie/origin/CSRF deployment tests and session lifecycle monitoring |
| Cross-clinic access | Current active membership and professional registration must match the grant's clinic | Test against real database constraints and concurrent membership revocation |
| Consent bypass or purpose misuse | Patient approval creates exact selected record scope; shared read requires matching purpose, requester, clinic, status and expiry | Define purpose-to-encounter policy and test all routes that may read records |
| Stale cache after revoke | No Redis or in-process cache is used for shared reads; each read consults PostgreSQL | Verify with real database connections and multiple API processes |
| Sensitive category disclosure | Search returns only ID/name; patient selects exact records; sensitive categories cannot be granted by category shortcut | Test all future search/export/AI endpoints before introducing them |
| OTP abuse/account enumeration | HMAC challenge, expiry, attempt ceiling, one-time use, database send limit | Password login has no dedicated throttle; unknown email response and provider error timing need review |
| Session theft | Random opaque token, HttpOnly/SameSite cookie, SHA-256 hash stored in database, expiry/revocation | TLS, cookie domain/origin configuration, CSRF/abuse review, secure session storage in browser absent only because cookie |
| Clinical record tampering | Corrections create a new content version and preserve old content; author/membership authorization; audit | No independent approval policy, database immutability trigger, or real transaction test |
| Incorrect incident liability | Incident categories remain separate; `liabilityAssigned` defaults false | No investigation queue, independent reviewer, recall workflow, or notification worker |
| Notification failure or false delivery | Demo mode reports no delivery; production email requires provider confirmation; request notification status is surfaced; outbox persists other work | No outbox dispatcher/retry for approval/revoke/correction; no SMS adapter |
| Malicious file upload | No upload route exists | Define quarantine, file type/size policy, malware scanning, encryption, and access controls before adding upload |
| Data loss/disclosure | PostgreSQL is the runtime persistence authority; audit details avoid OTP/password/token/record content | Fresh migration/seed, DB-backed HTTP tests, and one API restart check passed; no database backup/restore drills, retention policy, or production encryption review |
| API abuse / denial of service | OTP send and attempt limits; Helmet | No general HTTP rate limit, body-size budget, or load test |
| Third-party event leakage | No Kafka client or broker event publishing | Keep event payloads minimized; define ACLs and schema policy before enabling Kafka |

## Trust boundaries

1. Browser inputs and unauthenticated login/OTP requests are untrusted.
2. The Next.js rewrite is transport plumbing; authentication is enforced by the API session guard.
3. PostgreSQL is authoritative for sessions, memberships, consent, records, and audit.
4. Redis/Kafka/MinIO Compose services are not used by application authorization.
5. Email provider credentials and delivery responses are external trust boundaries.
6. Outbox rows are persisted work, not evidence that downstream notifications were delivered.

Use only fictional demo data. Before real clinical data, complete live database and browser tests, production secret/TLS/backup controls, an independent security assessment, incident response, and review by qualified privacy, security, clinical, and legal owners.
