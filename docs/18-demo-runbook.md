# Demo Runbook

## Start
```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Accounts
- Patient: `sunita` / `sunita123`
- Doctor B: `doctor-b` / `doctor123`

## Workflow
1. Sign in as Doctor B.
2. Search `SL-10024`.
3. Confirm that no medical timeline is visible before consent.
4. Request consent for general, laboratory and medication scope.
5. Sign out and sign in as Sunita.
6. Open Consent requests and select **Review request**.
7. Review the requester, clinic, purpose, categories and duration.
8. Select records and explicitly approve or reject. No extra OTP is requested for an already signed-in patient.
9. Sign in as Doctor B and select **View approved records**.
10. Sign in as Sunita and revoke consent.
11. Doctor B retrieval should be denied.
12. Open Patient access history or API audit output to demonstrate the workflow.

## Passwordless login demo
Passwordless email login is a separate API-only demo flow. The current standard login is used for the consent walkthrough; no email notification provider is configured, so new requests appear in the patient's portal in this local demo.
