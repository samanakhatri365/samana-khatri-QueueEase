import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Token from "../models/Token.js";
import bcrypt from "bcrypt";

jest.mock("../utils/bookingConfirmationEmail.js", () => ({
  default: jest.fn().mockResolvedValue(true),
}));

let app;

const makeToken = (userId, role = "patient") =>
  jwt.sign({ userId, role }, process.env.JWT_SECRET);

// ─── Shared seed helpers ────────────────────────
let patientId, staffId, department, doctor;

const seed = async () => {
  process.env.JWT_SECRET = "test_secret";
  const hashed = await bcrypt.hash("Pass@1234", 10);
  department = await Department.create({ name: "Cardiology", code: "CRD" });

  const patient = await User.create({
    name: "Patient A",
    email: "patient@test.com",
    password: hashed,
    role: "patient",
    isVerified: true,
  });
  patientId = patient._id.toString();

  doctor = await User.create({
    name: "Dr. Smith",
    email: "doctor@hospital.com",
    password: hashed,
    role: "staff",
    isVerified: true,
    isAvailable: true,
    departmentId: department._id,
  });
  staffId = doctor._id.toString();
};

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
  process.env.JWT_SECRET = "test_secret";
});
afterAll(async () => await disconnectTestDB());
beforeEach(async () => { await clearDB(); await seed(); });

const today = new Date().toISOString().split("T")[0];

// ─── UT23 ──────────────────────────────────────
describe("UT23 — Queue: generate token (free)", () => {
  test("returns 201 with token in waiting status", async () => {
    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/queue/token")
      .set("Authorization", `Bearer ${token}`)
      .send({ departmentId: department._id, doctorId: doctor._id });

    expect(res.status).toBe(201);
    expect(res.body.token.status).toBe("waiting");
    expect(res.body.token.paymentStatus).toBe("free");
    expect(res.body.token.displayNumber).toMatch(/^CRD\d+$/);
  });
});

// ─── UT24 ──────────────────────────────────────
describe("UT24 — Queue: generate token for unavailable doctor", () => {
  test("returns 400", async () => {
    await User.findByIdAndUpdate(doctor._id, { isAvailable: false });
    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/queue/token")
      .set("Authorization", `Bearer ${token}`)
      .send({ departmentId: department._id, doctorId: doctor._id });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/unavailable/i);
  });
});

// ─── UT25 ──────────────────────────────────────
describe("UT25 — Queue: duplicate token prevention", () => {
  test("returns 409 when patient already has active token for doctor", async () => {
    await Token.create({
      tokenNumber: 1,
      displayNumber: "CRD001",
      patient: patientId,
      department: department._id,
      doctor: doctor._id,
      status: "waiting",
      date: today,
    });

    const jwtToken = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/queue/token")
      .set("Authorization", `Bearer ${jwtToken}`)
      .send({ departmentId: department._id, doctorId: doctor._id });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already have an active token/i);
  });
});

// ─── UT26 ──────────────────────────────────────
describe("UT26 — Queue: get my tokens", () => {
  test("returns 200 with patient tokens for today", async () => {
    await Token.create({
      tokenNumber: 2,
      displayNumber: "CRD002",
      patient: await User.create({
        name: "Patient B",
        email: "patientb@test.com",
        password: await bcrypt.hash("Pass@1234", 10),
        role: "patient",
        isVerified: true,
      }).then((user) => user._id),
      department: department._id,
      doctor: doctor._id,
      status: "completed",
      date: today,
    });

    await Token.create({
      tokenNumber: 1,
      displayNumber: "CRD001",
      patient: patientId,
      department: department._id,
      doctor: doctor._id,
      date: today,
    });
    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .get("/api/queue/my-tokens")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.tokens.length).toBe(1);
    expect(res.body.tokens[0].displayNumber).toBe("CRD001");
    expect(res.body.tokens[0].doctor).toMatchObject({
      name: "Dr. Smith",
      email: "doctor@hospital.com",
      patientsServed: 1,
    });
  });
});

// ─── UT27 ──────────────────────────────────────
describe("UT27 — Queue: get queue status for department", () => {
  test("returns 200 with department and waiting queue", async () => {
    const res = await request(app).get(
      `/api/queue/status/${department._id}`
    );
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("department");
    expect(res.body).toHaveProperty("waiting");
  });
});

// ─── UT28 ──────────────────────────────────────
describe("UT28 — Queue: call next token", () => {
  test("sets next waiting token to serving", async () => {
    await Token.create({
      tokenNumber: 1,
      displayNumber: "CRD001",
      patient: patientId,
      department: department._id,
      doctor: doctor._id,
      status: "waiting",
      date: today,
    });

    const adminToken = makeToken(staffId, "staff");
    const res = await request(app)
      .post(`/api/queue/department/${department._id}/next`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.currentServing.status).toBe("serving");
  });
});

// ─── UT29 ──────────────────────────────────────
describe("UT29 — Queue: call next when queue is empty", () => {
  test("returns message: No more tokens in queue", async () => {
    const staffToken = makeToken(staffId, "staff");
    const res = await request(app)
      .post(`/api/queue/department/${department._id}/next`)
      .set("Authorization", `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/no more tokens/i);
    expect(res.body.currentServing).toBeNull();
  });
});

// ─── UT30 ──────────────────────────────────────
describe("UT30 — Queue: skip a token", () => {
  test("sets token status to skipped", async () => {
    const t = await Token.create({
      tokenNumber: 1,
      displayNumber: "CRD001",
      patient: patientId,
      department: department._id,
      doctor: doctor._id,
      status: "waiting",
      date: today,
    });
    const staffToken = makeToken(staffId, "staff");
    const res = await request(app)
      .patch(`/api/queue/token/${t._id}/skip`)
      .set("Authorization", `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.token.status).toBe("skipped");
  });
});

// ─── UT31 ──────────────────────────────────────
describe("UT31 — Queue: complete token manually", () => {
  test("sets token status to completed with completedAt timestamp", async () => {
    const t = await Token.create({
      tokenNumber: 1,
      displayNumber: "CRD001",
      patient: patientId,
      department: department._id,
      doctor: doctor._id,
      status: "serving",
      date: today,
    });
    const staffToken = makeToken(staffId, "staff");
    const res = await request(app)
      .patch(`/api/queue/token/${t._id}/complete`)
      .set("Authorization", `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.token.status).toBe("completed");
    expect(res.body.token.completedAt).toBeTruthy();
  });
});

// ─── UT32 ──────────────────────────────────────
describe("UT32 — Queue: reset entire department queue", () => {
  test("cancels all today's tokens and resets counters", async () => {
    await Token.create({
      tokenNumber: 1, displayNumber: "CRD001",
      patient: patientId, department: department._id,
      doctor: doctor._id, status: "waiting", date: today,
    });
    const adminToken = makeToken(staffId, "admin");
    const res = await request(app)
      .post(`/api/queue/department/${department._id}/reset`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/reset successfully/i);
    const tokens = await Token.find({ department: department._id, date: today });
    expect(tokens.every(t => t.status === "cancelled")).toBe(true);
  });
});

// ─── UT33 ──────────────────────────────────────
describe("UT33 — Queue: get queue history with pagination", () => {
  test("returns paginated completed/skipped tokens", async () => {
    await Token.create({
      tokenNumber: 1, displayNumber: "CRD001",
      patient: patientId, department: department._id,
      doctor: doctor._id, status: "completed", date: today,
    });
    const staffToken = makeToken(staffId, "staff");
    const res = await request(app)
      .get(`/api/queue/department/${department._id}/history?page=1&limit=10`)
      .set("Authorization", `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("tokens");
    expect(res.body).toHaveProperty("pagination");
    expect(res.body.tokens.length).toBeGreaterThan(0);
  });
});
