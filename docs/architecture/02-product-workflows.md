# Product Workflows

The browser uses same-origin `/api` requests routed to NestJS. Protected routes resolve a server-side session from an HttpOnly cookie. PostgreSQL is the runtime persistence authority; Redis/Kafka/MinIO are not used by the API.

## Workflow status summary

| Workflow | Status |
|---|---|
| Patient registration | PARTIALLY_IMPLEMENTED; clinic role and membership required |
| Patient identity verification / duplicate merge | NOT_IMPLEMENTED |
| Doctor lookup by ID or full name | IMPLEMENTED; identity-only response |
| Consultation / prescription / lab summary creation | PARTIALLY_IMPLEMENTED; role/membership required, versioned |
| Diagnostic ordering / file upload / dispensing | NOT_IMPLEMENTED |
| Doctor access request with purpose/scope/date/duration | IMPLEMENTED |
| Consent OTP | NOT_IMPLEMENTED and not part of product flow |
| Patient explicit approval/rejection/revocation | IMPLEMENTED; exact record IDs persist transactionally |
| Sensitive record selection | IMPLEMENTED; exact patient-selected IDs required |
| Expiry and clinic/requester/purpose checks | IMPLEMENTED in shared-read authorization |
| Correction versioning | IMPLEMENTED; separate approval policy/notification worker absent |
| Incident report/resolution | PARTIALLY_IMPLEMENTED |
| Guardian, break-glass, offline, retryable notifications | NOT_IMPLEMENTED |

## Consent and read flow

```mermaid
sequenceDiagram
  actor Doctor
  actor Patient
  participant Web as Next.js
  participant API as NestJS
  participant DB as PostgreSQL
  Doctor->>Web: Search patient ID/name
  Web->>API: GET /patients/:query with session cookie
  API->>DB: Verify doctor membership; query minimal patient identity
  API-->>Doctor: Patient ID/name only
  Doctor->>API: POST /access-requests (clinic, purpose, categories/date range, duration)
  API->>DB: Persist PENDING request, audit, outbox event
  Patient->>API: Select exact records and approve
  API->>DB: Transactionally persist grant and selected record IDs
  Doctor->>API: GET /shared-records/:requestId with purpose
  API->>DB: Re-read membership, grant, expiry, records and versions
  API-->>Doctor: Authorized current records only
  Patient->>API: Revoke
  API->>DB: Persist revocation
  Doctor->>API: Read again
  API-->>Doctor: Denied
```

### A–E: Registration and search

Clinic patient registration requires an authenticated clinic user with an active clinic membership. It creates a patient profile and audit entry. The form does not verify identity or resolve duplicates. Doctor search supports exact patient ID or case-insensitive exact full name, returns only ID/name, and rejects ambiguous names with 409. It never returns a record list.

### F–I: Records

Doctors create consultations/prescriptions only under an active professional/clinic membership. Lab accounts can create laboratory summaries under their membership. Each write creates a `MedicalRecord` and `RecordVersion` in a transaction; records remain private until patient consent. There is no test-order model, file upload, external lab verification, or pharmacy workflow.

### J–R: Requests and consent

The doctor supplies patient, clinic, purpose, categories, optional record-date range, and duration. Requester identity and clinic membership are derived/verified server-side. The API can email a verified patient address when configured; demo mode sends no email and accurately reports that status. The patient portal also polls for pending requests.

The patient reviews doctor, clinic, purpose, scope, and duration; selects all eligible records or specific records; and approves or rejects. Approval does not depend on OTP. Only exact selected record IDs are inserted into the consent grant, including for sensitive categories. Every doctor read checks current membership and grant data in PostgreSQL. Revoke persists immediately; expiry is persisted/audited when observed by request/read paths. There is no cache read path.

### S–Z: Accountability and exceptional flows

Unauthorized record reads, decisions, revocations, expiry, corrections, and incidents create minimized database audit events. Correction by the original responsible provider creates a new content version, leaves the original content intact, updates current/superseded pointers in a transaction, and writes correction/audit/outbox rows. Separate approval rules and external correction notifications are not configured.

Incident categories distinguish prescription, dispensing, laboratory, medication/dosage/patient, result, and report errors. A patient, responsible author, or doctor with an exact active grant can report an issue; the responsible provider may resolve or dismiss it. The system does not automatically assign liability. There is no investigation queue, recall process, guardian, break-glass, offline sync, or background outbox dispatcher.

## Persistence and validation boundary

Workflow writes use Prisma/PostgreSQL rather than process arrays. Controller tests exercise authorization with mocked Prisma models. The local Compose migration/seed and a scripted login/request/approval/scoped-read/revocation flow passed; automated browser and restart tests are still absent. See [database design](06-database-design.md), [consent and privacy](08-consent-and-privacy.md), and [testing strategy](16-testing-strategy.md).
