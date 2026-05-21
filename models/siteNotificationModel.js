import mongoose from 'mongoose';

const siteNotificationSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    type: {
      type: String,
      enum: ['info', 'success', 'warning', 'error'],
      default: 'info',
    },
    isActive: { type: Boolean, default: true },
    createdBy: { type: String, default: 'system' },
  },
  { timestamps: true }
);

siteNotificationSchema.index({ createdAt: -1 });
siteNotificationSchema.index({ isActive: 1, createdAt: -1 });

const SiteNotification = mongoose.model('SiteNotification', siteNotificationSchema);

export default SiteNotification;
