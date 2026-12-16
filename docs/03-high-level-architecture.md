# High-Level Architecture

```mermaid
flowchart LR
  P[Patient portal] --> GW[Next.js / API route]
  D[Doctor portal] --> GW
  C[Clinic portal] --> GW
  L[Lab portal] --> GW
  GW --> API[NestJS API Gateway + Core]
  API --> PG[(PostgreSQL)]
  API --> R[(Redis)]
  API --> K[Kafka]
  API --> M[(MinIO)]
  API --> N[SMS / ABDM / AI adapters]
```

**Implemented:** role portals, REST API, in-memory demo state, Swagger, metrics.
**Partial:** PostgreSQL persistence wiring, Kafka consumers, Redis integration.
**External:** live SMS, ABDM and AI credentials.
