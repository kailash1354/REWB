import rateLimit from "express-rate-limit";
import SiteSettings from "../models/siteSettingsModel.js";
import logger from "../utils/logger.js";

// ─── ARCHITECTURE FIX: MEMORY CACHE ──────────────────────────────
// We cache the database query for 60 seconds. This ensures the rate
// limiter can dynamically adjust based on Admin Dashboard toggles
// without querying MongoDB on every single incoming HTTP request.
let cachedSettings = null;
let lastFetchTime = 0;
const CACHE_TTL = 60000; // 60 seconds

const fetchSettings = async () => {
  const now = Date.now();
  if (!cachedSettings || now - lastFetchTime > CACHE_TTL) {
    try {
      cachedSettings = await SiteSettings.findOne({});
      lastFetchTime = now;
    } catch (error) {
      logger.error("Failed to fetch rate limit settings from DB:", error);
    }
  }
  return cachedSettings;
};

// ─── DYNAMIC LIMITER FACTORIES ───────────────────────────────────
// By using async functions for `max` and `skip`, we maintain the
// single instance of express-rate-limit (preserving the memory store)
// while dynamically enforcing limits set by the Admin in real-time.

// 1. Global API Limiter
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.rateLimiter?.maxRequests || 100;
  },
  skip: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.rateLimiter?.enabled === false;
  },
  message: {
    success: false,
    message: "Too many requests from this IP, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 2. Login Limiter (Fixes userRoutes.js crash)
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.authLimiter?.maxRequests || 5;
  },
  skip: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.authLimiter?.enabled === false;
  },
  message: {
    success: false,
    message: "Too many login attempts. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 3. Registration Limiter (Fixes userRoutes.js crash)
export const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour window to prevent mass spam
  max: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.authLimiter?.maxRequests || 5;
  },
  skip: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.authLimiter?.enabled === false;
  },
  message: {
    success: false,
    message:
      "Too many accounts created from this IP. Please try again after an hour.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 4. Password Reset Limiter (Fixes userRoutes.js crash)
export const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour window
  max: async (req, res) => {
    const settings = await fetchSettings();
    // Default to stricter limits for password resets
    return Math.max(3, settings?.security?.authLimiter?.maxRequests || 3);
  },
  skip: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.authLimiter?.enabled === false;
  },
  message: {
    success: false,
    message:
      "Too many password reset attempts. Please try again after an hour.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 5. Contact Form Limiter (Safety Fallback for formRoutes.js)
export const contactFormLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  skip: async (req, res) => {
    const settings = await fetchSettings();
    return settings?.security?.rateLimiter?.enabled === false;
  },
  message: {
    success: false,
    message: "Too many contact requests from this IP. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── BACKWARD COMPATIBILITY ALIASES ──────────────────────────────
// If any files were modified during the previous migration to use the
// 'dynamic' named exports, these aliases prevent them from crashing.
export const dynamicAuthLimiter = loginLimiter;
export const dynamicGlobalLimiter = apiLimiter;
