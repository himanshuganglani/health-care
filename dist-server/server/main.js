"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = exports.SehatLinkController = void 0;
require("reflect-metadata");
const node_fs_1 = require("node:fs");
const node_crypto_1 = require("node:crypto");
const core_1 = require("@nestjs/core");
const common_1 = require("@nestjs/common");
const core_2 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const helmet_1 = __importDefault(require("helmet"));
const prom_client_1 = require("prom-client");
const privacy_1 = require("./privacy");
const patient_search_1 = require("./patient-search");
const auth_1 = require("./auth");
const email_1 = require("./email");
const prisma_service_1 = require("./prisma.service");
const metrics = {
    consents: new prom_client_1.Counter({ name: "sehatlink_consent_workflow_total", help: "Consent workflow operations", labelNames: ["operation"] }),
    active: new prom_client_1.Gauge({ name: "sehatlink_active_consents", help: "Active consent grants" })
};
(0, prom_client_1.collectDefaultMetrics)({ register: prom_client_1.register });
const sensitivityValues = [
    "GENERAL",
    "LABORATORY",
    "MEDICATION",
    "MENTAL_HEALTH",
    "HIV_RELATED",
    "SEXUAL_REPRODUCTIVE_HEALTH",
    "OTHER_SENSITIVE"
];
function actorOrThrow(request) {
    if (!request.actor)
        throw new common_1.UnauthorizedException("Authentication required");
    return request.actor;
}
function categoriesFrom(value) {
    if (!Array.isArray(value) || value.length === 0 || !value.every(item => sensitivityValues.includes(item))) {
        throw new common_1.HttpException("Select one or more valid record categories", common_1.HttpStatus.BAD_REQUEST);
    }
    return [...new Set(value)];
}
function toApiRecord(record) {
    if (!record.currentVersion)
        return null;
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
function hmac(pepper, value) {
    return (0, node_crypto_1.createHmac)("sha256", pepper).update(value).digest("hex");
}
function safeEmail(email) {
    const [local = "", domain = ""] = email.split("@");
    return `${local.slice(0, 1)}***@${domain}`;
}
function secureSessionCookie() {
    if (process.env.SESSION_COOKIE_SECURE === "true")
        return true;
    if (process.env.SESSION_COOKIE_SECURE === "false")
        return false;
    return process.env.NODE_ENV === "production";
}
let SehatLinkController = class SehatLinkController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    health() {
        return { status: "ok", service: "sehatlink-api", timestamp: new Date().toISOString() };
    }
    async ready() {
        await this.prisma.$queryRaw `SELECT 1`;
        return { status: "ready", dependencies: { postgres: "ready" } };
    }
    async login(body, response) {
        const user = body.username
            ? await this.prisma.user.findUnique({ where: { username: body.username }, include: { patientProfile: true } })
            : null;
        if (!user || !body.password || !(await bcryptjs_1.default.compare(body.password, user.passwordHash))) {
            throw new common_1.UnauthorizedException("Invalid credentials");
        }
        return this.issueSession(user, response);
    }
    async sendLoginOtp(body) {
        const email = body.email?.trim().toLowerCase();
        if (!email || !email.includes("@"))
            throw new common_1.HttpException("A valid email is required", 400);
        const pepper = this.otpPepper();
        await this.consumeOtpRateLimit("login", email, pepper);
        const user = await this.prisma.user.findUnique({
            where: { email },
            include: { patientProfile: true }
        });
        if (!user || !user.emailVerified) {
            return { deliveryStatus: "NOT_SENT", maskedEmail: safeEmail(email), expiresInSeconds: 300 };
        }
        const otp = String((0, node_crypto_1.randomInt)(100000, 1000000));
        const challengeId = (0, node_crypto_1.randomBytes)(18).toString("base64url");
        const otpHash = hmac(pepper, `${otp}:login:${challengeId}:${email}`);
        const challenge = await this.prisma.passwordlessLoginChallenge.create({
            data: { id: challengeId, email, otpHash, expiresAt: new Date(Date.now() + 5 * 60 * 1000) }
        });
        let delivery;
        try {
            delivery = await (0, email_1.sendLoginOtp)(email, otp);
        }
        catch (error) {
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
    async verifyLoginOtp(body, response) {
        const email = body.email?.trim().toLowerCase();
        const otp = body.otp?.trim();
        if (!email || !/^\d{6}$/.test(otp || ""))
            throw new common_1.HttpException("Email and six-digit code are required", 400);
        const pepper = this.otpPepper();
        const challenge = await this.prisma.passwordlessLoginChallenge.findFirst({
            where: { email, usedAt: null },
            orderBy: { createdAt: "desc" }
        });
        if (!challenge)
            throw new common_1.HttpException("Login challenge not found", 400);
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
        if (attempt.count !== 1)
            throw new common_1.HttpException("Login challenge expired or maximum attempts exceeded", 429);
        const expected = Buffer.from(challenge.otpHash, "hex");
        const actual = Buffer.from(hmac(pepper, `${otp}:login:${challenge.id}:${email}`), "hex");
        if (!(0, node_crypto_1.timingSafeEqual)(expected, actual)) {
            const user = await this.prisma.user.findUnique({ where: { email }, include: { patientProfile: true } });
            await this.prisma.auditLog.create({
                data: {
                    action: "LOGIN_OTP_REJECTED",
                    ...(user ? { actorId: user.id } : {}),
                    ...(user?.patientProfile ? { patientId: user.patientProfile.id } : {}),
                    details: "Passwordless login challenge verification failed"
                }
            });
            throw new common_1.UnauthorizedException("Invalid login code");
        }
        const user = await this.prisma.user.findUnique({
            where: { email },
            include: { patientProfile: true }
        });
        if (!user || !user.emailVerified)
            throw new common_1.UnauthorizedException("Account is not eligible for passwordless login");
        const claimed = await this.prisma.passwordlessLoginChallenge.updateMany({
            where: { id: challenge.id, usedAt: null, expiresAt: { gt: new Date() } },
            data: { usedAt: new Date() }
        });
        if (claimed.count !== 1)
            throw new common_1.UnauthorizedException("Login code has already been used");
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
    async session(request) {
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
    async logout(request, response) {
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
    async patients(request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || !actor.patientId)
            throw new common_1.ForbiddenException("Patient-owned profile access required");
        const patient = await this.prisma.patient.findUnique({
            where: { id: actor.patientId },
            select: { id: true, name: true, age: true, location: true }
        });
        return patient ? [patient] : [];
    }
    async patient(query, request) {
        const actor = actorOrThrow(request);
        if (actor.role === "PATIENT") {
            if (actor.patientId !== query)
                throw new common_1.ForbiddenException("Patient-owned profile access required");
            return this.prisma.patient.findUnique({ where: { id: query }, select: { id: true, name: true } });
        }
        if (actor.role !== "DOCTOR") {
            await this.prisma.auditLog.create({
                data: { action: "UNAUTHORISED_RECORD_READ", actorId: actor.id, details: "Non-doctor attempted a shared record read" }
            });
            throw new common_1.ForbiddenException("Doctor access required");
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
        const uniqueMatches = (0, patient_search_1.findPatientsByIdOrName)(matches, query);
        if (uniqueMatches.length === 0)
            throw new common_1.HttpException("Patient not found", 404);
        if (uniqueMatches.length > 1)
            throw new common_1.HttpException("Multiple patients match this name. Search by patient ID.", 409);
        return uniqueMatches[0];
    }
    async patientRecords(id, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || actor.patientId !== id) {
            await this.auditDeniedRead(actor, id);
            throw new common_1.ForbiddenException("Patient-owned timeline access required");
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
    async registerPatient(body, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "CLINIC")
            throw new common_1.ForbiddenException("Clinic account required");
        const clinicId = await this.requireMembership(actor, undefined, "CLINIC");
        if (!body.name?.trim() || !Number.isInteger(body.age) || body.age < 0 || !body.location?.trim()) {
            throw new common_1.HttpException("Name, valid age, and location are required", 400);
        }
        const patient = await this.prisma.patient.create({
            data: {
                id: `SL-${(0, node_crypto_1.randomBytes)(5).toString("hex").toUpperCase()}`,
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
    async consultation(body, request) {
        return this.createClinicalRecord(actorOrThrow(request), body, "CONSULTATION", "GENERAL", "DOCTOR");
    }
    async prescription(body, request) {
        return this.createClinicalRecord(actorOrThrow(request), body, "PRESCRIPTION", "MEDICATION", "DOCTOR");
    }
    async labReport(body, request) {
        return this.createClinicalRecord(actorOrThrow(request), body, "LAB_REPORT", "LABORATORY", "LAB");
    }
    async createAccessRequest(body, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "DOCTOR")
            throw new common_1.ForbiddenException("Authenticated doctor required");
        await this.requireMembership(actor, body.clinicId, "DOCTOR");
        if (!body.patientId || !body.purpose?.trim() || body.purpose.trim().length > 1000) {
            throw new common_1.HttpException("Patient, purpose, and requested scope are required", 400);
        }
        const categories = categoriesFrom(body.categories);
        const durationHours = body.durationHours ?? 24;
        if (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 24 * 90) {
            throw new common_1.HttpException("Access duration must be between 1 hour and 90 days", 400);
        }
        const recordFrom = body.recordFrom ? new Date(body.recordFrom) : undefined;
        const recordThrough = body.recordThrough ? new Date(body.recordThrough) : undefined;
        if ((recordFrom && Number.isNaN(recordFrom.getTime())) ||
            (recordThrough && Number.isNaN(recordThrough.getTime())) ||
            (recordFrom && recordThrough && recordFrom > recordThrough)) {
            throw new common_1.HttpException("Requested record date range is invalid", 400);
        }
        if (recordThrough)
            recordThrough.setUTCHours(23, 59, 59, 999);
        const patient = await this.prisma.patient.findUnique({
            where: { id: body.patientId },
            select: { id: true, name: true, email: true, emailVerified: true }
        });
        if (!patient)
            throw new common_1.HttpException("Patient not found", 404);
        const clinic = await this.prisma.clinic.findUnique({ where: { id: body.clinicId }, select: { name: true } });
        if (!clinic)
            throw new common_1.ForbiddenException("Active clinic membership required");
        const startsAt = new Date();
        const expiresAt = new Date(startsAt.getTime() + durationHours * 60 * 60 * 1000);
        const created = await this.prisma.$transaction(async (tx) => {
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
                const delivery = await (0, email_1.sendEmail)(patient.email, "A provider requested access to your SehatLink records", [
                    `${actor.displayName} at ${clinic.name} requested access to your records.`,
                    `Purpose: ${body.purpose.trim()}`,
                    `Requested categories: ${categories.join(", ")}`,
                    `Record date range: ${recordFrom?.toISOString().slice(0, 10) ?? "not specified"} to ${recordThrough?.toISOString().slice(0, 10) ?? "not specified"}`,
                    `Requested duration: ${durationHours} hour(s).`,
                    "Review the request in your SehatLink patient portal. No records are shared until you select and approve them."
                ].join("\n"));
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
            }
            catch (error) {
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
                if (!(error instanceof common_1.ServiceUnavailableException))
                    throw error;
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
    async accessRequests(request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" && actor.role !== "DOCTOR")
            throw new common_1.ForbiddenException("Patient or doctor account required");
        if (actor.role === "PATIENT" && !actor.patientId)
            throw new common_1.ForbiddenException("Patient profile is not linked to this account");
        const where = actor.role === "PATIENT"
            ? { patientId: actor.patientId }
            : { requesterId: actor.id };
        return this.getRequestDtos(actor, where);
    }
    async patientAccessRequests(id, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || actor.patientId !== id)
            throw new common_1.ForbiddenException("Patient access required");
        return this.getRequestDtos(actor, { patientId: id });
    }
    async approveAccessRequest(id, body = {}, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || !actor.patientId)
            throw new common_1.ForbiddenException("Patient access required");
        const accessRequest = await this.prisma.accessRequest.findFirst({
            where: { id, patientId: actor.patientId, status: "PENDING" },
            include: { records: true }
        });
        if (!accessRequest)
            throw new common_1.HttpException("Pending request not found", 404);
        if (accessRequest.expiresAt <= new Date())
            throw new common_1.HttpException("Access request has expired", 409);
        const selectedIds = [...new Set(body.recordIds || [])];
        if (!selectedIds.length)
            throw new common_1.HttpException("Select at least one record before approving", 400);
        const dateFilter = {};
        if (accessRequest.recordFrom)
            dateFilter.gte = accessRequest.recordFrom;
        if (accessRequest.recordThrough)
            dateFilter.lte = accessRequest.recordThrough;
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
            throw new common_1.HttpException("Selected records do not match the requested scope", 400);
        }
        const approved = await this.prisma.$transaction(async (tx) => {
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
    async rejectAccessRequest(id, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || !actor.patientId)
            throw new common_1.ForbiddenException("Patient access required");
        const result = await this.prisma.$transaction(async (tx) => {
            const accessRequest = await tx.accessRequest.findFirst({
                where: { id, patientId: actor.patientId, status: "PENDING" }
            });
            if (!accessRequest)
                throw new common_1.HttpException("Pending request not found", 404);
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
    async revokeConsent(id, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || !actor.patientId)
            throw new common_1.ForbiddenException("Patient access required");
        const grant = await this.prisma.consentGrant.findFirst({
            where: { patientId: actor.patientId, OR: [{ id }, { requestId: id }] }
        });
        if (!grant)
            throw new common_1.HttpException("Consent not found", 404);
        if (grant.status !== "ACTIVE")
            throw new common_1.HttpException("Consent is not active", 409);
        const revokedAt = new Date();
        const revoked = await this.prisma.$transaction(async (tx) => {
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
    async sharedRecords(consentId, request) {
        return this.authorizedSharedRecords(consentId, request, request.headers["x-purpose"]?.toString());
    }
    async sharedRecordVersions(consentId, recordId, request) {
        const authorised = await this.authorizedSharedRecords(consentId, request, request.headers["x-purpose"]?.toString());
        if (!authorised.records.some(record => record.id === recordId)) {
            throw new common_1.HttpException("Record not found in the approved scope", 404);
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
    async patientCorrections(id, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || actor.patientId !== id)
            throw new common_1.ForbiddenException("Patient access required");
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
    async correctRecord(id, body, request) {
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
            throw new common_1.ForbiddenException("Only the responsible record author may correct this record");
        }
        if (actor.role !== "DOCTOR" && actor.role !== "LAB") {
            throw new common_1.ForbiddenException("Only clinical providers may correct records");
        }
        await this.requireMembership(actor, record.clinicId, actor.role);
        const previous = record.currentVersion;
        const nextVersion = record.versions[0].version + 1;
        const title = body.proposedTitle?.trim() || previous.title;
        const summary = body.proposedSummary?.trim() || previous.summary;
        const contentHash = (0, node_crypto_1.createHash)("sha256").update(`${title}\n${summary}`).digest("hex");
        const corrected = await this.prisma.$transaction(async (tx) => {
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
    async reportIncident(body, request) {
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
            throw new common_1.HttpException("A valid incident category and description are required", 400);
        }
        const record = await this.prisma.medicalRecord.findUnique({
            where: { id: body.recordId },
            select: { id: true, patientId: true, clinicId: true, originalAuthorId: true }
        });
        if (!record)
            throw new common_1.HttpException("Record not found", 404);
        let canReport = actor.role === "PATIENT"
            ? actor.patientId === record.patientId
            : (actor.role === "DOCTOR" || actor.role === "LAB") &&
                actor.id === record.originalAuthorId &&
                !!(await this.requireMembership(actor, record.clinicId, actor.role));
        if (!canReport && actor.role === "DOCTOR" && body.consentId && body.purpose) {
            const authorised = await this.authorizedSharedRecords(body.consentId, request, body.purpose);
            canReport = authorised.records.some(item => item.id === record.id);
        }
        if (!canReport)
            throw new common_1.ForbiddenException("Report an incident only for your own records or clinical work");
        const incident = await this.prisma.$transaction(async (tx) => {
            const created = await tx.clinicalIncident.create({
                data: {
                    recordId: record.id,
                    category: body.category,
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
    async resolveIncident(id, body, request) {
        const actor = actorOrThrow(request);
        if (!["RESOLVED", "DISMISSED"].includes(body.status) || !body.resolutionNotes?.trim()) {
            throw new common_1.HttpException("Resolution status and notes are required", 400);
        }
        const incident = await this.prisma.clinicalIncident.findUnique({
            where: { id },
            include: { record: { select: { patientId: true, clinicId: true, originalAuthorId: true } } }
        });
        if (!incident ||
            incident.record.originalAuthorId !== actor.id ||
            (actor.role !== "DOCTOR" && actor.role !== "LAB")) {
            throw new common_1.ForbiddenException("Responsible provider access required");
        }
        await this.requireMembership(actor, incident.record.clinicId, actor.role);
        const resolved = await this.prisma.$transaction(async (tx) => {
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
    async accessHistory(id, request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || actor.patientId !== id)
            throw new common_1.ForbiddenException("Patient access required");
        return this.prisma.auditLog.findMany({
            where: { patientId: id },
            select: { id: true, action: true, details: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            take: 100
        }).then(events => events.map(event => ({ ...event, at: event.createdAt.toISOString() })));
    }
    async audit(request) {
        const actor = actorOrThrow(request);
        if (actor.role !== "PATIENT" || !actor.patientId)
            throw new common_1.ForbiddenException("Patient-owned audit history required");
        return this.prisma.auditLog.findMany({
            where: { patientId: actor.patientId },
            select: { id: true, action: true, details: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            take: 100
        });
    }
    abdmStatus() {
        return { demoAdapter: "enabled", sandboxAdapter: "not_connected", reason: "External credentials are not configured" };
    }
    async issueSession(user, response) {
        const token = (0, node_crypto_1.randomBytes)(32).toString("base64url");
        const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
        const tokenHash = (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
        await this.prisma.$transaction(async (tx) => {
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
    otpPepper() {
        const pepper = process.env.OTP_HMAC_PEPPER;
        if (!pepper || pepper.length < 32)
            throw new common_1.ServiceUnavailableException("OTP_HMAC_PEPPER must be configured with at least 32 characters");
        return pepper;
    }
    async consumeOtpRateLimit(action, identifier, pepper) {
        const identifierHash = hmac(pepper, `${action}:${identifier}`);
        const now = new Date();
        const windowStartedAt = new Date(now.getTime() - 15 * 60 * 1000);
        const updated = await this.prisma.$queryRaw(client_1.Prisma.sql `
      INSERT INTO "OtpRateLimit" ("id", "identifierHash", "action", "attempts", "windowStartedAt", "updatedAt")
      VALUES (${(0, node_crypto_1.randomBytes)(16).toString("hex")}, ${identifierHash}, ${action}, 1, ${now}, ${now})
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
        if (!updated.length)
            throw new common_1.HttpException("Too many code requests; try again later", 429);
    }
    async requireMembership(actor, clinicId, role) {
        if (actor.role !== role)
            throw new common_1.ForbiddenException("Required account role is not active");
        const membership = await this.prisma.clinicMember.findFirst({
            where: {
                userId: actor.id,
                role,
                status: "ACTIVE",
                ...(clinicId ? { clinicId } : {})
            },
            select: { clinicId: true }
        });
        if (!membership)
            throw new common_1.ForbiddenException("Active clinic membership required");
        const professional = await this.prisma.healthcareProfessional.findFirst({
            where: { userId: actor.id, clinicId: membership.clinicId, status: "ACTIVE" },
            select: { id: true }
        });
        if (role !== "CLINIC" && !professional)
            throw new common_1.ForbiddenException("Active professional registration required");
        return membership.clinicId;
    }
    async createClinicalRecord(actor, body, type, sensitivity, role) {
        if (actor.role !== role)
            throw new common_1.ForbiddenException(`${role.toLowerCase()} account required`);
        const clinicId = await this.requireMembership(actor, body.clinicId, role);
        if (!body.patientId || !body.title?.trim() || !body.summary?.trim()) {
            throw new common_1.HttpException("Patient, title, and clinical summary are required", 400);
        }
        const patient = await this.prisma.patient.findUnique({ where: { id: body.patientId }, select: { id: true } });
        if (!patient)
            throw new common_1.HttpException("Patient not found", 404);
        const recordId = (0, node_crypto_1.randomBytes)(18).toString("base64url");
        const versionId = (0, node_crypto_1.randomBytes)(18).toString("base64url");
        const contentHash = (0, node_crypto_1.createHash)("sha256").update(`${body.title.trim()}\n${body.summary.trim()}`).digest("hex");
        const record = await this.prisma.$transaction(async (tx) => {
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
    async getRequestDtos(actor, where) {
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
        const expiredGrants = requests.filter(item => item.grant?.status === "ACTIVE" && item.grant.expiresAt <= now);
        if (expiredGrants.length) {
            await this.prisma.$transaction(async (tx) => {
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
    async authorizedSharedRecords(consentId, request, purpose) {
        const actor = actorOrThrow(request);
        if (actor.role !== "DOCTOR")
            throw new common_1.ForbiddenException("Doctor access required");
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
            throw new common_1.HttpException("Consent not found", 404);
        }
        const deny = async (reason) => {
            await this.prisma.auditLog.create({
                data: {
                    action: "UNAUTHORISED_RECORD_READ",
                    actorId: actor.id,
                    patientId: grant.patientId,
                    requestId: grant.requestId,
                    details: `Record access denied: ${reason}`
                }
            });
            throw new common_1.ForbiddenException("No authorised records");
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
        if (!membership || !professional)
            return deny("clinic membership mismatch");
        if (grant.status !== "ACTIVE" || grant.revokedAt)
            return deny("consent inactive or revoked");
        if (grant.expiresAt <= new Date() || grant.startsAt > new Date()) {
            if (grant.expiresAt <= new Date()) {
                await this.prisma.$transaction(async (tx) => {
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
        if (!purpose || purpose !== grant.purpose)
            return deny("purpose mismatch");
        const consent = {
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
        const actorLike = { id: actor.id, role: actor.role, clinicId: grant.clinicId };
        const records = [];
        for (const item of grant.records) {
            const record = item.record;
            const decision = (0, privacy_1.authorizeRecordRead)(actorLike, consent, {
                id: record.id,
                patientId: record.patientId,
                category: record.sensitivity,
                date: record.date.toISOString()
            }, purpose);
            if (!decision.allowed || record.currentStatus !== "CURRENT" || !record.currentVersion) {
                return deny(decision.allowed ? "record is not current" : decision.reason);
            }
            const apiRecord = toApiRecord(record);
            if (apiRecord)
                records.push(apiRecord);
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
    async auditDeniedRead(actor, patientId) {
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
};
exports.SehatLinkController = SehatLinkController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)("health"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "health", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)("health/ready"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "ready", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)("auth/login"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "login", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)("auth/passwordless/send-otp"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "sendLoginOtp", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)("auth/passwordless/verify-otp"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "verifyLoginOtp", null);
__decorate([
    (0, common_1.Get)("auth/session"),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "session", null);
__decorate([
    (0, common_1.Post)("auth/logout"),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "logout", null);
__decorate([
    (0, common_1.Get)("patients"),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "patients", null);
__decorate([
    (0, common_1.Get)("patients/:id"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "patient", null);
__decorate([
    (0, common_1.Get)("patients/:id/records"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "patientRecords", null);
__decorate([
    (0, common_1.Post)("patients"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "registerPatient", null);
__decorate([
    (0, common_1.Post)("consultations"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "consultation", null);
__decorate([
    (0, common_1.Post)("prescriptions"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "prescription", null);
__decorate([
    (0, common_1.Post)("lab-reports"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "labReport", null);
__decorate([
    (0, common_1.Post)("access-requests"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "createAccessRequest", null);
__decorate([
    (0, common_1.Get)("access-requests"),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "accessRequests", null);
__decorate([
    (0, common_1.Get)("patients/:id/access-requests"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "patientAccessRequests", null);
__decorate([
    (0, common_1.Post)("access-requests/:id/approve"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "approveAccessRequest", null);
__decorate([
    (0, common_1.Post)("access-requests/:id/reject"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "rejectAccessRequest", null);
__decorate([
    (0, common_1.Post)("consents/:id/revoke"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "revokeConsent", null);
__decorate([
    (0, common_1.Get)("shared-records/:consentId"),
    __param(0, (0, common_1.Param)("consentId")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "sharedRecords", null);
__decorate([
    (0, common_1.Get)("shared-records/:consentId/records/:recordId/versions"),
    __param(0, (0, common_1.Param)("consentId")),
    __param(1, (0, common_1.Param)("recordId")),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "sharedRecordVersions", null);
__decorate([
    (0, common_1.Get)("patients/:id/corrections"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "patientCorrections", null);
__decorate([
    (0, common_1.Post)("records/:id/correction-request"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "correctRecord", null);
__decorate([
    (0, common_1.Post)("incidents"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "reportIncident", null);
__decorate([
    (0, common_1.Patch)("incidents/:id/resolve"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "resolveIncident", null);
__decorate([
    (0, common_1.Get)("patients/:id/access-history"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "accessHistory", null);
__decorate([
    (0, common_1.Get)("audit"),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SehatLinkController.prototype, "audit", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)("abdm/status"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "abdmStatus", null);
exports.SehatLinkController = SehatLinkController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SehatLinkController);
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        controllers: [SehatLinkController],
        providers: [prisma_service_1.PrismaService, { provide: core_2.APP_GUARD, useClass: auth_1.SessionAuthGuard }]
    })
], AppModule);
async function bootstrap() {
    if ((0, node_fs_1.existsSync)(".env"))
        process.loadEnvFile(".env");
    const app = await core_1.NestFactory.create(AppModule);
    app.use((0, helmet_1.default)());
    app.enableCors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/], credentials: true });
    app.enableShutdownHooks();
    const config = new swagger_1.DocumentBuilder()
        .setTitle("SehatLink API")
        .setDescription("Patient-controlled healthcare records and consent API")
        .setVersion("1.0")
        .build();
    swagger_1.SwaggerModule.setup("docs", app, swagger_1.SwaggerModule.createDocument(app, config));
    app.getHttpAdapter().get("/metrics", async (_request, response) => {
        response.set("Content-Type", prom_client_1.register.contentType);
        response.send(await prom_client_1.register.metrics());
    });
    await app.listen(process.env.API_PORT || 4000);
    console.log(JSON.stringify({ level: "info", service: "sehatlink-api", event: "started", port: process.env.API_PORT || 4000 }));
}
if (require.main === module) {
    void bootstrap();
}
