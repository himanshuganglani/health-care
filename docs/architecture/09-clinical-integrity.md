# Clinical Record Integrity and Accountability

## Current record representation

Runtime records are TypeScript objects in memory with ID, patient, type, title, summary, date, clinician, sensitivity, original author, clinic, status, version, and optional correction fields. The Prisma schema separately declares `MedicalRecord`, `RecordVersion`, and `RecordCorrection`; those are not used by the API.

## Correction flow

```mermaid
sequenceDiagram
  actor Author
  participant API
  participant Store
  Author->>API: POST /records/:id/correction-request (reason, proposed fields)
  API->>Store: Resolve demo actor and original record
  API->>API: Require doctor/lab role, matching originalAuthorId, reason
  API->>Store: Mark original SUPERSEDED; append new record version
  API->>Store: Append correction metadata and audit entry
  API-->>Author: Corrected record
```

The content of the original object is retained, and a new object is appended with an incremented version. However, the original status is mutated, state is in memory, and no database immutability or append-only audit is enforced. `approvingUserId` is set to the correcting actor, so there is no independent approver workflow. The separate `correctClinicalRecord()` policy helper is tested, but the controller does not use it.

## Provenance and authorization gaps

The correction route checks actor role and original author ID but does not check the actor's current clinic membership, active status, patient consent, or existing record state. It accepts a lab actor only if that actor matches `originalAuthorId`. Other write endpoints accept clinician labels from the request body and do not authenticate the actor. No notifications are sent to patients or providers.

## Incidents

`POST /incidents` records a reporter, category, description, status `OPEN`, `liabilityAssigned=false`, and timestamp. Categories distinguish prescription, dispensing, wrong medication/dosage/patient, lab result, and report errors. There is no resolution endpoint, responsible investigator, link validation, impact/recall workflow, or notification. The API does not automatically assign liability.

## Target clinical accountability

Recommended workflow (not implemented):

1. Link the record to a verified author/provider and encounter.
2. Preserve the issued version and content hash in durable append-only history.
3. Record a correction request, reason, responsible author, and explicit approval policy.
4. Publish a superseding version with previous-version reference, effective time, and actor attribution.
5. Notify affected patient and previously authorized recipients without re-disclosing the record.
6. Track prescription, dispensing, and laboratory incidents separately through investigation and resolution.

No clinical/legal liability determination is made by this documentation.
