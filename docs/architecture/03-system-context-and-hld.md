# System Context and High-Level Design

## Current system context

```mermaid
flowchart LR
  Patient[Patient] --> Browser
  Doctor[Doctor] --> Browser
  Clinic[Clinic staff] --> Browser
  Lab[Laboratory staff] --> Browser
  Browser --> Next[Next.js web app]
  Next -->|same-origin /api rewrite| API[NestJS API]
  API -->|Prisma PostgreSQL adapter| DB[(PostgreSQL)]
  API --> Email[Optional configured HTTP email provider]
  API --> Metrics[Prometheus metrics endpoint]
```

The web pages are in `app/`; `next.config.mjs` rewrites `/api/*` to the NestJS API. In Compose the rewrite targets `http://api:4000`; in local development it defaults to `http://127.0.0.1:4000`. The NestJS application is one API process with a global session guard and one controller.

## Trust boundaries

| Boundary | Current state |
|---|---|
| Browser ↔ API | HttpOnly/SameSite session cookie; identity headers are ignored |
| API ↔ PostgreSQL | Prisma adapter; source of truth for sessions, memberships, consent, records and audit |
| API ↔ email | Optional HTTP provider; requires configured credentials and explicit provider acceptance |
| API ↔ Redis/Kafka/MinIO | No application client/read path |
| Operator ↔ metrics | Prometheus-formatted `/metrics`; no route-specific security policy |

## High-level component view

```mermaid
flowchart TB
  subgraph Web["Next.js application"]
    Login["Login and passwordless UI"]
    Patient["Patient portal"]
    Doctor["Doctor portal"]
    Clinic["Clinic portal"]
    Lab["Lab portal"]
  end
  subgraph API["NestJS application"]
    Guard["SessionAuthGuard"]
    Controller["SehatLinkController"]
    Policy["authorizeRecordRead"]
    Prisma["PrismaService"]
    Guard --> Controller
    Controller --> Policy
    Controller --> Prisma
  end
  DB[(PostgreSQL)] --> Prisma
  Login --> Guard
  Patient --> Guard
  Doctor --> Guard
  Clinic --> Guard
  Lab --> Guard
```

## Data ownership and communication

The browser uses HTTP request/response. PostgreSQL owns persistent user/session/membership, patient, medical-record/version, request/grant, audit, correction, incident, and outbox state. Important state changes use transactions. Access checks are performed from database state on each record read; the API does not fall back to in-memory consent.

The outbox table is written by selected workflows, but no publisher/worker exists. Approval, revocation, and correction outbox events are not evidence of delivered notification. Demo email sends no mail.

## Deployment

Compose includes PostgreSQL health check and API migration/seed startup. The Docker rewrite uses the API service DNS. The Kubernetes manifest is not updated with PostgreSQL, secrets, or migration deployment and cannot run the current API image as-is. Compose configuration validates, but images/database/HTTP routing were not run here because Docker engine access was unavailable.

See [service architecture](05-service-architecture.md), [database design](06-database-design.md), and [infrastructure](13-infrastructure-and-deployment.md).
