# Service Architecture

## Service inventory

| Runtime unit | Responsibility | Owns data | Dependencies | Current state |
|---|---|---|---|---|
| Next.js web (`web` in Compose) | Patient, doctor, clinic, lab pages | Browser state only | NestJS over `/api` rewrite | Runs on port 3000 |
| NestJS API (`server/main.ts`) | Login, patient, record, consent, correction, incident, AI/ABDM status routes | In-memory singleton-like controller store | Node process only | Runs on port 4000 |
| PostgreSQL | Intended durable data store | None in current API runtime | Docker Compose only | Container scaffold; Prisma schema not wired |
| Redis | Intended cache | None | Docker Compose only | No Redis client use |
| Kafka | Intended event broker | None | Docker Compose only | No producer, consumer, topic or worker |
| MinIO | Intended object storage | None | Docker Compose only | No upload or storage client |
| Prometheus | Scrapes configured API target | Metrics | API `/metrics` | Configured; API has Prometheus client |
| Grafana | Dashboard container | Grafana volume | None documented | No dashboard provisioning found |

These are deployment artifacts, not independent code services. No API gateway, background worker, event consumer, or external provider adapter was found.

## Ownership and communication

The NestJS process owns all mutable demo data and synchronously serves HTTP. The web app is the only implemented client. The Prisma schema expresses intended PostgreSQL ownership but no repository/service uses `PrismaClient`. No Kafka communication or database ownership boundaries exist at runtime.

## Failure isolation and scaling

The frontend and API are separate processes, but API domain modules are not separate failure domains. API replicas have independent memory; the Kubernetes manifest's two replicas would diverge and lose grants on restart. Redis is not the consent authority and does not participate in reads. There is no outbox publisher, consumer idempotency, or provider retry.

## Current versus target

**Current:** one Next.js app, one NestJS app, one in-process store, synchronous REST-like calls.

**Target proposal:** retain a modular API until domain load/ownership justifies extraction; connect PostgreSQL as the source of truth, a transactional outbox to Kafka for asynchronous notifications, private object storage for documents, and Redis only for reconstructible cache. Keep consent decisions in the authoritative database and check them at record-read time. These are recommendations, not existing design decisions.

## Service dependency view

```mermaid
flowchart LR
  Browser --> Web[Next.js]
  Web -->|HTTP rewrite| API[NestJS]
  API --> Store[In-memory arrays and Maps]
  API -. no client configured .-> DB[(PostgreSQL container)]
  API -. no client configured .-> Redis[(Redis container)]
  API -. no producer or consumer .-> Kafka[(Kafka container)]
  API -. no storage client .-> MinIO[(MinIO container)]
  Prometheus -->|scrape /metrics| API
  Grafana -. no dashboard provisioning found .-> Prometheus
```

## Scaling strategy (proposed)

First make API state durable and stateless across replicas, then measure query and notification load. Partition large data by tenant/patient only after measured need and a reviewed privacy model. Do not horizontally scale the current in-memory API.
