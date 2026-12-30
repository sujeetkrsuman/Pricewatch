import express from 'express';
import { authenticateOrGuest, requireAdmin } from '../middleware/auth.js';
import rateLimit from 'express-rate-limit';
import {
  getPriceCheckStatus,
  triggerManualPriceCheck,
  uploadCSVMiddleware,
  importHistoricalPrices,
  getDashboardStats,
} from '../controllers/priceCheckController.js';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/alertController.js';

const router = express.Router();

// Rate limit for manual price checks (10 per 15 min per IP)
const priceCheckLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many price check requests. Please wait.' },
});

// Rate limit for CSV imports (5 per hour)
const importLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { success: false, message: 'Too many import requests. Please wait.' },
});

// Admin/diagnostics routes (protected by admin secret)
router.get('/admin/status', requireAdmin, getPriceCheckStatus);

// Price check routes (user or guest)
router.post('/price-check/:listingId', authenticateOrGuest, priceCheckLimit, triggerManualPriceCheck);
router.get('/price-check/status', authenticateOrGuest, getPriceCheckStatus);

// CSV import (user or guest + rate limited)
router.post('/import/historical-prices', authenticateOrGuest, importLimit, uploadCSVMiddleware, importHistoricalPrices);

// Dashboard stats
router.get('/dashboard/stats', authenticateOrGuest, getDashboardStats);

// Notifications
router.get('/notifications', authenticateOrGuest, getNotifications);
router.patch('/notifications/read-all', authenticateOrGuest, markAllNotificationsRead);
router.patch('/notifications/:id/read', authenticateOrGuest, markNotificationRead);

export default router;
