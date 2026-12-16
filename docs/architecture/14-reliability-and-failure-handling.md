# Reliability and Failure Handling

## Observed behavior

There are no runtime clients for PostgreSQL, Redis, Kafka, MinIO, email, SMS, ABDM, or an AI provider. Therefore the API cannot currently exercise those dependency-failure paths. The API stores data in memory and loses it on process restart.

| Failure | Current behavior / evidence | Production behavior required |
|---|---|---|
| PostgreSQL unavailable | No runtime DB connection; `/health/ready` still reports configured | Fail readiness when authoritative DB is unavailable; transactional writes |
| Redis unavailable | No Redis client; consent does not depend on cache | Keep Redis optional and non-authoritative; deny if authoritative consent is unavailable |
| Kafka unavailable | No publisher/consumer | Outbox retries, bounded backoff, alerting and replay |
| Email/SMS unavailable | No delivery adapter; access request returns in-app demo marker | Persist delivery state, retry safely, tell patient status without claiming delivery |
| ABDM unavailable | No integration; status reports disconnected | Adapter timeout/circuit breaker and reconciliation after recovery |
| AI provider unavailable | No provider request; endpoint returns fixture-like text | Explicit unavailable status and provenance; do not fabricate generated clinical output |
| File storage unavailable | No upload/storage path | Quarantine, checksum, retry, durable status and access-controlled retrieval |
| Duplicate event / worker crash | No events or workers | Inbox/idempotency and transactional outbox |
| Notification delayed | No notification queue | Persist delivery attempts and expiry-aware retry |
| Consent expires during request | Policy checks current time per record; status update may be skipped if denied early | Transactional snapshot/authorization semantics and scheduled state transitions |
| Patient revokes during session | Subsequent same-process shared read rechecks grant; downloaded prior data cannot be recalled | Check authority per request and document prior disclosure limits |

## Health checks and observability

`GET /health/ready` returns a static dependency object (`postgres: configured`, Redis/Kafka/MinIO optional); it does not probe these services. `GET /health` is a liveness response. Do not treat readiness as proof of DB or provider health.

## Recommended reliability controls

Make the authoritative consent and record state durable first. Add transactions and timeouts, idempotency keys, provider delivery states, outbox publishing, bounded retries with jitter, DLQ/manual replay, alerting, backup/restore verification, and failure-injection tests. Do not cache an authorization decision as the source of truth.

No availability/SLO, RTO, RPO, retry policy, circuit breaker, or disaster recovery objective is currently implemented or measured.
