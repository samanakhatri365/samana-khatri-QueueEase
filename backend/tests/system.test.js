import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Token from "../models/Token.js";
import Feedback from "../models/Feedback.js";
import bcrypt from "bcrypt";
import nock from "nock";

// Mock email utilities
jest.mock("../utils/verifyEmail.js", () => ({ default: jest.fn().mockResolvedValue(true) }));
jest.mock("../utils/bookingConfirmationEmail.js", () => ({ default: jest.fn().mockResolvedValue(true) }));

let app;
const today = new Date().toISOString().split("T")[0];
const makeToken = (userId, role) => jwt.sign({ userId, role }, "test_secret");

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
  process.env.JWT_SECRET = "test_secret";
  process.env.KHALTI_SECRET_KEY = "test_khalti_key";
});
afterAll(async () => await disconnectTestDB());
beforeEach(async () => await clearDB());

describe("QueueEase System Testing (ST01–ST15)", () => {

  async function setupStandardData() {
    const hashed = await bcrypt.hash("Pass@1234", 10);
    const dept = await Department.create({ name: "Cardiology", code: "CRD", price: 450 });
    const doctor = await User.create({
      name: "Dr. House", email: "house@hospital.com", password: hashed, 
      role: "staff", isVerified: true, isAvailable: true, departmentId: dept._id
    });
    const patient = await User.create({
      name: "Patient X", email: "x@test.com", password: hashed, 
      role: "patient", isVerified: true
    });
    const admin = await User.create({
      name: "Admin", email: "admin@test.com", password: hashed, 
      role: "admin", isVerified: true
    });
    return { dept, doctor, patient, admin };
  }

  // ST01: Patient Onboarding
  it("ST01: Patient Onboarding (Register -> Verify -> Login)", async () => {
    const regRes = await request(app).post("/api/auth/register").send({
      name: "Samana Khatri", email: "samana@test.com", password: "Pass@1234"
    });
    expect(regRes.status).toBe(201);
    const user = await User.findOne({ email: "samana@test.com" });
    const verifyRes = await request(app).post("/api/auth/verify-email").send({ verificationCode: user.verificationCode });
    expect(verifyRes.status).toBe(200);
    const loginRes = await request(app).post("/api/auth/login").send({ email: "samana@test.com", password: "Pass@1234" });
    expect(loginRes.status).toBe(200);
  });

  // ST02: Join Free Queue
  it("ST02: Patient joins a Free Queue", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    const res = await request(app)
      .post("/api/queue/token")
      .set("Authorization", `Bearer ${makeToken(patient._id, "patient")}`)
      .send({ departmentId: dept._id, doctorId: doctor._id });
    expect(res.status).toBe(201);
    expect(res.body.token.status).toBe("waiting");
  });

  // ST03: Paid Queue (Khalti)
  it("ST03: Patient initiates Paid Queue flow (Khalti)", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    nock("https://a.khalti.com")
      .post("/api/v2/epayment/initiate/")
      .reply(200, { payment_url: "http://khalti.com/pay", pidx: "test_pidx" });

    const res = await request(app)
      .post("/api/payment/initiate")
      .set("Authorization", `Bearer ${makeToken(patient._id, "patient")}`)
      .send({ departmentId: dept._id, doctorId: doctor._id });
    
    expect(res.status).toBe(200);
    expect(res.body.payment_url).toBeDefined();
  });

  // ST04: Staff Call Next
  it("ST04: Staff calls next patient in queue", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    await Token.create({
      tokenNumber: 1, displayNumber: "CRD001", patient: patient._id, 
      department: dept._id, doctor: doctor._id, date: today, status: "waiting"
    });
    const res = await request(app)
      .post(`/api/queue/department/${dept._id}/next`)
      .set("Authorization", `Bearer ${makeToken(doctor._id, "staff")}`);
    expect(res.status).toBe(200);
    expect(res.body.currentServing.tokenNumber).toBe(1);
  });

  // ST05: Complete Consultation
  it("ST05: Staff completes a patient consultation", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    const token = await Token.create({
      tokenNumber: 1, displayNumber: "CRD001", patient: patient._id, 
      department: dept._id, doctor: doctor._id, date: today, status: "serving"
    });
    const res = await request(app)
      .patch(`/api/queue/token/${token._id}/complete`)
      .set("Authorization", `Bearer ${makeToken(doctor._id, "staff")}`);
    expect(res.status).toBe(200);
    expect(res.body.token.status).toBe("completed");
  });

  // ST06: Doctor Leave Handling
  it("ST06: Prevents booking when doctor is unavailable", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    await User.findByIdAndUpdate(doctor._id, { isAvailable: false });
    const res = await request(app)
      .post("/api/queue/token")
      .set("Authorization", `Bearer ${makeToken(patient._id, "patient")}`)
      .send({ departmentId: dept._id, doctorId: doctor._id });
    expect(res.status).toBe(400);
  });

  // ST07: Feedback Lifecycle
  it("ST07: Submits feedback for completed token", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    const token = await Token.create({
      tokenNumber: 1, displayNumber: "CRD001", patient: patient._id, 
      department: dept._id, doctor: doctor._id, date: today, status: "completed"
    });
    const res = await request(app)
      .post("/api/feedback/submit") // Fixed route
      .set("Authorization", `Bearer ${makeToken(patient._id, "patient")}`)
      .send({ tokenId: token._id, rating: 5, comment: "Great!" });
    expect(res.status).toBe(201);
  });

  // ST08: Admin Management
  it("ST08: Admin creates new department and staff", async () => {
    const { admin } = await setupStandardData();
    const adminJWT = makeToken(admin._id, "admin");
    const deptRes = await request(app).post("/api/departments").set("Authorization", `Bearer ${adminJWT}`).send({ name: "Eye", code: "EYE" });
    expect(deptRes.status).toBe(201);
    const staffRes = await request(app).post("/api/staff").set("Authorization", `Bearer ${adminJWT}`).send({ name: "Dr. Eye", email: "eye@hospital.com", password: "Pass@1234", departmentId: deptRes.body.department._id });
    expect(staffRes.status).toBe(201);
  });

  // ST09: Password Recovery
  it("ST09: Password reset workflow via OTP", async () => {
    const { patient } = await setupStandardData();
    await request(app).post("/api/auth/forgot-password").send({ email: patient.email });
    const user = await User.findOne({ email: patient.email });
    const res = await request(app).post("/api/auth/reset-password").send({ otp: user.resetPasswordOTP, password: "NewPass@1234" });
    expect(res.status).toBe(200);
  });

  // ST10: Role Security
  it("ST10: Blocks unauthorized role access", async () => {
    const { patient } = await setupStandardData();
    const res = await request(app).get("/api/staff").set("Authorization", `Bearer ${makeToken(patient._id, "patient")}`);
    expect(res.status).toBe(403);
  });

  // ST11: Daily Analytics
  it("ST11: Generates accurate dashboard analytics", async () => {
    const { dept, doctor, patient, admin } = await setupStandardData();
    await Token.create({ tokenNumber: 1, displayNumber: "C1", patient: patient._id, department: dept._id, doctor: doctor._id, date: today, status: "completed" });
    const res = await request(app).get("/api/analytics/daily").set("Authorization", `Bearer ${makeToken(admin._id, "admin")}`);
    expect(res.status).toBe(200);
    expect(res.body.totalServed).toBe(1);
  });

  // ST12: Session Persistence
  it("ST12: Maintains token state persistently", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    await Token.create({ tokenNumber: 1, displayNumber: "C1", patient: patient._id, department: dept._id, doctor: doctor._id, date: today });
    const res = await request(app).get("/api/queue/my-tokens").set("Authorization", `Bearer ${makeToken(patient._id, "patient")}`);
    expect(res.status).toBe(200);
    expect(res.body.tokens.length).toBe(1);
  });

  // ST13: Secure Logout
  it("ST13: Destroys access session (Simulated Logout)", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  // ST14: Token Expiry
  it("ST14: Automatically excludes old tokens", async () => {
    const { dept, doctor, patient } = await setupStandardData();
    await Token.create({ tokenNumber: 9, displayNumber: "OLD", patient: patient._id, department: dept._id, doctor: doctor._id, date: "2000-01-01" });
    const res = await request(app).get("/api/queue/my-tokens").set("Authorization", `Bearer ${makeToken(patient._id, "patient")}`);
    expect(res.status).toBe(200);
    expect(res.body.tokens.length).toBe(0);
  });

  // ST15: API Resilience
  it("ST15: Handles invalid endpoints gracefully", async () => {
    const res = await request(app).get("/api/invalid/path");
    expect(res.status).toBe(404);
  });

});
