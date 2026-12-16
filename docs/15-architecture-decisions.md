# Architecture Decision Records

## ADR-001: Modular monolith for local prototype
**Decision:** Use a NestJS core with explicitly documented logical boundaries.
**Alternative:** Independent deployables.
**Benefit:** Faster local workflow, shared schema and fewer operational dependencies.
**Trade-off:** Not independently scalable. Decompose when ownership and scale justify it.

## ADR-002: Kafka for domain events
**Decision:** Define Kafka/outbox contracts while keeping current demo state local.
**Benefit:** Recovery, ordering, fan-out and audit integration.
**Trade-off:** Operational complexity.

## ADR-003: PostgreSQL service ownership
**Decision:** Prisma schema and migrations establish future service-owned data ownership.
**Trade-off:** Cross-service schemas are not yet physically separated.

## ADR-004: Redis as a cache
**Decision:** Redis may accelerate rate limits and caches, never consent authority.

## ADR-005: Transactional outbox
**Decision:** Domain changes and event records belong in one transaction.

## ADR-006: Consent as authoritative policy
**Decision:** Every shared-record API call rechecks consent state.

## ADR-007: ABDM adapter
**Decision:** Demo and unconnected sandbox adapter boundaries; no simulated live status.

## ADR-008: MinIO private object storage
**Decision:** S3-compatible private storage with backend-authorized retrieval.

## ADR-009: Kubernetes deployment
**Decision:** Kubernetes manifests demonstrate deployment and scaling boundaries without requiring Docker Compose to start.
