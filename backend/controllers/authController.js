import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Token from "../models/Token.js";
import catchAsync from "../utils/catchAsync.js";
import createError from "../utils/createError.js";
import verificationCode from "../utils/verificationCode.js";
import recoveryEmail from "../utils/recoveryEmail.js";
import verifyEmail from "../utils/verifyEmail.js";

const createToken = (userId, role) => {
  return jwt.sign({ userId, role }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

const isValidPasswordFormat = (password = "") => {
  // At least 6 chars and must include both letters and numbers.
  return /^(?=.*[A-Za-z])(?=.*\d).{6,}$/.test(password);
};

// ... existing register and login ...
export const register = async (req, res) => {
  const code = verificationCode();
  try {
    const { name, email, password, phone, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }

    if (!isValidPasswordFormat(password)) {
      return res.status(400).json({
        message: "Use correct password format: password must include letters and numbers (minimum 6 characters)."
      });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.isVerified) {
        return res.status(409).json({ message: "An account with this email already exists. Please login instead." });
      }
      // Unverified stale account — delete it and allow fresh registration
      await User.deleteOne({ _id: existing._id });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      phone: phone || "",
      password: hashedPassword,
      verificationCode: code,
      isVerified: false,
      role: role === "admin" ? "admin" : "patient"
    });

    const mailOptions = {
      email: user.email,
      subject: "Account Verification",
      code: code,
      name: user.name,
    };

    // Fire-and-forget — don't block the response waiting for SendGrid
    verifyEmail(mailOptions).catch((err) => console.error("Verification email error:", err));

    return res.status(201).json({
      message: "Registration successful. Please verify your email.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (error) {
    console.error("Register error", error);
    return res.status(500).json({ message: "Server error" });
  }
};

//verification email
export const verificationEmail = catchAsync(async (req, res, next) => {
  const user = await User.findOne({
    verificationCode: req.body.verificationCode,
  });

  if (!user) throw createError(401, "Invalid verification code");

  if (user.isVerified)
    throw createError(401, "You are already verified. Login in to continue.");

  user.isVerified = true;
  user.verificationCode = undefined;

  await user.save();

  return res.status(200).json({ message: "Email verified successfully. Please login to continue.", requireLogin: true });
});

//Forgot password
export const forgotPassword = catchAsync(async (req, res, next) => {
  const user = await User.findOne({ email: req.body.email });

  if (!user)
    throw createError(400, `User with email ${req.body.email} is not found`);

  const resetOtp = verificationCode();

  user.resetPasswordOTP = resetOtp;

  await user.save();

  try {
    const message = `You are receiving this email because you have
    requested to reset the password`;

    const options = {
      email: user.email,
      subject: "Password reset Otp",
      message,
      resetOtp: resetOtp,
    };

    // Fire-and-forget — respond immediately, email sends in background
    recoveryEmail(options).catch((err) => console.error("Recovery email error:", err));

    res
      .status(200)
      .send({ status: "success", message: "ResetPassword Otp Email sent" });
  } catch (error) {
    user.resetPasswordOTP = undefined;

    await user.save();

    throw createError(500, "Email couldn't be sent");
  }
});

//Reset password
export const resetPassword = catchAsync(async (req, res, next) => {
  const resetOtp = req.body.otp;

  const user = await User.findOne({
    resetPasswordOTP: resetOtp,
  });

  if (!user) throw createError(400, `Invalid Otp ${req.body.otp}`);

  const hashedPassword = await bcrypt.hash(req.body.password, 10);
  user.password = hashedPassword;
  user.resetPasswordOTP = undefined;

  await user.save();

  res
    .status(200)
    .send({ status: "success", message: "Your Password has been changed" });
});

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    if (!isValidPasswordFormat(password)) {
      return res.status(400).json({
        message: "Use correct password format: password must include letters and numbers (minimum 6 characters)."
      });
    }

    const user = await User.findOne({ email, isVerified: true });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = createToken(user._id, user.role);
    return res.status(200).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        departmentId: user.departmentId,
        isAvailable: user.isAvailable
      }
    });
  } catch (error) {
    console.error("Login error", error);
    return res.status(500).json({ message: "Server error" });
  }
};

export const me = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select("name email phone role departmentId isAvailable");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Get today's stats if staff
    let stats = null;
    if (user.role === "staff") {
      const today = new Date().toISOString().split("T")[0];
      const servedCount = await Token.countDocuments({
        doctor: user._id,
        date: today,
        status: "completed"
      });
      stats = { servedCount };
    }

    return res.status(200).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        departmentId: user.departmentId,
        isAvailable: user.isAvailable,
        stats
      }
    });
  } catch (error) {
    console.error("Profile error", error);
    return res.status(500).json({ message: "Server error" });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { name, email, phone } = req.body;
    const userId = req.user.userId;

    if (!name || !email) {
      return res.status(400).json({ message: "Name and email are required" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: userId }
    });

    if (existingUser) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
        name: name.trim(),
        email: normalizedEmail,
        phone: phone?.trim() || ""
      },
      { new: true, runValidators: true }
    ).select("name email phone role departmentId isAvailable");

    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({
      message: "Profile updated successfully",
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        phone: updatedUser.phone,
        role: updatedUser.role,
        departmentId: updatedUser.departmentId,
        isAvailable: updatedUser.isAvailable
      }
    });
  } catch (error) {
    console.error("Update profile error", error);
    return res.status(500).json({ message: "Server error" });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.userId;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Current password and new password are required" });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: "New password must be at least 6 characters long" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.status(200).json({ message: "Password changed successfully" });
  } catch (error) {
    console.error("Change password error", error);
    return res.status(500).json({ message: "Server error" });
  }
};

export const deleteAccount = async (req, res) => {
  try {
    const { password } = req.body;
    const userId = req.user.userId;

    if (!password) {
      return res.status(400).json({ message: "Password is required to delete the account" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Password is incorrect" });
    }

    await User.deleteOne({ _id: userId });

    return res.status(200).json({
      message: "Account deleted successfully"
    });
  } catch (error) {
    console.error("Delete account error", error);
    return res.status(500).json({ message: "Server error" });
  }
};
