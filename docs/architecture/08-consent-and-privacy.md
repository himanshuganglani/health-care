# Consent and Privacy Architecture

## Enforced behavior

The API uses PostgreSQL as the authority for users, sessions, clinic membership, access requests, consent grants, and medical records. Redis is not used for consent or record reads.

- A patient session can read its linked patient's timeline.
- Doctor search returns patient ID/name only. It does not retrieve or expose record names, categories, or record existence.
- A clinic or lab account cannot read a patient timeline through search or patient-record routes.
- A doctor request is tied to the authenticated user and an active clinic membership; caller-supplied requester labels are ignored.
- The patient explicitly selects record IDs and presses Approve. OTP verification only authenticates a login and never creates consent.
- A grant stores exact record IDs, requester, clinic, purpose, start and expiry. Sensitive categories can be read only when the patient selected those exact record IDs.
- Each doctor shared-record read loads the current grant and membership from PostgreSQL, validates requester/clinic/purpose/time/scope, and returns only the current versions in scope.
- Revocation is persisted and checked against PostgreSQL on every later read. There is no cache path that can bypass it.
- If PostgreSQL/consent lookup fails, the protected read does not fall back to cached or in-memory consent.

The categories are `GENERAL`, `LABORATORY`, `MEDICATION`, `MENTAL_HEALTH`, `HIV_RELATED`, `SEXUAL_REPRODUCTIVE_HEALTH`, and `OTHER_SENSITIVE`. Requests can include categories, a record-date range, and duration. The patient sees the request identity and scope, and selects exact records from their own timeline.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING: authenticated doctor requests access
  PENDING --> APPROVED: patient selects records and approves
  PENDING --> REJECTED: patient rejects
  APPROVED --> REVOKED: patient revokes
  APPROVED --> EXPIRED: expiry observed by read/request endpoint
  REJECTED --> [*]
  REVOKED --> [*]
  EXPIRED --> [*]
```

The request, grant and grant-record rows, and patient audit event are persisted transactionally. A grant is active only for its approved exact record IDs. Subsequent reads validate the stored purpose through `x-purpose`; it must match the request's purpose.

## Authorization sequence

```mermaid
sequenceDiagram
  actor Doctor
  actor Patient
  participant API
  participant DB as PostgreSQL
  Doctor->>API: Search patient ID/name
  API->>DB: Return minimal patient identity
  Doctor->>API: Request purpose, categories/date range, duration
  API->>DB: Validate session/membership; store PENDING request and outbox event
  Patient->>API: Select exact records and approve
  API->>DB: Transactionally persist ACTIVE grant, exact record IDs and audit event
  Doctor->>API: GET shared-records with purpose
  API->>DB: Re-read membership, grant, expiry and selected record versions
  API-->>Doctor: Approved current records only
  Patient->>API: Revoke grant
  API->>DB: Persist REVOKED status and audit event
  Doctor->>API: Read again
  API->>DB: Re-read revoked grant
  API-->>Doctor: Denied
```

The record read uses `authorizeRecordRead()` and a fresh database result. The policy checks authenticated doctor role, active membership, requester, clinic, active status, patient, time, purpose, exact record/category scope, and explicit sensitive-record selection. The persistence layer does not call Redis or use a cached grant.

## OTP and consent

Passwordless email OTP is a login challenge stored separately from consent. Codes are cryptographically generated, HMAC-hashed with a configured pepper, expire after five minutes, have a five-attempt ceiling, and use a database-backed send limit. OTPs and session tokens are not stored in audit details. The demo adapter returns a test code to the demo UI and clearly does not send email. A configured production HTTP email provider must confirm `{ "accepted": true }` before delivery is reported as confirmed.

Consent approval itself is direct patient action while signed in. There is no consent OTP endpoint and no automatic approval after login OTP verification.

## Revocation, expiry and caching

Every doctor read is authorized against PostgreSQL at request time. Revoked or expired grants are denied; observed expiry is persisted and audited. No record read or consent authority is cached in Redis. Existing data copied or viewed before revocation cannot be recalled by this application.

## Audit and notifications

The API records request, notification, approval/rejection, record-read, unauthorized access, revoke/expiry, correction, and incident events. Audit details avoid OTPs, passwords, tokens, record titles, and record summaries.

Outbox events for approval, revocation, and clinical correction are stored transactionally. There is no background outbox dispatcher yet, so those events are not evidence of email/SMS delivery. Access-request email is attempted directly only when the patient has a verified email; demo mode is in-app only. No SMS provider exists.

## Remaining privacy limitations

- A clean isolated PostgreSQL database was migrated and seeded, and `tests/api.integration.test.ts` covers HTTP request, patient-selected approval, exact record reads, sensitive-record exclusion, inactive/cross-clinic membership, and immediate revocation against the database. The existing revoked consent history also remained available after one API-container restart. Unit/controller tests still use mocked Prisma for additional expiry and policy cases; no multi-process/concurrent revocation test exists.
- Mobile/SMS notification, notification retries/dispatcher, and clinic-specific non-doctor authorization policies need additional implementation.
- Data already downloaded by an authorized recipient cannot be recalled.
- The demo UI uses a seeded patient record set and does not provide production identity proofing or operational incident response.
