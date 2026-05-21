import mongoose from "mongoose";

const siteSettingsSchema = new mongoose.Schema(
  {
    scope: { type: String, default: "global", unique: true }, // 🟢 Added scope field to fix crash
    branding: mongoose.Schema.Types.Mixed,
    navigation: mongoose.Schema.Types.Mixed,
    homepage: mongoose.Schema.Types.Mixed,
    footer: mongoose.Schema.Types.Mixed,
    seo: mongoose.Schema.Types.Mixed,
    featureFlags: mongoose.Schema.Types.Mixed,
    security: mongoose.Schema.Types.Mixed,
    features: mongoose.Schema.Types.Mixed,
  },
  {
    timestamps: true,
    strict: false, // 🟢 Allows dynamic settings without strict schema errors
  },
);

const SiteSettings = mongoose.model("SiteSettings", siteSettingsSchema);
export default SiteSettings;
