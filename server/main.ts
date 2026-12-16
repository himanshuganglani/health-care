import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Module, Controller, Get, Post, Body, Param, Headers, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import helmet from "helmet";
import * as crypto from "crypto";
import { register, collectDefaultMetrics, Counter, Gauge } from "prom-client";
import { authorizeRecordRead, Sensitivity, ActorLike } from "./privacy";
import { findPatientsByIdOrName } from "./patient-search";

type Role = "PATIENT" | "DOCTOR" | "CLINIC" | "LAB";
type RecordType = "consultation" | "prescription" | "lab_report";

interface MedicalRecord {
  id: string;
  patientId: string;
  type: RecordType;
  title: string;
  summary: string;
  date: string;
  clinician: string;
  category: Sensitivity;
  originalAuthorId: string;
  clinicId: string;
  status: "CURRENT"|"SUPERSEDED";
  version: number;
  previousVersionId?: string;
  correctingUserId?: string;
  correctionReason?: string;
  approvingUserId?: string;
  correctedAt?: string;
}
interface AccessRequest {
  id: string;
  patientId: string;
  requesterId: string;
  requesterName: string;
  clinicId: string;
  clinicName: string;
  purpose: string;
  recordIds: string[];
  categories: Sensitivity[];
  startAt: string;
  endAt: string;
  status: "PENDING"|"ACTIVE"|"REJECTED"|"REVOKED"|"EXPIRED";
}

const metrics = {
  requests: new Counter({ name: "sehatlink_http_requests_total", help: "HTTP requests", labelNames: ["route"] }),
  consents: new Counter({ name: "sehatlink_consent_workflow_total", help: "Consent workflow operations", labelNames: ["operation"] }),
  active: new Gauge({ name: "sehatlink_active_consents", help: "Active consent grants" })
};
collectDefaultMetrics({ register });

@Injectable()
class SehatLinkStore {
  patients = [{ id: "SL-10024", name: "Sunita Devi", age: 46, location: "Jaipur", phone: "********42", email: "sunita@example.test", emailVerified: true, abha: null }];
  users = [
    { id: "patient-1", name: "Sunita Devi", role: "PATIENT" as Role, username: "sunita", password: "sunita123", email: "sunita@example.test", patientId: "SL-10024" },
    { id: "doctor-a", name: "Dr. Aarav Sharma", role: "DOCTOR" as Role, username: "doctor-a", password: "doctor123", email: "aarav@example.test", clinicId: "clinic-a" },
    { id: "doctor-b", name: "Dr. Meera Kapoor", role: "DOCTOR" as Role, username: "doctor-b", password: "doctor123", email: "meera@example.test", clinicId: "clinic-b" },
    { id: "clinic-1", name: "Pink City Clinic", role: "CLINIC" as Role, username: "clinic", password: "clinic123", email: "clinic@example.test", clinicId: "clinic-a" },
    { id: "lab-1", name: "Jaipur Diagnostics", role: "LAB" as Role, username: "lab", password: "lab123", email: "lab@example.test", clinicId: "lab-jaipur" }
  ];
  records: MedicalRecord[] = [
    { id: "rec-001", patientId: "SL-10024", type: "consultation", title: "Hypertension follow-up", summary: "BP 138/88 mmHg; improvement noted. Continue lifestyle measures.", date: "2026-12-12", clinician: "Dr. Aarav Sharma", category: "GENERAL", originalAuthorId: "doctor-a", clinicId: "clinic-a", status: "CURRENT", version: 1 },
    { id: "rec-002", patientId: "SL-10024", type: "prescription", title: "Prescription: Hypertension", summary: "Telmisartan 40 mg — once daily in morning. 30 days.", date: "2026-12-12", clinician: "Dr. Aarav Sharma", category: "MEDICATION", originalAuthorId: "doctor-a", clinicId: "clinic-a", status: "CURRENT", version: 1 },
    { id: "rec-003", patientId: "SL-10024", type: "lab_report", title: "Complete metabolic profile", summary: "Fasting glucose 98 mg/dL. Creatinine 0.9 mg/dL. LDL 112 mg/dL.", date: "2026-12-10", clinician: "Jaipur Diagnostics", category: "LABORATORY", originalAuthorId: "lab-1", clinicId: "lab-jaipur", status: "CURRENT", version: 1 },
    { id: "rec-004", patientId: "SL-10024", type: "consultation", title: "Confidential clinical review", summary: "Fictional HIV-related clinical note.", date: "2026-12-08", clinician: "Dr. Aarav Sharma", category: "HIV_RELATED", originalAuthorId: "doctor-a", clinicId: "clinic-a", status: "CURRENT", version: 1 }
  ];
  requests: AccessRequest[] = [];
  audit: Array<{ id: string; action: string; actor: string; patientId: string; details: string; at: string }> = [
    { id: "audit-1", action: "PATIENT_REGISTERED", actor: "Clinic A", patientId: "SL-10024", details: "Fictional patient registered", at: "2026-12-10T09:00:00+05:30" }
  ];
  loginChallenges = new Map<string, { hash: string; expiresAt: number; attempts: number; email: string }>();
  corrections: Array<Record<string, unknown>> = [];
  incidents: Array<Record<string, unknown>> = [];
  cache = new Map<string, unknown>();

  login(username: string, password: string) {
    const user = this.users.find(u => u.username === username && u.password === password);
    if (!user) throw new HttpException("Invalid credentials", HttpStatus.UNAUTHORIZED);
    return { token: `demo-${user.id}`, user: { id: user.id, name: user.name, role: user.role, patientId: user.patientId, clinicId: user.clinicId } };
  }
  actor(userId: string): ActorLike | undefined {
    const user = this.users.find(u => u.id === userId || `demo-${u.id}` === userId);
    if (!user) return undefined;
    return { id: user.id, role: user.role, clinicId: user.clinicId, patientId: user.patientId };
  }
  addAudit(action: string, actor: string, patientId: string, details: string) {
    this.audit.unshift({ id: crypto.randomUUID(), action, actor, patientId, details, at: new Date().toISOString() });
  }
}

@Controller()
class SehatLinkController {
  private store = new SehatLinkStore();

  @Get("health") health() { return { status: "ok", service: "sehatlink-core", timestamp: new Date().toISOString() }; }
  @Get("health/ready") ready() { return { status: "ready", dependencies: { postgres: "configured", redis: "optional", kafka: "optional", minio: "optional" } }; }
  @Get("metrics") metricsEndpoint() { return "prometheus metrics enabled"; }
  @Post("auth/login")
  login(@Body() body: { username: string; password: string }) { return this.store.login(body.username, body.password); }
  @Post("auth/passwordless/send-otp")
  sendLoginOtp(@Body() body: { email: string }) {
    if (!body.email) throw new HttpException("Email is required", 400);
    const user = this.store.users.find(u => u.email === body.email);
    if (!user) throw new HttpException("Email not registered", 404);
    const otp = process.env.DEMO_EMAIL_INBOX === "true" ? "482731" : String(crypto.randomInt(100000, 999999));
    const pepper = process.env.OTP_HMAC_PEPPER || "demo-only-change-in-production";
    const hash = crypto.createHmac("sha256", pepper).update(`${otp}:login:${body.email}`).digest("hex");
    this.store.loginChallenges.set(body.email, { hash, expiresAt: Date.now() + 5 * 60 * 1000, attempts: 0, email: body.email });
    this.store.addAudit("LOGIN_OTP_SENT", "SehatLink", user.patientId || "", "Passwordless login OTP challenge delivered via configured demo email adapter");
    return { deliveryStatus: "DELIVERED_DEMO", adapter: "demo-email", maskedEmail: `${body.email.slice(0, 2)}***@example.test`, expiresInSeconds: 300, ...(process.env.DEMO_EMAIL_INBOX === "true" ? { demoOtp: otp } : {}) };
  }
  @Post("auth/passwordless/verify-otp")
  verifyLoginOtp(@Body() body: { email: string; otp: string }) {
    const challenge = this.store.loginChallenges.get(body.email);
    if (!challenge) throw new HttpException("Login OTP challenge not found", 400);
    if (challenge.attempts >= 5) throw new HttpException("Maximum attempts exceeded", 429);
    if (Date.now() > challenge.expiresAt) throw new HttpException("OTP expired", 410);
    challenge.attempts++;
    const pepper = process.env.OTP_HMAC_PEPPER || "demo-only-change-in-production";
    const hash = crypto.createHmac("sha256", pepper).update(`${body.otp}:login:${body.email}`).digest("hex");
    if (hash !== challenge.hash) throw new HttpException("Wrong OTP", 401);
    this.store.loginChallenges.delete(body.email);
    const user = this.store.users.find(u => u.email === body.email);
    if (!user) throw new HttpException("Email not registered", 404);
    this.store.addAudit("LOGIN_OTP_VERIFIED", user.id, user.patientId || "", "Passwordless login OTP verification succeeded");
    return { token: `demo-${user.id}`, user: { id: user.id, name: user.name, role: user.role, patientId: user.patientId, clinicId: user.clinicId } };
  }

  @Get("patients")
  patients(@Headers("x-demo-role") role?: string) {
    if (role && role !== "PATIENT" && role !== "DOCTOR" && role !== "CLINIC" && role !== "LAB") throw new HttpException("Forbidden", 403);
    return this.store.patients;
  }
  @Get("patients/:id")
  patient(@Param("id") query: string) {
    const matches = findPatientsByIdOrName(this.store.patients, query);
    if (matches.length === 0) throw new HttpException("Patient not found", 404);
    if (matches.length > 1) throw new HttpException("Multiple patients match this name. Search by patient ID.", 409);
    return matches[0];
  }
  @Get("patients/:id/records")
  records(@Param("id") id: string, @Headers("x-demo-user-id") userId: string) {
    const actor = this.store.actor(userId);
    if (!actor || (actor.role !== "PATIENT" || actor.patientId !== id)) {
      this.store.addAudit("UNAUTHORISED_RECORD_READ", actor?.id || "anonymous", id, "No patient-owned timeline access");
      throw new HttpException("Patient-owned timeline access required", 403);
    }
    return this.store.records.filter(r => r.patientId === id);
  }

  @Post("patients")
  registerPatient(@Body() body: { name: string; age: number; location: string; phone: string; email?: string }) {
    if (!body.name || !body.location) throw new HttpException("Name and location are required", 400);
    const id = `SL-${10020 + this.store.patients.length}`;
    const patient = { id, name: body.name, age: body.age, location: body.location, phone: `******${String(body.phone).slice(-2)}`, email: body.email || "not-provided@example.test", emailVerified: false, abha: null };
    this.store.patients.push(patient);
    this.store.addAudit("PATIENT_REGISTERED", "Clinic A", id, "Patient registered");
    return patient;
  }

  @Post("consultations")
  consultation(@Body() body: { patientId: string; title: string; summary: string; clinician: string }) {
    const record: MedicalRecord = { id: crypto.randomUUID(), patientId: body.patientId, type: "consultation", title: body.title, summary: body.summary, date: new Date().toISOString().slice(0, 10), clinician: body.clinician, category: "GENERAL", originalAuthorId: body.clinician.includes("Aarav") ? "doctor-a" : "doctor-b", clinicId: body.clinician.includes("Aarav") ? "clinic-a" : "clinic-b", status: "CURRENT", version: 1 };
    this.store.records.push(record);
    this.store.addAudit("CONSULTATION_CREATED", body.clinician, body.patientId, body.title);
    return record;
  }
  @Post("prescriptions")
  prescription(@Body() body: { patientId: string; title: string; summary: string; clinician: string }) {
    const record: MedicalRecord = { id: crypto.randomUUID(), patientId: body.patientId, type: "prescription", title: body.title, summary: body.summary, date: new Date().toISOString().slice(0, 10), clinician: body.clinician, category: "MEDICATION", originalAuthorId: body.clinician.includes("Aarav") ? "doctor-a" : "doctor-b", clinicId: body.clinician.includes("Aarav") ? "clinic-a" : "clinic-b", status: "CURRENT", version: 1 };
    this.store.records.push(record);
    this.store.addAudit("PRESCRIPTION_ISSUED", body.clinician, body.patientId, body.title);
    return record;
  }
  @Post("lab-reports")
  labReport(@Body() body: { patientId: string; title: string; summary: string; clinician: string }) {
    const record: MedicalRecord = { id: crypto.randomUUID(), patientId: body.patientId, type: "lab_report", title: body.title, summary: body.summary, date: new Date().toISOString().slice(0, 10), clinician: body.clinician || "Jaipur Diagnostics", category: "LABORATORY", originalAuthorId: "lab-1", clinicId: "lab-jaipur", status: "CURRENT", version: 1 };
    this.store.records.push(record);
    this.store.addAudit("MEDICAL_RECORD_UPLOADED", record.clinician, body.patientId, body.title);
    return record;
  }

  @Post("records/:id/correction-request")
  correctionRequest(@Param("id") id: string, @Body() body: { reason: string; proposedTitle?: string; proposedSummary?: string }, @Headers("x-demo-user-id") userId: string) {
    const actor = this.store.actor(userId);
    const original = this.store.records.find(r => r.id === id);
    if (!actor || !original) throw new HttpException("Forbidden or record not found", 403);
    if (actor.role !== "DOCTOR" && actor.role !== "LAB") throw new HttpException("Only responsible clinical providers may amend records", 403);
    if (actor.id !== original.originalAuthorId) throw new HttpException("Only the original responsible author or authorised approver may amend this record", 403);
    if (!body.reason) throw new HttpException("Correction reason is required", 400);
    const previousVersionId = id;
    const corrected: MedicalRecord = {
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

  @Post("incidents")
  incident(@Body() body: { recordId: string; category: "PRESCRIPTION_ERROR"|"DISPENSING_ERROR"|"LABORATORY_ERROR"|"WRONG_MEDICATION"|"WRONG_DOSAGE"|"WRONG_PATIENT"|"INCORRECT_LAB_RESULT"|"INCORRECT_REPORT"; description: string }, @Headers("x-demo-user-id") userId: string) {
    const actor = this.store.actor(userId);
    if (!actor) throw new HttpException("Authentication required", 401);
    if (!body.recordId || !body.description) throw new HttpException("Record and description are required", 400);
    const item = { id: crypto.randomUUID(), ...body, reporterId: actor.id, status: "OPEN", liabilityAssigned: false, createdAt: new Date().toISOString(), resolvedAt: null };
    this.store.incidents.push(item);
    this.store.addAudit("INCIDENT_CREATED", actor.id, this.store.records.find(r => r.id === body.recordId)?.patientId || "", `Clinical incident reported: ${body.category}`);
    return item;
  }

  @Post("access-requests")
  createRequest(@Body() body: { patientId: string; requesterId: string; requesterName: string; clinicId: string; clinicName: string; purpose: string; recordIds?: string[]; categories?: Sensitivity[]; startAt?: string; endAt?: string; durationHours?: number }, @Headers("x-demo-user-id") userId: string) {
    const actor = this.store.actor(userId);
    if (!actor || actor.role !== "DOCTOR" || actor.id !== body.requesterId || actor.clinicId !== body.clinicId) {
      throw new HttpException("Forbidden: valid authenticated doctor and clinic membership required", 403);
    }
    if (!body.patientId || (!body.recordIds?.length && !body.categories?.length)) throw new HttpException("Patient and requested scope are required", 400);
    if (!this.store.patients.some(p => p.id === body.patientId)) throw new HttpException("Patient not found", 404);
    const startAt = body.startAt || new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString();
    const endAt = body.endAt || new Date(Date.now() + (body.durationHours || 24) * 3600 * 1000).toISOString();
    const request: AccessRequest = {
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
  @Get("access-requests")
  requests(@Headers("x-demo-user-id") userId: string) {
    const actor = this.store.actor(userId);
    if (!actor) throw new HttpException("Authentication required", 401);
    const items = this.store.requests.filter(r => actor.role === "PATIENT" ? actor.patientId === r.patientId : actor.role === "DOCTOR" && actor.id === r.requesterId);
    return items;
  }
  @Get("patients/:id/access-requests")
  patientRequests(@Param("id") id: string, @Headers("x-demo-user-id") userId: string) {
    const actor = this.store.actor(userId);
    if (!actor || actor.role !== "PATIENT" || actor.patientId !== id) throw new HttpException("Patient access required", 403);
    return this.store.requests.filter(r => r.patientId === id);
  }
  @Post("access-requests/:id/approve")
  approve(@Param("id") id: string, @Body() body: { recordIds?: string[] } = {}, @Headers("x-demo-user-id") userId: string) {
    const r = this.store.requests.find(x => x.id === id);
    if (!r) throw new HttpException("Request not found", 404);
    const actor = this.store.actor(userId);
    if (!actor || actor.role !== "PATIENT" || actor.patientId !== r.patientId) throw new HttpException("Patient access required", 403);
    if (r.status !== "PENDING") throw new HttpException("Only pending requests can be approved", 409);
    const selectedRecordIds = body.recordIds || r.recordIds;
    if (!selectedRecordIds.length) throw new HttpException("Select at least one record before approving", 400);
    const allowed = selectedRecordIds.every(recordId => {
      const rec = this.store.records.find(item => item.id === recordId && item.patientId === r.patientId);
      return !!rec && (r.recordIds.includes(recordId) || r.categories.includes(rec.category));
    });
    if (!allowed) throw new HttpException("Selected scope exceeds request or patient", 400);
    r.recordIds = selectedRecordIds;
    r.categories = [];
    r.status = "ACTIVE";
    this.store.addAudit("CONSENT_GRANTED", actor.id, r.patientId, `Consent granted to ${r.requesterName} for ${r.recordIds.length} explicitly selected records`);
    metrics.consents.inc({ operation: "granted" });
    metrics.active.inc();
    return r;
  }
  @Post("access-requests/:id/reject")
  reject(@Param("id") id: string, @Headers("x-demo-user-id") userId: string) {
    const r = this.store.requests.find(x => x.id === id);
    if (!r) throw new HttpException("Request not found", 404);
    const actor = this.store.actor(userId);
    if (!actor || actor.role !== "PATIENT" || actor.patientId !== r.patientId) throw new HttpException("Patient access required", 403);
    r.status = "REJECTED";
    this.store.addAudit("CONSENT_REJECTED", actor.id, r.patientId, "Access request rejected");
    metrics.consents.inc({ operation: "rejected" });
    return r;
  }
  @Post("consents/:id/revoke")
  revoke(@Param("id") id: string, @Headers("x-demo-user-id") userId: string) {
    const r = this.store.requests.find(x => x.id === id);
    if (!r) throw new HttpException("Consent not found", 404);
    const actor = this.store.actor(userId);
    if (!actor || actor.role !== "PATIENT" || actor.patientId !== r.patientId) throw new HttpException("Patient access required", 403);
    r.status = "REVOKED";
    this.store.cache.delete(`shared:${id}`);
    metrics.active.dec();
    metrics.consents.inc({ operation: "revoked" });
    this.store.addAudit("CONSENT_REVOKED", actor.id, r.patientId, "Consent revoked; cached records invalidated");
    return r;
  }
  @Get("shared-records/:consentId")
  shared(@Param("consentId") consentId: string, @Headers("x-demo-user-id") userId: string, @Headers("x-purpose") purpose: string) {
    const r = this.store.requests.find(x => x.id === consentId);
    if (!r) throw new HttpException("Consent not found", 404);
    const actor = this.store.actor(userId);
    const purposeValue = purpose || r.purpose;
    const result: MedicalRecord[] = [];
    for (const rec of this.store.records.filter(x => x.patientId === r.patientId)) {
      const consent: import("./privacy").ConsentLike = {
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
      const decision = authorizeRecordRead(actor, consent, { id: rec.id, patientId: rec.patientId, category: rec.category, date: rec.date }, purposeValue, new Date(), true, true);
      if (decision.allowed) result.push(rec);
      else this.store.addAudit("UNAUTHORISED_RECORD_READ", actor?.id || "anonymous", r.patientId, `Denied ${rec.id}: ${decision.reason}`);
    }
    if (!actor || result.length === 0) throw new HttpException("No authorised records", 403);
    if (r.status !== "ACTIVE") throw new HttpException("Consent is not active", 403);
    if (Date.now() > Date.parse(r.endAt)) {
      r.status = "EXPIRED";
      throw new HttpException("Consent expired", 403);
    }
    this.store.cache.set(`shared:${consentId}`, result);
    return { consentId, source: "authoritative-consent-check", records: result };
  }
  @Get("patients/:id/access-history")
  history(@Param("id") id: string) { return this.store.audit.filter(a => a.patientId === id); }
  @Get("audit")
  audit() { return this.store.audit; }

  @Get("ai/summary/:patientId")
  aiSummary(@Param("patientId") patientId: string) {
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
  @Get("abdm/status")
  abdmStatus() { return { demoAdapter: "enabled", sandboxAdapter: "not_connected", reason: "External ABDM credentials/onboarding are not configured" }; }
}

@Module({ controllers: [SehatLinkController], providers: [SehatLinkStore] })
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  app.enableCors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/], credentials: true });
  app.enableShutdownHooks();
  const config = new DocumentBuilder().setTitle("SehatLink API").setDescription("Patient-controlled healthcare interoperability prototype").setVersion("1.0").build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, config));
  app.getHttpAdapter().get("/metrics", async (_req: any, res: any) => res.set("Content-Type", register.contentType).send(await register.metrics()));
  await app.listen(process.env.API_PORT || 4000);
  console.log(JSON.stringify({ level: "info", service: "sehatlink-core", event: "started", port: process.env.API_PORT || 4000 }));
}
bootstrap();
