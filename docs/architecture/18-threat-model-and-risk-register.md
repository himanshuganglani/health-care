# Threat Model and Risk Register

This is a repository-grounded, high-level risk register, not a penetration test. Likelihood reflects exposure in the current demo shape, not measured incident probability.

| Threat | Likelihood / impact | Existing mitigation | Detection | Residual risk / next step |
|---|---|---|---|---|
| Unauthorised medical-record read | High / Critical | Shared-record helper; patient-owned timeline guard | Some denied reads audited in memory | Other routes expose data; add route-wide auth and integration tests |
| Patient identity mismatch | High / High | Exact ID/full-name lookup; duplicate names return 409 | No durable identity event | No proofing, duplicate resolution, or verified matching |
| Insider or excessive staff access | High / High | Consent scope for shared reads | Basic audit entries | Demo headers, unprotected audit/list routes; deploy RBAC and immutable audit |
| OTP abuse or account discovery | High / High | Five attempts per challenge, expiry, HMAC | OTP audit action | No rate limiting/provider; send endpoint reveals unknown email as 404; add limits and privacy-preserving responses |
| Stolen/forged session | Critical / Critical | None beyond demo identity mapping | None | Token not validated; replace with signed/session-based auth and CSRF controls |
| Cross-tenant/clinic access | High / Critical | Shared policy compares clinic IDs | Denial audit | Membership is hard-coded true in caller; validate real active membership |
| Consent bypass or purpose misuse | High / Critical | Scope/expiry/requester checks in policy | Some denials logged | Purpose header defaults to request purpose; correct all data reads, bind purpose to encounter |
| Stale cache after revoke | Medium / Critical | Shared read rechecks current in-memory consent; Map not read | Runtime test covers subsequent denial | Multi-instance state absent; persistent authority needed |
| Sensitive category disclosure | High / Critical | Exact record ID required for sensitive read | Unit policy test | Patient search/list and AI/audit endpoints are not consistently protected |
| Malicious file upload | Not currently exposed / High if added | No upload route | None | Define quarantine, file type/size policy, malware scanning before enabling uploads |
| Clinical record tampering | High / Critical | Correction route retains original content | In-memory correction audit | Other write routes unauthenticated; original status mutable; durable append-only versions required |
| Kafka event leakage | Not currently exposed / High if added | No Kafka client | None | Define PHI-minimized contracts and broker ACLs before use |
| Provider compromise / false delivery claim | Medium / High | No real provider configured | Demo response identifies in-app mode | No adapter or delivery receipt; avoid claiming real delivery |
| Data loss / disclosure | High / Critical | None for durability; Helmet for headers | Process metrics | In-memory data, no backup/encryption/access policy; no real patient data |
| API abuse / denial of service | Medium / High | Helmet and CORS | Default process metrics | No general rate/body limits; add gateway controls and endpoint budgets |

## Trust boundaries

1. Browser inputs and demo headers are untrusted.
2. Next.js rewrite is transport plumbing, not authentication.
3. API memory is volatile and single-process.
4. Compose dependencies are not currently connected.
5. External email, SMS, ABDM, AI, and file providers are absent.

## Priority

Before any real clinical data: replace demo authentication; protect all patient/audit/AI/search/write routes; repair and apply durable migrations; add tenant membership verification; add integration tests; establish key management, audit retention, backup/recovery, and incident response. Review with qualified privacy, security, clinical, and legal owners.
