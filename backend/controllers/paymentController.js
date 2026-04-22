import axios from "axios";
import Token from "../models/Token.js";
import Department from "../models/Department.js";
import User from "../models/User.js";
import sendBookingConfirmation from "../utils/bookingConfirmationEmail.js";

// Helper to get today's date string
const getToday = () => new Date().toISOString().split("T")[0];

const normalizeOrigin = (origin = "") => origin.trim().replace(/\/$/, "");

const getAllowedClientOrigins = () => {
  return (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => normalizeOrigin(origin))
    .filter(Boolean);
};

const resolveClientUrl = (req) => {
  const allowedOrigins = getAllowedClientOrigins();
  const requestOrigin = normalizeOrigin(req.get("origin") || "");

  // Keep the user on the same frontend origin that initiated payment.
  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    return requestOrigin;
  }

  return allowedOrigins[0] || "http://localhost:5173";
};

// Helper to emit queue updates via socket
const emitQueueUpdate = async (io, departmentId) => {
  if (!io) return;
  const today = getToday();
  const waiting = await Token.find({ department: departmentId, date: today, status: "waiting" })
    .populate("patient", "name")
    .sort({ tokenNumber: 1 });
  const serving = await Token.findOne({ department: departmentId, date: today, status: "serving" })
    .populate("patient", "name");

  io.to(`dept-${departmentId}`).emit("queue-updated", {
    departmentId,
    waiting,
    currentServing: serving
  });
};

// 1. INITIATE KHALTI PAYMENT
export const initiatePayment = async (req, res) => {
  try {
    const { departmentId, doctorId } = req.body;
    const patientId = req.user.userId;

    if (!departmentId || !doctorId) {
      return res.status(400).json({ message: "Department and Doctor are required" });
    }

    const department = await Department.findById(departmentId);
    if (!department) {
      return res.status(404).json({ message: "Department not found" });
    }

    const doctor = await User.findById(doctorId);
    if (!doctor || doctor.role !== "staff") {
      return res.status(404).json({ message: "Doctor not found" });
    }

    if (!doctor.isAvailable) {
      return res.status(400).json({ message: "Selected doctor is currently on leave/unavailable" });
    }

    const today = getToday();

    // Check if patient already has an active token for this doctor today
    const existingToken = await Token.findOne({
      patient: patientId,
      doctor: doctorId,
      date: today,
      status: { $in: ["waiting", "serving"] }
    });

    if (existingToken) {
      return res.status(409).json({
        message: "You already have an active token for this doctor today",
        token: existingToken
      });
    }

    // Khalti requires amount in PAISA (e.g. Rs 450 = 45000 paisa)
    const amountInPaisa = (department.price || 450) * 100;

    // Build return URL with params so we can verify and create token after payment
    const clientUrl = resolveClientUrl(req);
    const returnUrl = `${clientUrl}/payment/success?departmentId=${departmentId}&doctorId=${doctorId}`;

    const patient = await User.findById(patientId).select("name email");

    const khaltiResponse = await axios.post(
      "https://a.khalti.com/api/v2/epayment/initiate/",
      {
        return_url: returnUrl,
        website_url: clientUrl,
        amount: amountInPaisa,
        purchase_order_id: `QE_${departmentId}_${Date.now()}`,
        purchase_order_name: `QueueEase - ${department.name} Token`,
        customer_info: {
          name: patient?.name || "QueueEase Patient",
          email: patient?.email || "patient@example.com",
          phone: "9800000000"
        }
      },
      {
        headers: {
          Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
          "Content-Type": "application/json"
        }
      }
    );

    res.json({
      success: true,
      payment_url: khaltiResponse.data.payment_url,
      pidx: khaltiResponse.data.pidx,
      amount: department.price || 450
    });

  } catch (error) {
    console.error("Khalti initiate error:", error.response?.data || error.message);
    res.status(500).json({ message: "Failed to initiate payment", error: error.response?.data || error.message });
  }
};

// 2. VERIFY PAYMENT & GENERATE TOKEN
export const verifyPaymentAndGenerateToken = async (req, res) => {
  try {
    const { pidx, departmentId, doctorId } = req.body;
    const patientId = req.user.userId;

    if (!pidx || !departmentId || !doctorId) {
      return res.status(400).json({ message: "pidx, departmentId, and doctorId are required" });
    }

    // Verify with Khalti
    const verifyResponse = await axios.post(
      "https://a.khalti.com/api/v2/epayment/lookup/",
      { pidx },
      {
        headers: {
          Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
          "Content-Type": "application/json"
        }
      }
    );

    if (verifyResponse.data.status !== "Completed") {
      return res.status(400).json({
        message: "Payment not completed",
        khaltiStatus: verifyResponse.data.status
      });
    }

    // Payment verified — now generate the token (same logic as queueController.generateToken)
    const department = await Department.findById(departmentId);
    if (!department) {
      return res.status(404).json({ message: "Department not found" });
    }

    const doctor = await User.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({ message: "Doctor not found" });
    }

    const today = getToday();

    // Prevent duplicate token if user refreshes the success page
    const existingToken = await Token.findOne({
      patient: patientId,
      doctor: doctorId,
      date: today,
      status: { $in: ["waiting", "serving"] }
    });

    if (existingToken) {
      return res.status(200).json({
        success: true,
        token: existingToken,
        message: "Token already generated for this payment"
      });
    }

    // Increment department's current token
    const updatedDept = await Department.findByIdAndUpdate(
      departmentId,
      { $inc: { currentToken: 1 } },
      { new: true }
    );

    const tokenNumber = updatedDept.currentToken;
    const displayNumber = `${department.code}${String(tokenNumber).padStart(3, "0")}`;

    const token = await Token.create({
      tokenNumber,
      displayNumber,
      patient: patientId,
      department: departmentId,
      doctor: doctorId,
      date: today,
      paymentStatus: "paid",
      khaltiTransactionId: verifyResponse.data.transaction_id || pidx
    });

    await token.populate([
      { path: "department", select: "name code price" },
      { path: "doctor", select: "name email phone isAvailable departmentId" }
    ]);

    const patientsServed = await Token.countDocuments({
      doctor: doctorId,
      status: "completed"
    });

    token.doctor = token.doctor
      ? {
          ...token.doctor.toObject(),
          patientsServed
        }
      : token.doctor;

    // Emit socket update
    emitQueueUpdate(req.app.get("io"), departmentId);

    // Send booking confirmation email (non-blocking)
    const patient = await User.findById(patientId).select("name email");
    if (patient?.email) {
      sendBookingConfirmation({
        email: patient.email,
        name: patient.name,
        tokenNumber: displayNumber,
        departmentName: department.name,
        doctorName: doctor.name,
        date: today
      }).catch(err => console.error("Booking email error:", err));
    }

    res.status(201).json({
      success: true,
      token,
      message: "Payment verified! Token generated successfully."
    });

  } catch (error) {
    console.error("Khalti verify error:", error.response?.data || error.message);
    res.status(500).json({ message: "Payment verification failed", error: error.response?.data || error.message });
  }
};
