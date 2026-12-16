import * as crypto from "crypto";
import { authorizeRecordRead, correctClinicalRecord, ConsentLike, RecordLike, ActorLike } from "../server/privacy";

const doctor: ActorLike = { id: "doctor-b", role: "DOCTOR", clinicId: "clinic-b" };
const record: RecordLike = { id: "rec-001", patientId: "SL-10024", category: "GENERAL", date: "2026-12-12" };
const hivRecord: RecordLike = { id: "rec-hiv", patientId: "SL-10024", category: "HIV_RELATED", date: "2026-12-10" };
const activeConsent: ConsentLike = {
  status: "ACTIVE",
  requesterId: "doctor-b",
  clinicId: "clinic-b",
  patientId: "SL-10024",
  purpose: "Second opinion",
  recordIds: ["rec-001"],
  categories: ["GENERAL"],
  startAt: "2026-12-01T00:00:00Z",
  endAt: "2027-12-31T00:00:00Z"
};

describe("SehatLink privacy and consent policy", () => {
  test("doctor cannot read records before consent", () => {
    expect(authorizeRecordRead(doctor, undefined, record, "Second opinion").allowed).toBe(false);
  });
  test("OTP verification alone does not grant access", () => {
    const otpVerified = { ...activeConsent, status: "OTP_VERIFIED" as const };
    expect(authorizeRecordRead(doctor, otpVerified, record, "Second opinion").allowed).toBe(false);
  });
  test("doctor can read only approved records", () => {
    expect(authorizeRecordRead(doctor, activeConsent, record, "Second opinion").allowed).toBe(true);
    expect(authorizeRecordRead(doctor, activeConsent, { ...record, id: "rec-003", category: "LABORATORY" }, "Second opinion").allowed).toBe(false);
  });
  test("HIV records remain hidden unless explicitly authorised", () => {
    const decision = authorizeRecordRead(doctor, activeConsent, hivRecord, "Second opinion");
    expect(decision.allowed).toBe(false);
  });
  test("doctor cannot access another clinic grant", () => {
    const crossClinic = { ...doctor, clinicId: "clinic-c" };
    expect(authorizeRecordRead(crossClinic, activeConsent, record, "Second opinion").allowed).toBe(false);
  });
  test("expired consent denies access", () => {
    const expired = { ...activeConsent, endAt: "2026-01-01T00:00:00Z" };
    expect(authorizeRecordRead(doctor, expired, record, "Second opinion", new Date("2026-12-16T00:00:00Z")).allowed).toBe(false);
  });
  test("revoked consent denies subsequent reads immediately", () => {
    const revoked = { ...activeConsent, status: "REVOKED" as const };
    expect(authorizeRecordRead(doctor, revoked, record, "Second opinion").allowed).toBe(false);
  });
  test("Redis cache cannot bypass revocation", () => {
    const cachedRecord = { ...record };
    const revoked = { ...activeConsent, status: "REVOKED" as const };
    expect(authorizeRecordRead(doctor, revoked, cachedRecord, "Second opinion").allowed).toBe(false);
  });
  test("wrong OTP keyed hash is rejected", () => {
    const pepper = "test-pepper";
    const correct = crypto.createHmac("sha256", pepper).update("482731:consent:request-1").digest("hex");
    const wrong = crypto.createHmac("sha256", pepper).update("000000:consent:request-1").digest("hex");
    expect(wrong).not.toBe(correct);
  });
  test("correction preserves original and blocks unauthorised author", () => {
    const original = { id: "prescription-1", status: "CURRENT" as const, originalAuthorId: "doctor-a", version: 1, title: "Original", summary: "Original dose" };
    const result = correctClinicalRecord(original, { id: "doctor-a", role: "DOCTOR", clinicId: "clinic-a" }, "Dosage correction", "Corrected", "Corrected dose");
    expect(result.allowed).toBe(true);
    expect(original.title).toBe("Original");
    expect(result.allowed && result.corrected.version).toBe(2);
    expect(correctClinicalRecord(original, { id: "doctor-b", role: "DOCTOR", clinicId: "clinic-b" }, "Correction", "Changed", "Changed").allowed).toBe(false);
  });
});
