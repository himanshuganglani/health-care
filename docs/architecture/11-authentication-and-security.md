# Authentication and Security

## Authentication observed

`POST /auth/login` checks an in-memory username/password pair and returns a string such as `demo-doctor-b`. Passwords in the fixture are plaintext. `POST /auth/passwordless/send-otp` and `/verify-otp` implement a separate in-memory login challenge using Node `crypto` HMAC and random integers, five-minute expiry, and a five-attempt ceiling. With `DEMO_EMAIL_INBOX=true`, the code returns a fixed OTP in the response. No email provider sends it. The patient/doctor page does not use this OTP flow.

The login token is not a signed JWT/session and is not checked by controllers. Selected routes instead trust the caller-provided `x-demo-user-id`; several frontend requests hard-code that value. Sign-out navigates to `/` but no session is invalidated.

## Authorization

Some consent routes check actor role and patient/requester/clinic IDs. Patient timeline checks patient ownership. Shared record retrieval calls `authorizeRecordRead()`. Other routes—including patient lookup/list, record creation, lab report creation, audit, AI summary, and ABDM status—do not enforce equivalent authentication or authorization. See [API documentation](07-api-documentation.md) and [threat register](18-threat-model-and-risk-register.md).

## OTP, rate limiting, and notifications

OTP HMAC uses `OTP_HMAC_PEPPER` or a demo fallback. Attempt limits are per challenge only; no IP/account send rate limit or lockout across challenges was found. OTP values are not written to the audit event, but the demo API returns the OTP when configured. No SMS or production email adapter exists. `DEMO_SMS_INBOX` is configuration only.

The OTP audit detail says it was “delivered via configured demo email adapter,” although no adapter or delivery call exists; failed verification attempts are not audited. Treat the response and audit wording as prototype behavior, not delivery evidence.

## Transport, secrets and data protection

The API uses Helmet and localhost-only CORS patterns. No application TLS termination, field-level encryption, encryption-at-rest configuration, secrets manager, object-store signed URL, or key rotation implementation was found. `.env.example` contains local placeholder credentials and a replace-me OTP pepper; it is not a deployment secret store.

## Threat model boundaries

The current deployment is suitable only for fictional local demonstration. Demo headers are spoofable, in-memory state is volatile, access checks are not uniformly applied, and the database schema is not connected. Do not process real patient information.

| Control area | Implemented | Gap / recommendation |
|---|---|---|
| Secure headers | Helmet | Add verified TLS edge and reviewed CSP/security headers |
| Passwordless OTP | API challenge helper | Real provider, delivery confirmation, rate limits, secure sessions |
| Consent reads | Policy helper and route | Persist authoritative state; integration-test every read route |
| Audit | In-memory strings | Durable append-only audit, protected access, PHI minimization |
| Clinic membership | Demo actor field | Verified active membership from authoritative tenant store |
| Database access | None at runtime | Repair schema/migrations, least-privilege DB identity, backups |
| Secret handling | Env placeholders | Secret manager, rotation, no demo defaults in production |
| API input | Inline types | DTO validation, body limits, consistent errors and authorization |

## Security test expectations

Add route-level tests using authenticated sessions for each role, cross-clinic and cross-patient cases, missing purpose/scope, expired/revoked grants, unknown record IDs, and unauthorized write endpoints. Existing policy unit tests do not establish end-to-end authentication.
