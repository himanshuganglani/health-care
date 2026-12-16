# Database Design

Prisma owns the schema in `prisma/schema.prisma`. A migration SQL file establishes the initial migration baseline. The schema includes users, sessions, clinic membership, patients, records, consultations, passwordless login challenges, consent grants, audit logs, outbox events and consumer inbox. Consent approval itself is an authenticated patient action, not an OTP challenge.

```mermaid
erDiagram
  PATIENT ||--o{ MEDICAL_RECORD : owns
  PATIENT ||--o{ ACCESS_REQUEST : receives
  ACCESS_REQUEST ||--o{ ACCESS_REQUEST_RECORD : scopes
  ACCESS_REQUEST ||--o| OTP_CHALLENGE : verifies
  ACCESS_REQUEST ||--o{ CONSENT_GRANT : grants
  CONSENT_GRANT ||--o{ CONSENT_GRANT_RECORD : includes
  MEDICAL_RECORD ||--o{ RECORD_VERSION : versions
  USER ||--o{ CLINIC_MEMBER : belongs
  CLINIC ||--o{ CLINIC_MEMBER : contains
```

The authoritative local prototype state is in memory for speed. PostgreSQL is the intended and schema-defined source of truth in deployment.
