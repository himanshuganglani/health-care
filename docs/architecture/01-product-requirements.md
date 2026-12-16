# Product Requirements

## Problem statement

SehatLink explores a patient-controlled way to make health information available across care settings. The intended product problem is continuity of care while limiting disclosure to a chosen provider, purpose, and record scope. This repository contains fictional seed data and no evidence of clinical deployment or measured patient outcomes.

## Users and needs

| Persona | Need | Current prototype support |
|---|---|---|
| Patient | See own timeline; decide what to share; revoke sharing | Authenticated patient timeline, review/select/approve/reject/revoke, correction history and error reporting |
| Doctor | Find patient, request access, view approved records | Minimal ID/name search, clinic-bound request, consent-protected shared-read and version history |
| Clinic administrator | Register patients and manage staff | Clinic-member patient-profile registration; no staff or membership administration UI |
| Diagnostic centre | Publish a report to the patient's record | Authenticated lab membership can create a text-summary record; no file upload or order lifecycle |
| Hospital | Coordinate multidisciplinary care | Not implemented |
| Pharmacist | Confirm dispensing and report dispensing errors | Incident categories exist; pharmacy workflow not implemented |
| Caregiver / guardian | Act for a patient with appropriate authority | Not implemented |

Seeded users and memberships are stored in the database; this is demo account setup, not real provider or patient identity proofing.

## Objectives and current status

1. Make patient-owned records available in the patient portal — implemented in API/UI; exercised against the local seeded PostgreSQL stack.
2. Keep doctor history private until explicit patient grant — enforced by authenticated API routes and exact record grants; mocked controller tests pass.
3. Give the patient visibility into requester, clinic, purpose, scope and duration — implemented in patient UI.
4. Restrict doctor reads to active membership, requester, purpose, time and exact scope — enforced in the shared-read controller; real database test remains.
5. Preserve correction history and report incidents without automatically assigning liability — version and incident code implemented; notifications and governance remain incomplete.

## Functional requirements

| Requirement | Status | Evidence / gap |
|---|---|---|
| Patient profile registration | PARTIALLY_IMPLEMENTED | Active clinic account; duplicate resolution and identity verification absent |
| Patient ID or full-name lookup | IMPLEMENTED | Doctor search returns ID/name only; duplicate names return 409 |
| Patient-owned timeline | IMPLEMENTED_AND_TESTED (mocked) | Patient session ownership check |
| Access request and explicit approval | IMPLEMENTED_AND_TESTED (mocked) | PostgreSQL request/grant transaction; patient selects exact IDs; no consent OTP |
| Sensitive record protections | IMPLEMENTED_AND_TESTED (mocked) | Categories and exact selected-record checks |
| Passwordless email login | PARTIALLY_IMPLEMENTED | Separate login OTP challenge and configurable HTTP email provider; delivery not live-tested |
| Clinical correction | IMPLEMENTED_AND_TESTED (mocked) | New persisted version and correction audit; no independent approval policy |
| Incident reporting/resolution | PARTIALLY_IMPLEMENTED | Categories, report, responsible-provider resolution; investigation workflow absent |
| Lab ordering, document upload, pharmacy dispense | NOT_IMPLEMENTED | No order, file, or dispensing workflow |
| ABDM interoperability | NOT_IMPLEMENTED | Status route reports no connected sandbox |

## Non-functional requirements

Production needs verified identity, durable and reviewed database operations, tenant isolation, privacy by default, auditable access, operational recovery, accessibility, localization, and security testing. The prototype is not approved for real patient data or clinical use; live migration, backup/restore, production TLS/secrets, regulatory, and availability controls remain unverified or absent.

## MVP boundary and success measures

The current demo covers seeded fictional users/records, role portals, patient-selected consent, and version/incident flows. Official ABDM/ABHA, guardians, emergency break-glass, offline sync, diagnostic orders, pharmacy dispensing, real SMS, a background notification dispatcher, and clinical operations are out of scope.

Proposed measures include request-to-decision completion, patient comprehension, denied unauthorized reads, time to revoke, record match error, correction turnaround, and confirmed notification delivery. No product analytics are wired.
