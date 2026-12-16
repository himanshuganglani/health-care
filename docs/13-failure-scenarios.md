# Failure Scenarios

| Failure | Response |
|---|---|
| API unavailable | Frontend shows unavailable state; retry with backoff |
| PostgreSQL unavailable | Writes fail safely; no in-memory consent becomes source of truth |
| Redis unavailable | Rate limiting and cache fall back to deny or reduced rate-limit mode |
| Kafka unavailable | Outbox remains PENDING for retry |
| SMS failure | Delivery status remains failed; OTP challenge not verified |
| Revoked consent | Authoritative status checked before every record response |
| API restarted | In-memory demo state resets; production data remains in PostgreSQL |
| Document storage unavailable | Upload/retrieval fails; no public bucket fallback |
