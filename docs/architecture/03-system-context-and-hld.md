# System Context and High-Level Design

## Current system context

```mermaid
flowchart LR
  Patient[Patient user] --> Browser[Browser]
  Doctor[Doctor user] --> Browser
  Clinic[Clinic user] --> Browser
  Lab[Laboratory user] --> Browser
  Browser --> Next[Next.js web app]
  Next -->|/api rewrite| API[NestJS API]
  API --> Store[(In-memory process state)]
  API --> Swagger[Swagger UI]
  API --> Prom[Prometheus metrics endpoint]
```

The browser pages are in `app/`; `next.config.mjs` rewrites `/api/*` to `http://127.0.0.1:4000/*`. NestJS is one application/controller in `server/main.ts`. There is no API gateway or independently deployable domain service in source.

## External systems and trust boundaries

| Boundary | Current state |
|---|---|
| User ↔ browser | Local UI; identity is hard-coded into requests, not a secure session |
| Next.js ↔ NestJS | Local HTTP rewrite; CORS allows localhost origins |
| API ↔ database/cache/broker/object store | No runtime client connection found |
| API ↔ email/SMS/ABDM/AI | No live provider connection found |
| Operator ↔ metrics | Prometheus-formatted metrics endpoint; scrape config exists |

The Compose file starts PostgreSQL, Redis, Kafka, MinIO, Prometheus, and Grafana, but the API does not connect to these services. The target trust boundaries for those systems are proposals, not the current data path.

## Current high-level components

```mermaid
flowchart TB
  subgraph Web["Next.js application"]
    Login["Login page"]
    Patient["Patient portal"]
    Doctor["Doctor portal"]
    Clinic["Clinic portal"]
    Lab["Lab portal"]
  end
  subgraph API["One NestJS process"]
    Controller["SehatLinkController"]
    Store["SehatLinkStore: arrays, Maps"]
    Policy["authorizeRecordRead / correction helper"]
    Controller --> Store
    Controller --> Policy
  end
  Login --> Controller
  Patient --> Controller
  Doctor --> Controller
  Clinic --> Controller
  Lab --> Controller
```

## Communication and data ownership

HTTP request/response is the only implemented application communication pattern. `SehatLinkStore` owns live demo users, patients, records, requests, audit entries, corrections, incidents, OTP challenges, and a Map used as a nominal cache. Restarting the process discards this state. There is no database transaction, asynchronous event, or durable owner service.

## Deployment overview

Local development runs Next.js on port 3000 and the API on port 4000 (`package.json`). Docker Compose adds support-service containers. Kubernetes contains an API deployment/service/ingress but no web deployment or stateful dependencies. Deployment details and broken boundaries are documented in [13 Infrastructure and deployment](13-infrastructure-and-deployment.md).

## Proposed production boundary (not implemented)

```mermaid
flowchart LR
  User[Patient / provider] --> Edge[Authenticated web/API edge]
  Edge --> App[Modular healthcare API]
  App --> DB[(PostgreSQL: authoritative records and consent)]
  App --> Cache[Redis: non-authoritative cache]
  App --> Outbox[Transactional outbox]
  Outbox --> Broker[Kafka]
  Broker --> Notify[Notification worker]
  Notify --> Provider[Verified email/SMS provider]
  App --> Blob[Private object storage]
  App --> ABDM[ABDM / HIE adapters]
```

Every component after `Edge` in this target diagram is a design recommendation unless separately identified as repository scaffolding. See [service architecture](05-service-architecture.md).
