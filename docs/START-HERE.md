# SehatLink: Start Here

## What is SehatLink?

SehatLink is a prototype for sharing health records with a provider only after the patient approves access. It is a demonstration project, not a live healthcare service.

## How the main flow works

1. A signed-in doctor searches by patient ID or exact full name. Search returns identity fields only; it does not reveal medical-history existence or categories.
2. The doctor requests access with a clinic, purpose, categories/date range, and duration.
3. The patient sees the requesting doctor, clinic, purpose, scope, and duration; then selects exact records to approve or rejects the request.
4. Approval is an explicit patient action in the signed-in portal. Login OTP is separate and is not consent.
5. Each doctor record read checks the authenticated session, current clinic membership, active grant, purpose, date and exact record scope in PostgreSQL.
6. Revocation is read from PostgreSQL on each access; Redis is not used as a consent authority or record cache.

The patient portal can read the patient's own timeline. Other roles do not receive it through patient search.

## What is implemented?

- NestJS API with opaque, hashed server-side sessions in an HttpOnly cookie and bcrypt password hashes.
- PostgreSQL/Prisma persistence for users, memberships, records/versions, requests, grants, audit events, corrections, and incidents.
- A complete initial PostgreSQL migration and idempotent demo seed script.
- Separate passwordless login OTP challenges with HMAC hashing, expiry, attempt ceilings, database-backed send rate limits, and a demo email adapter.
- A configurable HTTP email provider adapter. It reports confirmed delivery only when the configured provider response includes `accepted: true`.
- Explicit patient selection of records; sensitive categories are only granted through exact selected record IDs.
- Immutable clinical content versions and incident categories; access events, corrections, consent, and incident outcomes are audited without medical content or OTP values.

## Important limitations

- Use fictional seed data only. This is not approved for real patient data or clinical use.
- Local Compose migration and seed startup were exercised, and a scripted login/consent/revocation flow passed against PostgreSQL. This is not a substitute for automated browser testing, production deployment review, or backup/restart validation.
- The Compose email adapter is demo-only and sends no email. A production provider must be configured and independently verified.
- Consent approval/revocation and correction notifications are persisted to the outbox, but no background outbox delivery worker is implemented. Request-email delivery is attempted directly when a verified email and provider are configured.
- SMS, independent correction approval policy, external ABDM/FHIR connectivity, record attachments, and an incident investigation queue are not implemented.
- Session auth is enforced on API routes; this prototype does not implement production-grade deployment secrets, TLS termination, backup/restore, or operational monitoring of provider failures.

## Run locally

From the project directory, create `.env` from `.env.example`, replace `OTP_HMAC_PEPPER` with a random value of at least 32 characters, and ensure the `DATABASE_URL` points to a running PostgreSQL server. Then:

```bash
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

Open `http://localhost:3000`. For Docker, see the [README quick start](../README.md) and [demo runbook](architecture/21-demo-runbook.md).

## Where to go next

- [Product and workflow overview](architecture/01-product-requirements.md)
- [How the current system is built](architecture/05-service-architecture.md)
- [API endpoints](architecture/07-api-documentation.md)
- [Consent and privacy details](architecture/08-consent-and-privacy.md)
- [Architecture documentation index](architecture/00-index.md)
- [Demo runbook](architecture/21-demo-runbook.md)

## A few terms

- **Consent:** the patient's explicit decision to let a provider access selected records.
- **Sensitive record:** information such as HIV-related or mental-health data, which the patient must select as an exact record.
- **Session cookie:** an opaque, HttpOnly cookie whose hash is stored server-side; the raw session token is not returned in JSON.
- **Outbox:** persisted notification work associated with a transaction. This repository does not yet include a background dispatcher.
