# Observability and Reliability

- Structured JSON startup and application logging.
- Prometheus metrics at `/metrics`.
- Grafana and Prometheus compose configuration.
- Health and readiness endpoints.
- Correlation IDs and trace integration are production follow-up items.

Suggested alerts:
- API 5xx rate above 2%.
- Consent retrieval denial surge.
- Outbox backlog age.
- Kafka consumer lag.
- SMS delivery failures.
- PostgreSQL disk and connection exhaustion.
