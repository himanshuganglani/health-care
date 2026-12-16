# Consent and Security Design

Retrieval requires:
1. Authenticated user.
2. Valid doctor identity and active clinic membership.
3. Consent associated with that doctor and clinic.
4. `ACTIVE` consent status.
5. Expiry not reached.
6. Record explicitly present in consent scope.

Revocation invalidates the cache key and subsequent retrieval checks the authoritative state. Consent approval does not require a separate OTP when the patient is already authenticated in their portal. Passwordless login remains a separate OTP challenge.

## Privacy implementation
- Doctor patient search returns identity data only and never a timeline.
- Patient timeline access requires the authenticated patient.
- Shared-record retrieval requires a valid doctor, active clinic membership, active consent, exact record/category scope and purpose match.
- Sensitive categories require an exact record ID; category-level consent alone does not reveal or unlock HIV, mental-health or reproductive-health records.
- Redis is only a cache and revocation deletes the cache entry. The backend policy rechecks authoritative consent state.
- Consent approval is an explicit action by the authenticated patient and saves only selected record IDs.
- Passwordless login OTP is separate from consent and is not treated as consent.

## Threat model
- Replay: consent requests transition out of `PENDING` on approval/rejection; further decisions are denied.
- Broken object-level authorization: record IDs are checked against consent scope.
- Revocation bypass: cache invalidation plus authoritative check.
- Credential exposure: environment variables and secret templates.
- Telemetry leakage: patient fields and OTP values are not placed in audit or metric labels.
