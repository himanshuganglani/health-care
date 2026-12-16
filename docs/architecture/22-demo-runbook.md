# Live Demo Runbook

## Preconditions

Use fictional local data only. From the project root:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. API: `http://localhost:4000`; Swagger: `http://localhost:4000/docs`. `npm run dev` sets `DEMO_EMAIL_INBOX=true`. In-memory requests, corrections, and records reset when the API restarts.

## Demo accounts

| Role | Username | Password |
|---|---|---|
| Patient | `sunita` | `sunita123` |
| Doctor A | `doctor-a` | `doctor123` |
| Doctor B | `doctor-b` | `doctor123` |
| Clinic | `clinic` | `clinic123` |
| Lab | `lab` | `lab123` |

These are public demo fixture credentials, not production credentials.

## Ten-minute scenario

| Minute | Action | Expected outcome |
|---:|---|---|
| 0–1 | Sign in as clinic; register a fictional patient | API returns a generated SehatLink ID; no identity verification is performed |
| 1–2 | Sign in as lab; submit a text summary for `SL-10024` | Lab portal reports submission; this is not a binary file upload or verified lab publication |
| 2–3 | Sign in as doctor B; search `SL-10024` or `Sunita Devi` | Patient match appears; doctor timeline remains empty before consent |
| 3–4 | Send access request | Patient portal gets an in-app pending request; requester/purpose/scope/duration visible |
| 4–6 | Sign in as Sunita; review and select only the general/lab/medication records to share; approve | Grant becomes active for selected records. **No consent OTP is sent or required.** |
| 6–7 | Return as doctor; click “View approved records” | Only records covered by that active grant are returned |
| 7–8 | Confirm the HIV-related seeded record remains hidden when it is outside the grant | The standard doctor UI excludes sensitive categories. To demonstrate explicit opt-in, create a custom request that includes the sensitive category/record, then let the patient choose it; do not imply this is configurable in the current doctor form |
| 8–9 | As patient, revoke the grant; as doctor, retrieve again | Subsequent shared-record read is denied in the same API process |
| 9–10 | Show correction/incident audit via API or explain limitations | Optional correction endpoint can preserve old content in memory; incident creation does not assign liability |

## OTP clarification

The prompt for this demo may request a consent OTP, but the implemented consent flow intentionally uses direct approval by the authenticated patient. Do not claim a consent OTP is delivered.

The separate login OTP API can be demonstrated manually:

```bash
curl -sS -X POST http://localhost:4000/auth/passwordless/send-otp \
  -H 'content-type: application/json' \
  -d '{"email":"sunita@example.test"}'
```

With the demo flag, the API response includes fixed test code `482731`; no email is sent. Verify through `/auth/passwordless/verify-otp`. The web login screen currently uses username/password and does not call these endpoints.

## Optional correction and incident API calls

Use a seeded record and its original demo author. This mutates only in-memory demo state:

```bash
curl -sS -X POST http://localhost:4000/records/rec-001/correction-request \
  -H 'content-type: application/json' \
  -H 'x-demo-user-id: demo-doctor-a' \
  -d '{"reason":"Correct a fictional note","proposedSummary":"Corrected fictional summary"}'
```

The correction route marks the old object superseded and appends a new object; this is not durable database immutability. Incidents have no resolution route.

## Screenshot checkpoints

1. Doctor search with empty authorized timeline.
2. Patient pending request showing requester, clinic, purpose, scope and duration.
3. Patient record selection and explicit approval.
4. Doctor authorized timeline with only approved entries.
5. Patient revoked state and doctor denial.

## Known demo limitations

No verified identity, real email/SMS, consent OTP, persistent database, document upload, diagnostic orders, official ABDM, real AI, separate approver, durable audit, or reliable cross-replica behavior. Use `npm test` and `npm run typecheck` for local checks.
