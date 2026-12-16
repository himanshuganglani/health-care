# API Documentation

## Conventions and authentication

The NestJS app listens on `API_PORT` (default 4000); Next.js rewrites `/api/*` to it. Swagger UI is mounted at `/docs`. JSON shapes below are inferred from inline controller TypeScript and current responses; there are no class-validator DTOs or global validation pipe.

Authentication is inconsistent: `x-demo-user-id` is accepted on selected routes and resolved against hard-coded users. It is not a signed session. Routes marked **none** do not check an actor. A browser login response token is not validated by these routes.

## Route inventory

| Method and path | Purpose / request | Auth and current behavior |
|---|---|---|
| `GET /health` | Liveness JSON | None |
| `GET /health/ready` | Static dependency-status JSON | None; does not probe dependencies |
| `GET /metrics` | Prometheus metrics | None |
| `POST /auth/login` | `{username,password}` | None; compares in-memory demo credentials |
| `POST /auth/passwordless/send-otp` | `{email}` | None; in-memory login OTP challenge; demo OTP may be returned |
| `POST /auth/passwordless/verify-otp` | `{email,otp}` | None; challenge check then returns demo token/user |
| `GET /patients` | Returns all in-memory patients | Optional `x-demo-role` enum check only; no auth |
| `GET /patients/:id` | ID or exact full-name lookup | None; 404 no match, 409 duplicate name |
| `GET /patients/:id/records` | Patient timeline | `x-demo-user-id`; patient role and matching patient ID required |
| `POST /patients` | `{name,age,location,phone,email?}` | None; minimal required name/location |
| `POST /consultations` | `{patientId,title,summary,clinician}` | None; appends record |
| `POST /prescriptions` | `{patientId,title,summary,clinician}` | None; appends medication record |
| `POST /lab-reports` | `{patientId,title,summary,clinician}` | None; appends lab record; no file upload |
| `POST /records/:id/correction-request` | `{reason,proposedTitle?,proposedSummary?}` | Demo actor; doctor/lab and original-author ID required |
| `POST /incidents` | `{recordId,category,description}` | Demo actor required; creates in-memory incident |
| `POST /access-requests` | patient, requester, clinic, purpose, optional IDs/categories/date/duration | Demo actor must be matching doctor/requester/clinic; requires patient and scope |
| `GET /access-requests` | Current actor's requests | Demo actor; patient sees own, doctor sees own |
| `GET /patients/:id/access-requests` | Patient request list | Patient actor must own ID |
| `POST /access-requests/:id/approve` | `{recordIds?}` | Patient actor must own request; pending only; validates selected IDs and scope |
| `POST /access-requests/:id/reject` | No body | Patient actor must own request; no pending-state guard |
| `POST /consents/:id/revoke` | No body | Patient actor must own request; marks revoked |
| `GET /shared-records/:consentId` | Shared records | Demo doctor actor; policy checks requester/clinic/scope/expiry/purpose; `x-purpose` defaults to stored purpose |
| `GET /patients/:id/access-history` | Audit entries filtered by patient | None |
| `GET /audit` | All audit entries | None |
| `GET /ai/summary/:patientId` | Static summary-like response | None; derives from in-memory records plus hard-coded highlights |
| `GET /abdm/status` | Adapter connection status | None; reports demo adapter and no sandbox connection |

For exact validation and control flow, see routes in `server/main.ts` and [consent design](08-consent-and-privacy.md).

## Representative requests

```http
POST /access-requests
Content-Type: application/json
x-demo-user-id: demo-doctor-b
```

```json
{
  "patientId": "SL-10024",
  "requesterId": "doctor-b",
  "requesterName": "Dr. Meera Kapoor",
  "clinicId": "clinic-b",
  "clinicName": "Central Care Jaipur",
  "purpose": "Second opinion",
  "categories": ["GENERAL", "LABORATORY"],
  "durationHours": 24
}
```

The response contains a generated request ID, `PENDING` status, scope and `notification: "IN_APP_DEMO"`. It does not mean an email/SMS was delivered.

```http
POST /access-requests/{requestId}/approve
Content-Type: application/json
x-demo-user-id: demo-patient-1
```

```json
{"recordIds":["rec-003"]}
```

Approval response is the updated in-memory request (`ACTIVE`) with the explicitly selected record IDs and categories cleared.

## Errors, idempotency and limits

Observed statuses include 400 for missing/invalid scope, 401 for missing authentication on selected routes, 403 for role/scope denial, 404 for absent patient/request, 409 for duplicate full-name match or non-pending approval, 410 for expired login OTP, and 429 for OTP attempt ceiling. Not every route is consistent.

No idempotency keys, general API rate limiting, documented pagination, request-size policy, or durable transaction are present. Login OTP has a per-challenge five-attempt ceiling, but no sender/IP rate limiter.

## OpenAPI limitations

Swagger is configured at `/docs`, but source DTOs and response schemas are not comprehensively annotated. Validate the generated document against controller behavior before treating it as a stable external contract.
