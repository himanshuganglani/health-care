# Low-Level Design

Core components:
- `SehatLinkStore`: demo data and authoritative in-process consent state.
- `SehatLinkController`: REST contracts and validation.
- Consent operations: authenticated patient review, explicit approval, revocation and retrieval checks.
- Audit operations: append-only workflow history.
- Metrics: HTTP and consent counters plus active consent gauge.

## Consent state machine

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> ACTIVE: Patient explicitly approves
  PENDING --> REJECTED: Reject
  ACTIVE --> REVOKED: Patient revokes
  ACTIVE --> EXPIRED: Expiry reached
  REJECTED --> [*]
  REVOKED --> [*]
  EXPIRED --> [*]
```
