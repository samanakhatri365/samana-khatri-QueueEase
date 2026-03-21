import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { initiatePayment, verifyPaymentAndGenerateToken } from "../controllers/paymentController.js";

const router = express.Router();

// Patient: Initiate Khalti payment
router.post("/initiate", protect, initiatePayment);

// Patient: Verify payment and generate token
router.post("/verify", protect, verifyPaymentAndGenerateToken);

export default router;
