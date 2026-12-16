# SehatLink

SehatLink is a patient-controlled healthcare interoperability prototype for India. It includes patient, doctor, clinic and laboratory portals and a working consent workflow backed by a NestJS API.

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The API is at `http://localhost:4000` and Swagger at `http://localhost:4000/docs`.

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
docker compose up --build
```

Web: `http://localhost:3000` · API: `http://localhost:4000/docs` · Prometheus: `http://localhost:9090` · Grafana: `http://localhost:3001` · MinIO: `http://localhost:9001`.

## Main consent demonstration

1. Sign in as `doctor-b`.
2. Search `SL-10024`, select a record and request consent.
3. Sign in as `sunita`.
4. In the patient portal, choose **Review request**, select the records to share and explicitly approve or reject. No extra OTP is required while signed in.
5. Return to the doctor portal and use **View approved records**.
6. Revoke consent as the patient. The next approved-record retrieval is denied.

## Validation

```bash
npm test
npm run typecheck
npm run build
npm run build:api
```

Full documentation is in [`docs/README.md`](docs/README.md).