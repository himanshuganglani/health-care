# Clinical Record Integrity and Accountability

## Record creation and versioning

Consultation, prescription, and laboratory-report creation requires an authenticated clinical role plus active clinic membership and professional registration. The API creates a `MedicalRecord` and its first `RecordVersion` in PostgreSQL. Patient search does not reveal the record.

Version content is stored in `RecordVersion`; corrections create a new version with a content hash, correcting user, reason, and prior-version reference. The prior version's title/summary are not overwritten. Its lifecycle status changes to `SUPERSEDED`, while the record points to the new current version.

## Correction flow

```mermaid
sequenceDiagram
  actor Author
  participant API
  participant DB as PostgreSQL
  Author->>API: POST /records/:id/correction-request (reason, proposed fields)
  API->>DB: Verify session, original author and active clinic/professional membership
  API->>DB: Transactionally create version N+1 and correction history
  API->>DB: Mark prior version superseded and update current pointer
  API->>DB: Write audit and outbox event
  API-->>Author: New version and provenance
```

Only the responsible original doctor/lab author can amend the record. No independent approval policy is configured; `approvingUserId` remains unset. A healthcare organization must define when separate approval is required before using this as a clinical system.

Patients can view correction history; doctors can view version history only when the record is in an active exact-record grant. Outbox events are persisted, but a notification dispatcher is not implemented, so the patient/previously authorized users are not yet guaranteed an external notification.

## Incidents

`POST /incidents` distinguishes `PRESCRIPTION_ERROR`, `DISPENSING_ERROR`, `LABORATORY_ERROR`, wrong medication/dosage/patient, incorrect lab result/report, and other concerns. The patient, responsible author, or a doctor holding an active exact-record grant may submit a report. Incident creation is audited and starts `OPEN` with `liabilityAssigned=false`; the application does not automatically assign liability.

The responsible provider may mark an incident `RESOLVED` or `DISMISSED` with resolution notes. This transition is audited. A full investigation queue, assignment/recall workflow, patient status page, independent clinical review, and incident-notification dispatcher are not implemented.

## Provenance and remaining limits

Records carry original author, clinic, current version, and timestamp. Corrections persist the author/corrector/reason/previous version/new version. A PostgreSQL-backed HTTP test creates a record, verifies another provider is denied correction, and confirms the original version remains intact after the responsible author creates a correction. The same suite verifies patient incident creation and restricts incident resolution to the responsible provider. This is prototype evidence, not proof of regulatory compliance, clinical governance, or independent approval.
