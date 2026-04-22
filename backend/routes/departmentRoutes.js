import express from "express";
import { protect, adminOnly } from "../middleware/authMiddleware.js";
import {
  getDepartments,
  createDepartment,
  seedDepartments,
  updateDepartment,
  deleteDepartment
} from "../controllers/departmentController.js";

const router = express.Router();

// Public: Get all departments
router.get("/", getDepartments);

// Admin: Create department
router.post("/", protect, adminOnly, createDepartment);

// Admin: Update department
router.put("/:id", protect, adminOnly, updateDepartment);

// Admin: Delete department
router.delete("/:id", protect, adminOnly, deleteDepartment);

// Admin: Seed default departments
router.post("/seed", protect, adminOnly, seedDepartments);

export default router;
