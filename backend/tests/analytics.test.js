import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Token from "../models/Token.js";
import bcrypt from "bcrypt";

let app;
let adminId, doctorId, patientId, deptId;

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

  const admin = await User.create({
    name: "Admin", email: "admin@test.com",
    password: hashed, role: "admin", isVerified: true,
  });
  adminId = admin._id.toString();

  const doctor = await User.create({
    name: "Dr. Smith", email: "smith@hospital.com",
    password: hashed, role: "staff", isVerified: true,
    isAvailable: true, departmentId: dept._id,
  });
  doctorId = doctor._id.toString();

  const patient = await User.create({
    name: "Patient A", email: "patient@test.com",
    password: hashed, role: "patient", isVerified: true,
  });
  patientId = patient._id.toString();

  // Seed some completed tokens for today
  await Token.create([
    { tokenNumber: 1, displayNumber: "CRD001", patient: patientId, department: deptId, doctor: doctorId, status: "completed", date: today },
    { tokenNumber: 2, displayNumber: "CRD002", patient: patientId, department: deptId, doctor: doctorId, status: "completed", date: today },
  ]);
});

// ─── UT57 ──────────────────────────────────────
describe("UT57 — Analytics: get daily statistics", () => {
  test("returns 200 with all analytics fields", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .get("/api/analytics/daily")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("totalServed");
    expect(res.body).toHaveProperty("avgWaitTime");
    expect(res.body).toHaveProperty("doctorBreakdown");
    expect(res.body).toHaveProperty("departmentBreakdown");
    expect(res.body).toHaveProperty("hourlyData");
    expect(res.body.totalServed).toBe(2);
  });
});

// ─── UT58 ──────────────────────────────────────
describe("UT58 — Analytics: get date range statistics", () => {
  test("returns 200 with totalServed and departmentBreakdown", async () => {
    const token = makeToken(adminId, "admin");
    const start = today;
    const end = today;
    const res = await request(app)
      .get(`/api/analytics/range?startDate=${start}&endDate=${end}`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("totalServed");
    expect(res.body).toHaveProperty("departmentBreakdown");
    expect(Array.isArray(res.body.departmentBreakdown)).toBe(true);
  });
});
