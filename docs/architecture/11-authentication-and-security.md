# Authentication and Security

## Authentication

Protected NestJS routes use a global `SessionAuthGuard`. Login verifies bcrypt password hashes and issues a random 256-bit opaque token in an HttpOnly, SameSite=Strict cookie. Only a SHA-256 token hash is stored in the `Session` table; the raw token is not returned in JSON. Sessions expire after eight hours and logout revokes the current database session.

Identity and role are derived from the session's database user. The API does not trust `x-demo-user-id`, `x-demo-role`, or client-supplied requester identity. Public routes are health checks, login/passwordless login, metrics, and adapter status.

## Authorization

Doctor search returns only patient identity fields and requires an active clinic membership and professional registration. Patient timeline reads require the patient's own linked session. Doctor record reads re-check active clinic membership, consent grant, requester identity, purpose, expiry, exact record ID, record state, and sensitivity in PostgreSQL for every request. Clinic accounts are limited to patient-profile creation; lab accounts can create lab records but cannot read timelines.

Consent is not inferred from authentication. A successful login OTP only creates a session. Patient approval is a separate, signed-in API action that transactionally persists the selected exact records and grant.

## OTP and email

Passwordless login OTP uses `crypto.randomInt`, HMAC-SHA256 with a required `OTP_HMAC_PEPPER` of at least 32 characters, five-minute expiry, up to five verification attempts, one-time use, and a database-backed limit of five send attempts per email/action per 15-minute window. Login challenges and consent grants are separate models; there is no consent OTP.

With `DEMO_EMAIL_INBOX=true`, the API returns a clearly labelled random test code to the demo UI; no email is sent. A configurable HTTP email provider requires `EMAIL_PROVIDER_URL`, `EMAIL_PROVIDER_API_KEY`, and `EMAIL_FROM`. The API reports confirmed delivery only after an HTTP-success response containing `{ "accepted": true }`. Access-request emails go only to a patient email marked verified. There is no SMS adapter.

OTP values, passwords, raw session tokens, and full medical records are not included in audit details. The outbox records workflow work, but there is no dispatcher for approval/revocation/correction notifications.

## Transport, secrets and data protection

Helmet is enabled. SameSite=Strict and HttpOnly protect the session cookie; `Secure` defaults on in production and can be controlled with `SESSION_COOKIE_SECURE`. Compose defaults this to `false` for the HTTP-only local demo, so that setting must not be used in a real deployment; production must use HTTPS and `SESSION_COOKIE_SECURE=true`. The API's CORS allowlist is limited to localhost origins for local use. Compose uses a `.env`-provided OTP pepper. TLS termination, secrets-manager integration, database field encryption, key rotation, backups, and production origin policy still need deployment-specific design.

## Security test evidence and limits

Current Jest tests exercise `SessionAuthGuard` and controller methods with mocked Prisma objects, plus policy and search helpers. They cover spoofed identity headers, OTP/session separation, absent/restricted/expired/revoked grants, exact selected records including sensitive data, clinic membership, correction versioning, and provider ownership.

The tests do not replace a maintained HTTP integration suite. A local Docker/PostgreSQL stack successfully ran migrations and seed; password login and cookie handling through the Next.js proxy were exercised. Cross-process persistence and automated browser behavior remain unverified. Password login has no dedicated general rate limiter; no SMS, production identity proofing, tenant row-level security, or external security assessment is implemented.
