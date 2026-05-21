import express from "express";
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import validator from "validator";
import crypto from "crypto";
import fs from "fs";
import userModel from "../models/userModel.js";
import { Admin } from "../models/userModel.js";
import Property from "../models/propertyModel.js";
import Appointment from "../models/appointmentModel.js";
import SiteNotification from "../models/siteNotificationModel.js";
import emailService from "../services/emailService.js";
import { validateEmail, isDisposableEmail } from "../utils/emailValidation.js";
import imagekit from "../config/imagekit.js";

const backendurl = process.env.BACKEND_URL;

const createtoken = (id, rememberMe = false) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: rememberMe ? "30d" : "7d", // 30 days if Remember Me, else 7 days
  });
};

const isAdminUser = async (email) => {
  if (!email) return false;
  if (
    process.env.ADMIN_EMAIL &&
    process.env.ADMIN_EMAIL.toLowerCase() === email.toLowerCase()
  )
    return true;
  const admin = await Admin.findOne({ email: email.toLowerCase() }).select(
    "_id email",
  );
  return !!admin;
};

const getClientIp = (req) =>
  req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
  req.socket?.remoteAddress ||
  req.ip ||
  "";

const buildSessionRecord = (req) => ({
  sessionId: crypto.randomUUID(),
  userAgent: req.headers["user-agent"] || "",
  ipAddress: getClientIp(req),
  lastSeenAt: new Date(),
  createdAt: new Date(),
});

const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone || "",
  avatarUrl: user.avatarUrl || "",
  bio: user.bio || "",
  city: user.city || "",
  company: user.company || "",
  role: user.role || "user",
  emailPreferences: user.emailPreferences,
  accountPreferences: user.accountPreferences,
  favorites: user.favorites || [],
  recentViewed: user.recentViewed || [],
  sessions: (user.sessions || []).map((session) => ({
    sessionId: session.sessionId,
    userAgent: session.userAgent,
    ipAddress: session.ipAddress,
    lastSeenAt: session.lastSeenAt,
    createdAt: session.createdAt,
  })),
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const computeProfileCompletion = (user) => {
  const checks = [
    Boolean(user.name?.trim()),
    Boolean(user.email?.trim()),
    Boolean(user.phone?.trim()),
    Boolean(user.avatarUrl?.trim()),
    Boolean(user.city?.trim()),
    Boolean(user.bio?.trim()),
  ];

  const completed = checks.filter(Boolean).length;
  return {
    completed,
    total: checks.length,
    percentage: Math.round((completed / checks.length) * 100),
  };
};

const uploadProfileImage = async (file) => {
  const result = await imagekit.upload({
    file: fs.readFileSync(file.path),
    fileName: file.originalname,
    folder: "Profile",
  });

  fs.unlink(file.path, () => {});
  return result.url;
};

dotenv.config();

const login = async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body;
    const Registeruser = await userModel.findOne({ email });
    if (!Registeruser) {
      return res.json({ message: "Email not found", success: false });
    }

    const isLegacyUser =
      Registeruser.isEmailVerified === undefined &&
      !Registeruser.emailVerificationToken;

    if (isLegacyUser) {
      await userModel.findByIdAndUpdate(Registeruser._id, {
        $set: { isEmailVerified: true },
      });
      Registeruser.isEmailVerified = true;
    }

    if (!Registeruser.isEmailVerified && !isLegacyUser) {
      if (Registeruser.emailVerificationToken) {
        return res.json({
          message:
            "Please verify your email before logging in. Check your inbox for the verification link.",
          success: false,
          requiresVerification: true,
        });
      } else {
        const verificationToken = crypto.randomBytes(32).toString("hex");
        const hashedVerificationToken = crypto
          .createHash("sha256")
          .update(verificationToken)
          .digest("hex");

        await userModel.findByIdAndUpdate(Registeruser._id, {
          $set: {
            emailVerificationToken: hashedVerificationToken,
            verificationTokenExpiry: Date.now() + 24 * 60 * 60 * 1000,
          },
        });

        try {
          const verificationUrl = `${process.env.WEBSITE_URL}/verify-email/${verificationToken}`;
          await emailService.sendEmailVerification(
            email,
            Registeruser.name,
            verificationUrl,
          );
        } catch (emailError) {
          console.error("Failed to send verification email:", emailError);
        }

        return res.json({
          message:
            "We've sent a verification email to your inbox. Please verify your email to continue.",
          success: false,
          requiresVerification: true,
          emailSent: true,
        });
      }
    }

    const isMatch = await bcrypt.compare(password, Registeruser.password);
    if (isMatch) {
      const role = (await isAdminUser(Registeruser.email)) ? "admin" : "user";
      const session = buildSessionRecord(req);

      // Atomic update to avoid VersionError during login
      await userModel.findByIdAndUpdate(Registeruser._id, {
        $push: {
          sessions: {
            $each: [session],
            $position: 0,
            $slice: 10,
          },
        },
        $set: { lastActive: new Date() },
      });

      const token = jwt.sign(
        {
          id: Registeruser._id,
          email: Registeruser.email,
          role,
          sessionId: session.sessionId,
        },
        process.env.JWT_SECRET,
        {
          expiresIn: rememberMe ? "30d" : "7d",
        },
      );
      return res.json({
        token,
        user: {
          _id: Registeruser._id,
          name: Registeruser.name,
          email: Registeruser.email,
          phone: Registeruser.phone || "",
          avatarUrl: Registeruser.avatarUrl || "",
          role,
        },
        success: true,
        expiresIn: rememberMe ? "30 days" : "7 days",
      });
    } else {
      return res.json({ message: "Invalid password", success: false });
    }
  } catch (error) {
    console.error(error);
    res.json({ message: "Server error", success: false });
  }
};

const register = async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    if (!validator.isEmail(email)) {
      return res.json({ message: "Invalid email format", success: false });
    }

    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      return res.json({ message: emailValidation.reason, success: false });
    }

    const existing = await userModel.findOne({ email });
    if (existing) {
      return res.json({
        message: "An account with this email already exists.",
        success: false,
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const verificationToken = crypto.randomBytes(32).toString("hex");
    const hashedVerificationToken = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    const newUser = new userModel({
      name,
      email,
      password: hashedPassword,
      phone: phone || "",
      isEmailVerified: false,
      emailVerificationToken: hashedVerificationToken,
      verificationTokenExpiry: Date.now() + 24 * 60 * 60 * 1000,
    });
    await newUser.save();

    try {
      const verificationUrl = `${process.env.WEBSITE_URL}/verify-email/${verificationToken}`;
      await emailService.sendEmailVerification(email, name, verificationUrl);
    } catch (emailError) {
      console.error("Failed to send verification email:", emailError);
    }

    return res.json({
      message:
        "Registration successful! Please check your email to verify your account.",
      success: true,
      requiresVerification: true,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.json({
        message: "An account with this email already exists.",
        success: false,
      });
    }
    console.error(error);
    return res.json({ message: "Server error", success: false });
  }
};

const forgotpassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await userModel.findOne({ email });
    if (!user) {
      return res
        .status(404)
        .json({ message: "Email not found", success: false });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    await userModel.findByIdAndUpdate(user._id, {
      $set: {
        resetToken: hashedToken,
        resetTokenExpire: Date.now() + 10 * 60 * 1000,
      },
    });

    const resetUrl = `${process.env.WEBSITE_URL}/reset/${resetToken}`;
    await emailService.sendPasswordResetEmail(email, resetUrl);

    return res.status(200).json({ message: "Email sent", success: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Server error", success: false });
  }
};

const resetpassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await userModel.findOne({
      resetToken: hashedToken,
      resetTokenExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res
        .status(400)
        .json({ message: "Invalid or expired token", success: false });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await userModel.findByIdAndUpdate(user._id, {
      $set: { password: hashedPassword },
      $unset: { resetToken: "", resetTokenExpire: "" },
    });

    return res
      .status(200)
      .json({ message: "Password reset successful", success: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Server error", success: false });
  }
};

const adminlogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email });
    if (!admin) {
      return res
        .status(400)
        .json({ message: "Invalid credentials", success: false });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res
        .status(400)
        .json({ message: "Invalid credentials", success: false });
    }

    // 🟢 FIX: Use atomic update instead of .save() to prevent the double-hashing bug
    await Admin.findByIdAndUpdate(admin._id, {
      $set: { lastLogin: new Date() },
    });

    const token = jwt.sign(
      { email: admin.email, role: "admin", id: admin._id },
      process.env.JWT_SECRET,
      { expiresIn: "2h" },
    );
    return res.json({ token, success: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Server error", success: false });
  }
};

const logout = async (req, res) => {
  try {
    return res.json({ message: "Logged out", success: true });
  } catch (error) {
    console.error(error);
    return res.json({ message: "Server error", success: false });
  }
};

const verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await userModel.findOne({
      emailVerificationToken: hashedToken,
      verificationTokenExpiry: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({
        message:
          "Invalid or expired verification link. Please register again or contact support.",
        success: false,
      });
    }

    const session = buildSessionRecord(req);
    const role = (await isAdminUser(user.email)) ? "admin" : "user";

    await userModel.findByIdAndUpdate(user._id, {
      $set: {
        isEmailVerified: true,
        lastActive: new Date(),
      },
      $unset: {
        emailVerificationToken: "",
        verificationTokenExpiry: "",
      },
      $push: {
        sessions: {
          $each: [session],
          $position: 0,
          $slice: 10,
        },
      },
    });

    try {
      await emailService.sendWelcomeEmail(user.email, user.name);
    } catch (emailError) {
      console.error("Failed to send welcome email:", emailError);
    }

    const authToken = jwt.sign(
      { id: user._id, email: user.email, role, sessionId: session.sessionId },
      process.env.JWT_SECRET,
      { expiresIn: "30d" },
    );

    return res.status(200).json({
      message: "Email verified successfully! You can now log in.",
      success: true,
      token: authToken,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        avatarUrl: user.avatarUrl || "",
        role,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Server error", success: false });
  }
};

const getname = async (req, res) => {
  try {
    const user = await userModel
      .findById(req.user.id)
      .select(
        "-password -resetToken -resetTokenExpire -emailVerificationToken -verificationTokenExpiry",
      );
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    return res.json({ success: true, user: sanitizeUser(user) });
  } catch (error) {
    console.error(error);
    return res.json({ message: "Server error", success: false });
  }
};

const getProfileDashboard = async (req, res) => {
  try {
    const user = await userModel
      .findById(req.user.id)
      .select(
        "-password -resetToken -resetTokenExpire -emailVerificationToken -verificationTokenExpiry",
      )
      .populate(
        "favorites",
        "title location price image beds baths sqft type availability status",
      )
      .populate(
        "recentViewed.property",
        "title location price image beds baths sqft type availability status",
      );

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const [listings, appointments, activeNotifications] = await Promise.all([
      Property.find({ postedBy: user._id }).sort({ createdAt: -1 }).limit(20),
      Appointment.find({ userId: user._id })
        .populate("propertyId", "title location image price")
        .sort({ createdAt: -1 })
        .limit(20),
      SiteNotification.find({ isActive: true })
        .sort({ createdAt: -1 })
        .limit(20),
    ]);

    const recentViewed = (user.recentViewed || [])
      .filter((entry) => entry.property)
      .sort(
        (a, b) =>
          new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime(),
      )
      .slice(0, 12);

    const favorites = (user.favorites || []).filter(Boolean);

    const activityHistory = [
      ...listings.map((listing) => ({
        type: "listing",
        title: listing.title,
        status: listing.status,
        timestamp: listing.updatedAt,
        description: `${listing.title} listing is currently ${listing.status}.`,
      })),
      ...appointments.map((appointment) => ({
        type: "appointment",
        title: appointment.propertyId?.title || "Property viewing",
        status: appointment.status,
        timestamp: appointment.updatedAt,
        description: `Viewing ${appointment.status} for ${appointment.propertyId?.title || "selected property"}.`,
      })),
      ...recentViewed.map((entry) => ({
        type: "recent_view",
        title: entry.property?.title || "Property view",
        status: "viewed",
        timestamp: entry.viewedAt,
        description: `Viewed ${entry.property?.title || "a property"}.`,
      })),
    ]
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      )
      .slice(0, 25);

    return res.json({
      success: true,
      user: sanitizeUser(user),
      profileCompletion: computeProfileCompletion(user),
      favorites,
      recentViewed,
      listings,
      appointments,
      bookingHistory: appointments,
      notifications: activeNotifications,
      activityHistory,
      stats: {
        savedProperties: favorites.length,
        recentViews: recentViewed.length,
        activeListings: listings.filter(
          (listing) => listing.status === "active",
        ).length,
        appointments: appointments.length,
      },
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load profile dashboard" });
  }
};

const updateProfile = async (req, res) => {
  try {
    const allowedFields = [
      "name",
      "phone",
      "bio",
      "city",
      "company",
      "emailPreferences",
      "accountPreferences",
    ];
    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    if (typeof updates.name === "string") updates.name = updates.name.trim();
    if (typeof updates.phone === "string") updates.phone = updates.phone.trim();
    if (typeof updates.bio === "string") updates.bio = updates.bio.trim();
    if (typeof updates.city === "string") updates.city = updates.city.trim();
    if (typeof updates.company === "string")
      updates.company = updates.company.trim();

    const user = await userModel
      .findByIdAndUpdate(
        req.user.id,
        { ...updates, lastActive: new Date() },
        { new: true, runValidators: true },
      )
      .select(
        "-password -resetToken -resetTokenExpire -emailVerificationToken -verificationTokenExpiry",
      );

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    return res.json({
      success: true,
      user: sanitizeUser(user),
      profileCompletion: computeProfileCompletion(user),
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update profile" });
  }
};

const uploadAvatar = async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res
        .status(400)
        .json({ success: false, message: "Please upload an image" });
    }

    const avatarUrl = await uploadProfileImage(file);
    const user = await userModel
      .findByIdAndUpdate(
        req.user.id,
        { avatarUrl, lastActive: new Date() },
        { new: true },
      )
      .select(
        "-password -resetToken -resetTokenExpire -emailVerificationToken -verificationTokenExpiry",
      );

    return res.json({
      success: true,
      user: sanitizeUser(user),
      profileCompletion: computeProfileCompletion(user),
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to upload profile image" });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required",
      });
    }

    const user = await userModel.findById(req.user.id);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) {
      return res
        .status(400)
        .json({ success: false, message: "Current password is incorrect" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await userModel.findByIdAndUpdate(user._id, {
      $set: { password: hashedPassword, lastActive: new Date() },
    });

    return res.json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update password" });
  }
};

const toggleFavorite = async (req, res) => {
  try {
    const { propertyId } = req.params;
    const property = await Property.findById(propertyId).select("_id");
    if (!property) {
      return res
        .status(404)
        .json({ success: false, message: "Property not found" });
    }

    const user = await userModel.findById(req.user.id);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const alreadySaved = (user.favorites || []).some(
      (fav) => fav.toString() === propertyId,
    );

    if (alreadySaved) {
      await userModel.findByIdAndUpdate(req.user.id, {
        $pull: { favorites: property._id },
        $set: { lastActive: new Date() },
      });
    } else {
      await userModel.findByIdAndUpdate(req.user.id, {
        $push: { favorites: { $each: [property._id], $position: 0 } },
        $set: { lastActive: new Date() },
      });
    }

    const updatedUser = await userModel.findById(req.user.id);

    return res.json({
      success: true,
      saved: !alreadySaved,
      favoritesCount: updatedUser.favorites ? updatedUser.favorites.length : 0,
      message: alreadySaved
        ? "Property removed from saved list"
        : "Property saved successfully",
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update saved properties" });
  }
};

const trackRecentView = async (req, res) => {
  try {
    const { propertyId } = req.params;
    const property = await Property.findById(propertyId).select("_id");
    if (!property) {
      return res
        .status(404)
        .json({ success: false, message: "Property not found" });
    }

    // 1. Remove the property first if it exists to avoid duplicates
    await userModel.findByIdAndUpdate(req.user.id, {
      $pull: { recentViewed: { property: property._id } },
    });

    // 2. Add it directly to the front and keep array size to max 20
    await userModel.findByIdAndUpdate(req.user.id, {
      $push: {
        recentViewed: {
          $each: [{ property: property._id, viewedAt: new Date() }],
          $position: 0,
          $slice: 20,
        },
      },
      $set: { lastActive: new Date() },
    });

    return res.json({ success: true });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update recent views" });
  }
};

const deleteAccount = async (req, res) => {
  try {
    await Promise.all([
      Property.deleteMany({ postedBy: req.user.id }),
      Appointment.deleteMany({ userId: req.user.id }),
      userModel.findByIdAndDelete(req.user.id),
    ]);

    return res.json({ success: true, message: "Account deleted successfully" });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to delete account" });
  }
};

const logoutCurrentSession = async (req, res) => {
  try {
    const sessionId = req.user?.sessionId || req.auth?.sessionId;
    if (sessionId) {
      await userModel.findByIdAndUpdate(req.user.id, {
        $pull: { sessions: { sessionId } },
        $set: { lastActive: new Date() },
      });
    }

    return res.json({ success: true, message: "Logged out" });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to logout" });
  }
};

export {
  login,
  register,
  forgotpassword,
  resetpassword,
  adminlogin,
  logout,
  getname,
  verifyEmail,
  getProfileDashboard,
  updateProfile,
  uploadAvatar,
  changePassword,
  toggleFavorite,
  trackRecentView,
  deleteAccount,
  logoutCurrentSession,
};
