import PriceAlert from '../models/PriceAlert.js';
import TrackedProduct from '../models/TrackedProduct.js';
import Notification from '../models/Notification.js';
import { body } from 'express-validator';
import { resetAlert } from '../services/alertService.js';
import { isDbConnected } from '../config/database.js';

// GET /api/alerts
export async function getAlerts(req, res, next) {
  try {
    if (!isDbConnected()) {
      return res.json({ success: true, data: { alerts: [] } });
    }
    const { status } = req.query;
    const query = { userId: req.user._id };
    if (status) query.status = status;

    const alerts = await PriceAlert.find(query)
      .populate({
        path: 'trackedProductId',
        populate: [
          { path: 'productId' },
          { path: 'storeListingId' },
        ],
      })
      .sort('-createdAt')
      .lean();

    res.json({ success: true, data: { alerts } });
  } catch (err) {
    next(err);
  }
}

// POST /api/alerts
export const createAlertValidators = [
  body('trackedProductId').notEmpty().withMessage('trackedProductId is required'),
  body('targetPrice').isFloat({ min: 0 }).withMessage('Target price must be a non-negative number'),
];

export async function createAlert(req, res, next) {
  try {
    const { trackedProductId, targetPrice } = req.body;

    // Verify ownership of tracked product
    const tp = await TrackedProduct.findOne({ _id: trackedProductId, userId: req.user._id });
    if (!tp) {
      return res.status(404).json({ success: false, message: 'Tracked product not found' });
    }

    const alert = await PriceAlert.create({
      userId: req.user._id,
      trackedProductId,
      targetPrice,
    });

    // Also update tracked product target price
    tp.targetPrice = targetPrice;
    await tp.save();

    res.status(201).json({ success: true, message: 'Alert created', data: { alert } });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/alerts/:id
export async function updateAlert(req, res, next) {
  try {
    const alert = await PriceAlert.findOne({ _id: req.params.id, userId: req.user._id });
    if (!alert) {
      return res.status(404).json({ success: false, message: 'Alert not found' });
    }

    const { targetPrice, status } = req.body;
    if (targetPrice !== undefined) alert.targetPrice = targetPrice;
    if (status !== undefined) {
      if (!['active', 'paused', 'dismissed'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid status value' });
      }
      alert.status = status;
    }
    await alert.save();

    res.json({ success: true, message: 'Alert updated', data: { alert } });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/alerts/:id
export async function deleteAlert(req, res, next) {
  try {
    const alert = await PriceAlert.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!alert) {
      return res.status(404).json({ success: false, message: 'Alert not found' });
    }

    res.json({ success: true, message: 'Alert deleted' });
  } catch (err) {
    next(err);
  }
}

// POST /api/alerts/:id/reset
export async function resetAlertHandler(req, res, next) {
  try {
    const alert = await resetAlert(req.params.id, req.user._id);
    res.json({ success: true, message: 'Alert reset to active', data: { alert } });
  } catch (err) {
    if (err.message === 'Alert not found or access denied') {
      return res.status(404).json({ success: false, message: err.message });
    }
    next(err);
  }
}

// GET /api/notifications
export async function getNotifications(req, res, next) {
  try {
    if (!isDbConnected()) {
      return res.json({ success: true, data: { notifications: [], unreadCount: 0 } });
    }
    const { unreadOnly } = req.query;
    const query = { userId: req.user._id };
    if (unreadOnly === 'true') query.readAt = null;

    const notifications = await Notification.find(query)
      .sort('-createdAt')
      .limit(50)
      .lean();

    const unreadCount = await Notification.countDocuments({ userId: req.user._id, readAt: null });

    res.json({ success: true, data: { notifications, unreadCount } });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/notifications/:id/read
export async function markNotificationRead(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { readAt: new Date() } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.json({ success: true, data: { notification } });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/notifications/read-all
export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { userId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
}
