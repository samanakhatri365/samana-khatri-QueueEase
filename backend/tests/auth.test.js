import { jest } from "@jest/globals";
import request from "supertest";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import User from "../models/User.js";
import bcrypt from "bcrypt";

// Mock email-sending utilities so no real emails fire during tests
jest.mock("../utils/verifyEmail.js", () => ({
  default: jest.fn().mockResolvedValue(true),
}));
jest.mock("../utils/recoveryEmail.js", () => ({
  default: jest.fn().mockResolvedValue(true),
}));

let app;

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
});
afterAll(async () => await disconnectTestDB());
afterEach(async () => await clearDB());


const createVerifiedUser = async (overrides = {}) => {
  const hashed = await bcrypt.hash("Pass@1234", 10);
  return User.create({
    name: "Test Patient",
    email: "patient@test.com",
    password: hashed,
    role: "patient",
    isVerified: true,
    ...overrides,
  });
};

// ─── UT01 ──────────────────────────────────────
describe("UT01 — Register: valid new user", () => {
  test("returns 201 and success message", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Samana Khatri",
      email: "samana@test.com",
      password: "Pass@1234",
    });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/registration successful/i);
  });
});

// ─── UT02 ──────────────────────────────────────
describe("UT02 — Register: duplicate verified email", () => {
  test("returns 409 conflict", async () => {
    await createVerifiedUser({ email: "dup@test.com" });
    const res = await request(app).post("/api/auth/register").send({
      name: "Another",
      email: "dup@test.com",
      password: "Pass@1234",
    });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });
});

// ─── UT03 ──────────────────────────────────────
describe("UT03 — Register: missing required fields", () => {
  test("returns 400 when name is missing", async () => {
    const res = await request(app).post("/api/auth/register").send({
      email: "noemail@test.com",
      password: "Pass@1234",
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/required/i);
  });
});

// ─── UT04 ──────────────────────────────────────
describe("UT04 — Verify Email: valid code", () => {
  test("returns 200 and marks user as verified", async () => {
    const hashed = await bcrypt.hash("Pass@1234", 10);
    await User.create({
      name: "Unverified",
      email: "unverified@test.com",
      password: hashed,
      role: "patient",
      isVerified: false,
      verificationCode: "ABC123",
    });

    const res = await request(app)
      .post("/api/auth/verify-email")
      .send({ verificationCode: "ABC123" });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/verified successfully/i);
  });
});

// ─── UT05 ──────────────────────────────────────
describe("UT05 — Verify Email: invalid code", () => {
  test("returns 401", async () => {
    const res = await request(app)
      .post("/api/auth/verify-email")
      .send({ verificationCode: "WRONGCODE" });
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid/i);
  });
});

// ─── UT06 ──────────────────────────────────────
describe("UT06 — Login: valid credentials", () => {
  test("returns 200 with JWT token", async () => {
    await createVerifiedUser({ email: "login@test.com" });
    const res = await request(app).post("/api/auth/login").send({
      email: "login@test.com",
      password: "Pass@1234",
    });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user.email).toBe("login@test.com");
  });
});

// ─── UT07 ──────────────────────────────────────
describe("UT07 — Login: wrong password", () => {
  test("returns 401", async () => {
    await createVerifiedUser({ email: "wrong@test.com" });
    const res = await request(app).post("/api/auth/login").send({
      email: "wrong@test.com",
      password: "BadPassword",
    });
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid credentials/i);
  });
});

// ─── UT08 ──────────────────────────────────────
describe("UT08 — Login: unverified account", () => {
  test("returns 401 (user not found since isVerified filter)", async () => {
    const hashed = await bcrypt.hash("Pass@1234", 10);
    await User.create({
      name: "Unverified",
      email: "notverified@test.com",
      password: hashed,
      role: "patient",
      isVerified: false,
    });
    const res = await request(app).post("/api/auth/login").send({
      email: "notverified@test.com",
      password: "Pass@1234",
    });
    expect(res.status).toBe(401);
  });
});

// ─── UT09 ──────────────────────────────────────
describe("UT09 — Forgot Password: valid email", () => {
  test("returns 200 and sets resetPasswordOTP in DB", async () => {
    await createVerifiedUser({ email: "forgot@test.com" });
    const res = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "forgot@test.com" });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/otp email sent/i);
    const user = await User.findOne({ email: "forgot@test.com" });
    expect(user.resetPasswordOTP).toBeDefined();
  });
});

// ─── UT10 ──────────────────────────────────────
describe("UT10 — Forgot Password: invalid email", () => {
  test("returns 400", async () => {
    const res = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "ghost@test.com" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not found/i);
  });
});

// ─── UT11 ──────────────────────────────────────
describe("UT11 — Reset Password: valid OTP", () => {
  test("returns 200 and clears resetPasswordOTP", async () => {
    const user = await createVerifiedUser({ email: "reset@test.com" });
    user.resetPasswordOTP = "OTP999";
    await user.save();

    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ otp: "OTP999", password: "NewPass@1234" });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/password has been changed/i);
    const updated = await User.findOne({ email: "reset@test.com" });
    expect(updated.resetPasswordOTP).toBeUndefined();
  });
});

// ─── UT12 ──────────────────────────────────────
describe("UT12 — Get Current User Profile (/me)", () => {
  test("returns 200 with user profile when authenticated", async () => {
    await createVerifiedUser({ email: "me@test.com" });
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "me@test.com",
      password: "Pass@1234",
    });
    const token = loginRes.body.token;

    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("me@test.com");
    expect(res.body.user).not.toHaveProperty("password");
  });
});
