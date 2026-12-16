# API Specification

Swagger/OpenAPI is generated at `/docs`.

Key endpoints:
- `POST /auth/login`
- `POST /auth/passwordless/send-otp`
- `POST /auth/passwordless/verify-otp`
- `GET /patients/:id`
- `GET /patients/:id/records`
- `POST /patients`
- `POST /consultations`
- `POST /prescriptions`
- `POST /lab-reports`
- `POST /access-requests`
- `POST /access-requests/:id/approve`
- `POST /access-requests/:id/reject`
- `GET /shared-records/:consentId`
- `POST /consents/:id/revoke`
- `GET /patients/:id/access-history`
- `GET /metrics`
