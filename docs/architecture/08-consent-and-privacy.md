# Consent and Privacy Architecture

## Implemented behavior

Records are held in memory. Patient timeline reads require a patient demo actor whose `patientId` matches the path. Doctor lookup does not return the timeline. Shared reads call `authorizeRecordRead()` for every patient record and only include allowed records. Focused policy tests cover no-consent denial, OTP-not-consent, exact scope, sensitive scope, clinic mismatch, expiry, revocation, and cached-data bypass.

The UI approval flow is direct: patient reviews requester, clinic, purpose, requested categories, expiry, and selects records. Consent OTP is not part of this flow. Login OTP is separate and does not create consent.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING: doctor creates request
  PENDING --> ACTIVE: patient explicitly approves selected record IDs
  PENDING --> REJECTED: patient rejects
  ACTIVE --> REVOKED: patient revokes
  ACTIVE --> EXPIRED: expiry observed on read path
  REJECTED --> [*]
  REVOKED --> [*]
  EXPIRED --> [*]
```

The diagram reflects intended statuses. Runtime request state is in an in-memory object; expiry does not run as a background transition.

## Authorization sequence

```mermaid
sequenceDiagram
  actor Doctor
  participant API
  participant Policy as authorizeRecordRead
  participant Store as In-memory request and records
  Doctor->>API: GET shared-records/:requestId
  API->>Store: Resolve request, actor, records
  loop each record
    API->>Policy: actor + consent + record + purpose
    Policy->>Policy: role, clinic, requester, status, time, scope, sensitivity
    Policy-->>API: allow / deny
  end
  API-->>Doctor: authorized records only, else 403
```

`authorizeRecordRead()` fails closed for absent actor, service-unavailable flag, wrong role, missing/invalid membership, no active consent, clinic/requester mismatch, expired grant, purpose mismatch, out-of-scope record, or non-explicit sensitive record. The API caller currently hard-codes `consentServiceAvailable=true` and `membershipActive=true`; the helper's fail-closed parameters are not connected to external services.

## Scope and sensitive categories

The declared categories are `GENERAL`, `LABORATORY`, `MEDICATION`, `MENTAL_HEALTH`, `HIV_RELATED`, `SEXUAL_REPRODUCTIVE_HEALTH`, and `OTHER_SENSITIVE`. Sensitive classes require an exact record ID in the grant. Approval accepts only records belonging to the patient and within requested IDs/categories, then stores selected IDs. Category and record date-range semantics are not persisted as a separate grant object.

## Revocation and cache

Revocation immediately changes the in-memory status and deletes a Map entry. Shared reads do not serve from that Map; they evaluate the current request object again. This provides same-process subsequent-read denial in the demo. There is no Redis integration, durable revocation, cross-replica consistency, or control over copies already viewed/downloaded.

### Login OTP versus consent approval

```mermaid
sequenceDiagram
  actor User
  participant API
  participant Challenge as In-memory login challenge
  User->>API: POST /auth/passwordless/send-otp
  API->>Challenge: Store HMAC, expiry and attempt count
  API-->>User: Demo response (fixed code only in demo mode)
  User->>API: POST /auth/passwordless/verify-otp
  API->>Challenge: Verify, increment attempts, consume on success
  API-->>User: Demo token and role
  Note over User,API: This authenticates the demo account only
  User->>API: POST /access-requests/:id/approve with selected record IDs
  API-->>User: Active grant after patient authorization
  Note over User,API: No consent OTP endpoint or second OTP is used
```

### Revocation sequence (same-process behavior)

```mermaid
sequenceDiagram
  actor Patient
  actor Doctor
  participant API
  participant Store as In-memory request
  Patient->>API: POST /consents/:id/revoke
  API->>Store: Set status REVOKED; delete nominal Map entry
  API-->>Patient: Revoked status
  Doctor->>API: GET /shared-records/:id
  API->>Store: Read current request status
  API-->>Doctor: 403; no authorized records returned
```

## Privacy gaps and assumptions

- Several unrelated routes expose patient objects or audit data without actor authentication (`GET /patients`, `GET /patients/:id`, `GET /audit`, AI summary).
- Demo identity headers are forgeable; frontend hard-codes actor IDs.
- Access-request fields such as requester name/clinic are partly client-supplied; server checks IDs against the fixture but not the labels.
- Date range applies to grant start/end, not a separately validated record-date range.
- Consent and audit state are lost on restart; approval is not database-transactional.
- No record-level access check is applied to clinic/lab writes.
- No consent-notification provider or delivery receipt exists.
- There is no patient-facing evidence that a provider actually opened or exported a record beyond an in-memory denial audit.

Production needs authenticated principals, authoritative provider membership, persistent transactions, minimized lookup responses, durable audit, integration tests, and explicit handling for data already disclosed. Do not claim Redis revocation invalidation: Redis is not used.
