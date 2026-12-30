/**
 * AlertService - evaluates target price alerts and creates notifications
 *
 * Rules:
 * 1. Alert triggers when observed price <= target price.
 * 2. Once triggered, does NOT re-trigger unless user resets the alert.
 * 3. Creates one Notification per trigger event.
 */

import PriceAlert from '../models/PriceAlert.js';
import TrackedProduct from '../models/TrackedProduct.js';
import Notification from '../models/Notification.js';
import Product from '../models/Product.js';
import StoreListing from '../models/StoreListing.js';
import User from '../models/User.js';
import { sendPriceAlertEmail } from './emailService.js';

const STORE_NAMES = {
  amazon_in: 'Amazon India',
  flipkart: 'Flipkart',
  myntra: 'Myntra',
  ajio: 'AJIO',
  croma: 'Croma',
  reliancedigital: 'Reliance Digital',
  meesho: 'Meesho',
  nykaa: 'Nykaa',
  tatacliq: 'Tata CLiQ',
  snapdeal: 'Snapdeal',
};

/**
 * Evaluate all active alerts for a given store listing after a new price observation.
 *
 * @param {Object} params
 * @param {string} params.storeListingId - The listing that was just checked
 * @param {string} params.productId - The product's ObjectId
 * @param {number} params.currentPrice - The observed price in INR
 * @param {Object} params.observation - The PriceHistory record
 */
export async function evaluateAlerts({ storeListingId, productId, currentPrice, observation }) {
  if (!Number.isFinite(currentPrice) || currentPrice < 0) return;

  // Find TrackedProducts that reference this listing or this product (any store)
  const trackedProducts = await TrackedProduct.find({
    $or: [{ storeListingId }, { productId }],
    isTracking: true,
    targetPrice: { $ne: null },
  });

  if (trackedProducts.length === 0) return;

  const trackedProductIds = trackedProducts.map((tp) => tp._id);

  // Find active alerts for these tracked products where current price meets target
  const alerts = await PriceAlert.find({
    trackedProductId: { $in: trackedProductIds },
    status: 'active',
    targetPrice: { $gte: currentPrice }, // target >= current means alert should fire
  });

  if (alerts.length === 0) return;

    // Load product, listing, and non-guest user records for notification & email messages
  const userIds = [...new Set(alerts.map((a) => a.userId))];
  const [product, listing, users] = await Promise.all([
    Product.findById(productId).lean(),
    storeListingId ? StoreListing.findById(storeListingId).lean() : null,
    User.find({ _id: { $in: userIds }, isActive: true, isGuest: { $ne: true } }).select('name email').lean(),
  ]);

  const productName = product?.name || 'a product you are tracking';
  const storeName = listing?.store ? (STORE_NAMES[listing.store] || listing.storeDomain || listing.store) : '';
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  for (const alert of alerts) {
    // Trigger the alert
    alert.status = 'triggered';
    alert.lastTriggeredAt = new Date();
    alert.lastTriggeredPrice = currentPrice;
    alert.lastTriggeredObservationId = observation._id;
    await alert.save();

    // Create in-app notification
    try {
      await Notification.create({
        userId: alert.userId,
        alertId: alert._id,
        type: 'price_alert',
        title: '🎉 Price Alert Triggered!',
        message: `${productName} is now ₹${currentPrice.toLocaleString('en-IN')} — your target price was ₹${alert.targetPrice.toLocaleString('en-IN')}.`,
      });
    } catch (err) {
      console.error('Failed to create notification for alert', alert._id, ':', err.message);
    }

    // Send email notification when EMAIL_ENABLED=true and SMTP is configured
    const user = userMap.get(alert.userId.toString());
    if (user?.email) {
      await sendPriceAlertEmail({
        to: user.email,
        userName: user.name,
        productName,
        currentPrice,
        targetPrice: alert.targetPrice,
        productUrl: listing?.productUrl,
        storeName,
      });
    }
  }
}

/**
 * Reset an alert so it can trigger again if the price is still low.
 * Called when the user explicitly resets the alert.
 *
 * @param {string} alertId
 * @param {string} userId - Must match alert's userId (ownership check)
 */
export async function resetAlert(alertId, userId) {
  const alert = await PriceAlert.findOne({ _id: alertId, userId });
  if (!alert) throw new Error('Alert not found or access denied');

  alert.status = 'active';
  alert.lastTriggeredAt = undefined;
  alert.lastTriggeredPrice = undefined;
  alert.lastTriggeredObservationId = undefined;
  await alert.save();
  return alert;
}
