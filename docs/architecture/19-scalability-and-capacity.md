# Scalability and Capacity Planning

## Measured capacity

None. The repository has no load-test results, production traffic, latency objectives, or database throughput measurements. In-memory arrays, per-request record filtering, and single-process state are prototype limits, not capacity claims.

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

- Current API state grows in JavaScript arrays and is neither durable nor shared across replicas.
- `shared()` scans all records for a patient and checks each policy in-process.
- Search is in-memory exact match; no database index is used.
- Audit history is unbounded in process memory.
- OTP challenges and request status vanish at restart.
- The Compose broker/cache/object store do not currently improve throughput because they are unused.

## Target capacity work

1. Establish workload and retention assumptions per tenant and record type.
2. Move records/consent/audit to a measured PostgreSQL design; index patient, clinic, status, date, and grant lookups.
3. Keep API instances stateless and make revocation checks consistent across replicas.
4. Add bounded worker concurrency for notifications only after an outbox exists.
5. Size object storage from measured file count, average size, retention, and replication policy.
6. Load-test authorization hot paths, search, timeline pagination, and revocation latency.

## Scaling and resilience targets to define

Define p95/p99 latency, availability, peak consent actions, per-tenant quotas, database connection budget, worker concurrency, backup RPO/RTO, and DR region strategy with stakeholders. No autoscaling policy or tested capacity is in the repository.
