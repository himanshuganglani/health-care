# Observability

## Implemented instrumentation

`server/main.ts` initializes `prom-client` default process metrics and defines:

- `sehatlink_consent_workflow_total` counter, incremented for request/grant/reject/revoke.
- `sehatlink_active_consents` gauge, incremented/decremented on grant/revoke.

The bootstrap exposes the registry in Prometheus format at `/metrics`. `observability/prometheus.yml` scrapes `api:4000` every 15 seconds. Compose starts Grafana, but no dashboards or alert rules were found. Metrics counts are process-local and are not an authorization source.

The API emits one JSON startup log. There is no structured per-request log, trace, correlation ID propagation, latency histogram, database pool metric, Kafka lag, provider-delivery metric, or security alerting.

## Audit trail

Audit events are persisted through Prisma with actor, optional patient/request, minimized details, and timestamp. Patient access to audit history is restricted to their linked profile. Routes record session and OTP outcomes, access request/notification, consent decisions/revocation/expiry, record reads and denials, corrections, and incidents. Audit details do not contain OTPs, passwords, session tokens, record titles, or summaries.

## Gaps and recommendations

1. Instrument every HTTP route with bounded-cardinality labels and latency/error metrics.
2. Keep PHI out of logs and metric labels; separate operational logs from protected audit.
3. Add append-only database permissions/retention policy for audit; Prisma rows can currently be changed by the application database role.
4. Add dashboards/alerts for denied reads, OTP abuse/delivery, consent lifecycle, provider failures, error rate and latency.
5. Add trace context across API and future workers/providers.
6. Restrict metrics endpoints to operational network boundaries.

No production dashboards, alert thresholds, tracing exporter, database audit immutability, or audit retention configuration is present. Database-backed audit/migration behavior was not exercised because no PostgreSQL engine was available in the workspace.
