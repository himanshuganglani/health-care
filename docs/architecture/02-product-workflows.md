# Product Workflows

All current runtime state is held in the `SehatLinkStore` instance in `server/main.ts`; it is not written to PostgreSQL. No workflow publishes Kafka events. The routes below omit the Next.js `/api` rewrite prefix when called directly on the API. “Future” means no executable workflow was found.

## Workflow status summary

| ID | Workflow | Status |
|---|---|---|
| A | Patient registration and onboarding | PARTIALLY_IMPLEMENTED |
| B | Patient identity verification | NOT_IMPLEMENTED |
| C | Duplicate detection and resolution | NOT_IMPLEMENTED |
| D | Clinic and doctor onboarding | NOT_IMPLEMENTED |
| E | Doctor patient lookup | PARTIALLY_IMPLEMENTED |
| F | Medical record creation | PARTIALLY_IMPLEMENTED |
| G | Prescription creation | PARTIALLY_IMPLEMENTED |
| H | Diagnostic test ordering | NOT_IMPLEMENTED |
| I | Lab report publication | PARTIALLY_IMPLEMENTED |
| J | Doctor access request | IMPLEMENTED_AND_TESTED (demo) |
| K–L | Consent OTP send and verify | NOT_IMPLEMENTED; login OTP is separate |
| M–N | Explicit / partial approval | IMPLEMENTED_AND_TESTED (demo) |
| O | Sensitive-record approval | IMPLEMENTED_AND_TESTED (policy helper) |
| P | Rejection | IMPLEMENTED_NOT_TESTED |
| Q | Expiry | PARTIALLY_IMPLEMENTED |
| R | Revocation | IMPLEMENTED_AND_TESTED (runtime smoke check) |
| S | Unauthorised access attempt | PARTIALLY_IMPLEMENTED |
| T | Clinical correction | PARTIALLY_IMPLEMENTED |
| U–V | Prescription / laboratory incident | PARTIALLY_IMPLEMENTED |
| W | Guardian / caregiver access | NOT_IMPLEMENTED |
| X | Emergency break-glass | NOT_IMPLEMENTED |
| Y | Offline capture and sync | NOT_IMPLEMENTED |
| Z | Notification failure and retry | NOT_IMPLEMENTED |

## Core implemented flow

```mermaid
sequenceDiagram
  actor Doctor
  actor Patient
  participant Web as Next.js portal
  participant API as NestJS API
  participant Store as In-memory store
  Doctor->>Web: Search patient ID or exact full name
  Web->>API: GET /patients/:query
  API->>Store: Resolve ID/name
  Store-->>API: Patient summary
  API-->>Web: Patient (no record timeline)
  Doctor->>Web: Request access
  Web->>API: POST /access-requests (demo doctor header)
  API->>Store: Append PENDING request + audit entry
  Patient->>Web: Review requester, purpose, scope, duration
  Web->>API: POST /access-requests/:id/approve with selected record IDs
  API->>Store: Validate patient, request state and selected scope
  API-->>Web: ACTIVE request
  Doctor->>Web: View approved records
  Web->>API: GET /shared-records/:consentId
  API->>Store: Check actor, grant, clinic, purpose, expiry and scope
  API-->>Web: Authorized records only
```

### Patient onboarding sequence (implemented subset)

```mermaid
sequenceDiagram
  actor Clinic
  participant Web as Clinic portal
  participant API as NestJS API
  participant Store as In-memory store
  Clinic->>Web: Enter name, age, location, phone
  Web->>API: POST /patients
  API->>API: Require name and location
  API->>Store: Generate demo ID, mask phone, append patient
  API->>Store: Append PATIENT_REGISTERED audit entry
  API-->>Web: Return patient object and ID
  Note over Web,Store: No identity verification, duplicate check, or durable write
```

### Lab report lifecycle (current limited flow)

```mermaid
sequenceDiagram
  actor Lab
  participant Web as Lab portal
  participant API as NestJS API
  participant Store as In-memory store
  Lab->>Web: Enter patient ID, title and text summary
  Web->>API: POST /lab-reports
  API->>Store: Append LABORATORY record and audit entry
  API-->>Web: Return record
  Note over Lab,Store: No order linkage, file upload, actor check, or publication workflow
```

The consent sequence above is the current implemented request/approval/read sequence. Login OTP and direct consent approval are deliberately distinct; see [08 Consent and privacy](08-consent-and-privacy.md).

### A–E: Registration, identity, organizations, search

**A Patient registration — PARTIAL.** Clinic portal submits name, age, location, and a phone value to `POST /patients`. The API assigns an ID from current list length and stores a masked phone. No email/mobile verification, durable write, idempotency, or onboarding notification follows. Expected demo state is a new in-memory patient.

**B Identity verification — NOT IMPLEMENTED.** `emailVerified` is a data field, but registration does not verify it. Login OTP verifies a login challenge for a known account, not patient identity.

**C Duplicate resolution — NOT IMPLEMENTED.** There is no matching, duplicate score, merge, or resolution workflow. Name search returns all exact name matches; doctor UI reports ambiguity and requests an ID.

**D Clinic/doctor onboarding — NOT IMPLEMENTED.** Demo clinic and doctor accounts are initialized in code. No provider registration verification, staff invite, or membership administration exists.

**E Patient lookup — PARTIAL.** Doctor page calls `GET /patients/:query`; the endpoint supports exact patient ID or exact case-insensitive full name. No typeahead or fuzzy search. Lookup returns demographic fields, but not the timeline. The endpoint itself does not require authenticated doctor identity.

### F–I: Records and diagnostics

**F Medical record creation — PARTIAL.** `POST /consultations` appends a record and audit entry. The endpoint trusts client-supplied patient ID, clinician, title, and summary; it has no actor authorization or schema validation.

**G Prescription — PARTIAL.** `POST /prescriptions` appends a medication record. It is not a structured prescription/medication model, has no prescribing authorization, pharmacy fulfillment, or durable transaction.

**H Test ordering — NOT IMPLEMENTED.** There is no diagnostic order entity or route.

**I Lab report — PARTIAL.** `POST /lab-reports` appends a text summary. The lab page calls this endpoint without a demo actor header. There is no uploaded file, order linkage, publication consent, result validation, or provider membership check.

### J–R: Consent

**J Request.** Doctor UI submits a request with fixed demo doctor, clinic, purpose, categories, and 24-hour duration. API verifies the demo actor is a doctor matching requester and clinic; requires patient and scope; appends a `PENDING` request and audit event. It returns `notification: IN_APP_DEMO`. This is not email delivery.

**K–L Consent OTP — NOT IMPLEMENTED.** Consent approval does not send or require OTP. Separate login OTP routes create an in-memory challenge, apply HMAC, five-minute expiry and a five-attempt ceiling. With `DEMO_EMAIL_INBOX=true`, the API exposes fixed test OTP `482731`; no email adapter sends it.

**M–O Approval.** Patient request list is restricted by patient actor and patient ID. Approval requires `PENDING` status, patient ownership, and one or more selected record IDs inside the requested IDs/categories. It clears category scopes after converting approval to selected records. Sensitive categories require exact selected record ID at the read-policy layer. No SQL transaction is used.

**P Rejection.** Patient identity is checked, then status is set to `REJECTED` and an audit entry added. The route does not require current status to be `PENDING`.

**Q Expiry.** Consent checks compare current time with grant dates. State transition to `EXPIRED` is attempted in the shared-record route, but an expired grant may be rejected by the policy before reaching that state update. Expiry is not a scheduled job.

**R Revocation.** Patient-owned revoke route sets `REVOKED`, removes a Map cache entry, and audits. Shared reads re-check in-memory consent each time; the Map cache is not used to serve reads. No server-persisted or cross-instance revocation exists.

### S–Z: Safety, accountability, exceptional flows

**S Unauthorized access.** Shared-record denials are added to in-memory audit for per-record policy failures. Some early errors (e.g. unknown consent ID) return before audit. `GET /audit` is not protected.

**T Correction.** The original author (doctor or lab actor) can request a correction with a reason. The route marks the original superseded and appends a new version-like record. It sets approver equal to correcting actor; no separate approval, durable history, or notifications.

**U–V Incidents.** `POST /incidents` requires a demo actor and description/category, creates an open in-memory incident, and leaves `liabilityAssigned=false`. No status update, investigation, or resolution endpoint exists. Prescription, dispensing, and lab error categories are distinct strings.

**W Guardian/caregiver, X break-glass, Y offline sync, Z notification retries — NOT IMPLEMENTED.** No representative API, authorization model, outbox worker, or retry queue exists.

## Persisted data and events

For all current flows: database changes = none; state changes occur in process memory; event publication = none. Prisma schema and SQL migration files are design artifacts, not runtime persistence. See [database design](06-database-design.md) and [event architecture](10-event-driven-architecture.md).
