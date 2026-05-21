import express from "express";
import {
  login,
  register,
  forgotpassword,
  adminlogin,
  resetpassword,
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
} from "../controller/userController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import upload from "../middleware/multer.js";

const userrouter = express.Router();

userrouter.post("/login", login);
userrouter.post("/register", register);
userrouter.get("/verify/:token", verifyEmail); // Email verification endpoint
userrouter.post("/forgot", forgotpassword);
userrouter.post("/reset/:token", resetpassword);
userrouter.post("/admin", adminlogin);
userrouter.get("/me", authMiddleware, getname);
userrouter.get("/me/dashboard", authMiddleware, getProfileDashboard);
userrouter.put("/me", authMiddleware, updateProfile);
userrouter.post(
  "/me/avatar",
  authMiddleware,
  upload.single("avatar"),
  uploadAvatar,
);
userrouter.put("/me/password", authMiddleware, changePassword);
userrouter.post("/me/favorites/:propertyId", authMiddleware, toggleFavorite);
userrouter.post(
  "/me/recent-viewed/:propertyId",
  authMiddleware,
  trackRecentView,
);
userrouter.post("/logout", authMiddleware, logoutCurrentSession);
userrouter.delete("/me", authMiddleware, deleteAccount);

export default userrouter;
