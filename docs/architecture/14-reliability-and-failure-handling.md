# Reliability and Failure Handling

## Current behavior

The API uses PostgreSQL as the authoritative store. Protected reads do not fall back to in-memory or cached consent. `GET /health/ready` executes `SELECT 1`; database initialization/read failures prevent a ready response. Compose waits for PostgreSQL health, deploys migrations, seeds demo data, then starts the API.

| Failure | Current behavior | Remaining work |
|---|---|---|
| PostgreSQL unavailable | Prisma calls fail; no alternate in-memory authority | Verify with live outage/failure-injection tests; alert on DB errors |
| Redis unavailable | API authorization does not use Redis | Remove/disable unused cache service from minimal deployment if not needed |
| Kafka unavailable | API does not publish to Kafka | Add publisher/consumer only after event contract and operational ownership |
| Email provider unavailable | Request remains pending in-app; failure is surfaced and outbox marked failed | Delivery retry/administrative re-send flow |
| Demo email adapter | Returns demo-only status; does not send email | Keep clear labeling; never count as delivered |
| Approval/revoke/correction notification | Outbox work is persisted | No background dispatcher, retries, or external receipt |
| ABDM unavailable | No external adapter; status reports disconnected | Adapter timeout/retry/reconciliation after implementation |
| File storage unavailable | No upload route or object-store client | Define quarantine, durable upload state, scanning and retrieval authorization |
| Duplicate OTP request | Database HMAC identifier/action limit and challenge attempt ceiling | Concurrent/race behavior requires PostgreSQL integration test |
| Consent expires during access | Shared read rejects; expiry is persisted/audited when observed | Test boundary timestamps and concurrent expiration/revocation |
| Patient revokes during provider session | Each later read re-queries current grant; previously disclosed copies cannot be recalled | Verify across real API processes and document downstream copy policy |

## Health and observability

`GET /health` is liveness; `GET /health/ready` checks PostgreSQL. `/metrics` exposes Prometheus process and consent metrics. No route latency/error histogram, tracing, production alert rules, SLO, or notification-worker health exists.

## Validation boundary

Compose syntax and Prisma schema validation pass. Docker engine access was unavailable in the workspace; image startup, live migration, PostgreSQL failover, seed behavior, and persistence across restart were not exercised.

Production needs transactional DB timeouts, idempotency, backup/restore drills, migration rollout/rollback policy, provider delivery states/retries, outbox monitoring, failure injection, TLS, and documented RTO/RPO. Fail closed if authoritative consent state cannot be read.
