import "reflect-metadata";
import { existsSync } from "node:fs";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpException,
  HttpStatus,
  Module,
  Param,
  Patch,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import helmet from "helmet";
import { Counter, Gauge, collectDefaultMetrics, register } from "prom-client";
import type { Response } from "express";
import { authorizeRecordRead, type ActorLike, type ConsentLike, type Sensitivity } from "./privacy";
import { findPatientsByIdOrName } from "./patient-search";
import { Public, SessionAuthGuard, type AuthenticatedActor, type AuthenticatedRequest } from "./auth";
import { sendEmail, sendLoginOtp } from "./email";
import { PrismaService } from "./prisma.service";

const metrics = {
  consents: new Counter({ name: "sehatlink_consent_workflow_total", help: "Consent workflow operations", labelNames: ["operation"] }),
  active: new Gauge({ name: "sehatlink_active_consents", help: "Active consent grants" })
};
collectDefaultMetrics({ register });

const sensitivityValues: Sensitivity[] = [
  "GENERAL",
  "LABORATORY",
  "MEDICATION",
  "MENTAL_HEALTH",
  "HIV_RELATED",
  "SEXUAL_REPRODUCTIVE_HEALTH",
  "OTHER_SENSITIVE"
];

type UserWithPatient = Prisma.UserGetPayload<{ include: { patientProfile: true } }>;
type ApiRecord = Prisma.MedicalRecordGetPayload<{
  include: {
    currentVersion: true;
    originalAuthor: { select: { displayName: true } };
  };
}>;

function actorOrThrow(request: AuthenticatedRequest): AuthenticatedActor {
  if (!request.actor) throw new UnauthorizedException("Authentication required");
  return request.actor;
}

function categoriesFrom(value: unknown): Sensitivity[] {
  if (!Array.isArray(value) || value.length === 0 || !value.every(item => sensitivityValues.includes(item))) {
    throw new HttpException("Select one or more valid record categories", HttpStatus.BAD_REQUEST);
  }
  return [...new Set(value)] as Sensitivity[];
}

function toApiRecord(record: ApiRecord) {
  if (!record.currentVersion) return null;
  return {
    id: record.id,
    patientId: record.patientId,
    type: record.type.toLowerCase(),
    title: record.currentVersion.title,
    summary: record.currentVersion.summary,
    date: record.date.toISOString().slice(0, 10),
    clinician: record.originalAuthor.displayName,
    category: record.sensitivity,
    version: record.currentVersion.version,
    status: record.currentStatus,
    provenance: {
      originalAuthor: record.originalAuthor.displayName,
      clinicId: record.clinicId,
      createdAt: record.currentVersion.createdAt.toISOString()
    }
  };
}

function hmac(pepper: string, value: string) {
  return createHmac("sha256", pepper).update(value).digest("hex");
}

function safeEmail(email: string) {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

function secureSessionCookie() {
  if (process.env.SESSION_COOKIE_SECURE === "true") return true;
  if (process.env.SESSION_COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

@Controller()
export class SehatLinkController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get("health")
  health() {
    return { status: "ok", service: "sehatlink-api", timestamp: new Date().toISOString() };
  }

  @Public()
  @Get("health/ready")
  async ready() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: "ready", dependencies: { postgres: "ready" } };
  }

  @Public()
  @Post("auth/login")
  async login(
    @Body() body: { username: string; password: string },
    @Res({ passthrough: true }) response: Response
  ) {
    const user = body.username
      ? await this.prisma.user.findUnique({ where: { username: body.username }, include: { patientProfile: true } })
      : null;
    if (!user || !body.password || !(await bcrypt.compare(body.password, user.passwordHash))) {
      throw new UnauthorizedException("Invalid credentials");
    }
    return this.issueSession(user, response);
  }

  @Public()
  @Post("auth/passwordless/send-otp")
  async sendLoginOtp(
    @Body() body: { email: string }
  ) {
    const email = body.email?.trim().toLowerCase();
    if (!email || !email.includes("@")) throw new HttpException("A valid email is required", 400);
    const pepper = this.otpPepper();
    await this.consumeOtpRateLimit("login", email, pepper);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { patientProfile: true }
    });
    if (!user || !user.emailVerified) {
      return { deliveryStatus: "NOT_SENT", maskedEmail: safeEmail(email), expiresInSeconds: 300 };
    }

    const otp = String(randomInt(100000, 1000000));
    const challengeId = randomBytes(18).toString("base64url");
    const otpHash = hmac(pepper, `${otp}:login:${challengeId}:${email}`);
    const challenge = await this.prisma.passwordlessLoginChallenge.create({
      data: { id: challengeId, email, otpHash, expiresAt: new Date(Date.now() + 5 * 60 * 1000) }
    });

    let delivery;
    try {
      delivery = await sendLoginOtp(email, otp);
    } catch (error) {
      await this.prisma.passwordlessLoginChallenge.delete({ where: { id: challenge.id } });
      throw error;
    }

    await this.prisma.auditLog.create({
      data: {
        action: "LOGIN_OTP_SENT",
        actorId: user.id,
        ...(user.patientProfile ? { patientId: user.patientProfile.id } : {}),
        details: `Passwordless login challenge created; delivery status ${delivery.status}`
      }
    });
    return {
      deliveryStatus: delivery.status,
      provider: delivery.provider,
      maskedEmail: safeEmail(email),
      expiresInSeconds: 300,
      ...(delivery.demoOtp ? { demoOtp: delivery.demoOtp } : {})
    };
  }

  @Public()
  @Post("auth/passwordless/verify-otp")
  async verifyLoginOtp(
    @Body() body: { email: string; otp: string },
    @Res({ passthrough: true }) response: Response
  ) {
    const email = body.email?.trim().toLowerCase();
    const otp = body.otp?.trim();
    if (!email || !/^\d{6}$/.test(otp || "")) throw new HttpException("Email and six-digit code are required", 400);
    const pepper = this.otpPepper();
    const challenge = await this.prisma.passwordlessLoginChallenge.findFirst({
      where: { email, usedAt: null },
      orderBy: { createdAt: "desc" }
    });
    if (!challenge) throw new HttpException("Login challenge not found", 400);

    const now = new Date();
    const attempt = await this.prisma.passwordlessLoginChallenge.updateMany({
      where: {
        id: challenge.id,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: 5 }
      },
      data: { attempts: { increment: 1 } }
    });
    if (attempt.count !== 1) throw new HttpException("Login challenge expired or maximum attempts exceeded", 429);

    const expected = Buffer.from(challenge.otpHash, "hex");
    const actual = Buffer.from(hmac(pepper, `${otp}:login:${challenge.id}:${email}`), "hex");
    if (!timingSafeEqual(expected, actual)) {
      const user = await this.prisma.user.findUnique({ where: { email }, include: { patientProfile: true } });
      await this.prisma.auditLog.create({
        data: {
          action: "LOGIN_OTP_REJECTED",
          ...(user ? { actorId: user.id } : {}),
          ...(user?.patientProfile ? { patientId: user.patientProfile.id } : {}),
          details: "Passwordless login challenge verification failed"
        }
      });
      throw new UnauthorizedException("Invalid login code");
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { patientProfile: true }
    });
    if (!user || !user.emailVerified) throw new UnauthorizedException("Account is not eligible for passwordless login");
    const claimed = await this.prisma.passwordlessLoginChallenge.updateMany({
      where: { id: challenge.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() }
    });
    if (claimed.count !== 1) throw new UnauthorizedException("Login code has already been used");

    await this.prisma.auditLog.create({
      data: {
        action: "LOGIN_OTP_VERIFIED",
        actorId: user.id,
        ...(user.patientProfile ? { patientId: user.patientProfile.id } : {}),
        details: "Passwordless login challenge verified"
      }
    });
    return this.issueSession(user, response);
  }

  @Get("auth/session")
  async session(@Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    const memberships = await this.prisma.clinicMember.findMany({
      where: { userId: actor.id, status: "ACTIVE" },
      include: { clinic: { select: { id: true, name: true, city: true } } },
      orderBy: { createdAt: "asc" }
    });
    return {
      user: {
        id: actor.id,
        name: actor.displayName,
        displayName: actor.displayName,
        role: actor.role,
        ...(actor.patientId ? { patientId: actor.patientId } : {})
      },
      clinics: memberships.map(item => item.clinic)
    };
  }

  @Post("auth/logout")
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response
  ) {
    const actor = actorOrThrow(request);
    if (request.sessionId) {
      await this.prisma.session.update({
        where: { id: request.sessionId },
        data: { revokedAt: new Date() }
      });
      await this.prisma.auditLog.create({
        data: { action: "SESSION_REVOKED", actorId: actor.id, details: "Session ended by account holder" }
      });
    }
    response.clearCookie("sehatlink_session", { httpOnly: true, sameSite: "strict", secure: secureSessionCookie(), path: "/" });
    return { signedOut: true };
  }

  @Get("patients")
  async patients(@Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || !actor.patientId) throw new ForbiddenException("Patient-owned profile access required");
    const patient = await this.prisma.patient.findUnique({
      where: { id: actor.patientId },
      select: { id: true, name: true, age: true, location: true }
    });
    return patient ? [patient] : [];
  }

  @Get("patients/:id")
  async patient(@Param("id") query: string, @Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role === "PATIENT") {
      if (actor.patientId !== query) throw new ForbiddenException("Patient-owned profile access required");
      return this.prisma.patient.findUnique({ where: { id: query }, select: { id: true, name: true } });
    }
    if (actor.role !== "DOCTOR") {
      await this.prisma.auditLog.create({
        data: { action: "UNAUTHORISED_RECORD_READ", actorId: actor.id, details: "Non-doctor attempted a shared record read" }
      });
      throw new ForbiddenException("Doctor access required");
    }
    await this.requireMembership(actor, undefined, "DOCTOR");
    const matches = await this.prisma.patient.findMany({
      where: {
        OR: [
          { id: query },
          { name: { equals: query, mode: "insensitive" } }
        ]
      },
      select: { id: true, name: true }
    });
    const uniqueMatches = findPatientsByIdOrName(matches, query);
    if (uniqueMatches.length === 0) throw new HttpException("Patient not found", 404);
    if (uniqueMatches.length > 1) throw new HttpException("Multiple patients match this name. Search by patient ID.", 409);
    return uniqueMatches[0];
  }

  @Get("patients/:id/records")
  async patientRecords(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || actor.patientId !== id) {
      await this.auditDeniedRead(actor, id);
      throw new ForbiddenException("Patient-owned timeline access required");
    }
    const records = await this.prisma.medicalRecord.findMany({
      where: { patientId: id, currentStatus: "CURRENT" },
      include: { currentVersion: true, originalAuthor: { select: { displayName: true } } },
      orderBy: [{ date: "desc" }, { id: "desc" }]
    });
    await this.prisma.auditLog.create({
      data: {
        action: "MEDICAL_RECORDS_READ",
        actorId: actor.id,
        patientId: id,
        details: `Patient read their own timeline (${records.length} record(s))`
      }
    });
    return records.map(toApiRecord).filter(Boolean);
  }

  @Post("patients")
  async registerPatient(
    @Body() body: { name: string; age: number; location: string; email?: string },
    @Req() request: AuthenticatedRequest
  ) {
    const actor = actorOrThrow(request);
    if (actor.role !== "CLINIC") throw new ForbiddenException("Clinic account required");
    const clinicId = await this.requireMembership(actor, undefined, "CLINIC");
    if (!body.name?.trim() || !Number.isInteger(body.age) || body.age < 0 || !body.location?.trim()) {
      throw new HttpException("Name, valid age, and location are required", 400);
    }
    const patient = await this.prisma.patient.create({
      data: {
        id: `SL-${randomBytes(5).toString("hex").toUpperCase()}`,
        name: body.name.trim(),
        age: body.age,
        location: body.location.trim(),
        ...(body.email ? { email: body.email.trim().toLowerCase(), emailVerified: false } : {})
      },
      select: { id: true, name: true }
    });
    await this.prisma.auditLog.create({
      data: { action: "PATIENT_REGISTERED", actorId: actor.id, patientId: patient.id, details: "Patient profile created by an active clinic member" }
    });
    return { ...patient, clinicId };
  }

  @Post("consultations")
  async consultation(
    @Body() body: { patientId: string; title: string; summary: string; clinicId?: string },
    @Req() request: AuthenticatedRequest
  ) {
    return this.createClinicalRecord(actorOrThrow(request), body, "CONSULTATION", "GENERAL", "DOCTOR");
  }

  @Post("prescriptions")
  async prescription(
    @Body() body: { patientId: string; title: string; summary: string; clinicId?: string },
    @Req() request: AuthenticatedRequest
  ) {
    return this.createClinicalRecord(actorOrThrow(request), body, "PRESCRIPTION", "MEDICATION", "DOCTOR");
  }

  @Post("lab-reports")
  async labReport(
    @Body() body: { patientId: string; title: string; summary: string; clinicId?: string },
    @Req() request: AuthenticatedRequest
  ) {
    return this.createClinicalRecord(actorOrThrow(request), body, "LAB_REPORT", "LABORATORY", "LAB");
  }

  @Post("access-requests")
  async createAccessRequest(
    @Body() body: {
      patientId: string;
      clinicId: string;
      purpose: string;
      categories: unknown;
      recordFrom?: string;
      recordThrough?: string;
      durationHours?: number;
    },
    @Req() request: AuthenticatedRequest
  ) {
    const actor = actorOrThrow(request);
    if (actor.role !== "DOCTOR") throw new ForbiddenException("Authenticated doctor required");
    await this.requireMembership(actor, body.clinicId, "DOCTOR");
    if (!body.patientId || !body.purpose?.trim() || body.purpose.trim().length > 1000) {
      throw new HttpException("Patient, purpose, and requested scope are required", 400);
    }
    const categories = categoriesFrom(body.categories);
    const durationHours = body.durationHours ?? 24;
    if (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 24 * 90) {
      throw new HttpException("Access duration must be between 1 hour and 90 days", 400);
    }
    const recordFrom = body.recordFrom ? new Date(body.recordFrom) : undefined;
    const recordThrough = body.recordThrough ? new Date(body.recordThrough) : undefined;
    if (
      (recordFrom && Number.isNaN(recordFrom.getTime())) ||
      (recordThrough && Number.isNaN(recordThrough.getTime())) ||
      (recordFrom && recordThrough && recordFrom > recordThrough)
    ) {
      throw new HttpException("Requested record date range is invalid", 400);
    }
    if (recordThrough) recordThrough.setUTCHours(23, 59, 59, 999);
    const patient = await this.prisma.patient.findUnique({
      where: { id: body.patientId },
      select: { id: true, name: true, email: true, emailVerified: true }
    });
    if (!patient) throw new HttpException("Patient not found", 404);
    const clinic = await this.prisma.clinic.findUnique({ where: { id: body.clinicId }, select: { name: true } });
    if (!clinic) throw new ForbiddenException("Active clinic membership required");
    const startsAt = new Date();
    const expiresAt = new Date(startsAt.getTime() + durationHours * 60 * 60 * 1000);
    const created = await this.prisma.$transaction(async tx => {
      const accessRequest = await tx.accessRequest.create({
        data: {
          patientId: patient.id,
          requesterId: actor.id,
          clinicId: body.clinicId,
          purpose: body.purpose.trim(),
          requestedCategories: categories,
          ...(recordFrom ? { recordFrom } : {}),
          ...(recordThrough ? { recordThrough } : {}),
          startsAt,
          expiresAt
        }
      });
      await tx.auditLog.create({
        data: {
          action: "ACCESS_REQUESTED",
          actorId: actor.id,
          patientId: patient.id,
          requestId: accessRequest.id,
          details: `Access request created for ${categories.length} categories`
        }
      });
      await tx.outboxEvent.create({
        data: {
          aggregateId: accessRequest.id,
          eventType: "ACCESS_REQUEST_CREATED",
          version: 1,
          payload: { patientId: patient.id, requesterName: actor.displayName, clinicName: clinic.name }
        }
      });
      return accessRequest;
    });
    metrics.consents.inc({ operation: "requested" });
    let notification = "NO_VERIFIED_EMAIL";
    if (patient.email && patient.emailVerified) {
      try {
        const delivery = await sendEmail(
          patient.email,
          "A provider requested access to your SehatLink records",
          [
            `${actor.displayName} at ${clinic.name} requested access to your records.`,
            `Purpose: ${body.purpose.trim()}`,
            `Requested categories: ${categories.join(", ")}`,
            `Record date range: ${recordFrom?.toISOString().slice(0, 10) ?? "not specified"} to ${recordThrough?.toISOString().slice(0, 10) ?? "not specified"}`,
            `Requested duration: ${durationHours} hour(s).`,
            "Review the request in your SehatLink patient portal. No records are shared until you select and approve them."
          ].join("\n")
        );
        notification = delivery.status === "CONFIRMED" ? "EMAIL_CONFIRMED" : "DEMO_ONLY_NO_EMAIL_SENT";
        await this.prisma.outboxEvent.updateMany({
          where: { aggregateId: created.id, eventType: "ACCESS_REQUEST_CREATED", status: "PENDING" },
          data: {
            attempts: { increment: 1 },
            ...(delivery.status === "CONFIRMED" ? { status: "PUBLISHED", publishedAt: new Date() } : {})
          }
        });
        await this.prisma.auditLog.create({
          data: {
            action: "ACCESS_REQUEST_NOTIFICATION",
            actorId: actor.id,
            patientId: patient.id,
            requestId: created.id,
            details: `Access request email status: ${notification}`
          }
        });
      } catch (error) {
        await this.prisma.outboxEvent.updateMany({
          where: { aggregateId: created.id, eventType: "ACCESS_REQUEST_CREATED", status: "PENDING" },
          data: { status: "FAILED", attempts: { increment: 1 } }
        });
        await this.prisma.auditLog.create({
          data: {
            action: "ACCESS_REQUEST_NOTIFICATION_FAILED",
            actorId: actor.id,
            patientId: patient.id,
            requestId: created.id,
            details: "Access request email could not be confirmed"
          }
        });
        if (!(error instanceof ServiceUnavailableException)) throw error;
        notification = "EMAIL_DELIVERY_FAILED";
      }
    }
    return {
      ...created,
      requesterName: actor.displayName,
      clinicName: clinic.name,
      categories: created.requestedCategories,
      recordIds: [],
      startAt: created.startsAt,
      endAt: created.expiresAt,
      notification
    };
  }

  @Get("access-requests")
  async accessRequests(@Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" && actor.role !== "DOCTOR") throw new ForbiddenException("Patient or doctor account required");
    if (actor.role === "PATIENT" && !actor.patientId) throw new ForbiddenException("Patient profile is not linked to this account");
    const where: Prisma.AccessRequestWhereInput = actor.role === "PATIENT"
      ? { patientId: actor.patientId }
      : { requesterId: actor.id };
    return this.getRequestDtos(actor, where);
  }

  @Get("patients/:id/access-requests")
  async patientAccessRequests(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || actor.patientId !== id) throw new ForbiddenException("Patient access required");
    return this.getRequestDtos(actor, { patientId: id });
  }

  @Post("access-requests/:id/approve")
  async approveAccessRequest(
    @Param("id") id: string,
    @Body() body: { recordIds?: string[] } = {},
    @Req() request: AuthenticatedRequest
  ) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || !actor.patientId) throw new ForbiddenException("Patient access required");
    const accessRequest = await this.prisma.accessRequest.findFirst({
      where: { id, patientId: actor.patientId, status: "PENDING" },
      include: { records: true }
    });
    if (!accessRequest) throw new HttpException("Pending request not found", 404);
    if (accessRequest.expiresAt <= new Date()) throw new HttpException("Access request has expired", 409);
    const selectedIds = [...new Set(body.recordIds || [])];
    if (!selectedIds.length) throw new HttpException("Select at least one record before approving", 400);

    const dateFilter: Prisma.DateTimeFilter = {};
    if (accessRequest.recordFrom) dateFilter.gte = accessRequest.recordFrom;
    if (accessRequest.recordThrough) dateFilter.lte = accessRequest.recordThrough;
    const selectedRecords = await this.prisma.medicalRecord.findMany({
      where: {
        id: { in: selectedIds },
        patientId: actor.patientId,
        currentStatus: "CURRENT",
        sensitivity: { in: accessRequest.requestedCategories },
        ...(Object.keys(dateFilter).length ? { date: dateFilter } : {})
      },
      select: { id: true }
    });
    if (selectedRecords.length !== selectedIds.length) {
      throw new HttpException("Selected records do not match the requested scope", 400);
    }

    const approved = await this.prisma.$transaction(async tx => {
      const grant = await tx.consentGrant.create({
        data: {
          requestId: accessRequest.id,
          patientId: accessRequest.patientId,
          requesterId: accessRequest.requesterId,
          clinicId: accessRequest.clinicId,
          purpose: accessRequest.purpose,
          startsAt: new Date(),
          expiresAt: accessRequest.expiresAt,
          records: { create: selectedIds.map(recordId => ({ recordId })) }
        }
      });
      const updatedRequest = await tx.accessRequest.update({
        where: { id: accessRequest.id },
        data: { status: "APPROVED" }
      });
      await tx.auditLog.create({
        data: {
          action: "CONSENT_APPROVED",
          actorId: actor.id,
          patientId: actor.patientId,
          requestId: accessRequest.id,
          details: `Patient approved ${selectedIds.length} explicitly selected record(s)`
        }
      });
      await tx.outboxEvent.create({
        data: {
          aggregateId: accessRequest.id,
          eventType: "CONSENT_APPROVED",
          version: 1,
          payload: { requesterId: accessRequest.requesterId, clinicId: accessRequest.clinicId }
        }
      });
      return { grant, request: updatedRequest };
    });
    metrics.consents.inc({ operation: "granted" });
    metrics.active.inc();
    return { ...approved.request, grantId: approved.grant.id, status: approved.grant.status, recordIds: selectedIds };
  }

  @Post("access-requests/:id/reject")
  async rejectAccessRequest(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || !actor.patientId) throw new ForbiddenException("Patient access required");
    const result = await this.prisma.$transaction(async tx => {
      const accessRequest = await tx.accessRequest.findFirst({
        where: { id, patientId: actor.patientId, status: "PENDING" }
      });
      if (!accessRequest) throw new HttpException("Pending request not found", 404);
      const updated = await tx.accessRequest.update({
        where: { id },
        data: { status: "REJECTED" }
      });
      await tx.auditLog.create({
        data: {
          action: "CONSENT_REJECTED",
          actorId: actor.id,
          patientId: actor.patientId,
          requestId: id,
          details: "Patient rejected the access request"
        }
      });
      return updated;
    });
    metrics.consents.inc({ operation: "rejected" });
    return result;
  }

  @Post("consents/:id/revoke")
  async revokeConsent(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || !actor.patientId) throw new ForbiddenException("Patient access required");
    const grant = await this.prisma.consentGrant.findFirst({
      where: { patientId: actor.patientId, OR: [{ id }, { requestId: id }] }
    });
    if (!grant) throw new HttpException("Consent not found", 404);
    if (grant.status !== "ACTIVE") throw new HttpException("Consent is not active", 409);
    const revokedAt = new Date();
    const revoked = await this.prisma.$transaction(async tx => {
      const result = await tx.consentGrant.update({
        where: { id: grant.id },
        data: { status: "REVOKED", revokedAt }
      });
      await tx.auditLog.create({
        data: {
          action: "CONSENT_REVOKED",
          actorId: actor.id,
          patientId: actor.patientId,
          requestId: grant.requestId,
          details: "Patient revoked consent"
        }
      });
      await tx.outboxEvent.create({
        data: {
          aggregateId: grant.id,
          eventType: "CONSENT_REVOKED",
          version: 1,
          payload: { requesterId: grant.requesterId, clinicId: grant.clinicId }
        }
      });
      return result;
    });
    metrics.consents.inc({ operation: "revoked" });
    metrics.active.dec();
    return revoked;
  }

  @Get("shared-records/:consentId")
  async sharedRecords(
    @Param("consentId") consentId: string,
    @Req() request: AuthenticatedRequest
  ) {
    return this.authorizedSharedRecords(consentId, request, request.headers["x-purpose"]?.toString());
  }

  @Get("shared-records/:consentId/records/:recordId/versions")
  async sharedRecordVersions(
    @Param("consentId") consentId: string,
    @Param("recordId") recordId: string,
    @Req() request: AuthenticatedRequest
  ) {
    const authorised = await this.authorizedSharedRecords(consentId, request, request.headers["x-purpose"]?.toString());
    if (!authorised.records.some(record => record.id === recordId)) {
      throw new HttpException("Record not found in the approved scope", 404);
    }
    const versions = await this.prisma.recordVersion.findMany({
      where: { recordId },
      include: {
        originalAuthor: { select: { displayName: true } },
        correctingUser: { select: { displayName: true } },
        approvingUser: { select: { displayName: true } }
      },
      orderBy: { version: "asc" }
    });
    return versions.map(version => ({
      id: version.id,
      version: version.version,
      title: version.title,
      summary: version.summary,
      status: version.status,
      originalAuthor: version.originalAuthor.displayName,
      correctingUser: version.correctingUser?.displayName ?? null,
      approvingUser: version.approvingUser?.displayName ?? null,
      correctionReason: version.correctionReason,
      previousVersionId: version.previousVersionId,
      createdAt: version.createdAt.toISOString()
    }));
  }

  @Get("patients/:id/corrections")
  async patientCorrections(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || actor.patientId !== id) throw new ForbiddenException("Patient access required");
    const corrections = await this.prisma.recordCorrection.findMany({
      where: { record: { patientId: id } },
      include: { previousVersion: true, newVersion: true, correctingUser: { select: { displayName: true } } },
      orderBy: { createdAt: "desc" }
    });
    return corrections.map(correction => ({
      id: correction.id,
      recordId: correction.recordId,
      reason: correction.reason,
      correctedBy: correction.correctingUser.displayName,
      correctedAt: correction.createdAt.toISOString(),
      previousVersion: correction.previousVersion.version,
      newVersion: correction.newVersion.version
    }));
  }

  @Post("records/:id/correction-request")
  async correctRecord(
    @Param("id") id: string,
    @Body() body: { reason: string; proposedTitle?: string; proposedSummary?: string },
    @Req() request: AuthenticatedRequest
  ) {
    const actor = actorOrThrow(request);
    const record = await this.prisma.medicalRecord.findUnique({
      where: { id },
      include: { currentVersion: true, originalAuthor: { select: { displayName: true } }, versions: { orderBy: { version: "desc" }, take: 1 } }
    });
    if (!record || !record.currentVersion || !["DOCTOR", "LAB"].includes(actor.role) || record.originalAuthorId !== actor.id || !body.reason?.trim()) {
      if (record) {
        await this.prisma.auditLog.create({
          data: { action: "RECORD_CORRECTION_DENIED", actorId: actor.id, patientId: record.patientId, details: "Record correction authorization failed" }
        });
      }
      throw new ForbiddenException("Only the responsible record author may correct this record");
    }
    if (actor.role !== "DOCTOR" && actor.role !== "LAB") {
      throw new ForbiddenException("Only clinical providers may correct records");
    }
    await this.requireMembership(actor, record.clinicId, actor.role);
    const previous = record.currentVersion;
    const nextVersion = record.versions[0].version + 1;
    const title = body.proposedTitle?.trim() || previous.title;
    const summary = body.proposedSummary?.trim() || previous.summary;
    const contentHash = createHash("sha256").update(`${title}\n${summary}`).digest("hex");
    const corrected = await this.prisma.$transaction(async tx => {
      const version = await tx.recordVersion.create({
        data: {
          recordId: record.id,
          version: nextVersion,
          contentHash,
          title,
          summary,
          originalAuthorId: record.originalAuthorId,
          correctingUserId: actor.id,
          correctionReason: body.reason.trim(),
          previousVersionId: previous.id
        }
      });
      await tx.recordVersion.update({ where: { id: previous.id }, data: { status: "SUPERSEDED" } });
      await tx.medicalRecord.update({
        where: { id: record.id },
        data: { currentVersionId: version.id }
      });
      await tx.recordCorrection.create({
        data: {
          recordId: record.id,
          reason: body.reason.trim(),
          originalAuthorId: record.originalAuthorId,
          correctingUserId: actor.id,
          previousVersionId: previous.id,
          newVersionId: version.id
        }
      });
      await tx.auditLog.create({
        data: {
          action: "RECORD_CORRECTED",
          actorId: actor.id,
          patientId: record.patientId,
          details: `Clinical record corrected; version ${nextVersion} created`
        }
      });
      await tx.outboxEvent.create({
        data: {
          aggregateId: record.id,
          eventType: "RECORD_CORRECTED",
          version: nextVersion,
          payload: { patientId: record.patientId, authorId: record.originalAuthorId }
        }
      });
      return version;
    });
    return {
      id: record.id,
      title: corrected.title,
      summary: corrected.summary,
      version: corrected.version,
      status: corrected.status,
      correctingUser: actor.displayName,
      correctionReason: corrected.correctionReason,
      previousVersionId: corrected.previousVersionId,
      createdAt: corrected.createdAt.toISOString()
    };
  }

  @Post("incidents")
  async reportIncident(
    @Body() body: { recordId: string; category: string; description: string; consentId?: string; purpose?: string },
    @Req() request: AuthenticatedRequest
  ) {
    const actor = actorOrThrow(request);
    const allowedCategories = [
      "PRESCRIPTION_ERROR",
      "DISPENSING_ERROR",
      "LABORATORY_ERROR",
      "WRONG_MEDICATION",
      "WRONG_DOSAGE",
      "WRONG_PATIENT",
      "INCORRECT_LAB_RESULT",
      "INCORRECT_REPORT",
      "OTHER"
    ];
    if (!allowedCategories.includes(body.category) || !body.description?.trim() || body.description.length > 5000) {
      throw new HttpException("A valid incident category and description are required", 400);
    }
    const record = await this.prisma.medicalRecord.findUnique({
      where: { id: body.recordId },
      select: { id: true, patientId: true, clinicId: true, originalAuthorId: true }
    });
    if (!record) throw new HttpException("Record not found", 404);
    let canReport = actor.role === "PATIENT"
      ? actor.patientId === record.patientId
      : (actor.role === "DOCTOR" || actor.role === "LAB") &&
        actor.id === record.originalAuthorId &&
        !!(await this.requireMembership(actor, record.clinicId, actor.role));
    if (!canReport && actor.role === "DOCTOR" && body.consentId && body.purpose) {
      const authorised = await this.authorizedSharedRecords(body.consentId, request, body.purpose);
      canReport = authorised.records.some(item => item.id === record.id);
    }
    if (!canReport) throw new ForbiddenException("Report an incident only for your own records or clinical work");

    const incident = await this.prisma.$transaction(async tx => {
      const created = await tx.clinicalIncident.create({
        data: {
          recordId: record.id,
          category: body.category as Prisma.ClinicalIncidentCreateInput["category"],
          description: body.description.trim(),
          reporterId: actor.id
        }
      });
      await tx.auditLog.create({
        data: {
          action: "INCIDENT_CREATED",
          actorId: actor.id,
          patientId: record.patientId,
          details: `Clinical incident reported as ${body.category}; liability not assigned`
        }
      });
      return created;
    });
    return incident;
  }

  @Patch("incidents/:id/resolve")
  async resolveIncident(
    @Param("id") id: string,
    @Body() body: { status: "RESOLVED" | "DISMISSED"; resolutionNotes: string },
    @Req() request: AuthenticatedRequest
  ) {
    const actor = actorOrThrow(request);
    if (!["RESOLVED", "DISMISSED"].includes(body.status) || !body.resolutionNotes?.trim()) {
      throw new HttpException("Resolution status and notes are required", 400);
    }
    const incident = await this.prisma.clinicalIncident.findUnique({
      where: { id },
      include: { record: { select: { patientId: true, clinicId: true, originalAuthorId: true } } }
    });
    if (
      !incident ||
      incident.record.originalAuthorId !== actor.id ||
      (actor.role !== "DOCTOR" && actor.role !== "LAB")
    ) {
      throw new ForbiddenException("Responsible provider access required");
    }
    await this.requireMembership(actor, incident.record.clinicId, actor.role);
    const resolved = await this.prisma.$transaction(async tx => {
      const result = await tx.clinicalIncident.update({
        where: { id },
        data: { status: body.status, resolutionNotes: body.resolutionNotes.trim(), resolvedById: actor.id, resolvedAt: new Date() }
      });
      await tx.auditLog.create({
        data: {
          action: "INCIDENT_RESOLVED",
          actorId: actor.id,
          patientId: incident.record.patientId,
          details: `Clinical incident marked ${body.status.toLowerCase()}`
        }
      });
      return result;
    });
    return resolved;
  }

  @Get("patients/:id/access-history")
  async accessHistory(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || actor.patientId !== id) throw new ForbiddenException("Patient access required");
    return this.prisma.auditLog.findMany({
      where: { patientId: id },
      select: { id: true, action: true, details: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100
    }).then(events => events.map(event => ({ ...event, at: event.createdAt.toISOString() })));
  }

  @Get("audit")
  async audit(@Req() request: AuthenticatedRequest) {
    const actor = actorOrThrow(request);
    if (actor.role !== "PATIENT" || !actor.patientId) throw new ForbiddenException("Patient-owned audit history required");
    return this.prisma.auditLog.findMany({
      where: { patientId: actor.patientId },
      select: { id: true, action: true, details: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100
    });
  }

  @Public()
  @Get("abdm/status")
  abdmStatus() {
    return { demoAdapter: "enabled", sandboxAdapter: "not_connected", reason: "External credentials are not configured" };
  }

  private async issueSession(user: UserWithPatient, response: Response) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await this.prisma.$transaction(async tx => {
      await tx.session.create({ data: { userId: user.id, tokenHash, expiresAt } });
      await tx.auditLog.create({
        data: {
          action: "SESSION_CREATED",
          actorId: user.id,
          ...(user.patientProfile ? { patientId: user.patientProfile.id } : {}),
          details: "Authenticated session created"
        }
      });
    });
    response.cookie("sehatlink_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: secureSessionCookie(),
      expires: expiresAt,
      path: "/"
    });
    return {
      user: {
        id: user.id,
        name: user.displayName,
        displayName: user.displayName,
        role: user.role,
        ...(user.patientProfile ? { patientId: user.patientProfile.id } : {})
      }
    };
  }

  private otpPepper() {
    const pepper = process.env.OTP_HMAC_PEPPER;
    if (!pepper || pepper.length < 32) throw new ServiceUnavailableException("OTP_HMAC_PEPPER must be configured with at least 32 characters");
    return pepper;
  }

  private async consumeOtpRateLimit(action: string, identifier: string, pepper: string) {
    const identifierHash = hmac(pepper, `${action}:${identifier}`);
    const now = new Date();
    const windowStartedAt = new Date(now.getTime() - 15 * 60 * 1000);
    const updated = await this.prisma.$queryRaw<Array<{ attempts: number }>>(Prisma.sql`
      INSERT INTO "OtpRateLimit" ("id", "identifierHash", "action", "attempts", "windowStartedAt", "updatedAt")
      VALUES (${randomBytes(16).toString("hex")}, ${identifierHash}, ${action}, 1, ${now}, ${now})
      ON CONFLICT ("identifierHash", "action")
      DO UPDATE SET
        "attempts" = CASE
          WHEN "OtpRateLimit"."windowStartedAt" <= ${windowStartedAt} THEN 1
          ELSE "OtpRateLimit"."attempts" + 1
        END,
        "windowStartedAt" = CASE
          WHEN "OtpRateLimit"."windowStartedAt" <= ${windowStartedAt} THEN ${now}
          ELSE "OtpRateLimit"."windowStartedAt"
        END,
        "updatedAt" = ${now}
      WHERE "OtpRateLimit"."windowStartedAt" <= ${windowStartedAt}
         OR "OtpRateLimit"."attempts" < 5
      RETURNING "attempts"
    `);
    if (!updated.length) throw new HttpException("Too many code requests; try again later", 429);
  }

  private async requireMembership(
    actor: AuthenticatedActor,
    clinicId: string | undefined,
    role: "DOCTOR" | "CLINIC" | "LAB"
  ) {
    if (actor.role !== role) throw new ForbiddenException("Required account role is not active");
    const membership = await this.prisma.clinicMember.findFirst({
      where: {
        userId: actor.id,
        role,
        status: "ACTIVE",
        ...(clinicId ? { clinicId } : {})
      },
      select: { clinicId: true }
    });
    if (!membership) throw new ForbiddenException("Active clinic membership required");
    const professional = await this.prisma.healthcareProfessional.findFirst({
      where: { userId: actor.id, clinicId: membership.clinicId, status: "ACTIVE" },
      select: { id: true }
    });
    if (role !== "CLINIC" && !professional) throw new ForbiddenException("Active professional registration required");
    return membership.clinicId;
  }

  private async createClinicalRecord(
    actor: AuthenticatedActor,
    body: { patientId: string; title: string; summary: string; clinicId?: string },
    type: "CONSULTATION" | "PRESCRIPTION" | "LAB_REPORT",
    sensitivity: "GENERAL" | "MEDICATION" | "LABORATORY",
    role: "DOCTOR" | "LAB"
  ) {
    if (actor.role !== role) throw new ForbiddenException(`${role.toLowerCase()} account required`);
    const clinicId = await this.requireMembership(actor, body.clinicId, role);
    if (!body.patientId || !body.title?.trim() || !body.summary?.trim()) {
      throw new HttpException("Patient, title, and clinical summary are required", 400);
    }
    const patient = await this.prisma.patient.findUnique({ where: { id: body.patientId }, select: { id: true } });
    if (!patient) throw new HttpException("Patient not found", 404);
    const recordId = randomBytes(18).toString("base64url");
    const versionId = randomBytes(18).toString("base64url");
    const contentHash = createHash("sha256").update(`${body.title.trim()}\n${body.summary.trim()}`).digest("hex");
    const record = await this.prisma.$transaction(async tx => {
      await tx.medicalRecord.create({
        data: {
          id: recordId,
          patientId: patient.id,
          type,
          sensitivity,
          originalAuthorId: actor.id,
          clinicId,
          date: new Date()
        }
      });
      const version = await tx.recordVersion.create({
        data: {
          id: versionId,
          recordId,
          version: 1,
          contentHash,
          title: body.title.trim(),
          summary: body.summary.trim(),
          originalAuthorId: actor.id
        }
      });
      await tx.medicalRecord.update({ where: { id: recordId }, data: { currentVersionId: version.id } });
      await tx.auditLog.create({
        data: {
          action: type === "PRESCRIPTION" ? "PRESCRIPTION_ISSUED" : type === "LAB_REPORT" ? "LAB_REPORT_CREATED" : "CONSULTATION_CREATED",
          actorId: actor.id,
          patientId: patient.id,
          details: `Clinical record created as version 1 (${type})`
        }
      });
      await tx.outboxEvent.create({
        data: {
          aggregateId: recordId,
          eventType: "MEDICAL_RECORD_CREATED",
          version: 1,
          payload: { patientId: patient.id, authorId: actor.id }
        }
      });
      return tx.medicalRecord.findUniqueOrThrow({
        where: { id: recordId },
        include: { currentVersion: true, originalAuthor: { select: { displayName: true } } }
      });
    });
    return toApiRecord(record);
  }

  private async getRequestDtos(actor: AuthenticatedActor, where: Prisma.AccessRequestWhereInput) {
    const requests = await this.prisma.accessRequest.findMany({
      where,
      include: {
        requester: { select: { displayName: true } },
        clinic: { select: { name: true } },
        grant: { include: { records: { select: { recordId: true } } } }
      },
      orderBy: { createdAt: "desc" }
    });
    const now = new Date();
    const expiredGrants = requests.filter(item =>
      item.grant?.status === "ACTIVE" && item.grant.expiresAt <= now
    );
    if (expiredGrants.length) {
      await this.prisma.$transaction(async tx => {
        for (const item of expiredGrants) {
          const updated = await tx.consentGrant.updateMany({
            where: { id: item.grant?.id, status: "ACTIVE", expiresAt: { lte: now } },
            data: { status: "EXPIRED" }
          });
          if (updated.count) {
            await tx.auditLog.create({
              data: {
                action: "CONSENT_EXPIRED",
                patientId: item.patientId,
                requestId: item.id,
                details: "Consent expired"
              }
            });
          }
        }
      });
    }
    return requests.map(item => {
      const selectedIds = item.grant?.records.map(record => record.recordId) ?? [];
      const status = item.grant
        ? item.grant.status === "ACTIVE" && item.grant.expiresAt <= now ? "EXPIRED" : item.grant.status
        : item.status;
      return {
        id: item.id,
        patientId: item.patientId,
        requesterId: item.requesterId,
        requesterName: item.requester.displayName,
        clinicId: item.clinicId,
        clinicName: item.clinic.name,
        purpose: item.purpose,
        categories: item.requestedCategories,
        recordIds: actor.role === "PATIENT" ? selectedIds : [],
        approvedRecordCount: selectedIds.length,
        status,
        recordFrom: item.recordFrom,
        recordThrough: item.recordThrough,
        startAt: item.startsAt,
        endAt: item.expiresAt
      };
    });
  }

  private async authorizedSharedRecords(
    consentId: string,
    request: AuthenticatedRequest,
    purpose: string | undefined
  ) {
    const actor = actorOrThrow(request);
    if (actor.role !== "DOCTOR") throw new ForbiddenException("Doctor access required");
    const grant = await this.prisma.consentGrant.findFirst({
      where: { OR: [{ id: consentId }, { requestId: consentId }] },
      include: {
        records: {
          include: {
            record: {
              include: { currentVersion: true, originalAuthor: { select: { displayName: true } } }
            }
          }
        }
      }
    });
    if (!grant) {
      await this.prisma.auditLog.create({
        data: { action: "UNAUTHORISED_RECORD_READ", actorId: actor.id, details: "Shared record read attempted without an existing grant" }
      });
      throw new HttpException("Consent not found", 404);
    }
    const deny = async (reason: string): Promise<never> => {
      await this.prisma.auditLog.create({
        data: {
          action: "UNAUTHORISED_RECORD_READ",
          actorId: actor.id,
          patientId: grant.patientId,
          requestId: grant.requestId,
          details: `Record access denied: ${reason}`
        }
      });
      throw new ForbiddenException("No authorised records");
    };
    const membership = await this.prisma.clinicMember.findFirst({
      where: { userId: actor.id, clinicId: grant.clinicId, role: "DOCTOR", status: "ACTIVE" },
      select: { clinicId: true }
    });
    const professional = membership
      ? await this.prisma.healthcareProfessional.findFirst({
          where: { userId: actor.id, clinicId: grant.clinicId, status: "ACTIVE" },
          select: { id: true }
        })
      : null;
    if (!membership || !professional) return deny("clinic membership mismatch");
    if (grant.status !== "ACTIVE" || grant.revokedAt) return deny("consent inactive or revoked");
    if (grant.expiresAt <= new Date() || grant.startsAt > new Date()) {
      if (grant.expiresAt <= new Date()) {
        await this.prisma.$transaction(async tx => {
          await tx.consentGrant.updateMany({
            where: { id: grant.id, status: "ACTIVE", expiresAt: { lte: new Date() } },
            data: { status: "EXPIRED" }
          });
          await tx.auditLog.create({
            data: {
              action: "CONSENT_EXPIRED",
              patientId: grant.patientId,
              requestId: grant.requestId,
              details: "Consent expired"
            }
          });
        });
      }
      return deny("consent outside active time window");
    }
    if (!purpose || purpose !== grant.purpose) return deny("purpose mismatch");

    const consent: ConsentLike = {
      status: grant.status,
      requesterId: grant.requesterId,
      clinicId: grant.clinicId,
      patientId: grant.patientId,
      purpose: grant.purpose,
      recordIds: grant.records.map(item => item.recordId),
      categories: [],
      startAt: grant.startsAt.toISOString(),
      endAt: grant.expiresAt.toISOString()
    };
    const actorLike: ActorLike = { id: actor.id, role: actor.role, clinicId: grant.clinicId };
    const records: NonNullable<ReturnType<typeof toApiRecord>>[] = [];
    for (const item of grant.records) {
      const record = item.record;
      const decision = authorizeRecordRead(actorLike, consent, {
        id: record.id,
        patientId: record.patientId,
        category: record.sensitivity,
        date: record.date.toISOString()
      }, purpose);
      if (!decision.allowed || record.currentStatus !== "CURRENT" || !record.currentVersion) {
        return deny(decision.allowed ? "record is not current" : decision.reason);
      }
      const apiRecord = toApiRecord(record);
      if (apiRecord) records.push(apiRecord);
    }
    await this.prisma.auditLog.create({
      data: {
        action: "RECORDS_READ",
        actorId: actor.id,
        patientId: grant.patientId,
        requestId: grant.requestId,
        details: `Authorised record read completed for ${records.length} record(s)`
      }
    });
    return { consentId: grant.id, source: "database-authorised-consent", records };
  }

  private async auditDeniedRead(actor: AuthenticatedActor, patientId: string) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, select: { id: true } });
    await this.prisma.auditLog.create({
      data: {
        action: "UNAUTHORISED_RECORD_READ",
        actorId: actor.id,
        ...(patient ? { patientId: patient.id } : {}),
        details: "Patient timeline access denied"
      }
    });
  }
}

@Module({
  controllers: [SehatLinkController],
  providers: [PrismaService, { provide: APP_GUARD, useClass: SessionAuthGuard }]
})
export class AppModule {}

async function bootstrap() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  app.enableCors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/], credentials: true });
  app.enableShutdownHooks();
  const config = new DocumentBuilder()
    .setTitle("SehatLink API")
    .setDescription("Patient-controlled healthcare records and consent API")
    .setVersion("1.0")
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, config));
  app.getHttpAdapter().get("/metrics", async (_request: unknown, response: { set: (key: string, value: string) => void; send: (value: string) => void }) => {
    response.set("Content-Type", register.contentType);
    response.send(await register.metrics());
  });
  await app.listen(process.env.API_PORT || 4000);
  console.log(JSON.stringify({ level: "info", service: "sehatlink-api", event: "started", port: process.env.API_PORT || 4000 }));
}

if (require.main === module) {
  void bootstrap();
}
