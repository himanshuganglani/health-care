"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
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
require("reflect-metadata");
const core_1 = require("@nestjs/core");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const helmet_1 = __importDefault(require("helmet"));
const crypto = __importStar(require("crypto"));
const prom_client_1 = require("prom-client");
const privacy_1 = require("./privacy");
const patient_search_1 = require("./patient-search");
const metrics = {
    requests: new prom_client_1.Counter({ name: "sehatlink_http_requests_total", help: "HTTP requests", labelNames: ["route"] }),
    consents: new prom_client_1.Counter({ name: "sehatlink_consent_workflow_total", help: "Consent workflow operations", labelNames: ["operation"] }),
    active: new prom_client_1.Gauge({ name: "sehatlink_active_consents", help: "Active consent grants" })
};
(0, prom_client_1.collectDefaultMetrics)({ register: prom_client_1.register });
let SehatLinkStore = class SehatLinkStore {
    patients = [{ id: "SL-10024", name: "Sunita Devi", age: 46, location: "Jaipur", phone: "********42", email: "sunita@example.test", emailVerified: true, abha: null }];
    users = [
        { id: "patient-1", name: "Sunita Devi", role: "PATIENT", username: "sunita", password: "sunita123", email: "sunita@example.test", patientId: "SL-10024" },
        { id: "doctor-a", name: "Dr. Aarav Sharma", role: "DOCTOR", username: "doctor-a", password: "doctor123", email: "aarav@example.test", clinicId: "clinic-a" },
        { id: "doctor-b", name: "Dr. Meera Kapoor", role: "DOCTOR", username: "doctor-b", password: "doctor123", email: "meera@example.test", clinicId: "clinic-b" },
        { id: "clinic-1", name: "Pink City Clinic", role: "CLINIC", username: "clinic", password: "clinic123", email: "clinic@example.test", clinicId: "clinic-a" },
        { id: "lab-1", name: "Jaipur Diagnostics", role: "LAB", username: "lab", password: "lab123", email: "lab@example.test", clinicId: "lab-jaipur" }
    ];
    records = [
        { id: "rec-001", patientId: "SL-10024", type: "consultation", title: "Hypertension follow-up", summary: "BP 138/88 mmHg; improvement noted. Continue lifestyle measures.", date: "2026-12-12", clinician: "Dr. Aarav Sharma", category: "GENERAL", originalAuthorId: "doctor-a", clinicId: "clinic-a", status: "CURRENT", version: 1 },
        { id: "rec-002", patientId: "SL-10024", type: "prescription", title: "Prescription: Hypertension", summary: "Telmisartan 40 mg — once daily in morning. 30 days.", date: "2026-12-12", clinician: "Dr. Aarav Sharma", category: "MEDICATION", originalAuthorId: "doctor-a", clinicId: "clinic-a", status: "CURRENT", version: 1 },
        { id: "rec-003", patientId: "SL-10024", type: "lab_report", title: "Complete metabolic profile", summary: "Fasting glucose 98 mg/dL. Creatinine 0.9 mg/dL. LDL 112 mg/dL.", date: "2026-12-10", clinician: "Jaipur Diagnostics", category: "LABORATORY", originalAuthorId: "lab-1", clinicId: "lab-jaipur", status: "CURRENT", version: 1 },
        { id: "rec-004", patientId: "SL-10024", type: "consultation", title: "Confidential clinical review", summary: "Fictional HIV-related clinical note.", date: "2026-12-08", clinician: "Dr. Aarav Sharma", category: "HIV_RELATED", originalAuthorId: "doctor-a", clinicId: "clinic-a", status: "CURRENT", version: 1 }
    ];
    requests = [];
    audit = [
        { id: "audit-1", action: "PATIENT_REGISTERED", actor: "Clinic A", patientId: "SL-10024", details: "Fictional patient registered", at: "2026-12-10T09:00:00+05:30" }
    ];
    loginChallenges = new Map();
    corrections = [];
    incidents = [];
    cache = new Map();
    login(username, password) {
        const user = this.users.find(u => u.username === username && u.password === password);
        if (!user)
            throw new common_1.HttpException("Invalid credentials", common_1.HttpStatus.UNAUTHORIZED);
        return { token: `demo-${user.id}`, user: { id: user.id, name: user.name, role: user.role, patientId: user.patientId, clinicId: user.clinicId } };
    }
    actor(userId) {
        const user = this.users.find(u => u.id === userId || `demo-${u.id}` === userId);
        if (!user)
            return undefined;
        return { id: user.id, role: user.role, clinicId: user.clinicId, patientId: user.patientId };
    }
    addAudit(action, actor, patientId, details) {
        this.audit.unshift({ id: crypto.randomUUID(), action, actor, patientId, details, at: new Date().toISOString() });
    }
};
SehatLinkStore = __decorate([
    (0, common_1.Injectable)()
], SehatLinkStore);
let SehatLinkController = class SehatLinkController {
    store = new SehatLinkStore();
    health() { return { status: "ok", service: "sehatlink-core", timestamp: new Date().toISOString() }; }
    ready() { return { status: "ready", dependencies: { postgres: "configured", redis: "optional", kafka: "optional", minio: "optional" } }; }
    metricsEndpoint() { return "prometheus metrics enabled"; }
    login(body) { return this.store.login(body.username, body.password); }
    sendLoginOtp(body) {
        if (!body.email)
            throw new common_1.HttpException("Email is required", 400);
        const user = this.store.users.find(u => u.email === body.email);
        if (!user)
            throw new common_1.HttpException("Email not registered", 404);
        const otp = process.env.DEMO_EMAIL_INBOX === "true" ? "482731" : String(crypto.randomInt(100000, 999999));
        const pepper = process.env.OTP_HMAC_PEPPER || "demo-only-change-in-production";
        const hash = crypto.createHmac("sha256", pepper).update(`${otp}:login:${body.email}`).digest("hex");
        this.store.loginChallenges.set(body.email, { hash, expiresAt: Date.now() + 5 * 60 * 1000, attempts: 0, email: body.email });
        this.store.addAudit("LOGIN_OTP_SENT", "SehatLink", user.patientId || "", "Passwordless login OTP challenge delivered via configured demo email adapter");
        return { deliveryStatus: "DELIVERED_DEMO", adapter: "demo-email", maskedEmail: `${body.email.slice(0, 2)}***@example.test`, expiresInSeconds: 300, ...(process.env.DEMO_EMAIL_INBOX === "true" ? { demoOtp: otp } : {}) };
    }
    verifyLoginOtp(body) {
        const challenge = this.store.loginChallenges.get(body.email);
        if (!challenge)
            throw new common_1.HttpException("Login OTP challenge not found", 400);
        if (challenge.attempts >= 5)
            throw new common_1.HttpException("Maximum attempts exceeded", 429);
        if (Date.now() > challenge.expiresAt)
            throw new common_1.HttpException("OTP expired", 410);
        challenge.attempts++;
        const pepper = process.env.OTP_HMAC_PEPPER || "demo-only-change-in-production";
        const hash = crypto.createHmac("sha256", pepper).update(`${body.otp}:login:${body.email}`).digest("hex");
        if (hash !== challenge.hash)
            throw new common_1.HttpException("Wrong OTP", 401);
        this.store.loginChallenges.delete(body.email);
        const user = this.store.users.find(u => u.email === body.email);
        if (!user)
            throw new common_1.HttpException("Email not registered", 404);
        this.store.addAudit("LOGIN_OTP_VERIFIED", user.id, user.patientId || "", "Passwordless login OTP verification succeeded");
        return { token: `demo-${user.id}`, user: { id: user.id, name: user.name, role: user.role, patientId: user.patientId, clinicId: user.clinicId } };
    }
    patients(role) {
        if (role && role !== "PATIENT" && role !== "DOCTOR" && role !== "CLINIC" && role !== "LAB")
            throw new common_1.HttpException("Forbidden", 403);
        return this.store.patients;
    }
    patient(query) {
        const matches = (0, patient_search_1.findPatientsByIdOrName)(this.store.patients, query);
        if (matches.length === 0)
            throw new common_1.HttpException("Patient not found", 404);
        if (matches.length > 1)
            throw new common_1.HttpException("Multiple patients match this name. Search by patient ID.", 409);
        return matches[0];
    }
    records(id, userId) {
        const actor = this.store.actor(userId);
        if (!actor || (actor.role !== "PATIENT" || actor.patientId !== id)) {
            this.store.addAudit("UNAUTHORISED_RECORD_READ", actor?.id || "anonymous", id, "No patient-owned timeline access");
            throw new common_1.HttpException("Patient-owned timeline access required", 403);
        }
        return this.store.records.filter(r => r.patientId === id);
    }
    registerPatient(body) {
        if (!body.name || !body.location)
            throw new common_1.HttpException("Name and location are required", 400);
        const id = `SL-${10020 + this.store.patients.length}`;
        const patient = { id, name: body.name, age: body.age, location: body.location, phone: `******${String(body.phone).slice(-2)}`, email: body.email || "not-provided@example.test", emailVerified: false, abha: null };
        this.store.patients.push(patient);
        this.store.addAudit("PATIENT_REGISTERED", "Clinic A", id, "Patient registered");
        return patient;
    }
    consultation(body) {
        const record = { id: crypto.randomUUID(), patientId: body.patientId, type: "consultation", title: body.title, summary: body.summary, date: new Date().toISOString().slice(0, 10), clinician: body.clinician, category: "GENERAL", originalAuthorId: body.clinician.includes("Aarav") ? "doctor-a" : "doctor-b", clinicId: body.clinician.includes("Aarav") ? "clinic-a" : "clinic-b", status: "CURRENT", version: 1 };
        this.store.records.push(record);
        this.store.addAudit("CONSULTATION_CREATED", body.clinician, body.patientId, body.title);
        return record;
    }
    prescription(body) {
        const record = { id: crypto.randomUUID(), patientId: body.patientId, type: "prescription", title: body.title, summary: body.summary, date: new Date().toISOString().slice(0, 10), clinician: body.clinician, category: "MEDICATION", originalAuthorId: body.clinician.includes("Aarav") ? "doctor-a" : "doctor-b", clinicId: body.clinician.includes("Aarav") ? "clinic-a" : "clinic-b", status: "CURRENT", version: 1 };
        this.store.records.push(record);
        this.store.addAudit("PRESCRIPTION_ISSUED", body.clinician, body.patientId, body.title);
        return record;
    }
    labReport(body) {
        const record = { id: crypto.randomUUID(), patientId: body.patientId, type: "lab_report", title: body.title, summary: body.summary, date: new Date().toISOString().slice(0, 10), clinician: body.clinician || "Jaipur Diagnostics", category: "LABORATORY", originalAuthorId: "lab-1", clinicId: "lab-jaipur", status: "CURRENT", version: 1 };
        this.store.records.push(record);
        this.store.addAudit("MEDICAL_RECORD_UPLOADED", record.clinician, body.patientId, body.title);
        return record;
    }
    correctionRequest(id, body, userId) {
        const actor = this.store.actor(userId);
        const original = this.store.records.find(r => r.id === id);
        if (!actor || !original)
            throw new common_1.HttpException("Forbidden or record not found", 403);
        if (actor.role !== "DOCTOR" && actor.role !== "LAB")
            throw new common_1.HttpException("Only responsible clinical providers may amend records", 403);
        if (actor.id !== original.originalAuthorId)
            throw new common_1.HttpException("Only the original responsible author or authorised approver may amend this record", 403);
        if (!body.reason)
            throw new common_1.HttpException("Correction reason is required", 400);
        const previousVersionId = id;
        const corrected = {
            ...original,
            id: crypto.randomUUID(),
            title: body.proposedTitle || original.title,
            summary: body.proposedSummary || original.summary,
            status: "CURRENT",
            version: original.version + 1,
            previousVersionId,
            correctingUserId: actor.id,
            correctionReason: body.reason,
            approvingUserId: actor.id,
            correctedAt: new Date().toISOString()
        };
        original.status = "SUPERSEDED";
        this.store.records.push(corrected);
        this.store.corrections.push({ id: crypto.randomUUID(), recordId: id, newRecordId: corrected.id, reason: body.reason, originalAuthorId: original.originalAuthorId, correctingUserId: actor.id, previousVersionId, timestamp: corrected.correctedAt });
        this.store.addAudit("RECORD_CORRECTED", actor.id, original.patientId, `Record corrected with immutable previous version ${id}`);
        return corrected;
    }
    incident(body, userId) {
        const actor = this.store.actor(userId);
        if (!actor)
            throw new common_1.HttpException("Authentication required", 401);
        if (!body.recordId || !body.description)
            throw new common_1.HttpException("Record and description are required", 400);
        const item = { id: crypto.randomUUID(), ...body, reporterId: actor.id, status: "OPEN", liabilityAssigned: false, createdAt: new Date().toISOString(), resolvedAt: null };
        this.store.incidents.push(item);
        this.store.addAudit("INCIDENT_CREATED", actor.id, this.store.records.find(r => r.id === body.recordId)?.patientId || "", `Clinical incident reported: ${body.category}`);
        return item;
    }
    createRequest(body, userId) {
        const actor = this.store.actor(userId);
        if (!actor || actor.role !== "DOCTOR" || actor.id !== body.requesterId || actor.clinicId !== body.clinicId) {
            throw new common_1.HttpException("Forbidden: valid authenticated doctor and clinic membership required", 403);
        }
        if (!body.patientId || (!body.recordIds?.length && !body.categories?.length))
            throw new common_1.HttpException("Patient and requested scope are required", 400);
        if (!this.store.patients.some(p => p.id === body.patientId))
            throw new common_1.HttpException("Patient not found", 404);
        const startAt = body.startAt || new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString();
        const endAt = body.endAt || new Date(Date.now() + (body.durationHours || 24) * 3600 * 1000).toISOString();
        const request = {
            id: crypto.randomUUID(), patientId: body.patientId, requesterId: body.requesterId, requesterName: body.requesterName,
            clinicId: body.clinicId, clinicName: body.clinicName, purpose: body.purpose,
            recordIds: body.recordIds || [], categories: body.categories || [], startAt, endAt,
            status: "PENDING"
        };
        this.store.requests.push(request);
        this.store.addAudit("ACCESS_REQUESTED", body.requesterName, body.patientId, `${request.recordIds.length + request.categories.length} requested scope items`);
        metrics.consents.inc({ operation: "requested" });
        return { ...request, notification: "IN_APP_DEMO" };
    }
    requests(userId) {
        const actor = this.store.actor(userId);
        if (!actor)
            throw new common_1.HttpException("Authentication required", 401);
        const items = this.store.requests.filter(r => actor.role === "PATIENT" ? actor.patientId === r.patientId : actor.role === "DOCTOR" && actor.id === r.requesterId);
        return items;
    }
    patientRequests(id, userId) {
        const actor = this.store.actor(userId);
        if (!actor || actor.role !== "PATIENT" || actor.patientId !== id)
            throw new common_1.HttpException("Patient access required", 403);
        return this.store.requests.filter(r => r.patientId === id);
    }
    approve(id, body = {}, userId) {
        const r = this.store.requests.find(x => x.id === id);
        if (!r)
            throw new common_1.HttpException("Request not found", 404);
        const actor = this.store.actor(userId);
        if (!actor || actor.role !== "PATIENT" || actor.patientId !== r.patientId)
            throw new common_1.HttpException("Patient access required", 403);
        if (r.status !== "PENDING")
            throw new common_1.HttpException("Only pending requests can be approved", 409);
        const selectedRecordIds = body.recordIds || r.recordIds;
        if (!selectedRecordIds.length)
            throw new common_1.HttpException("Select at least one record before approving", 400);
        const allowed = selectedRecordIds.every(recordId => {
            const rec = this.store.records.find(item => item.id === recordId && item.patientId === r.patientId);
            return !!rec && (r.recordIds.includes(recordId) || r.categories.includes(rec.category));
        });
        if (!allowed)
            throw new common_1.HttpException("Selected scope exceeds request or patient", 400);
        r.recordIds = selectedRecordIds;
        r.categories = [];
        r.status = "ACTIVE";
        this.store.addAudit("CONSENT_GRANTED", actor.id, r.patientId, `Consent granted to ${r.requesterName} for ${r.recordIds.length} explicitly selected records`);
        metrics.consents.inc({ operation: "granted" });
        metrics.active.inc();
        return r;
    }
    reject(id, userId) {
        const r = this.store.requests.find(x => x.id === id);
        if (!r)
            throw new common_1.HttpException("Request not found", 404);
        const actor = this.store.actor(userId);
        if (!actor || actor.role !== "PATIENT" || actor.patientId !== r.patientId)
            throw new common_1.HttpException("Patient access required", 403);
        r.status = "REJECTED";
        this.store.addAudit("CONSENT_REJECTED", actor.id, r.patientId, "Access request rejected");
        metrics.consents.inc({ operation: "rejected" });
        return r;
    }
    revoke(id, userId) {
        const r = this.store.requests.find(x => x.id === id);
        if (!r)
            throw new common_1.HttpException("Consent not found", 404);
        const actor = this.store.actor(userId);
        if (!actor || actor.role !== "PATIENT" || actor.patientId !== r.patientId)
            throw new common_1.HttpException("Patient access required", 403);
        r.status = "REVOKED";
        this.store.cache.delete(`shared:${id}`);
        metrics.active.dec();
        metrics.consents.inc({ operation: "revoked" });
        this.store.addAudit("CONSENT_REVOKED", actor.id, r.patientId, "Consent revoked; cached records invalidated");
        return r;
    }
    shared(consentId, userId, purpose) {
        const r = this.store.requests.find(x => x.id === consentId);
        if (!r)
            throw new common_1.HttpException("Consent not found", 404);
        const actor = this.store.actor(userId);
        const purposeValue = purpose || r.purpose;
        const result = [];
        for (const rec of this.store.records.filter(x => x.patientId === r.patientId)) {
            const consent = {
                status: r.status,
                requesterId: r.requesterId,
                clinicId: r.clinicId,
                patientId: r.patientId,
                purpose: r.purpose,
                recordIds: r.recordIds,
                categories: r.categories,
                startAt: r.startAt,
                endAt: r.endAt
            };
            const decision = (0, privacy_1.authorizeRecordRead)(actor, consent, { id: rec.id, patientId: rec.patientId, category: rec.category, date: rec.date }, purposeValue, new Date(), true, true);
            if (decision.allowed)
                result.push(rec);
            else
                this.store.addAudit("UNAUTHORISED_RECORD_READ", actor?.id || "anonymous", r.patientId, `Denied ${rec.id}: ${decision.reason}`);
        }
        if (!actor || result.length === 0)
            throw new common_1.HttpException("No authorised records", 403);
        if (r.status !== "ACTIVE")
            throw new common_1.HttpException("Consent is not active", 403);
        if (Date.now() > Date.parse(r.endAt)) {
            r.status = "EXPIRED";
            throw new common_1.HttpException("Consent expired", 403);
        }
        this.store.cache.set(`shared:${consentId}`, result);
        return { consentId, source: "authoritative-consent-check", records: result };
    }
    history(id) { return this.store.audit.filter(a => a.patientId === id); }
    audit() { return this.store.audit; }
    aiSummary(patientId) {
        const records = this.store.records.filter(r => r.patientId === patientId);
        return {
            aiGenerated: true,
            clinicianVerified: false,
            chronologicalHistory: records.map(r => ({ date: r.date, title: r.title, summary: r.summary })),
            existingMedications: ["Telmisartan 40 mg once daily — medication record; verify current use"],
            reportHighlights: ["Fasting glucose and creatinine values are within reported normal ranges"],
            conflictingOrMissing: ["Medication adherence and allergy history are not fully confirmed"],
            questionsForReview: ["Confirm current medication, allergies and last clinician-adjusted dose"],
            fallback: !process.env.AI_API_KEY
        };
    }
    abdmStatus() { return { demoAdapter: "enabled", sandboxAdapter: "not_connected", reason: "External ABDM credentials/onboarding are not configured" }; }
};
__decorate([
    (0, common_1.Get)("health"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "health", null);
__decorate([
    (0, common_1.Get)("health/ready"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "ready", null);
__decorate([
    (0, common_1.Get)("metrics"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "metricsEndpoint", null);
__decorate([
    (0, common_1.Post)("auth/login"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "login", null);
__decorate([
    (0, common_1.Post)("auth/passwordless/send-otp"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "sendLoginOtp", null);
__decorate([
    (0, common_1.Post)("auth/passwordless/verify-otp"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "verifyLoginOtp", null);
__decorate([
    (0, common_1.Get)("patients"),
    __param(0, (0, common_1.Headers)("x-demo-role")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "patients", null);
__decorate([
    (0, common_1.Get)("patients/:id"),
    __param(0, (0, common_1.Param)("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "patient", null);
__decorate([
    (0, common_1.Get)("patients/:id/records"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "records", null);
__decorate([
    (0, common_1.Post)("patients"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "registerPatient", null);
__decorate([
    (0, common_1.Post)("consultations"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "consultation", null);
__decorate([
    (0, common_1.Post)("prescriptions"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "prescription", null);
__decorate([
    (0, common_1.Post)("lab-reports"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "labReport", null);
__decorate([
    (0, common_1.Post)("records/:id/correction-request"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "correctionRequest", null);
__decorate([
    (0, common_1.Post)("incidents"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "incident", null);
__decorate([
    (0, common_1.Post)("access-requests"),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "createRequest", null);
__decorate([
    (0, common_1.Get)("access-requests"),
    __param(0, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "requests", null);
__decorate([
    (0, common_1.Get)("patients/:id/access-requests"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "patientRequests", null);
__decorate([
    (0, common_1.Post)("access-requests/:id/approve"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)("access-requests/:id/reject"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "reject", null);
__decorate([
    (0, common_1.Post)("consents/:id/revoke"),
    __param(0, (0, common_1.Param)("id")),
    __param(1, (0, common_1.Headers)("x-demo-user-id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "revoke", null);
__decorate([
    (0, common_1.Get)("shared-records/:consentId"),
    __param(0, (0, common_1.Param)("consentId")),
    __param(1, (0, common_1.Headers)("x-demo-user-id")),
    __param(2, (0, common_1.Headers)("x-purpose")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "shared", null);
__decorate([
    (0, common_1.Get)("patients/:id/access-history"),
    __param(0, (0, common_1.Param)("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "history", null);
__decorate([
    (0, common_1.Get)("audit"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "audit", null);
__decorate([
    (0, common_1.Get)("ai/summary/:patientId"),
    __param(0, (0, common_1.Param)("patientId")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "aiSummary", null);
__decorate([
    (0, common_1.Get)("abdm/status"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SehatLinkController.prototype, "abdmStatus", null);
SehatLinkController = __decorate([
    (0, common_1.Controller)()
], SehatLinkController);
let AppModule = class AppModule {
};
AppModule = __decorate([
    (0, common_1.Module)({ controllers: [SehatLinkController], providers: [SehatLinkStore] })
], AppModule);
async function bootstrap() {
    const app = await core_1.NestFactory.create(AppModule);
    app.use((0, helmet_1.default)());
    app.enableCors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/], credentials: true });
    app.enableShutdownHooks();
    const config = new swagger_1.DocumentBuilder().setTitle("SehatLink API").setDescription("Patient-controlled healthcare interoperability prototype").setVersion("1.0").build();
    swagger_1.SwaggerModule.setup("docs", app, swagger_1.SwaggerModule.createDocument(app, config));
    app.getHttpAdapter().get("/metrics", async (_req, res) => res.set("Content-Type", prom_client_1.register.contentType).send(await prom_client_1.register.metrics()));
    await app.listen(process.env.API_PORT || 4000);
    console.log(JSON.stringify({ level: "info", service: "sehatlink-core", event: "started", port: process.env.API_PORT || 4000 }));
}
bootstrap();
