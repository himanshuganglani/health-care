import { createHmac } from "node:crypto";
import { ExecutionContext, ForbiddenException, HttpException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Response } from "express";
import { AuthenticatedActor, AuthenticatedRequest, SessionAuthGuard } from "../server/auth";
import { SehatLinkController } from "../server/main";
import { PrismaService } from "../server/prisma.service";

const doctor = { id: "doctor-b", displayName: "Dr. Meera Kapoor", role: "DOCTOR" as const };
const purpose = "Second opinion";

function request(actor: AuthenticatedActor = doctor, accessPurpose = purpose): AuthenticatedRequest {
  return {
    actor,
    headers: { "x-purpose": accessPurpose }
  } as unknown as AuthenticatedRequest;
}

function activeGrant(records: unknown[] = []) {
  const now = Date.now();
  return {
    id: "grant-1",
    requestId: "request-1",
    patientId: "SL-10024",
    requesterId: "doctor-b",
    clinicId: "clinic-b",
    purpose,
    status: "ACTIVE",
    revokedAt: null,
    startsAt: new Date(now - 60_000),
    expiresAt: new Date(now + 60_000),
    records
  };
}

function authorisedRecord(id: string, sensitivity = "GENERAL") {
  return {
    recordId: id,
    record: {
      id,
      patientId: "SL-10024",
      type: "CONSULTATION",
      clinicId: "clinic-a",
      sensitivity,
      date: new Date("2026-12-12T00:00:00.000Z"),
      currentStatus: "CURRENT",
      currentVersion: {
        id: `${id}-v1`,
        version: 1,
        title: `Title ${id}`,
        summary: `Summary ${id}`,
        createdAt: new Date("2026-12-12T00:00:00.000Z")
      },
      originalAuthor: { displayName: "Dr. Aarav Sharma" }
    }
  };
}

function membershipMocks() {
  return {
    clinicMember: { findFirst: jest.fn().mockResolvedValue({ clinicId: "clinic-b" }) },
    healthcareProfessional: { findFirst: jest.fn().mockResolvedValue({ id: "professional-b" }) }
  };
}

describe("backend authentication and record authorization", () => {
  test("demo identity headers do not authenticate a request", async () => {
    const requestWithSpoofedHeader = {
      headers: { "x-demo-user-id": "demo-doctor-b" }
    } as unknown as AuthenticatedRequest;
    const context = {
      getHandler: () => function handler() {},
      getClass: () => class Controller {},
      switchToHttp: () => ({ getRequest: () => requestWithSpoofedHeader })
    } as unknown as ExecutionContext;
    const prisma = {
      session: { findFirst: jest.fn() },
      auditLog: { create: jest.fn() }
    } as unknown as PrismaService;
    const guard = new SessionAuthGuard(new Reflector(), prisma);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.findFirst).not.toHaveBeenCalled();
  });

  test("passwordless login OTP verification creates a session but no consent grant", async () => {
    const email = "sunita@example.test";
    const otp = "482731";
    const challengeId = "challenge-1";
    const pepper = "test-pepper-with-at-least-thirty-two-characters";
    const otpHash = createHmac("sha256", pepper).update(`${otp}:login:${challengeId}:${email}`).digest("hex");
    const challenge = { id: challengeId, email, otpHash, attempts: 0, usedAt: null, expiresAt: new Date(Date.now() + 60_000) };
    const tx = {
      session: { create: jest.fn() },
      auditLog: { create: jest.fn() }
    };
    const prisma = {
      passwordlessLoginChallenge: {
        findFirst: jest.fn().mockResolvedValue(challenge),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "patient-1",
          displayName: "Sunita Devi",
          role: "PATIENT",
          emailVerified: true,
          patientProfile: { id: "SL-10024" }
        })
      },
      session: { create: jest.fn() },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
      consentGrant: { create: jest.fn() }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);
    const response = { cookie: jest.fn() } as unknown as Response;
    const previousPepper = process.env.OTP_HMAC_PEPPER;
    const previousCookieSecure = process.env.SESSION_COOKIE_SECURE;
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.OTP_HMAC_PEPPER = pepper;
    Object.assign(process.env, { NODE_ENV: "production" });
    process.env.SESSION_COOKIE_SECURE = "false";

    try {
      const result = await controller.verifyLoginOtp({ email, otp }, response);
      expect(result.user.patientId).toBe("SL-10024");
      expect(response.cookie).toHaveBeenCalledWith(
        "sehatlink_session",
        expect.any(String),
        expect.objectContaining({ secure: false, httpOnly: true, sameSite: "strict" })
      );
      expect(prisma.consentGrant.create).not.toHaveBeenCalled();
    } finally {
      if (previousPepper === undefined) delete process.env.OTP_HMAC_PEPPER;
      else process.env.OTP_HMAC_PEPPER = previousPepper;
      if (previousCookieSecure === undefined) delete process.env.SESSION_COOKIE_SECURE;
      else process.env.SESSION_COOKIE_SECURE = previousCookieSecure;
      if (previousNodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
      else Object.assign(process.env, { NODE_ENV: previousNodeEnv });
    }
  });

  test("passwordless login OTP send is rate limited before challenge creation", async () => {
    const pepper = "test-pepper-with-at-least-thirty-two-characters";
    const previousPepper = process.env.OTP_HMAC_PEPPER;
    process.env.OTP_HMAC_PEPPER = pepper;
    const queryRaw = jest.fn().mockResolvedValue([]);
    const prisma = {
      $queryRaw: queryRaw,
      passwordlessLoginChallenge: { create: jest.fn() },
      user: { findUnique: jest.fn() }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    try {
      await expect(controller.sendLoginOtp({ email: "sunita@example.test" })).rejects.toMatchObject({ status: 429 });
      expect(prisma.passwordlessLoginChallenge.create).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    } finally {
      if (previousPepper === undefined) delete process.env.OTP_HMAC_PEPPER;
      else process.env.OTP_HMAC_PEPPER = previousPepper;
    }
  });

  test("doctor cannot read records before a persisted consent grant exists", async () => {
    const prisma = {
      consentGrant: { findFirst: jest.fn().mockResolvedValue(null) },
      auditLog: { create: jest.fn().mockResolvedValue({}) }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    await expect(controller.sharedRecords("missing-grant", request())).rejects.toMatchObject({ status: 404 });
  });

  test("doctor reads only records explicitly included in the active grant", async () => {
    const grant = activeGrant([authorisedRecord("record-approved")]);
    const prisma = {
      consentGrant: { findFirst: jest.fn().mockResolvedValue(grant) },
      ...membershipMocks(),
      auditLog: { create: jest.fn().mockResolvedValue({}) }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    const result = await controller.sharedRecords("request-1", request());
    expect(result.records.map(record => record.id)).toEqual(["record-approved"]);
  });

  test("HIV-related data is readable only when the patient explicitly selected that record", async () => {
    const grant = activeGrant([authorisedRecord("hiv-record", "HIV_RELATED")]);
    const prisma = {
      consentGrant: { findFirst: jest.fn().mockResolvedValue(grant) },
      ...membershipMocks(),
      auditLog: { create: jest.fn().mockResolvedValue({}) }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    const result = await controller.sharedRecords("request-1", request());
    expect(result.records.map(record => record.id)).toEqual(["hiv-record"]);
    expect(result.records[0].category).toBe("HIV_RELATED");
  });

  test("doctor cannot use a grant belonging to another clinic", async () => {
    const prisma = {
      consentGrant: { findFirst: jest.fn().mockResolvedValue(activeGrant([authorisedRecord("record-1")])) },
      clinicMember: { findFirst: jest.fn().mockResolvedValue(null) },
      healthcareProfessional: { findFirst: jest.fn() },
      auditLog: { create: jest.fn().mockResolvedValue({}) }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    await expect(controller.sharedRecords("request-1", request())).rejects.toBeInstanceOf(ForbiddenException);
  });

  test("expired consent is denied and marked expired", async () => {
    const expired = { ...activeGrant([authorisedRecord("record-1")]), expiresAt: new Date(Date.now() - 1000) };
    const tx = {
      consentGrant: { updateMany: jest.fn() },
      auditLog: { create: jest.fn() }
    };
    const prisma = {
      consentGrant: { findFirst: jest.fn().mockResolvedValue(expired) },
      ...membershipMocks(),
      auditLog: { create: jest.fn() },
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx))
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    await expect(controller.sharedRecords("request-1", request())).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.consentGrant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "grant-1", status: "ACTIVE" })
    }));
  });

  test("revoked consent denies subsequent reads, regardless of any former cache", async () => {
    const revoked = { ...activeGrant([authorisedRecord("record-1")]), status: "REVOKED", revokedAt: new Date() };
    const redis = { get: jest.fn().mockResolvedValue([authorisedRecord("record-1")]) };
    const prisma = {
      consentGrant: { findFirst: jest.fn().mockResolvedValue(revoked) },
      ...membershipMocks(),
      auditLog: { create: jest.fn().mockResolvedValue({}) },
      redis
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    await expect(controller.sharedRecords("request-1", request())).rejects.toBeInstanceOf(ForbiddenException);
    expect(redis.get).not.toHaveBeenCalled();
  });

  test("correction creates a new immutable version and retains the original contents", async () => {
    const originalVersion = {
      id: "record-1-v1",
      version: 1,
      title: "Original prescription",
      summary: "Original dosage",
      status: "CURRENT"
    };
    const createdVersion = {
      id: "record-1-v2",
      version: 2,
      title: "Corrected prescription",
      summary: "Corrected dosage",
      status: "CURRENT",
      correctionReason: "Corrected dosage",
      previousVersionId: originalVersion.id,
      createdAt: new Date()
    };
    const tx = {
      recordVersion: {
        create: jest.fn().mockResolvedValue(createdVersion),
        update: jest.fn()
      },
      medicalRecord: { update: jest.fn() },
      recordCorrection: { create: jest.fn() },
      auditLog: { create: jest.fn() },
      outboxEvent: { create: jest.fn() }
    };
    const prisma = {
      medicalRecord: {
        findUnique: jest.fn().mockResolvedValue({
          id: "record-1",
          patientId: "SL-10024",
          clinicId: "clinic-b",
          originalAuthorId: doctor.id,
          currentVersion: originalVersion,
          versions: [originalVersion]
        })
      },
      ...membershipMocks(),
      auditLog: { create: jest.fn() },
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx))
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    const result = await controller.correctRecord(
      "record-1",
      { reason: "Corrected dosage", proposedTitle: "Corrected prescription", proposedSummary: "Corrected dosage" },
      request()
    );

    expect(result.version).toBe(2);
    expect(originalVersion).toMatchObject({ title: "Original prescription", summary: "Original dosage" });
    expect(tx.recordVersion.update).toHaveBeenCalledWith({ where: { id: originalVersion.id }, data: { status: "SUPERSEDED" } });
    expect(tx.recordVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ previousVersionId: originalVersion.id, correctingUserId: doctor.id })
    }));
  });

  test("a provider cannot amend another provider's clinical record", async () => {
    const prisma = {
      medicalRecord: {
        findUnique: jest.fn().mockResolvedValue({
          id: "record-1",
          patientId: "SL-10024",
          originalAuthorId: "doctor-a",
          currentVersion: { id: "record-1-v1", version: 1, title: "Original", summary: "Original" },
          versions: [{ version: 1 }]
        })
      },
      auditLog: { create: jest.fn() },
      recordVersion: { create: jest.fn() }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    await expect(controller.correctRecord("record-1", { reason: "Attempt" }, request())).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.recordVersion.create).not.toHaveBeenCalled();
  });

  test("patient approval requires explicit record selection", async () => {
    const prisma = {
      accessRequest: {
        findFirst: jest.fn().mockResolvedValue({
          id: "request-1",
          patientId: "SL-10024",
          status: "PENDING",
          expiresAt: new Date(Date.now() + 60_000),
          requestedCategories: ["HIV_RELATED"],
          records: []
        })
      },
      medicalRecord: { findMany: jest.fn() },
      consentGrant: { create: jest.fn() }
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    await expect(controller.approveAccessRequest("request-1", {}, request({
      id: "patient-1",
      displayName: "Sunita Devi",
      role: "PATIENT",
      patientId: "SL-10024"
    }))).rejects.toBeInstanceOf(HttpException);
    expect(prisma.consentGrant.create).not.toHaveBeenCalled();
  });

  test("patient approval persists only explicitly selected sensitive records", async () => {
    const tx = {
      consentGrant: { create: jest.fn().mockResolvedValue({ id: "grant-hiv", status: "ACTIVE" }) },
      accessRequest: { update: jest.fn().mockResolvedValue({ id: "request-1", status: "APPROVED" }) },
      auditLog: { create: jest.fn() },
      outboxEvent: { create: jest.fn() }
    };
    const prisma = {
      accessRequest: {
        findFirst: jest.fn().mockResolvedValue({
          id: "request-1",
          patientId: "SL-10024",
          requesterId: doctor.id,
          clinicId: "clinic-b",
          purpose,
          status: "PENDING",
          startsAt: new Date(Date.now() - 1000),
          expiresAt: new Date(Date.now() + 60_000),
          requestedCategories: ["HIV_RELATED"],
          records: []
        })
      },
      medicalRecord: { findMany: jest.fn().mockResolvedValue([{ id: "hiv-record" }]) },
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx))
    } as unknown as PrismaService;
    const controller = new SehatLinkController(prisma);

    const result = await controller.approveAccessRequest(
      "request-1",
      { recordIds: ["hiv-record"] },
      request({ id: "patient-1", displayName: "Sunita Devi", role: "PATIENT", patientId: "SL-10024" })
    );

    expect(result.recordIds).toEqual(["hiv-record"]);
    expect(tx.consentGrant.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        records: { create: [{ recordId: "hiv-record" }] }
      })
    }));
  });
});
