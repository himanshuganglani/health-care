# Kafka Event Design

Required event contracts are represented by outbox and inbox models in Prisma:
`PatientRegistered`, `PatientUpdated`, `ConsultationCreated`, `PrescriptionIssued`, `MedicalRecordUploaded`, `AccessRequested`, `ConsentGranted`, `ConsentRevoked`, `ConsentExpired`, `NotificationRequested`, `NotificationDelivered` and `AbdmTransferRequested`.

Each event uses a version field and aggregate ID partition key. Consumer inbox IDs provide duplicate suppression. Dead-letter topics and retry schedules are required for production deployment.

```mermaid
sequenceDiagram
  participant API
  participant PG as PostgreSQL
  participant OB as Outbox
  participant K as Kafka
  participant C as Idempotent consumer
  API->>PG: Transactional domain update
  API->>OB: Insert versioned event
  OB->>K: Publisher reads PENDING events
  K->>C: Deliver event
  C->>PG: Insert consumer inbox ID
```
