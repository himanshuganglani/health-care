# SehatLink Architecture Documentation

This package describes the repository at the time of inspection. It distinguishes runnable demo behavior from schemas, infrastructure scaffolds, and proposed production capabilities.

## Navigation

| Document | Subject |
|---|---|
| [01 Product requirements](01-product-requirements.md) | Product intent, users, scope and measures |
| [02 Product workflows](02-product-workflows.md) | Implemented and proposed end-to-end flows |
| [03 System context and HLD](03-system-context-and-hld.md) | Context, components, trust boundaries and deployment |
| [04 Low-level design](04-low-level-design.md) | Implemented modules, route behavior and dependencies |
| [05 Service architecture](05-service-architecture.md) | Actual runtime services and boundaries |
| [06 Database design](06-database-design.md) | Prisma schema, migrations and runtime persistence |
| [07 API documentation](07-api-documentation.md) | Actual NestJS routes and their current controls |
| [08 Consent and privacy](08-consent-and-privacy.md) | Consent lifecycle and record authorization |
| [09 Clinical integrity](09-clinical-integrity.md) | Corrections, incidents and provenance |
| [10 Event-driven architecture](10-event-driven-architecture.md) | Kafka status and proposed event design |
| [11 Authentication and security](11-authentication-and-security.md) | Actual identity mechanisms and risks |
| [12 ABDM and interoperability](12-abdm-and-interoperability.md) | Integration boundary and roadmap |
| [13 Infrastructure and deployment](13-infrastructure-and-deployment.md) | Local, Compose and Kubernetes artifacts |
| [14 Reliability and failure handling](14-reliability-and-failure-handling.md) | Observed failures and resilience gaps |
| [15 Observability](15-observability.md) | Metrics, audit and logging |
| [16 Testing strategy](16-testing-strategy.md) | Test inventory, commands and traceability |
| [17 Architecture decisions](17-architecture-decisions.md) | Evidence-based and proposed ADRs |
| [18 Threat model and risk register](18-threat-model-and-risk-register.md) | Threats, controls and residual risk |
| [19 Scalability and capacity](19-scalability-and-capacity.md) | Current limits and planning assumptions |
| [20 Roadmap and gaps](20-roadmap-and-gaps.md) | Prioritized implementation matrix |
| [21 CTPO presentation](21-ctpo-presentation.md) | Executive narrative and challenge questions |
| [22 Demo runbook](22-demo-runbook.md) | Repeatable, accurate local demonstration |
| [Implementation traceability](IMPLEMENTATION-TRACEABILITY.md) | Claims mapped to source and tests |

## System overview

SehatLink is currently a small, single-repository prototype: a Next.js frontend with patient, doctor, clinic, and laboratory pages; one NestJS API controller; an in-memory data store; and a Prisma schema plus partial SQL migrations. The API has a patient-controlled record-sharing workflow and API-level consent checks, but the web pages use hard-coded demo identities and the API's request state is not persisted.

Docker Compose and Kubernetes files describe additional infrastructure, but Redis, Kafka, PostgreSQL, MinIO, and an external email/SMS service are not connected to the runtime code. See [service architecture](05-service-architecture.md) and [infrastructure](13-infrastructure-and-deployment.md).

## Maturity and status vocabulary

The prototype has an executable local flow, not a production healthcare platform. Claims use these labels:

- **IMPLEMENTED_AND_TESTED** — behavior exists and a focused test or recorded runtime check covers it.
- **IMPLEMENTED_NOT_TESTED** — code exists, but no focused test was found.
- **PARTIALLY_IMPLEMENTED** — only part of the end-to-end capability exists.
- **DESIGNED_NOT_IMPLEMENTED** — documented as a recommendation or target.
- **NOT_IMPLEMENTED** — no supporting executable code found.

The labels describe this repository, not regulatory, clinical, or operational readiness. Important mismatches include in-memory runtime data versus a PostgreSQL Prisma schema, incomplete migrations, demo-header identity, no consent OTP, and no Kafka/ABDM/email provider integration.

## How to read this package

Start with [product workflows](02-product-workflows.md), then review [consent](08-consent-and-privacy.md), [API routes](07-api-documentation.md), and [data design](06-database-design.md). Treat diagrams explicitly labelled “target” as proposals only. Source links point to the current implementation; where repository evidence is absent, the gap is called out rather than filled with an assumed design.

## Glossary

| Term | Meaning in this package |
|---|---|
| ABHA | Ayushman Bharat Health Account identifier |
| ABDM | Ayushman Bharat Digital Mission |
| HIP / HIU | Health Information Provider / Health Information User |
| OTP | One-time password; in this code, passwordless login OTP only |
| Consent grant | Active sharing state represented by an in-memory access request |
| Demo identity | Actor selected through a `x-demo-user-id` header, not a verified session |
| PHI | Protected health information |
