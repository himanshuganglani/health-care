# Database Design

## Runtime persistence versus declared schema

The API does not instantiate Prisma or connect to PostgreSQL. All live users, patients, records, requests, audit entries, OTP challenges, corrections, incidents, and cache values live in arrays/Maps in `SehatLinkStore` (`server/main.ts`). Process restart clears them.

`prisma/schema.prisma` declares PostgreSQL models, but the migration set does not currently establish that schema. The initial migration creates only `Patient` and adds `email`. The privacy migration alters `MedicalRecord` and `RecordVersion` without creating them in the shown initial migration; it also contains malformed SQL (`"reporterId" TEXT NOT NOT NULL`). Treat schema/migrations as inconsistent, not deployable evidence of a working database.

## Declared Prisma entities

| Model | Key fields / constraints | Declared relationships |
|---|---|---|
| `User` | CUID ID; unique username; passwordHash; role | Sessions, clinic memberships |
| `Session` | CUID ID; userId; expiresAt; index userId | User |
| `Clinic` | String ID; name; city | Members, professionals |
| `ClinicMember` | userId, clinicId, role/status; unique user+clinic | User, Clinic |
| `HealthcareProfessional` | registrationNumber unique; status | Clinic |
| `Patient` | String ID; name, age, location; optional email/phoneHash/abhaId; emailVerified | Records, requests |
| `MedicalRecord` | patientId, type, content summary, sensitivity, author/clinic, current status/version IDs | Patient, versions, consent/request record joins |
| `RecordVersion` | recordId + version unique; contentHash, author/correction metadata | MedicalRecord |
| `Consultation` | patientId, clinicianId, title, summary | No Prisma relation declared |
| `AccessRequest` | patient/requester/clinic/purpose/status/expiry; index patient+status | Patient, records, grants |
| `AccessRequestRecord` | requestId+recordId unique | Request, MedicalRecord |
| `PasswordlessLoginChallenge` | email, otpHash, expiry, attempts, usedAt; index email+expiry | None |
| `ConsentGrant` | request/patient/requester/clinic/status/expiry; index patient+status | Request, granted records |
| `ConsentGrantRecord` | grantId+recordId unique | Grant, MedicalRecord |
| `AuditLog` | action, actor, optional patient/correlation, details; patient+created index | No relation declared |
| `OutboxEvent` | aggregate, event type/version, JSON payload, status/attempts | No relation declared |
| `ConsumerInbox` | ID + consumerName unique; processedAt | No relation declared |
| `RecordCorrection` | original/new record IDs, reason, author/corrector/approver | No Prisma relations declared |
| `ClinicalIncident` | record/category/description/reporter/status/liability/resolvedAt | No Prisma relation declared |

The runtime TypeScript `MedicalRecord`/`AccessRequest` interfaces are not the Prisma types and do not round-trip to these models.

## Declared relationships

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ ClinicMember : joins
  Clinic ||--o{ ClinicMember : contains
  Clinic ||--o{ HealthcareProfessional : registers
  Patient ||--o{ MedicalRecord : owns
  Patient ||--o{ AccessRequest : receives
  MedicalRecord ||--o{ RecordVersion : versions
  AccessRequest ||--o{ AccessRequestRecord : scopes
  MedicalRecord ||--o{ AccessRequestRecord : requested
  AccessRequest ||--o{ ConsentGrant : may_create
  ConsentGrant ||--o{ ConsentGrantRecord : grants
  MedicalRecord ||--o{ ConsentGrantRecord : shared
```

The diagram reflects Prisma relation fields only. Several models have scalar IDs but no foreign-key relation; the runtime in-memory code does not enforce database constraints.

## Keys, indexes, tenancy and retention

Declared unique constraints: `User.username`, `ClinicMember(userId, clinicId)`, `HealthcareProfessional.registrationNumber`, `RecordVersion(recordId, version)`, `AccessRequestRecord(requestId, recordId)`, `ConsentGrantRecord(grantId, recordId)`, and `ConsumerInbox(id, consumerName)`. Declared indexes appear in the model table. No tenant isolation policy, row-level security, retention job, backup policy, or migration deployment pipeline was found.

## Migration assessment

| Artifact | Observed content | Assessment |
|---|---|---|
| `20261216000000_initial/migration.sql` | Creates `Patient`; adds `email` | Does not create most Prisma models |
| `20261216000001_privacy/migration.sql` | Alters `Patient`, `MedicalRecord`, `RecordVersion`; creates `RecordCorrection` and `ClinicalIncident` | References tables absent in initial migration; malformed `NOT NOT NULL`; does not reconcile to full Prisma schema |

Do not run these migrations against production. A clean schema baseline, forward-only migrations, constraints, and migration tests are required before database adoption.

## Data ownership target

Recommended authoritative ownership is PostgreSQL for identity, clinic membership, patient records, versions, requests/grants, and audit records. Redis should remain non-authoritative; object storage should hold encrypted documents with metadata and access control. This target is not wired.
