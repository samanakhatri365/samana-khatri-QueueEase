import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import express from "express";
import { Server } from "socket.io";
import http from "http";

import authRoutes from "../routes/authRoutes.js";
import departmentRoutes from "../routes/departmentRoutes.js";
import queueRoutes from "../routes/queueRoutes.js";
import staffRoutes from "../routes/staffRoutes.js";
import feedbackRoutes from "../routes/feedbackRoutes.js";
import analyticsRoutes from "../routes/analyticsRoutes.js";
import contactRoutes from "../routes/contactRoutes.js";
import paymentRoutes from "../routes/paymentRoutes.js";

let mongod;

// Build a fresh Express app for testing (mirrors server.js but no real DB)
export const buildApp = () => {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);
  app.set("io", io);
  app.use(express.json());

  app.use("/api/auth", authRoutes);
  app.use("/api/departments", departmentRoutes);
  app.use("/api/queue", queueRoutes);
  app.use("/api/staff", staffRoutes);
  app.use("/api/feedback", feedbackRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/contact", contactRoutes);
  app.use("/api/payment", paymentRoutes);

  // Global Error Handler for tests
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    const message = err.message || "Something went wrong";
    res.status(status).json({ message });
  });

  return app;
};


// Start in-memory DB before all tests
export const connectTestDB = async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
};

// Drop DB and disconnect after all tests
export const disconnectTestDB = async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
  await mongod.stop();
};

// Clear all collections between tests
export const clearDB = async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
};
