import express from "express";
import { protect, adminOnly } from "../middleware/authMiddleware.js";
import {
	getStaff,
	createStaff,
	updateStaffDept,
	updateStaff,
	deleteStaff,
	toggleAvailability,
	getDoctorsByDepartment
} from "../controllers/staffController.js";

const router = express.Router();

router.get("/", protect, adminOnly, getStaff);
router.post("/", protect, adminOnly, createStaff);
router.put("/:id", protect, adminOnly, updateStaff);
router.delete("/:id", protect, adminOnly, deleteStaff);
router.patch("/:id/department", protect, adminOnly, updateStaffDept);
router.patch("/toggle-availability", protect, toggleAvailability);
router.get("/department/:departmentId", protect, getDoctorsByDepartment);

export default router;
