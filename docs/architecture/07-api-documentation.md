# API Documentation

## Conventions and authentication

The NestJS API listens on `API_PORT` (default 4000); Next.js rewrites `/api/*` to it. Swagger UI is at `/docs`. Protected routes require the `sehatlink_session` HttpOnly cookie issued by login. The API stores only a SHA-256 hash of the opaque session token. Client-supplied identity headers are not used.

The current controller performs manual request validation; it does not install a global `ValidationPipe` or use class-validator DTOs. Error responses use NestJS HTTP exceptions. Public routes are health checks, login/OTP, and adapter status; application routes require a live persisted session.

## Route inventory

| Method and path | Purpose / request | Authentication and authorization |
|---|---|---|
| `GET /health` | Liveness JSON | Public |
| `GET /health/ready` | PostgreSQL readiness probe | Public; executes `SELECT 1` |
| `GET /metrics` | Prometheus metrics | Public |
| `POST /auth/login` | `{username,password}` | Public; verifies bcrypt hash and issues cookie |
| `POST /auth/passwordless/send-otp` | `{email}` | Public; verified account only, HMAC challenge, expiry and rate limit |
| `POST /auth/passwordless/verify-otp` | `{email,otp}` | Public; one-time verification then session cookie |
| `GET /auth/session` | Current user and active clinic memberships | Session required |
| `POST /auth/logout` | Revoke current session | Session required |
| `GET /patients` | Own patient profile only | Patient session |
| `GET /patients/:id` | ID or exact full-name search; returns ID/name only | Patient may read own identity; active doctor/provider membership for search |
| `GET /patients/:id/records` | Current timeline and versions | Matching patient session only |
| `POST /patients` | `{name,age,location,email?}` | Active clinic member; does not create medical records |
| `POST /consultations` | `{patientId,title,summary,clinicId?}` | Doctor with active clinic and professional membership |
| `POST /prescriptions` | `{patientId,title,summary,clinicId?}` | Doctor with active clinic and professional membership |
| `POST /lab-reports` | `{patientId,title,summary,clinicId?}` | Lab with active clinic and professional membership |
| `POST /access-requests` | patient, clinic, purpose, categories, optional record date range and duration | Doctor; server derives requester identity and checks current clinic membership |
| `GET /access-requests` | Current patient's or doctor's requests | Patient sees own; doctor sees own |
| `GET /patients/:id/access-requests` | Patient request list | Matching patient session |
| `POST /access-requests/:id/approve` | `{recordIds:[...]}` | Matching patient; pending request only; exact selected records are persisted as a grant |
| `POST /access-requests/:id/reject` | No body | Matching patient; pending request only |
| `POST /consents/:id/revoke` | No body | Matching patient; revocation read from PostgreSQL on later reads |
| `GET /shared-records/:consentId` | Current authorized records | Doctor; active membership, requester, clinic, purpose, time window and exact record scope are checked |
| `GET /shared-records/:consentId/records/:recordId/versions` | Provenance and version history | Same authorization as shared record read; record must be in grant |
| `GET /patients/:id/corrections` | Patient correction history | Matching patient session |
| `POST /records/:id/correction-request` | `{reason,proposedTitle?,proposedSummary?}` | Responsible doctor/lab author with active membership; creates a new version |
| `POST /incidents` | `{recordId,category,description,consentId?,purpose?}` | Patient owner, responsible author, or doctor with a current exact-record grant |
| `PATCH /incidents/:id/resolve` | `{status,resolutionNotes}` | Responsible provider with active membership |
| `GET /patients/:id/access-history` | Patient's audit entries | Matching patient session |
| `GET /audit` | Current patient's audit entries | Patient session |
| `GET /abdm/status` | Adapter connection status | Public; reports no external sandbox connection |

Clinic users can register patient profiles; labs can create laboratory reports. Neither clinic nor lab roles can read patient timelines through search. The removed AI summary endpoint must not be reintroduced without the same record authorization checks.

## Representative requests

After signing in, use the browser's session cookie. Do not send a demo identity header.

```http
POST /access-requests
Content-Type: application/json
Cookie: sehatlink_session=<opaque-session-cookie>
```

```json
{
  "patientId": "SL-10024",
  "clinicId": "clinic-b",
  "purpose": "Second opinion",
  "categories": ["GENERAL", "LABORATORY", "MEDICATION"],
  "recordFrom": "2026-01-01",
  "recordThrough": "2026-12-31",
  "durationHours": 24
}
```

The response has `PENDING` status and a notification status. Possible request-email statuses include `EMAIL_CONFIRMED`, `DEMO_ONLY_NO_EMAIL_SENT`, `NO_VERIFIED_EMAIL`, and `EMAIL_DELIVERY_FAILED`. A `DEMO_ONLY` status never means email was sent.

The patient reviews the request in the portal and selects exact record IDs from their own timeline:

```http
POST /access-requests/{requestId}/approve
Content-Type: application/json
Cookie: sehatlink_session=<patient-session-cookie>
```

```json
{"recordIds":["rec-003"]}
```

Approval and creation of the grant/record-scope rows occur in one database transaction. Sensitive records are included only as individually selected record IDs. OTP verification is an authentication action; it does not approve any access request.

For a doctor shared read, send the exact stored purpose in `x-purpose`. A mismatch, expired/revoked grant, wrong requester or inactive clinic membership denies access. The API has no Redis record-read cache.

## OTP and email behavior

Login OTP challenges are separate from consent and use secure random codes, HMAC hashing with `OTP_HMAC_PEPPER`, a five-minute expiry, up to five attempts, and a database-backed send limit of five requests per 15 minutes. OTP values are not audited. With `DEMO_EMAIL_INBOX=true`, the API returns a random test code to the demo UI and explicitly reports `DEMO_ONLY`; no email is sent.

Production email requires `DEMO_EMAIL_INBOX=false`, `EMAIL_PROVIDER_URL`, `EMAIL_PROVIDER_API_KEY`, and `EMAIL_FROM`. A successful provider response must contain JSON `{ "accepted": true }` before the API reports confirmed delivery. There is no SMS adapter. Access-request emails go only to a patient email marked verified.

## Errors and limits

Expected statuses include 400 for malformed scope/input, 401 for missing/invalid session or OTP, 403 for role/scope denial, 404 for absent patient/request/grant, 409 for ambiguous name or invalid state transition, and 429 for OTP limits. Not all edge cases have a shared error DTO.

The API enforces OTP send/attempt limits but does not yet include a general HTTP rate limit, request idempotency keys, pagination, a background outbox dispatcher, or full OpenAPI DTO annotations. Treat Swagger as a development reference, not a versioned external contract.

The opt-in HTTP integration suite at `tests/api.integration.test.ts` verifies missing-session denial, patient ownership, minimal doctor search, no access before approval, exact selected-record reads, sensitive-record exclusion when not selected, active/inactive and cross-clinic membership, immediate revocation, correction ownership/versioning, and incident-resolution authorization against PostgreSQL. It does not claim coverage of every request validation edge case or external provider.
