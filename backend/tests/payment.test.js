import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import nock from "nock";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Token from "../models/Token.js";
import bcrypt from "bcrypt";

let app;
let patientId, doctorId, deptId;

const makeToken = (userId, role) =>
  jwt.sign({ userId, role }, process.env.JWT_SECRET);

const today = new Date().toISOString().split("T")[0];

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
  process.env.JWT_SECRET = "test_secret";
  process.env.KHALTI_SECRET_KEY = "test_khalti_key";
});

afterAll(async () => await disconnectTestDB());

beforeEach(async () => {
  await clearDB();
  nock.cleanAll(); // Clear any pending mocks
  
  const hashed = await bcrypt.hash("Pass@1234", 10);
  
  const dept = await Department.create({ 
    name: "Cardiology", 
    code: "CRD", 
    price: 500,
    currentToken: 10 
  });
  deptId = dept._id.toString();

  const doctor = await User.create({
    name: "Dr. Smith", email: "smith@hospital.com",
    password: hashed, role: "staff", isVerified: true,
    isAvailable: true, departmentId: deptId
  });
  doctorId = doctor._id.toString();

  const patient = await User.create({
    name: "Patient A", email: "patient@test.com",
    password: hashed, role: "patient", isVerified: true,
  });
  patientId = patient._id.toString();
});

// ─── UT34 ──────────────────────────────────────
describe("UT34 — Payment: initiate successfully", () => {
  test("returns 200 with payment_url and pidx", async () => {
    nock("https://a.khalti.com")
      .post("/api/v2/epayment/initiate/")
      .reply(200, {
        payment_url: "https://test.khalti.com/pay",
        pidx: "test_pidx_123"
      });

    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/payment/initiate")
      .set("Authorization", `Bearer ${token}`)
      .send({ departmentId: deptId, doctorId: doctorId });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.payment_url).toBe("https://test.khalti.com/pay");
    expect(res.body.pidx).toBe("test_pidx_123");
  });
});

// ─── UT35 ──────────────────────────────────────
describe("UT35 — Payment: fail if department/doctor missing", () => {
  test("returns 400", async () => {
    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/payment/initiate")
      .set("Authorization", `Bearer ${token}`)
      .send({ departmentId: deptId }); // Missing doctorId
    
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/required/i);
  });
});

// ─── UT36 ──────────────────────────────────────
describe("UT36 — Payment: fail if doctor is unavailable", () => {
  test("returns 400", async () => {
    await User.findByIdAndUpdate(doctorId, { isAvailable: false });
    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/payment/initiate")
      .set("Authorization", `Bearer ${token}`)
      .send({ departmentId: deptId, doctorId: doctorId });
    
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/unavailable/i);
  });
});

// ─── UT37 ──────────────────────────────────────
describe("UT37 — Payment: prevent duplicate initiation", () => {
  test("returns 409 if active token already exists", async () => {
    await Token.create({
      tokenNumber: 1, displayNumber: "CRD001",
      patient: patientId, department: deptId,
      doctor: doctorId, status: "waiting", date: today
    });

    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/payment/initiate")
      .set("Authorization", `Bearer ${token}`)
      .send({ departmentId: deptId, doctorId: doctorId });
    
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already have an active token/i);
  });
});

// ─── UT38 ──────────────────────────────────────
describe("UT38 — Payment: verify and generate token", () => {
  test("returns 201 with new token on success", async () => {
    nock("https://a.khalti.com")
      .post("/api/v2/epayment/lookup/")
      .reply(200, {
        status: "Completed",
        transaction_id: "tx_999"
      });

    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/payment/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({ pidx: "test_pidx_123", departmentId: deptId, doctorId: doctorId });

    expect(res.status).toBe(201);
    expect(res.body.token.displayNumber).toBe("CRD011"); // 10 + 1
    expect(res.body.token.paymentStatus).toBe("paid");
  });
});

// ─── UT39 ──────────────────────────────────────
describe("UT39 — Payment: fail verification if not completed", () => {
  test("returns 400 with khalti status", async () => {
    nock("https://a.khalti.com")
      .post("/api/v2/epayment/lookup/")
      .reply(200, {
        status: "Pending"
      });

    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/payment/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({ pidx: "test_pidx_123", departmentId: deptId, doctorId: doctorId });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not completed/i);
    expect(res.body.khaltiStatus).toBe("Pending");
  });
});

// ─── UT40 ──────────────────────────────────────
describe("UT40 — Payment: prevent duplicate token generation", () => {
  test("returns 200 with existing token if already generated", async () => {
    // Generate one first
    const existing = await Token.create({
      tokenNumber: 11, displayNumber: "CRD011",
      patient: patientId, department: deptId,
      doctor: doctorId, status: "waiting", date: today,
      paymentStatus: "paid"
    });

    // Attempt verify again
    nock("https://a.khalti.com")
      .post("/api/v2/epayment/lookup/")
      .reply(200, { status: "Completed" });

    const token = makeToken(patientId, "patient");
    const res = await request(app)
      .post("/api/payment/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({ pidx: "test_pidx_123", departmentId: deptId, doctorId: doctorId });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/already generated/i);
    expect(res.body.token.displayNumber).toBe("CRD011");
  });
});
