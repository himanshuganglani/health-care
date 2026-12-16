# Product Requirements

## Problem
Healthcare records are fragmented across providers. SehatLink gives a patient a portable view and explicit, time-bounded consent for record sharing.

## Goals
- Patient wallet for consultations, prescriptions and laboratory reports.
- Role-specific patient, doctor, clinic and laboratory portals.
- Record-level consent from an authenticated patient, explicit approval, retrieval and revocation. Passwordless login OTP is not consent.
- Fictional demo data and simulated SMS inbox.
- Local PostgreSQL, Redis, Kafka, MinIO, observability and Kubernetes deployment architecture.

## Non-goals
- No live ABDM exchange without onboarding and credentials.
- No live SMS delivery without a configured provider.
- No clinical decision-making or autonomous diagnosis.
- The local API is not production authentication or a complete EHR.

## Acceptance flow
See the [demo runbook](18-demo-runbook.md).
