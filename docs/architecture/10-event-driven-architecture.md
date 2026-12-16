# Event-Driven Architecture

## Repository evidence

KafkaJS is listed in `package.json`, and Docker Compose starts a single Kafka broker. No source imports KafkaJS, creates a producer/consumer, names a topic, or starts a worker. API transactions write `OutboxEvent` rows for access-request, consent, record, and correction changes. `ConsumerInbox` has no runtime consumer.

**Current event inventory:** persisted PostgreSQL outbox rows only. They are metadata/work items, not Kafka messages or proof of notification delivery. Request email is attempted directly after the request transaction; approval, revoke, correction, incident notification, and other outbox events have no dispatcher.

## Not implemented

There are no topic names, event schemas, partition keys, schema registry/version policy, publisher, consumer idempotency, retry/DLQ, ordering, replay, or poison-message handling. The transactional outbox table is present and written by selected API workflows, but no publisher consumes it. Do not infer Kafka operation from the dependency or Compose service.

## Proposed event boundary

If asynchronous notifications or integrations are introduced, write an outbox row in the same PostgreSQL transaction as the consent/record change, then publish versioned events. Candidate events (proposal only):

| Candidate event | Aggregate / idempotency key | Consumers |
|---|---|---|
| `AccessRequestCreated.v1` | access-request ID | Patient notification |
| `ConsentDecisionRecorded.v1` | request ID + decision version | Notification, audit/reporting |
| `ConsentRevoked.v1` | grant ID + revision | Cache invalidation, recipient notice |
| `ClinicalRecordCorrected.v1` | record ID + new version | Patient/authorized-recipient notice |
| `ClinicalIncidentReported.v1` | incident ID | Provider investigation queue |

These names are illustrative contracts, not actual topics or emitted messages.

### Proposed event processing sequence

```mermaid
sequenceDiagram
  participant API
  participant DB as PostgreSQL transaction
  participant Outbox as Outbox publisher
  participant Kafka
  participant Worker as Notification worker
  participant Inbox as Consumer inbox
  API->>DB: Persist consent decision + outbox row atomically
  Outbox->>DB: Read pending event
  Outbox->>Kafka: Publish versioned, PHI-minimized event
  Kafka->>Worker: Deliver event (at least once)
  Worker->>Inbox: Deduplicate event ID
  Worker->>Worker: Revalidate consent and deliver notification
  Note over API,Inbox: Proposed only; none of these runtime connections exist
```

## Production design questions

Define PHI-minimized payloads, encryption and broker ACLs; do not put full record content or OTPs on the broker. Use event IDs and consumer inbox deduplication, bounded retries with dead-letter review, correlation IDs, schema compatibility checks, and consent revalidation at delivery time. Keep notification failure from changing the authoritative consent decision, but surface undelivered status and retry safely.
