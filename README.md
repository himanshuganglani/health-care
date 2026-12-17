# SehatLink

SehatLink is a patient-controlled healthcare record-sharing prototype for India. It includes patient, doctor, clinic and laboratory portals, a NestJS API, PostgreSQL persistence through Prisma, and explicit patient approval for record sharing.

New to the project? Start with the [plain-language project guide](docs/START-HERE.md).

## The problem

Healthcare information in India is spread across hospitals, clinics, diagnostic laboratories, pharmacies, individual providers, and paper-based workflows. Patients may have to carry printed reports or explain their history at each new visit. When previous diagnoses, prescriptions, allergies, or test results are unavailable, continuity of care can suffer and investigations may be repeated.

Patients also need visibility and control over who can access their health information, especially sensitive records. Digital services must account for people with limited access to smartphones, email, reliable internet, or digital tools. Meanwhile, smaller providers often use disconnected systems or paper records, making information exchange difficult.

## Proposed solution

**SehatLink — Your health records. Wherever you go.**

SehatLink aims to give patients a unified view of their medical records and control over sharing them with healthcare providers. The prototype explores how to:

- Bring consultations, prescriptions, diagnoses, and diagnostic reports into a patient health timeline.
- Let providers request access for a stated purpose and duration.
- Let patients approve or reject requests and choose the exact records to share.
- Enforce provider-specific, purpose-based, time-limited access, with additional protection for sensitive information.
- Maintain clinical record versions and an audit history.
- Support future interoperability with existing healthcare systems and India's ABDM ecosystem.

## Product vision and status

A patient's medical history should remain accessible to them, independent of where they receive healthcare. SehatLink aims to make that information more portable, accessible, secure, and patient-controlled without requiring providers to abandon their existing systems.

SehatLink is currently a prototype exploring the problem and its technical feasibility. Real-world adoption, clinical impact, and integration requirements still need validation with patients and healthcare providers.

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

The PostgreSQL-backed HTTP integration suite runs when `TEST_DATABASE_URL` points to a dedicated database that has been migrated and seeded. Keep it separate from demo or other data you need to preserve. Without that variable, Jest runs the unit and mocked-controller suites only.

Full documentation is in [`docs/README.md`](docs/README.md).