export type Sensitivity =
  | "GENERAL"
  | "LABORATORY"
  | "MEDICATION"
  | "MENTAL_HEALTH"
  | "HIV_RELATED"
  | "SEXUAL_REPRODUCTIVE_HEALTH"
  | "OTHER_SENSITIVE";

export interface ConsentLike {
  status: "PENDING" | "OTP_VERIFIED" | "ACTIVE" | "REJECTED" | "REVOKED" | "EXPIRED";
  requesterId: string;
  clinicId: string;
  patientId: string;
  purpose: string;
  recordIds: string[];
  categories: Sensitivity[];
  startAt: string;
  endAt: string;
}

export interface RecordLike {
  id: string;
  patientId: string;
  category: Sensitivity;
  date: string;
}

export interface ActorLike {
  id: string;
  role: "PATIENT" | "DOCTOR" | "CLINIC" | "LAB";
  clinicId?: string;
  patientId?: string;
}

export type AccessDecision =
  | { allowed: true }
  | { allowed: false; reason: "AUTH_REQUIRED" | "NOT_DOCTOR" | "CONSENT_SERVICE_UNAVAILABLE" | "NO_ACTIVE_CONSENT" | "WRONG_CLINIC" | "WRONG_REQUESTER" | "EXPIRED" | "PURPOSE_MISMATCH" | "NOT_IN_SCOPE" | "SENSITIVE_NOT_EXPLICIT" };

export function authorizeRecordRead(
  actor: ActorLike | undefined,
  consent: ConsentLike | undefined,
  record: RecordLike,
  purpose: string,
  now = new Date(),
  consentServiceAvailable = true,
  membershipActive = true,
): AccessDecision {
  if (!actor) return { allowed: false, reason: "AUTH_REQUIRED" };
  if (!consentServiceAvailable) return { allowed: false, reason: "CONSENT_SERVICE_UNAVAILABLE" };
  if (actor.role !== "DOCTOR") return { allowed: false, reason: "NOT_DOCTOR" };
  if (!membershipActive || !actor.clinicId) return { allowed: false, reason: "WRONG_CLINIC" };
  if (!consent) return { allowed: false, reason: "NO_ACTIVE_CONSENT" };
  if (consent.status !== "ACTIVE") return { allowed: false, reason: "NO_ACTIVE_CONSENT" };
  if (consent.patientId !== record.patientId) return { allowed: false, reason: "NOT_IN_SCOPE" };
  if (consent.requesterId !== actor.id) return { allowed: false, reason: "WRONG_REQUESTER" };
  if (consent.clinicId !== actor.clinicId) return { allowed: false, reason: "WRONG_CLINIC" };
  if (now < new Date(consent.startAt) || now > new Date(consent.endAt)) return { allowed: false, reason: "EXPIRED" };
  if (consent.purpose !== purpose) return { allowed: false, reason: "PURPOSE_MISMATCH" };

  const explicitlyScoped =
    consent.recordIds.includes(record.id) ||
    consent.categories.includes(record.category);
  if (!explicitlyScoped) return { allowed: false, reason: "NOT_IN_SCOPE" };

  if (
    ["MENTAL_HEALTH", "HIV_RELATED", "SEXUAL_REPRODUCTIVE_HEALTH", "OTHER_SENSITIVE"].includes(record.category) &&
    !consent.recordIds.includes(record.id)
  ) {
    return { allowed: false, reason: "SENSITIVE_NOT_EXPLICIT" };
  }

  return { allowed: true };
}

export interface ClinicalRecordLike {
  id: string;
  status: "CURRENT" | "SUPERSEDED";
  originalAuthorId: string;
  version: number;
  title: string;
  summary: string;
}

export function correctClinicalRecord(
  record: ClinicalRecordLike,
  actor: ActorLike,
  reason: string,
  newTitle: string,
  newSummary: string,
): { allowed: true; original: ClinicalRecordLike; corrected: ClinicalRecordLike } | { allowed: false; reason: "UNAUTHORISED_AUTHOR" | "MISSING_REASON" } {
  if (!reason) return { allowed: false, reason: "MISSING_REASON" };
  if (actor.role !== "DOCTOR" && actor.role !== "LAB") return { allowed: false, reason: "UNAUTHORISED_AUTHOR" };
  if (actor.id !== record.originalAuthorId) return { allowed: false, reason: "UNAUTHORISED_AUTHOR" };
  const original = { ...record };
  return {
    allowed: true,
    original,
    corrected: { ...original, id: `${record.id}-v${record.version + 1}`, status: "CURRENT", version: record.version + 1, title: newTitle, summary: newSummary }
  };
}
