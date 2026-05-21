import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { Admin } from "../models/userModel.js";

// Load env variables
dotenv.config({ path: "../.env.local" });
if (!process.env.MONGODB_URI) dotenv.config({ path: "../.env" });

const resetAdmin = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ Connected to MongoDB");

    // It will use the email from your .env, or fallback to admin@example.com
    const adminEmail = process.env.ADMIN_EMAIL || "admin@example.com";

    // 🟢 This will be your new fixed password!
    const newPassword = "AdminPassword123!";

    console.log(`Resetting password for: ${adminEmail}...`);

    // Hash the password perfectly once
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Atomic update safely overwrites the corrupted data in MongoDB
    await Admin.findOneAndUpdate(
      { email: adminEmail },
      {
        $set: {
          email: adminEmail,
          password: hashedPassword,
          role: "admin",
        },
      },
      { upsert: true, new: true },
    );

    console.log(`✅ Admin account repaired successfully!`);
    console.log(`📧 Email: ${adminEmail}`);
    console.log(`🔑 New Password: ${newPassword}`);

    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error);
    process.exit(1);
  }
};

resetAdmin();
