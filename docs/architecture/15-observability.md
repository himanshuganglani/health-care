# Observability

## Implemented instrumentation

`server/main.ts` initializes `prom-client` default process metrics, defines:

- `sehatlink_http_requests_total` counter with a route label (no increment call found).
- `sehatlink_consent_workflow_total` counter, incremented for request/grant/reject/revoke.
- `sehatlink_active_consents` gauge, adjusted on grant/revoke.

The bootstrap exposes the registry in Prometheus format at `/metrics`. `observability/prometheus.yml` scrapes `api:4000` every 15 seconds. Compose starts Grafana, but no dashboards or alert rules were found.

The API emits one JSON startup log. There is no structured per-request log, trace, correlation ID propagation, latency histogram, database pool metric, Kafka lag, provider-delivery metric, or security alerting.

## Audit trail

Audit entries are in-memory objects with action, actor, patient ID, details, and timestamp. Several routes add events, including consent request/decision/revocation, denied record read, registration, correction, and incident. Audit is lost on restart; details are not consistently minimized and `GET /audit` is unprotected. The Prisma `AuditLog` model is not used.

## Gaps and recommendations

1. Instrument every HTTP route with bounded-cardinality labels and latency/error metrics.
2. Keep PHI out of logs and metric labels; separate operational logs from protected audit.
3. Persist audit immutably with actor, patient, purpose, correlation, outcome, and timestamp.
4. Add dashboards/alerts for denied reads, OTP abuse/delivery, consent lifecycle, error rate and latency.
5. Add trace context across API and future workers/providers.
6. Restrict metrics and audit endpoints to operational roles/network boundaries.

No production dashboards, alert thresholds, tracing exporter, or audit retention configuration is present.
