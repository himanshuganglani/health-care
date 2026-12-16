# Architecture Decision Records

Historical reasoning was not recorded in code or repository decision logs. “Inferred” entries describe implementation evidence, not the original authors' rationale. “Proposed” entries are recommendations.

## ADR summary

| ADR | Topic | Status |
|---|---|---|
| 001 | NestJS API | Inferred |
| 002 | PostgreSQL | Declared in Prisma; not runtime |
| 003 | Redis | Compose/env scaffold only |
| 004 | Kafka | Compose/dependency scaffold only |
| 005 | Modular monolith vs microservices | Current modular-monolith shape inferred |
| 006 | Object storage | MinIO scaffold only |
| 007 | OTP adapter | Login demo only; production adapter proposed |
| 008 | Authoritative consent check | Policy helper implemented in-process |
| 009 | Clinical versioning | Partial in-memory correction flow |
| 010 | FHIR/ABDM | Proposed only |

## ADR 001 — NestJS

- **Context:** The API uses decorators, a controller/module, dependency declarations and Swagger bootstrap.
- **Options:** Minimal Express, NestJS, another framework.
- **Decision/status:** NestJS is the observed API framework. Rationale is inferred from structure; no historical ADR exists.
- **Consequences:** Structured modules and guards are available, but current code keeps routes and store in one large controller. Use DTO validation and guards before adding routes.

## ADR 002 — PostgreSQL

- **Context:** Prisma declares PostgreSQL and relational constraints; Compose starts PostgreSQL.
- **Decision/status:** PostgreSQL is declared as the intended DB, but no runtime client or usable complete migration path exists.
- **Trade-offs:** Relational constraints and transactions fit consent/record integrity; operational adoption requires corrected migrations, backup and access control.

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

- **Context:** Login OTP generation/HMAC exists; `DEMO_EMAIL_INBOX` exposes a deterministic code. No provider abstraction or email/SMS client exists.
- **Decision/status:** Demo challenge flow implemented; provider-adapter architecture proposed.
- **Consequences:** Do not claim delivery; separate authentication challenges from consent decisions and use a verified channel for production.

## ADR 008 — Backend-authoritative consent

- **Context:** `authorizeRecordRead()` is called in the shared-record API route; policy helper tests cover major denial cases.
- **Decision/status:** In-process API check is implemented and unit-tested, but the authority is volatile memory, not PostgreSQL or a remote consent service.
- **Proposed direction:** Persistent authoritative grant transaction; evaluate on every read; Redis is a cache only; revoke becomes effective on subsequent authorization checks.

## ADR 009 — Clinical record versioning

- **Context:** Correction route keeps the old record content, changes its status, and appends a copy with incremented version. Prisma also declares version/correction models.
- **Decision/status:** Partial in-memory behavior; not immutable storage or durable audit.
- **Proposed direction:** Append-only version records, content hashes, authorized responsible author, policy-driven independent approver, supersession links, and notifications.

## ADR 010 — FHIR compatibility

- **Context:** No FHIR resource schemas or ABDM adapters exist; `abdm/status` reports disconnected.
- **Decision/status:** Proposed interoperability direction, not a repository decision.
- **Consequence:** Select profiles, terminology, consent artifacts and conformance tests with partner workflows before claiming compatibility.
