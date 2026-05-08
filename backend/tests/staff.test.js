import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Token from "../models/Token.js";
import bcrypt from "bcrypt";

jest.mock("../utils/validateStaffEmail.js", () => ({
  default: jest.fn((email) => email.endsWith("@hospital.com")),
  getAllowedDomains: jest.fn(() => "@hospital.com"),
}));
jest.mock("../utils/staffWelcomeEmail.js", () => ({
  default: jest.fn().mockResolvedValue(true),
}));

let app;
let adminId, staffUserId, deptId;

const makeToken = (userId, role) =>
  jwt.sign({ userId, role }, process.env.JWT_SECRET);

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
  process.env.JWT_SECRET = "test_secret";
});
afterAll(async () => await disconnectTestDB());
beforeEach(async () => {
  await clearDB();
  const hashed = await bcrypt.hash("Pass@1234", 10);
  const dept = await Department.create({ name: "General OPD", code: "OPD" });
  deptId = dept._id.toString();

  const admin = await User.create({
    name: "Admin", email: "admin@hospital.com",
    password: hashed, role: "admin", isVerified: true,
  });
  adminId = admin._id.toString();

  const staff = await User.create({
    name: "Dr. Existing", email: "existing@hospital.com",
    password: hashed, role: "staff", isVerified: true,
    isAvailable: true, departmentId: dept._id,
  });
  staffUserId = staff._id.toString();
});

// ─── UT41 ──────────────────────────────────────
describe("UT41 — Staff: get all staff members", () => {
  test("returns 200 with staff array (no passwords)", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .get("/api/staff")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.staff.length).toBeGreaterThan(0);
    expect(res.body.staff[0]).not.toHaveProperty("password");
  });
});

// ─── UT42 ──────────────────────────────────────
describe("UT42 — Staff: create new staff with valid domain email", () => {
  test("returns 201 with staff record", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .post("/api/staff")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Dr. Raju",
        email: "raju@hospital.com",
        password: "Pass@1234",
        departmentId: deptId,
      });
    expect(res.status).toBe(201);
    expect(res.body.staff.role).toBe("staff");
    expect(res.body.staff.email).toBe("raju@hospital.com");
  });
});

// ─── UT43 ──────────────────────────────────────
describe("UT43 — Staff: create staff with unauthorized email domain", () => {
  test("returns 400 with domain restriction message", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .post("/api/staff")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Dr. Test", email: "test@unauthorized.com", password: "Pass@1234" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/unauthorized email domain/i);
  });
});

// ─── UT44 ──────────────────────────────────────
describe("UT44 — Staff: create with duplicate email", () => {
  test("returns 409 conflict", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .post("/api/staff")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Dr. Dup", email: "existing@hospital.com", password: "Pass@123" });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });
});

// ─── UT45 ──────────────────────────────────────
describe("UT45 — Staff: toggle availability Available → On Leave", () => {
  test("returns 200 with isAvailable: false", async () => {
    const token = makeToken(staffUserId, "staff");
    const res = await request(app)
      .patch("/api/staff/toggle-availability")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.isAvailable).toBe(false);
    expect(res.body.message).toMatch(/on leave/i);
  });
});

// ─── UT46 ──────────────────────────────────────
describe("UT46 — Staff: toggle availability On Leave → Available", () => {
  test("returns 200 with isAvailable: true", async () => {
    await User.findByIdAndUpdate(staffUserId, { isAvailable: false });
    const token = makeToken(staffUserId, "staff");
    const res = await request(app)
      .patch("/api/staff/toggle-availability")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.isAvailable).toBe(true);
    expect(res.body.message).toMatch(/available/i);
  });
});

// ─── UT47 ──────────────────────────────────────
describe("UT47 — Staff: get doctors by department", () => {
  test("returns only available doctors for the department", async () => {
    await Token.create({
      tokenNumber: 1,
      displayNumber: "G001",
      patient: adminId,
      department: deptId,
      doctor: staffUserId,
      status: "completed",
      date: new Date().toISOString().split("T")[0],
    });

    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .get(`/api/staff/department/${deptId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.doctors.length).toBe(1);
    expect(res.body.doctors[0].isAvailable).toBe(true);
    expect(res.body.doctors[0]).toHaveProperty("patientsServed");
    expect(res.body.doctors[0].patientsServed).toBe(1);
  });
});

// ─── UT48 ──────────────────────────────────────
describe("UT48 — Staff: update staff department", () => {
  test("returns 200 with updated departmentId", async () => {
    const newDept = await Department.create({ name: "Dental", code: "DNT" });
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .patch(`/api/staff/${staffUserId}/department`)
      .set("Authorization", `Bearer ${token}`)
      .send({ departmentId: newDept._id });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/updated/i);
    expect(res.body.staff.departmentId.toString()).toBe(newDept._id.toString());
  });
});
