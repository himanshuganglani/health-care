# Architecture Decision Records

Historical reasoning was not recorded in code or repository decision logs. “Inferred” entries describe implementation evidence, not the original authors' rationale. “Proposed” entries are recommendations.

## ADR summary

| ADR | Topic | Status |
|---|---|---|
| 000 | Next.js / React web | Used |
| 001 | NestJS API | Used; rationale inferred |
| 002 | PostgreSQL | Prisma adapter and persistence implemented; live DB not exercised here |
| 003 | Redis | Compose/env scaffold only |
| 004 | Kafka | Compose/dependency scaffold only |
| 005 | Modular monolith vs microservices | Current modular-monolith shape observed |
| 006 | Object storage | MinIO scaffold only |
| 007 | OTP adapter | Demo login adapter plus configurable HTTP email provider |
| 008 | Authoritative consent check | Persisted PostgreSQL grant/membership checked per read |
| 009 | Clinical versioning | Persisted immutable content versions and correction history |
| 010 | FHIR/ABDM | Proposed only |

## What is actually used

The application stack is **Next.js + React + TypeScript** in the web tier and **NestJS on Express/Node.js** in one API process. The API uses Prisma/PostgreSQL, bcryptjs, Node `crypto`, Helmet, Swagger, and Prometheus client instrumentation. Jest/ts-jest run helper and mocked-controller tests. Exact declared package ranges and infrastructure image versions are listed in [05 Service architecture](05-service-architecture.md).

Redis, Kafka, MinIO, SMS, ABDM, and AI-provider integrations are **not runtime components**. A configurable HTTP email provider exists, but demo mode sends no email. The migration and seed were applied to the local Compose database and the consent flow was smoke-tested; this is not production-readiness evidence.

## Decision history

The repository does not contain historical ADRs explaining why the initial stack was selected. The entries below distinguish observed implementation choices from inferred rationale and future recommendations; they do not invent past decision context.

## ADR 000 — Next.js and React web application

- **Observed choice:** Next.js App Router with React client pages and TypeScript.
- **Reason recorded:** None found; the selection is inferred from project structure.
- **Consequence:** A single web app hosts the patient, doctor, clinic, lab, and login pages. Current portal state and identity handling are demo-specific.
- **Next decision:** Keep or replace the framework based on product delivery needs; first move authentication and API contracts out of hard-coded page behavior.

## ADR 001 — NestJS

- **Context:** The API uses decorators, a controller/module, dependency declarations and Swagger bootstrap.
- **Options:** Minimal Express, NestJS, another framework.
- **Decision/status:** NestJS is the observed API framework. Rationale is inferred from structure; no historical ADR exists.
- **Consequences:** Structured modules and guards are available, but current code keeps routes and store in one large controller. Use DTO validation and guards before adding routes.

## ADR 002 — PostgreSQL

- **Context:** Consent and record integrity require durable relationships and transactions.
- **Decision/status:** Prisma 7 with `@prisma/adapter-pg` is used by the API; a complete initial migration and seed ran successfully in the local Compose stack. Persistence across container restarts remains untested.
- **Trade-offs:** Relational constraints and transactions fit consent/record integrity; operational adoption still requires migration tests, backups, access control, and production DB operations.

## ADR 003 — Redis

- **Context:** Compose and `.env.example` contain Redis.
- **Decision/status:** No source evidence explains the intended choice; no Redis client exists. Any cache role is proposed.
- **Consequence:** Consent must not rely on Redis as authority. A revocation-safe cache must revalidate persistent grant state.

## ADR 004 — Kafka

- **Context:** KafkaJS dependency and Compose broker exist; no producer/consumer.
- **Decision/status:** Infrastructure scaffold only; no event-driven decision is evidenced.
- **Consequence:** Do not rely on ordering, retry, or durability until topic contracts and outbox/inbox are implemented.

## ADR 005 — Modular monolith before microservices

- **Context:** One NestJS controller and one in-process store currently implement all API routes.
- **Decision/status:** Current topology is a single API process; this is a description, not a documented historical decision.
- **Proposed direction:** Keep a modular monolith until scaling, team ownership, or independent release requirements are measured. Avoid splitting services before durable domain boundaries exist.

## ADR 006 — Object storage

- **Context:** MinIO appears in Compose and environment examples; no client or upload route exists.
- **Decision/status:** Scaffold only. Production document storage design is proposed.
- **Trade-offs:** Use private object storage with encrypted objects, metadata checks, malware scanning, retention, and short-lived authorization only after a real upload workflow is defined.

## ADR 007 — OTP adapter

- **Context:** Login OTP generation/HMAC is separate from patient consent. `DEMO_EMAIL_INBOX` exposes a random test code; the configured HTTP provider requires an explicit accepted response.
- **Decision/status:** Demo adapter and configurable email-provider adapter implemented. SMS is absent.
- **Consequences:** Demo mode does not deliver email; production credentials and provider confirmation are required. Consent remains an explicit patient portal action.

## ADR 008 — Backend-authoritative consent

- **Context:** Each shared-record read loads the current `ConsentGrant`, selected record IDs and clinic membership from PostgreSQL, then applies `authorizeRecordRead()`.
- **Decision/status:** PostgreSQL is authoritative and rechecked for every read; Redis is not used. Mocked controller tests cover denial cases, and a local PostgreSQL smoke flow verified exact-scope approval and immediate revocation. Concurrent and multi-process behavior remain untested.
- **Proposed direction:** Add database integration tests and an operational policy for copied/downloaded data; a cache must never override consent state.

## ADR 009 — Clinical record versioning

- **Context:** Correction creates a new `RecordVersion` with content hash, correcting user, reason, previous-version link, audit event, and outbox event; prior content remains stored.
- **Decision/status:** Persisted versioning is implemented in code and covered by mocked-controller tests. Prior-version lifecycle status and current-version pointer are updated transactionally. No independent approver policy or outbox notification dispatcher is implemented.
- **Proposed direction:** Define independent approval rules with clinical governance and add real PostgreSQL integration/notification tests.

## ADR 010 — FHIR compatibility

- **Context:** No FHIR resource schemas or ABDM adapters exist; `abdm/status` reports disconnected.
- **Decision/status:** Proposed interoperability direction, not a repository decision.
- **Consequence:** Select profiles, terminology, consent artifacts and conformance tests with partner workflows before claiming compatibility.
