# SehatLink

SehatLink is a patient-controlled healthcare interoperability prototype for India. It includes patient, doctor, clinic and laboratory portals, a NestJS API, PostgreSQL persistence through Prisma, and explicit patient approval for record sharing.

New to the project? Start with the [plain-language project guide](docs/START-HERE.md).

## Quick start

```bash
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

Before running locally, copy `.env.example` to `.env`, set a private `OTP_HMAC_PEPPER` of at least 32 characters, and point `DATABASE_URL` at a running PostgreSQL database. The API reads `.env` and requires PostgreSQL. Open `http://localhost:3000`; Swagger is at `http://localhost:4000/docs`.

## Demo accounts

| Role | Username | Password |
|---|---|---|
| Patient | sunita | sunita123 |
| Doctor A | doctor-a | doctor123 |
| Doctor B | doctor-b | doctor123 |
| Clinic | clinic | clinic123 |
| Lab | lab | lab123 |

Fictional patient: **Sunita Devi / SL-10024 / Jaipur**.

## Docker quick start

```bash
cp .env.example .env
# Replace OTP_HMAC_PEPPER with a random value of at least 32 characters.
docker compose up --build
```

Compose runs database migrations and idempotent demo seeding before the API starts. Web: `http://localhost:3000` · API: `http://localhost:4000/docs`.
The Compose email adapter is explicitly demo-only: it does not send email or SMS.
For localhost HTTP, Compose defaults `SESSION_COOKIE_SECURE=false`; production must use HTTPS and set it to `true`.

## Main consent demonstration

1. Sign in as `doctor-b`.
2. Search `SL-10024`; search only returns patient identity. Choose a purpose, categories/date range, duration, then request access.
3. Sign in as `sunita`.
4. In the patient portal, choose **Review request**, select the exact records to share and explicitly approve or reject. No extra OTP is required while signed in.
5. Return to the doctor portal and use **View approved records**.
6. Revoke consent as the patient. The next approved-record retrieval is denied.

Passwordless email login is available from the sign-in page. In demo mode, the one-time test code is shown in the UI; no email is sent. Production email delivery requires `EMAIL_PROVIDER_URL`, `EMAIL_PROVIDER_API_KEY`, and `EMAIL_FROM`.

## Validation

```bash
npm test
npm run typecheck
npm run build
npm run build:api
```

PostgreSQL integration and Docker runtime checks require a running database/engine. Tests in this repository exercise the API controller and session guard with mocked persistence; they do not replace a PostgreSQL integration test.

Full documentation is in [`docs/README.md`](docs/README.md).