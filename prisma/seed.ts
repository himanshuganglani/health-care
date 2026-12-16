import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be configured before seeding");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const users = [
  { id: "patient-1", username: "sunita", displayName: "Sunita Devi", email: "sunita@example.test", password: "sunita123", role: "PATIENT" as const },
  { id: "doctor-a", username: "doctor-a", displayName: "Dr. Aarav Sharma", email: "aarav@example.test", password: "doctor123", role: "DOCTOR" as const },
  { id: "doctor-b", username: "doctor-b", displayName: "Dr. Meera Kapoor", email: "meera@example.test", password: "doctor123", role: "DOCTOR" as const },
  { id: "clinic-1", username: "clinic", displayName: "Pink City Clinic", email: "clinic@example.test", password: "clinic123", role: "CLINIC" as const },
  { id: "lab-1", username: "lab", displayName: "Jaipur Diagnostics", email: "lab@example.test", password: "lab123", role: "LAB" as const }
];

const records = [
  { id: "rec-001", patientId: "SL-10024", type: "CONSULTATION" as const, sensitivity: "GENERAL" as const, authorId: "doctor-a", clinicId: "clinic-a", date: new Date("2026-12-12T00:00:00Z"), title: "Hypertension follow-up", summary: "BP 138/88 mmHg; improvement noted. Continue lifestyle measures." },
  { id: "rec-002", patientId: "SL-10024", type: "PRESCRIPTION" as const, sensitivity: "MEDICATION" as const, authorId: "doctor-a", clinicId: "clinic-a", date: new Date("2026-12-12T00:00:00Z"), title: "Prescription: Hypertension", summary: "Telmisartan 40 mg — once daily in morning. 30 days." },
  { id: "rec-003", patientId: "SL-10024", type: "LAB_REPORT" as const, sensitivity: "LABORATORY" as const, authorId: "lab-1", clinicId: "lab-jaipur", date: new Date("2026-12-10T00:00:00Z"), title: "Complete metabolic profile", summary: "Fasting glucose 98 mg/dL. Creatinine 0.9 mg/dL. LDL 112 mg/dL." },
  { id: "rec-004", patientId: "SL-10024", type: "CONSULTATION" as const, sensitivity: "HIV_RELATED" as const, authorId: "doctor-a", clinicId: "clinic-a", date: new Date("2026-12-08T00:00:00Z"), title: "Confidential clinical review", summary: "Fictional HIV-related clinical note." }
];

async function seed() {
  const passwordHashes = await Promise.all(users.map(user => bcrypt.hash(user.password, 12)));

  await prisma.$transaction(async tx => {
    for (const [index, user] of users.entries()) {
      await tx.user.upsert({
        where: { id: user.id },
        create: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          email: user.email,
          emailVerified: true,
          passwordHash: passwordHashes[index],
          role: user.role
        },
        update: {
          username: user.username,
          displayName: user.displayName,
          email: user.email,
          emailVerified: true,
          role: user.role
        }
      });
    }

    for (const clinic of [
      { id: "clinic-a", name: "Pink City Clinic", city: "Jaipur" },
      { id: "clinic-b", name: "Central Care Jaipur", city: "Jaipur" },
      { id: "lab-jaipur", name: "Jaipur Diagnostics", city: "Jaipur" }
    ]) {
      await tx.clinic.upsert({ where: { id: clinic.id }, create: clinic, update: clinic });
    }

    for (const membership of [
      { userId: "doctor-a", clinicId: "clinic-a", role: "DOCTOR" as const },
      { userId: "doctor-b", clinicId: "clinic-b", role: "DOCTOR" as const },
      { userId: "clinic-1", clinicId: "clinic-a", role: "CLINIC" as const },
      { userId: "lab-1", clinicId: "lab-jaipur", role: "LAB" as const }
    ]) {
      await tx.clinicMember.upsert({
        where: { userId_clinicId: { userId: membership.userId, clinicId: membership.clinicId } },
        create: { ...membership, status: "ACTIVE" },
        update: { role: membership.role, status: "ACTIVE" }
      });
    }

    for (const clinician of [
      { userId: "doctor-a", clinicId: "clinic-a", registrationNumber: "DEMO-DOC-A" },
      { userId: "doctor-b", clinicId: "clinic-b", registrationNumber: "DEMO-DOC-B" },
      { userId: "lab-1", clinicId: "lab-jaipur", registrationNumber: "DEMO-LAB-JAIPUR" }
    ]) {
      await tx.healthcareProfessional.upsert({
        where: { registrationNumber: clinician.registrationNumber },
        create: clinician,
        update: { userId: clinician.userId, clinicId: clinician.clinicId, status: "ACTIVE" }
      });
    }

    await tx.patient.upsert({
      where: { id: "SL-10024" },
      create: {
        id: "SL-10024",
        name: "Sunita Devi",
        age: 46,
        location: "Jaipur",
        email: "sunita@example.test",
        emailVerified: true,
        userId: "patient-1"
      },
      update: { name: "Sunita Devi", userId: "patient-1", emailVerified: true }
    });

    for (const record of records) {
      const versionId = `${record.id}-v1`;
      const contentHash = createHash("sha256").update(`${record.title}\n${record.summary}`).digest("hex");
      await tx.medicalRecord.upsert({
        where: { id: record.id },
        create: {
          id: record.id,
          patientId: record.patientId,
          type: record.type,
          sensitivity: record.sensitivity,
          originalAuthorId: record.authorId,
          clinicId: record.clinicId,
          date: record.date
        },
        update: {}
      });
      await tx.recordVersion.upsert({
        where: { recordId_version: { recordId: record.id, version: 1 } },
        create: {
          id: versionId,
          recordId: record.id,
          version: 1,
          contentHash,
          title: record.title,
          summary: record.summary,
          originalAuthorId: record.authorId
        },
        update: {}
      });
      await tx.medicalRecord.update({
        where: { id: record.id },
        data: { currentVersionId: versionId }
      });
    }
  });
}

seed().finally(() => prisma.$disconnect());
