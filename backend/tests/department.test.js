import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import Department from "../models/Department.js";
import User from "../models/User.js";
import bcrypt from "bcrypt";

let app;

const makeToken = (role = "admin") =>
  jwt.sign({ userId: "60f7b1c2e13a4b001c8d1234", role }, process.env.JWT_SECRET);

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
  process.env.JWT_SECRET = "test_secret";
});
afterAll(async () => await disconnectTestDB());
afterEach(async () => await clearDB());

// ─── UT17 ──────────────────────────────────────
describe("UT17 — Department: get all active departments", () => {
  test("returns 200 with department array", async () => {
    await Department.create({ name: "Cardiology", code: "CRD", isActive: true });
    await Department.create({ name: "Dental", code: "DNT", isActive: true });

    const res = await request(app).get("/api/departments");
    expect(res.status).toBe(200);
    expect(res.body.departments.length).toBe(2);
  });
});

// ─── UT18 ──────────────────────────────────────
describe("UT18 — Department: create with valid fields", () => {
  test("returns 201 with created department", async () => {
    const token = makeToken("admin");
    const res = await request(app)
      .post("/api/departments")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Orthopedics", code: "ORT", description: "Bone care", price: 500 });

    expect(res.status).toBe(201);
    expect(res.body.department.code).toBe("ORT");
    expect(res.body.department.price).toBe(500);
  });
});

// ─── UT19 ──────────────────────────────────────
describe("UT19 — Department: create with missing code", () => {
  test("returns 400", async () => {
    const token = makeToken("admin");
    const res = await request(app)
      .post("/api/departments")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Eye Care" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/required/i);
  });
});

// ─── UT20 ──────────────────────────────────────
describe("UT20 — Department: create duplicate", () => {
  test("returns 409 conflict", async () => {
    await Department.create({ name: "Cardiology", code: "CRD" });
    const token = makeToken("admin");
    const res = await request(app)
      .post("/api/departments")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Cardiology", code: "CRD" });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });
});

// ─── UT21 — resetDepartmentQueue is in queueRoutes, tested in queue.test.js
// Department controller does not expose /reset — covered in queue.test.js UT32

// ─── UT22 ──────────────────────────────────────
describe("UT22 — Department: seed default departments", () => {
  test("returns 200 and seeds departments in DB", async () => {
    const token = makeToken("admin");
    const res = await request(app)
      .post("/api/departments/seed")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.departments.length).toBeGreaterThan(0);
  });
});
