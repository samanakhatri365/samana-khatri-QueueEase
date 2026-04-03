import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp, connectTestDB, disconnectTestDB, clearDB } from "./setup.js";
import Contact from "../models/Contact.js";
import User from "../models/User.js";
import bcrypt from "bcrypt";

let app;
let adminId, contactId;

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
  const admin = await User.create({
    name: "Admin", email: "admin@test.com",
    password: hashed, role: "admin", isVerified: true,
  });
  adminId = admin._id.toString();

  const contact = await Contact.create({
    name: "Samana", email: "samana@test.com",
    subject: "general", message: "I need help",
  });
  contactId = contact._id.toString();
});

// ─── UT59 ──────────────────────────────────────
describe("UT59 — Contact: submit contact message (all fields)", () => {
  test("returns 201 with contact confirmation", async () => {
    const res = await request(app).post("/api/contact").send({
      name: "Samana", email: "s@test.com",
      subject: "general", message: "I need help",
    });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/sent successfully/i);
    expect(res.body.contact).toHaveProperty("id");
  });
});

// ─── UT60 ──────────────────────────────────────
describe("UT60 — Contact: submit with missing subject field", () => {
  test("returns 400", async () => {
    const res = await request(app).post("/api/contact").send({
      name: "Samana", email: "s@test.com", message: "Help please",
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/required/i);
  });
});

// ─── UT61 ──────────────────────────────────────
describe("UT61 — Contact: admin get all contacts (paginated)", () => {
  test("returns 200 with contacts and pagination", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .get("/api/contact?page=1&limit=20")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("contacts");
    expect(res.body).toHaveProperty("pagination");
    expect(res.body.contacts.length).toBeGreaterThan(0);
  });
});

// ─── UT62 ──────────────────────────────────────
describe("UT62 — Contact: admin update contact status to resolved", () => {
  test("returns 200 with updated status", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .patch(`/api/contact/${contactId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "resolved", adminNotes: "Handled" });
    expect(res.status).toBe(200);
    expect(res.body.contact.status).toBe("resolved");
  });
});

// ─── UT63 ──────────────────────────────────────
describe("UT63 — Contact: admin delete a contact message", () => {
  test("returns 200 and removes record from DB", async () => {
    const token = makeToken(adminId, "admin");
    const res = await request(app)
      .delete(`/api/contact/${contactId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/deleted/i);
    const found = await Contact.findById(contactId);
    expect(found).toBeNull();
  });
});
