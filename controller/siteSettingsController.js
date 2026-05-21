import SiteSettings from "../models/siteSettingsModel.js";

const defaultSettings = {
  branding: {
    siteName: "BuildEstate",
    logoUrl: "/logo.png",
    faviconUrl: "/favicon.ico",
    primaryColor: "#D4755B",
    accentColor: "#111827",
  },
  navigation: {
    items: [
      { label: "Home", path: "/", enabled: true },
      { label: "Properties", path: "/properties", enabled: true },
      { label: "AI Property Hub", path: "/ai-hub", enabled: true },
      { label: "About", path: "/about", enabled: true },
      { label: "Contact", path: "/contact", enabled: true },
    ],
  },
  homepage: {
    announcement: {
      enabled: false,
      text: "",
      ctaLabel: "",
      ctaUrl: "",
    },
    heroEyebrow: "AI-Powered Real Estate",
    heroTitle: "Discover Your Dream Home with AI Intelligence",
    heroHighlight: "Dream Home",
    heroDescription:
      "Experience the future of real estate with intelligent matching, curated listings, and premium property discovery built around your lifestyle.",
    primaryCtaLabel: "Explore Properties",
    primaryCtaUrl: "/properties",
    secondaryCtaLabel: "AI Property Hub",
    secondaryCtaUrl: "/ai-hub",
    socialProofText:
      "Trusted by serious buyers, sellers, and investors across India.",
  },
  footer: {
    description:
      "AI-powered real estate platform connecting you with your next property through intelligent discovery and modern, transparent workflows.",
    copyrightText: "All rights reserved.",
    contactEmail: "hello@buildestate.com",
    contactPhone: "+91 98765 43210",
    addressLines: [
      "502, Devpath Building",
      "Near Torrent Lab",
      "Ashram Road, Ahmedabad",
    ],
    socialLinks: [
      { label: "facebook", url: "https://facebook.com" },
      { label: "twitter", url: "https://twitter.com" },
      { label: "instagram", url: "https://instagram.com" },
      { label: "linkedin", url: "https://linkedin.com" },
      { label: "youtube", url: "https://youtube.com" },
    ],
    policyLinks: [
      { label: "Privacy Policy", url: "/privacy" },
      { label: "Terms of Service", url: "/terms" },
      { label: "Cookie Policy", url: "/cookies" },
      { label: "Sitemap", url: "/sitemap.xml" },
    ],
  },
  seo: {
    defaultTitle: "Premium Real Estate Platform",
    defaultDescription:
      "BuildEstate offers AI-powered property search, location trends analysis, and investment insights to find your perfect property in India.",
  },
  featureFlags: {
    aiHubEnabled: true,
    userListingsEnabled: true,
    announcementBarEnabled: false,
  },
  // 🟢 Added missing security and features to default settings
  security: {
    maintenanceMode: false,
    rateLimiter: { enabled: true, windowMinutes: 15, maxRequests: 100 },
    authLimiter: { enabled: true, windowMinutes: 60, maxRequests: 5 },
  },
  features: {
    enableAI: true,
    enablePublicRegistration: true,
  },
};

const getOrCreateSettings = async () => {
  let settings = await SiteSettings.findOne({ scope: "global" });
  if (!settings) {
    settings = await SiteSettings.create({
      scope: "global",
      ...defaultSettings,
    });
  }
  return settings;
};

export const getPublicSiteSettings = async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.json({ success: true, settings });
  } catch (error) {
    console.error("Failed to fetch public site settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load site settings" });
  }
};

export const getAdminSiteSettings = async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.json({ success: true, settings });
  } catch (error) {
    console.error("Failed to fetch admin site settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load site settings" });
  }
};

export const updateAdminSiteSettings = async (req, res) => {
  try {
    // 🟢 Added "security" and "features" to allowed keys
    const allowedKeys = [
      "branding",
      "navigation",
      "homepage",
      "footer",
      "seo",
      "featureFlags",
      "security",
      "features",
    ];
    const updates = {};

    allowedKeys.forEach((key) => {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    });

    const settings = await SiteSettings.findOneAndUpdate(
      { scope: "global" },
      { $set: updates },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    );

    return res.json({
      success: true,
      settings,
      message: "Site settings updated successfully",
    });
  } catch (error) {
    console.error("Failed to update site settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update site settings" });
  }
};
