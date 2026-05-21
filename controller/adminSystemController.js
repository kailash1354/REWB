import bcrypt from 'bcryptjs';
import { Admin } from '../models/userModel.js';
import SiteNotification from '../models/siteNotificationModel.js';

export const getNotifications = async (req, res) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      SiteNotification.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
      SiteNotification.countDocuments(),
    ]);

    res.json({
      success: true,
      notifications: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch notifications', error: error.message });
  }
};

export const createNotification = async (req, res) => {
  try {
    const { title, message, type = 'info', isActive = true } = req.body;
    if (!title || !message) {
      return res.status(400).json({ success: false, message: 'title and message are required' });
    }

    const notification = await SiteNotification.create({
      title: String(title).trim(),
      message: String(message).trim(),
      type,
      isActive: Boolean(isActive),
      createdBy: req.admin?.email || 'admin',
    });

    res.status(201).json({ success: true, notification });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create notification', error: error.message });
  }
};

export const updateNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = {};
    ['title', 'message', 'type'].forEach((key) => {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    });
    if (req.body.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);

    const notification = await SiteNotification.findByIdAndUpdate(id, updates, { new: true });
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.json({ success: true, notification });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update notification', error: error.message });
  }
};

export const deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const removed = await SiteNotification.findByIdAndDelete(id);
    if (!removed) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }
    res.json({ success: true, message: 'Notification deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete notification', error: error.message });
  }
};

export const getAdministrators = async (_req, res) => {
  try {
    const admins = await Admin.find().select('-password').sort({ createdAt: -1 });
    res.json({ success: true, admins });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch administrators', error: error.message });
  }
};

export const createAdministrator = async (req, res) => {
  try {
    const { email, password, role = 'admin' } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const exists = await Admin.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(409).json({ success: false, message: 'Administrator already exists' });
    }

    const admin = await Admin.create({ email: normalizedEmail, password, role });
    res.status(201).json({ success: true, admin: { _id: admin._id, email: admin.email, role: admin.role, createdAt: admin.createdAt } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create administrator', error: error.message });
  }
};

export const updateAdministrator = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = {};
    if (req.body.role) updates.role = req.body.role;
    if (req.body.password) updates.password = await bcrypt.hash(String(req.body.password), 12);

    const admin = await Admin.findByIdAndUpdate(id, updates, { new: true }).select('-password');
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Administrator not found' });
    }

    res.json({ success: true, admin });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update administrator', error: error.message });
  }
};

export const deleteAdministrator = async (req, res) => {
  try {
    const { id } = req.params;
    const admin = await Admin.findByIdAndDelete(id);
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Administrator not found' });
    }
    res.json({ success: true, message: 'Administrator deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete administrator', error: error.message });
  }
};
