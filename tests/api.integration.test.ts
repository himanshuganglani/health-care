import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../server/main";
import { PrismaService } from "../server/prisma.service";

const databaseUrl = process.env.TEST_DATABASE_URL;
const integration = databaseUrl ? describe : describe.skip;

if (databaseUrl) {
  process.env.DATABASE_URL = databaseUrl;
  process.env.DEMO_EMAIL_INBOX = "true";
  process.env.SESSION_COOKIE_SECURE = "false";
  process.env.OTP_HMAC_PEPPER ??= "integration-test-pepper-with-at-least-32-characters";
}

integration("PostgreSQL-backed API authorization", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function login(username: string, password: string) {
    const response = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ username, password })
      .expect(201);
    const cookie = response.headers["set-cookie"]?.[0]?.split(";")[0];
    if (!cookie) throw new Error("Login response did not set a session cookie");
    return cookie;
  }

  test("requires a session, enforces patient ownership, and exposes only identity in doctor search", async () => {
    await request(app.getHttpServer()).get("/patients/SL-10024/records").expect(401);
    await request(app.getHttpServer()).get("/audit").expect(401);

    const patientCookie = await login("sunita", "sunita123");
    const patientRecords = await request(app.getHttpServer())
      .get("/patients/SL-10024/records")
      .set("Cookie", patientCookie)
      .expect(200);
    expect(patientRecords.body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "rec-001" }),
      expect.objectContaining({ id: "rec-004", category: "HIV_RELATED" })
    ]));
    await request(app.getHttpServer())
      .get("/patients/SL-10025/records")
      .set("Cookie", patientCookie)
      .expect(403);

    const doctorCookie = await login("doctor-b", "doctor123");
    const search = await request(app.getHttpServer())
      .get("/patients/SL-10024")
      .set("Cookie", doctorCookie)
      .expect(200);
    expect(search.body).toEqual({ id: "SL-10024", name: "Sunita Devi" });
    await request(app.getHttpServer())
      .get("/patients/SL-10024/records")
      .set("Cookie", doctorCookie)
      .expect(403);
    await request(app.getHttpServer())
      .get("/patients/SL-10024/access-history")
      .set("Cookie", doctorCookie)
      .expect(403);

    const clinicCookie = await login("clinic", "clinic123");
    await request(app.getHttpServer())
      .get("/patients/SL-10024")
      .set("Cookie", clinicCookie)
      .expect(403);
  });

  test("login OTP creates authentication only and never creates consent", async () => {
    const grantsBefore = await prisma.consentGrant.count();
    const sent = await request(app.getHttpServer())
      .post("/auth/passwordless/send-otp")
      .send({ email: "sunita@example.test" })
      .expect(201);
    expect(sent.body.deliveryStatus).toBe("DEMO_ONLY");
    expect(sent.body.demoOtp).toMatch(/^\d{6}$/);

    await request(app.getHttpServer())
      .post("/auth/passwordless/verify-otp")
      .send({ email: "sunita@example.test", otp: sent.body.demoOtp })
      .expect(201);
    expect(await prisma.consentGrant.count()).toBe(grantsBefore);
  });

  test("consent permits only patient-selected records, rejects inactive/cross-clinic access, and revokes immediately", async () => {
    const doctorCookie = await login("doctor-b", "doctor123");
    const otherClinicCookie = await login("doctor-a", "doctor123");
    const patientCookie = await login("sunita", "sunita123");

    const created = await request(app.getHttpServer())
      .post("/access-requests")
      .set("Cookie", doctorCookie)
      .send({
        patientId: "SL-10024",
        clinicId: "clinic-b",
        purpose: "Second opinion",
        categories: ["GENERAL", "HIV_RELATED"],
        durationHours: 24
      })
      .expect(201);
      const requestId = created.body.id;
      if (typeof requestId !== "string") throw new Error("Access request response omitted its ID");

    await request(app.getHttpServer())
      .get(`/shared-records/${requestId}`)
      .set("Cookie", doctorCookie)
      .set("x-purpose", "Second opinion")
      .expect(404);

    const approved = await request(app.getHttpServer())
      .post(`/access-requests/${requestId}/approve`)
      .set("Cookie", patientCookie)
      .send({ recordIds: ["rec-001"] })
      .expect(201);
    expect(approved.body.recordIds).toEqual(["rec-001"]);

    const shared = await request(app.getHttpServer())
      .get(`/shared-records/${approved.body.grantId}`)
      .set("Cookie", doctorCookie)
      .set("x-purpose", "Second opinion")
      .expect(200);
    expect(shared.body.records.map((record: { id: string }) => record.id)).toEqual(["rec-001"]);
    expect(JSON.stringify(shared.body)).not.toContain("rec-004");

    await request(app.getHttpServer())
      .get(`/shared-records/${approved.body.grantId}`)
      .set("Cookie", otherClinicCookie)
      .set("x-purpose", "Second opinion")
      .expect(403);

    await prisma.clinicMember.update({
      where: { userId_clinicId: { userId: "doctor-b", clinicId: "clinic-b" } },
      data: { status: "SUSPENDED" }
    });
    try {
      await request(app.getHttpServer())
        .get(`/shared-records/${approved.body.grantId}`)
        .set("Cookie", doctorCookie)
        .set("x-purpose", "Second opinion")
        .expect(403);
      await request(app.getHttpServer())
        .post("/access-requests")
        .set("Cookie", doctorCookie)
        .send({
          patientId: "SL-10024",
          clinicId: "clinic-b",
          purpose: "Second opinion",
          categories: ["GENERAL"]
        })
        .expect(403);
    } finally {
      await prisma.clinicMember.update({
        where: { userId_clinicId: { userId: "doctor-b", clinicId: "clinic-b" } },
        data: { status: "ACTIVE" }
      });
    }

    await request(app.getHttpServer())
      .post(`/consents/${approved.body.grantId}/revoke`)
      .set("Cookie", patientCookie)
      .expect(201);
    await request(app.getHttpServer())
      .get(`/shared-records/${approved.body.grantId}`)
      .set("Cookie", doctorCookie)
      .set("x-purpose", "Second opinion")
      .expect(403);
  });

  test("correction preserves prior content and blocks another provider; incident resolution is restricted", async () => {
    const authorCookie = await login("doctor-a", "doctor123");
    const otherDoctorCookie = await login("doctor-b", "doctor123");
    const patientCookie = await login("sunita", "sunita123");

    const created = await request(app.getHttpServer())
      .post("/consultations")
      .set("Cookie", authorCookie)
      .send({
        patientId: "SL-10024",
        clinicId: "clinic-a",
        title: "Integration test consultation",
        summary: "Original clinical summary"
      })
      .expect(201);
    const recordId = created.body.id;
    if (typeof recordId !== "string") throw new Error("Clinical record response omitted its ID");
    const original = await prisma.recordVersion.findUniqueOrThrow({
      where: { recordId_version: { recordId, version: 1 } }
    });

    await request(app.getHttpServer())
      .post(`/records/${recordId}/correction-request`)
      .set("Cookie", otherDoctorCookie)
      .send({ reason: "Unauthorized correction", proposedSummary: "Changed by another doctor" })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/records/${recordId}/correction-request`)
      .set("Cookie", authorCookie)
      .send({ reason: "Clarified follow-up", proposedSummary: "Corrected clinical summary" })
      .expect(201);

    const versions = await prisma.recordVersion.findMany({
      where: { recordId },
      orderBy: { version: "asc" }
    });
    expect(versions).toHaveLength(2);
    expect(versions[0]).toMatchObject({
      id: original.id,
      title: "Integration test consultation",
      summary: "Original clinical summary",
      status: "SUPERSEDED"
    });
    expect(versions[1]).toMatchObject({
      version: 2,
      summary: "Corrected clinical summary",
      previousVersionId: original.id
    });

    const incident = await request(app.getHttpServer())
      .post("/incidents")
      .set("Cookie", patientCookie)
      .send({
        recordId,
        category: "WRONG_DOSAGE",
        description: "Integration test incident"
      })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/incidents/${incident.body.id}/resolve`)
      .set("Cookie", otherDoctorCookie)
      .send({ status: "RESOLVED", resolutionNotes: "Unauthorized resolution" })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/incidents/${incident.body.id}/resolve`)
      .set("Cookie", authorCookie)
      .send({ status: "RESOLVED", resolutionNotes: "Reviewed by responsible provider" })
      .expect(200);
  });
});
