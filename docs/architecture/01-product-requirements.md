# Product Requirements

## Problem statement

SehatLink explores a patient-controlled way to make health information available across care settings. The intended product problem is continuity of care while limiting disclosure to a chosen provider, purpose, and record scope. This is a product hypothesis; this repository contains fictional seed data and no evidence of clinical deployment or measured patient outcomes.

## Users and needs

| Persona | Need | Current prototype support |
|---|---|---|
| Patient | See own timeline; decide what to share; revoke sharing | Patient page, pending request review, explicit record selection and revoke |
| Doctor | Find patient, request access, view approved records | Doctor page and consent-protected shared-record route; patient lookup accepts ID or exact full name |
| Clinic administrator | Register patients and manage staff | Static dashboard and registration form; no staff or clinic-membership administration |
| Diagnostic centre | Publish a report to the patient's record | Text-only lab report form; no file upload, order lifecycle, or provider authorization |
| Hospital | Coordinate multidisciplinary care | Not implemented |
| Pharmacist | Confirm dispensing and report dispensing errors | Not implemented |
| Caregiver / guardian | Act for a patient with appropriate authority | Not implemented |

Personas are product-design roles, not independently authenticated roles. Accounts and organizations are hard-coded in `server/main.ts`.

## Objectives

1. Make patient-owned records available in the patient portal.
2. Keep the doctor timeline empty until an explicit patient grant is active.
3. Give the patient visibility into requester, purpose, scope, and duration.
4. Restrict a doctor read to the approved request scope, clinic, requester, purpose, and expiry.
5. Preserve correction history and report clinical incidents without automatically assigning liability.

Objectives 1–4 have demo implementations and focused policy tests; persistence, real identity, and production enforcement remain gaps. Objective 5 is only partially implemented in memory.

## Functional requirements and status

| Requirement | Status | Evidence / gap |
|---|---|---|
| Patient registration | PARTIALLY_IMPLEMENTED | `POST /patients`; minimal fields, no verification or duplicate resolution |
| Patient ID or full-name lookup | IMPLEMENTED_AND_TESTED | `GET /patients/:id`; exact, case-insensitive name matching; ambiguous name returns 409 |
| Patient-owned timeline | IMPLEMENTED_AND_TESTED | `GET /patients/:id/records` checks patient role/ownership |
| Access request and explicit approval | IMPLEMENTED_AND_TESTED | API and patient UI; requests are memory-only; no consent OTP |
| Per-record and sensitive-category limits | IMPLEMENTED_AND_TESTED | Policy helper and tests; approval yields selected record IDs |
| Passwordless login | PARTIALLY_IMPLEMENTED | Login OTP API only; primary login UI remains username/password; no real delivery adapter |
| Clinical correction | PARTIALLY_IMPLEMENTED | Original-author correction route and version-like copies; no persistence or notification |
| Incident reporting | PARTIALLY_IMPLEMENTED | In-memory create endpoint; no investigation/resolution flow |
| Lab ordering, document upload, pharmacy dispense | NOT_IMPLEMENTED | No order, file, or dispense model/route |
| ABDM interoperability | NOT_IMPLEMENTED | Status route explicitly says adapter is not connected |

## Non-functional requirements

Production requirements should include durable transactions, tenant isolation, verifiable identity, privacy by default, auditable access, operational recovery, accessibility, localization, and security testing. The prototype does not meet production availability, durability, regulatory, encryption-at-rest, or scale objectives.

## MVP boundary

The current demo MVP is a single fictional patient and predefined actors, portal pages, an in-memory consent workflow, and a policy helper. Do not equate scaffolded Compose services, Kubernetes manifests, Prisma models, or dependency packages with working integrations.

## Out of scope in the current repository

Official ABDM/ABHA flows, identity proofing, guardian authority, emergency break-glass, offline sync, order/result workflows, pharmacy dispensing, real notifications, production authentication, and clinical operations are not implemented.

## Success measures (proposed, not measured)

Track request-to-decision completion, patient comprehension of scope, unauthorized-read denial, time to revoke, record match error rate, correction turnaround, and notification delivery. Define baselines and consent-quality checks before setting targets; no product analytics are wired today.

## Adoption challenges

Identity matching, provider onboarding, data quality, patient literacy, language support, workflow fit, legal basis, integration agreements, and trust need validation with Indian patients and providers. The repository provides no field research or adoption evidence.
