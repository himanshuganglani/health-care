# CTPO Presentation Narrative

This is a concise presentation outline. Product opportunity is a hypothesis; implementation claims are bounded by the local prototype.

## Suggested slides

1. **Problem:** Care information is fragmented across provider workflows; continuity and patient choice are the product questions to validate.
2. **Why India:** Design for diverse clinics, diagnostics, patient identities, languages, and intermittent integration readiness; no market-size statistic is asserted here.
3. **Users:** Patients, doctors, clinics, diagnostic centres; pharmacists, hospitals, and caregivers are future personas.
4. **Solution concept:** Patient-owned health wallet with purpose-bound, scoped sharing.
5. **Patient journey:** Review requester, purpose, scope, duration; select records; approve/reject; revoke later.
6. **Doctor journey:** Search ID/full name; request access; only then retrieve approved records.
7. **Consent/privacy:** Backend policy checks active grant, requester, clinic, purpose, expiry, exact scope and sensitive category.
8. **Sensitive information:** Sensitive categories require exact record selection in the policy helper.
9. **Clinical accountability:** In-memory correction and incident prototypes preserve some provenance; production-grade immutable history is unfinished.
10. **Architecture today:** Next.js + one NestJS API + in-memory state.
11. **Data today:** Prisma describes a relational target; API does not use it and migrations are incomplete.
12. **Reliability:** Restart loses state; Compose dependencies are not connected; no availability claim.
13. **ABDM:** Status endpoint says not connected; integration is a roadmap item, not a capability.
14. **Adoption/business model:** Validate patient trust, provider workflow fit, onboarding and sustainable operating model with partners; no revenue model is implemented.
15. **Limitations:** Demo headers, plaintext fixture passwords, no real notification, no persistent database, no E2E suite.
16. **Roadmap:** P0 authentication/tenant access/data integrity; P1 workflows; P2 interoperability and events; P3 advanced access.
17. **Demo:** Use fictional data; show consent request, direct patient approval, scoped read and revoke denial.
18. **Decision ask:** Fund a security/data-model hardening phase and partner discovery before real data or external integration.

## Main journey diagram

```mermaid
sequenceDiagram
  actor Patient
  actor Doctor
  participant App as SehatLink demo
  Doctor->>App: Search patient ID or full name
  App-->>Doctor: Patient match; no medical timeline
  Doctor->>App: Request access for stated purpose/scope
  Patient->>App: Review and select record IDs
  Patient->>App: Explicitly approve
  Doctor->>App: Request approved records
  App-->>Doctor: Scope-limited records
  Patient->>App: Revoke
  Doctor->>App: Read again
  App-->>Doctor: Denied
```

## CTPO questions and evidence-based answers

| Challenge | Evidence-based answer |
|---|---|
| Is this production-ready for real patient data? | No. State is in memory; authentication and route enforcement are demo-level; migrations are inconsistent. |
| Is the consent flow official ABDM consent? | No. `/abdm/status` says the sandbox is not connected; local request flow is separate. |
| Does the patient need a consent OTP? | No. Current patient portal requires explicit approval after sign-in; login OTP is a separate API flow. |
| Is actual email/SMS sent? | No provider is configured; access request returns an in-app demo marker. |
| How is revocation enforced? | Same-process subsequent shared-record reads recheck active status; no distributed persistence is present. |
| Are records immutable? | The correction endpoint retains old content and appends a new object in memory, but it mutates status and is not durable/cryptographically immutable. |
| Why Kafka/Redis? | They are scaffolds only; no runtime usage. Their need should be justified after persistence/workflow requirements. |
| What does AI do? | No model call exists; the summary endpoint returns fixture-like text and fallback metadata. |
| What clinical liability does the system assign? | None automatically; incidents default `liabilityAssigned=false`. |
| What is the next investment? | Authentication and authorization, corrected migrations and durable consent, API integration tests, then provider workflow and interoperability discovery. |
