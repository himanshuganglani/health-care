# Database Design

## Runtime persistence

The API uses `PrismaService` with Prisma's PostgreSQL adapter. Core users, sessions, memberships, patients, records and versions, access requests/grants, audit events, corrections, incidents, OTP challenges, rate limits, and outbox events are persisted in PostgreSQL. Redis is not used as a consent authority or record cache.

`prisma.config.ts` reads `DATABASE_URL`; the initial migration under `prisma/migrations/20261217000000_initial/` is generated from the current Prisma schema. Docker Compose waits for PostgreSQL, runs `prisma migrate deploy`, then runs the idempotent demo seed. A clean, isolated PostgreSQL database was migrated and seeded successfully; the PostgreSQL-backed HTTP suite exercised persisted records, access requests, consent grants, correction versions, and incident state. After one API-container restart, the existing patient timeline (four records) and revoked consent history remained available through the web proxy. This does not test database-container restart, backup/restore, or multi-process behavior.

## Prisma entities

| Model | Purpose |
|---|---|
| `User` | Unique login name/email, display name, bcrypt password hash, role, verified email state |
| `Session` | Hashed opaque session token, expiry and revocation linked to a user |
| `Clinic` | Healthcare organization and city |
| `ClinicMember` | User/clinic relationship, role and active/suspended/revoked status |
| `HealthcareProfessional` | Active professional registration for a user and clinic |
| `Patient` | Patient identity, optional verified email, account link and record relationships |
| `MedicalRecord` | Patient, type, sensitivity, author, clinic, date, current-version pointer |
| `RecordVersion` | Immutable clinical content/version hash, author, correction metadata and prior-version link |
| `Consultation` | Patient/clinician consultation model; current record routes use `MedicalRecord` versions instead |
| `AccessRequest` | Patient/requester/clinic/purpose/categories, requested record date range, status and expiry |
| `AccessRequestRecord` | Optional request-specific record join; current requests primarily scope by categories/date range |
| `PasswordlessLoginChallenge` | Login-only email challenge hash, expiry, attempt count and one-time-use timestamp |
| `OtpRateLimit` | HMAC identifier/action and database-backed rate-limit window |
| `ConsentGrant` | Patient-approved requester/clinic/purpose/time interval |
| `ConsentGrantRecord` | Exact record IDs selected by the patient for a grant |
| `AuditLog` | Minimized event type, actor, optional patient/request, details and timestamp |
| `OutboxEvent` | Persisted workflow/notification event metadata, attempts and publication status |
| `ConsumerInbox` | Idempotent consumer event key; no consumer is currently connected |
| `RecordCorrection` | Correction reason, original/correcting/approving user, previous and new version references |
| `ClinicalIncident` | Incident category, description, reporter, status and resolution fields |

Important unique constraints include usernames/emails, user/clinic membership, professional registration, `(recordId, version)`, grant/request, rate-limit identity/action, and exact grant-record joins. Prisma foreign keys protect the main user, clinic, patient, record, consent, correction, and incident relationships.

## Main relationships

```mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o{ ClinicMember : joins
  Clinic ||--o{ ClinicMember : contains
  Clinic ||--o{ HealthcareProfessional : registers
  Patient ||--o{ MedicalRecord : owns
  MedicalRecord ||--o{ RecordVersion : versions
  Patient ||--o{ AccessRequest : receives
  AccessRequest ||--o| ConsentGrant : may_create
  ConsentGrant ||--o{ ConsentGrantRecord : grants
  MedicalRecord ||--o{ ConsentGrantRecord : shared
  RecordVersion ||--o{ RecordCorrection : correction_history
  MedicalRecord ||--o{ ClinicalIncident : incident
```

The current request flow records the requested category/date scope; patient approval creates a separate grant with exact selected record IDs. Doctor reads use those grant-record rows rather than a category-wide shortcut.

## Migrations and demo data

| Artifact | Role | Validation state |
|---|---|---|
| `prisma.config.ts` | Prisma 7 datasource URL and seed command | Configured |
| `prisma/migrations/migration_lock.toml` | PostgreSQL provider declaration | Present |
| `prisma/migrations/20261217000000_initial/migration.sql` | Complete initial schema from Prisma | Applied successfully to a fresh isolated PostgreSQL database; migration status is up to date |
| `prisma/seed.ts` | Fictional accounts, clinic memberships, patient, sample records and initial versions | Seed completed successfully against the isolated database |

The sample patient is `SL-10024`; sample record content is fictional. Seed passwords are bcrypt-hashed. Seeding does not create access requests or consent grants.

## Operational limits

No PostgreSQL row-level security, production backup/restore process, retention job, dedicated migration CI, outbox dispatcher, or object-document storage integration is configured. Compose contains Redis/Kafka/MinIO services as scaffolding, but the API does not use them. The integration database is separate from the running demo database; do not point test setup at data that must be preserved.
