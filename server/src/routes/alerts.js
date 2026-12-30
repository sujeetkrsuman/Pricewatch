import express from 'express';
import { authenticateOrGuest } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getAlerts,
  createAlert,
  createAlertValidators,
  updateAlert,
  deleteAlert,
  resetAlertHandler,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/alertController.js';

const router = express.Router();

router.use(authenticateOrGuest);

// Alerts
router.get('/', getAlerts);
router.post('/', createAlertValidators, validate, createAlert);
router.patch('/:id', updateAlert);
router.delete('/:id', deleteAlert);
router.post('/:id/reset', resetAlertHandler);

export default router;
