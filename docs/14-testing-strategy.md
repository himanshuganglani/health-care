# Testing Strategy

Automated unit tests cover OTP hashing, record scope and revocation/expiry behavior.

Recommended E2E coverage:
1. Login by role.
2. Patient registration.
3. Consultation and prescription creation.
4. Lab report upload.
5. Access request visible in the patient portal.
6. Patient explicitly approves selected records and doctor retrieves only those records.
7. Revocation and denied retrieval.
8. Verify that login OTP alone never grants consent.
9. Verify that patient approval requires an authenticated patient account.

Commands:
```bash
npm test
npm run typecheck
npm run build
npm run build:api
```
