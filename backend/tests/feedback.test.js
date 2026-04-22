import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Token from "../models/Token.js";
import Feedback from "../models/Feedback.js";
import bcrypt from "bcrypt";

let app;
let patientId, doctorId, deptId, completedTokenId;

const makeToken = (userId, role) =>
  jwt.sign({ userId, role }, process.env.JWT_SECRET);

const today = new Date().toISOString().split("T")[0];

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
  process.env.JWT_SECRET = "test_secret";
});
afterAll(async () => await disconnectTestDB());
beforeEach(async () => {
  await clearDB();
  const hashed = await bcrypt.hash("Pass@1234", 10);
  const dept = await Department.create({ name: "Cardiology", code: "CRD" });
  deptId = dept._id.toString();

  const patient = await User.create({
    name: "Patient A", email: "patient@test.com",
    password: hashed, role: "patient", isVerified: true,
  });
  patientId = patient._id.toString();

  const doctor = await User.create({
    name: "Dr. Smith", email: "smith@hospital.com",
    password: hashed, role: "staff", isVerified: true, isAvailable: true,
    departmentId: dept._id,
  });
  doctorId = doctor._id.toString();

  const token = await Token.create({
    tokenNumber: 1, displayNumber: "CRD001",
    patient: patientId, department: deptId,
    doctor: doctorId, status: "completed", date: today,
  });
  completedTokenId = token._id.toString();
});

// ─── UT49 ──────────────────────────────────────
describe("UT49 — Feedback: submit valid feedback", () => {
  test("returns 201 with feedback record", async () => {
    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/feedback/submit")
      .set("Authorization", `Bearer ${token}`)
      .send({ tokenId: completedTokenId, rating: 4, comment: "Good service" });

    expect(res.status).toBe(201);
    expect(res.body.feedback.rating).toBe(4);
    expect(res.body.message).toMatch(/thank you/i);
  });
});

// ─── UT50 ──────────────────────────────────────
describe("UT50 — Feedback: submit for non-completed token", () => {
  test("returns 400", async () => {
    const waitingToken = await Token.create({
      tokenNumber: 2, displayNumber: "CRD002",
      patient: patientId, department: deptId,
      doctor: doctorId, status: "waiting", date: today,
    });
    const jwtToken = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/feedback/submit")
      .set("Authorization", `Bearer ${jwtToken}`)
      .send({ tokenId: waitingToken._id, rating: 5 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/completed appointments/i);
  });
});

// ─── UT51 ──────────────────────────────────────
describe("UT51 — Feedback: submit for another patient's token", () => {
  test("returns 403 forbidden", async () => {
    const hashed = await bcrypt.hash("Pass@1234", 10);
    const otherPatient = await User.create({
      name: "Other", email: "other@test.com",
      password: hashed, role: "patient", isVerified: true,
    });
    const jwtToken = makeToken(otherPatient._id.toString(), "patient");
    const res = await request(app)
      .post("/api/feedback/submit")
      .set("Authorization", `Bearer ${jwtToken}`)
      .send({ tokenId: completedTokenId, rating: 3 });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/your own appointments/i);
  });
});

// ─── UT52 ──────────────────────────────────────
describe("UT52 — Feedback: submit duplicate feedback", () => {
  test("returns 409 conflict", async () => {
    await Feedback.create({
      token: completedTokenId, patient: patientId,
      doctor: doctorId, department: deptId, rating: 5,
    });
    const jwtToken = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/feedback/submit")
      .set("Authorization", `Bearer ${jwtToken}`)
      .send({ tokenId: completedTokenId, rating: 2 });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already submitted/i);
  });
});

// ─── UT53 ──────────────────────────────────────
describe("UT53 — Feedback: rating out of range (>5)", () => {
  test("returns 400", async () => {
    const jwtToken = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/feedback/submit")
      .set("Authorization", `Bearer ${jwtToken}`)
      .send({ tokenId: completedTokenId, rating: 6 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/between 1 and 5/i);
  });
});

// ─── UT54 ──────────────────────────────────────
describe("UT54 — Feedback: check feedback status (no prior feedback)", () => {
  test("returns hasFeedback: false, canSubmit: true", async () => {
    const jwtToken = makeToken(patientId, "patient");
    const res = await request(app)
      .get(`/api/feedback/check/${completedTokenId}`)
      .set("Authorization", `Bearer ${jwtToken}`);

    expect(res.status).toBe(200);
    expect(res.body.hasFeedback).toBe(false);
    expect(res.body.canSubmit).toBe(true);
  });
});

// ─── UT55 ──────────────────────────────────────
describe("UT55 — Feedback: admin get all feedback with stats", () => {
  test("returns 200 with feedbacks, pagination, and stats", async () => {
    await Feedback.create({
      token: completedTokenId, patient: patientId,
      doctor: doctorId, department: deptId, rating: 4,
    });
    const adminToken = makeToken(doctorId, "admin");
    const res = await request(app)
      .get("/api/feedback/all?page=1&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("feedbacks");
    expect(res.body).toHaveProperty("stats");
    expect(res.body.stats.averageRating).toBeGreaterThan(0);
  });
});

// ─── UT56 ──────────────────────────────────────
describe("UT56 — Feedback: get doctor feedback and average rating", () => {
  test("returns 200 with doctor feedbacks and stats", async () => {
    await Feedback.create({
      token: completedTokenId, patient: patientId,
      doctor: doctorId, department: deptId, rating: 5,
    });
    const staffToken = makeToken(doctorId, "staff");
    const res = await request(app)
      .get(`/api/feedback/doctor/${doctorId}`)
      .set("Authorization", `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.feedbacks.length).toBe(1);
    expect(res.body.stats.averageRating).toBe(5);
  });
});
