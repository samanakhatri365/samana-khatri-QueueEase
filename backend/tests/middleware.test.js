import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";

let app;

beforeAll(async () => {
  await connectTestDB();
  app = buildApp();
  process.env.JWT_SECRET = "test_secret";
});
afterAll(async () => await disconnectTestDB());
afterEach(async () => await clearDB());

// Helper: generate a valid JWT
const makeToken = (role = "patient") =>
  jwt.sign({ userId: "60f7b1c2e13a4b001c8d1234", role }, process.env.JWT_SECRET);

// ─── UT13 ──────────────────────────────────────
describe("UT13 — Middleware: no Authorization header", () => {
  test("returns 401 — Authorization header missing", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/authorization header missing/i);
  });
});

// ─── UT14 ──────────────────────────────────────
describe("UT14 — Middleware: invalid / malformed token", () => {
  test("returns 401 — Invalid or expired token", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer this.is.not.valid");
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid or expired/i);
  });
});

// ─── UT15 ──────────────────────────────────────
describe("UT15 — Middleware: adminOnly — patient blocked", () => {
  test("returns 403 for patient trying admin route", async () => {
    const token = makeToken("patient");
    const res = await request(app)
      .get("/api/staff")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/admin access required/i);
  });
});

// ─── UT16 ──────────────────────────────────────
describe("UT16 — Middleware: staffOrAdmin — patient blocked", () => {
  test("returns 403 for patient trying staff route", async () => {
    const token = makeToken("patient");
    const res = await request(app)
      .get("/api/queue/department/60f7b1c2e13a4b001c8d0001")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/staff or admin access required/i);
  });
});
