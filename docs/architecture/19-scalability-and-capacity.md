# Scalability and Capacity Planning

## Measured capacity

None. The repository has no load-test results, production traffic, latency objectives, or database throughput measurements. PostgreSQL-backed records and consent are persistent in the implementation, but connection-pool sizing and query throughput have not been measured.

## Planning assumptions (illustrative only)

The following are workload dimensions for sizing exercises, not forecasts or tested limits:

| Planning dimension | Initial pilot assumption | Growth scenario to model |
|---|---:|---:|
| Registered patients | 10,000 | 1,000,000 |
| Participating clinics/labs | 100 | 10,000 |
| Records per patient per year | 5 | 20 |
| Peak read/write mix | 90% / 10% | Re-measure with real workflows |
| Peak concurrent sessions | 100 | 10,000 |
| Document storage | 1 report attachment per lab event | Variable; measure file sizes and retention |

Validate these assumptions with pilot partners. They are placeholders for architecture modeling, not evidence from this project.

## Growth and bottlenecks

- The API is a single modular NestJS process; it relies on PostgreSQL for shared state across processes.
- Shared-record reads load the current grant and exact grant-record rows before authorization; query plans and indexes are not benchmarked.
- Patient name search uses PostgreSQL case-insensitive equality; a patient-name index is declared, but its query plan has not been measured.
- Audit history is persisted, but retention/partitioning is not configured.
- OTP challenges and access requests are stored in PostgreSQL.
- The Compose broker/cache/object store do not currently improve throughput because they are unused.

## Target capacity work

1. Establish workload and retention assumptions per tenant and record type.
2. Measure PostgreSQL query plans and connection pool; add indexes only where profiling supports them.
3. Keep API instances stateless and test revocation consistency across real database connections.
4. Add bounded worker concurrency for notifications after implementing an outbox dispatcher.
5. Size object storage from measured file count, average size, retention, and replication policy.
6. Load-test authorization hot paths, search, timeline pagination, and revocation latency.

## Scaling and resilience targets to define

Define p95/p99 latency, availability, peak consent actions, per-tenant quotas, database connection budget, worker concurrency, backup RPO/RTO, and DR region strategy with stakeholders. No autoscaling policy or tested capacity is in the repository.
