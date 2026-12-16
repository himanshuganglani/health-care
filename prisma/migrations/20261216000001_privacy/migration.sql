ALTER TABLE "Patient"
  ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE "MedicalRecord"
  ADD COLUMN "sensitivity" TEXT NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN "originalAuthorId" TEXT,
  ADD COLUMN "clinicId" TEXT,
  ADD COLUMN "currentStatus" TEXT NOT NULL DEFAULT 'CURRENT',
  ADD COLUMN "currentVersionId" TEXT;

ALTER TABLE "RecordVersion"
  ADD COLUMN "title" TEXT,
  ADD COLUMN "summary" TEXT,
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'SUPERSEDED',
  ADD COLUMN "originalAuthorId" TEXT,
  ADD COLUMN "correctingUserId" TEXT,
  ADD COLUMN "correctionReason" TEXT,
  ADD COLUMN "previousVersionId" TEXT,
  ADD COLUMN "approvingUserId" TEXT;

CREATE TABLE "RecordCorrection" (
  "id" TEXT PRIMARY KEY,
  "recordId" TEXT NOT NULL,
  "newRecordId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "originalAuthorId" TEXT NOT NULL,
  "correctingUserId" TEXT NOT NULL,
  "approvingUserId" TEXT,
  "previousVersionId" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "ClinicalIncident" (
  "id" TEXT PRIMARY KEY,
  "recordId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "reporterId" TEXT NOT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "liabilityAssigned" BOOLEAN NOT NULL DEFAULT FALSE,
  "resolvedAt" TIMESTAMP,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
