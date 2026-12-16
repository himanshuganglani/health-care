# CTPO Presentation: SehatLink

## 1. Healthcare problem
Medical history remains trapped across clinics, hospitals and laboratories.

## 2. Solution
A patient-controlled wallet with explicit record-level consent.

## 3. User journeys
Patient sees a wallet; doctor requests selected records; patient receives OTP and approves; doctor retrieves; patient revokes.

## 4. Architecture
Next.js portals → NestJS API → PostgreSQL, Redis, Kafka and MinIO.

## 5. Why modular services
Clear ownership now, independent deployment after scale and governance justify it.

## 6. Reliability
Transactional outbox, idempotent consumers, retries, DLQ, cache invalidation and authority rechecks.

## 7. Security
No record is shared without explicit approval from the authenticated patient, active consent and record scope. Passwordless login OTP, where used, is authentication and is not itself consent.

## 8. ABDM
ABDM remains complementary. A demo adapter is clearly separate from the unconnected sandbox adapter.

## 9. Prototype and limitations
The current demo runs entirely locally and does not claim live ABDM, live SMS or production clinical certification.

## 10. Next steps
Complete service decomposition, encrypted persistence, external identity, official ABDM onboarding and independent assurance.
