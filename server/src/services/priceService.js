/**
 * PriceService - handles price observation storage and retrieval
 * 
 * This service is the single entry point for recording price observations.
 * It validates prices, prevents duplicates, updates listing metadata,
 * and triggers alert evaluation.
 */

import PriceHistory from '../models/PriceHistory.js';
import StoreListing from '../models/StoreListing.js';
import { config } from '../config/config.js';

/**
 * Record a new price observation for a store listing.
 * 
 * @param {Object} params
 * @param {string} params.storeListingId - ObjectId of the StoreListing
 * @param {string} params.productId - ObjectId of the Product
 * @param {number} params.price - Price in INR (must be a valid non-negative number)
 * @param {string} params.source - Data source identifier
 * @param {Date}   params.observedAt - UTC timestamp of the observation
 * @param {string} [params.currency='INR'] - Currency code
 * @param {string} [params.verificationStatus='unverified'] - Verification status
 * @param {boolean} [params.isDemoData=false] - Whether this is demo data
 * @returns {Object} { success, observation, isNew, message }
 */
export async function recordPriceObservation({
  storeListingId,
  productId,
  price,
  source,
  observedAt = new Date(),
  currency = 'INR',
  verificationStatus = 'unverified',
  isDemoData = false,
}) {
  // Validate price
  if (!Number.isFinite(price) || price < 0) {
    return {
      success: false,
      message: `Invalid price value: ${price}. Price must be a non-negative number.`,
    };
  }

  // Round to 2 decimal places
  const roundedPrice = Math.round(price * 100) / 100;

  // Check for duplicate (same listing, same timestamp)
  let existing;
  try {
    existing = await PriceHistory.findOne({ storeListingId, observedAt });
  } catch (err) {
    return { success: false, message: `Database query failed: ${err.message}` };
  }

  if (existing) {
    return {
      success: true,
      isNew: false,
      observation: existing,
      message: 'Observation already recorded for this timestamp.',
    };
  }

  // Save new observation
  let observation;
  try {
    observation = await PriceHistory.create({
      productId,
      storeListingId,
      price: roundedPrice,
      currency,
      observedAt,
      source,
      verificationStatus,
      isDemoData,
    });
  } catch (err) {
    if (err.code === 11000) {
      // Race condition: duplicate inserted concurrently
      return {
        success: true,
        isNew: false,
        message: 'Observation already recorded (concurrent insert).',
      };
    }
    return { success: false, message: `Failed to save observation: ${err.message}` };
  }

  // Update the listing's current price and freshness metadata
  const staleThresholdMs = config.priceStaleThresholdHours * 60 * 60 * 1000;
  const isStale = Date.now() - new Date(observedAt).getTime() > staleThresholdMs;

  try {
    await StoreListing.findByIdAndUpdate(storeListingId, {
      currentPrice: roundedPrice,
      lastCheckedAt: new Date(),
      lastSuccessfulCheckAt: observedAt,
      dataStatus: isStale ? 'stale' : 'fresh',
      checkLocked: false,
    });
  } catch (err) {
    console.error('Failed to update StoreListing after recording observation:', err.message);
    // Don't fail the whole operation for this
  }

  return { success: true, isNew: true, observation };
}

/**
 * Get price history for a store listing within a date range.
 * 
 * @param {string} storeListingId
 * @param {Object} options
 * @param {Date}   options.from - Start date (UTC)
 * @param {Date}   options.to - End date (UTC)
 * @param {number} options.limit - Maximum records to return
 * @returns {Array} Sorted array of price history records
 */
export async function getPriceHistory(storeListingId, { from, to, limit = 500 } = {}) {
  const query = { storeListingId };
  if (from || to) {
    query.observedAt = {};
    if (from) query.observedAt.$gte = from;
    if (to) query.observedAt.$lte = to;
  }

  return PriceHistory.find(query).sort({ observedAt: 1 }).limit(limit).lean();
}

/**
 * Calculate analytics from a set of price observations.
 * 
 * @param {Array} observations - Array of PriceHistory records
 * @returns {Object} Analytics object
 */
export function calculatePriceAnalytics(observations) {
  if (!observations || observations.length === 0) {
    return {
      hasData: false,
      observationCount: 0,
      lowestPrice: null,
      highestPrice: null,
      currentPrice: null,
      previousPrice: null,
      priceChange: null,
      priceChangePercent: null,
      averagePrice: null,
      firstObservedAt: null,
      lastObservedAt: null,
    };
  }

  const sorted = [...observations].sort(
    (a, b) => new Date(a.observedAt) - new Date(b.observedAt)
  );

  const prices = sorted.map((o) => o.price);
  const lowestPrice = Math.min(...prices);
  const highestPrice = Math.max(...prices);
  const currentPrice = sorted[sorted.length - 1].price;
  const previousPrice = sorted.length > 1 ? sorted[sorted.length - 2].price : null;
  const priceChange = previousPrice !== null ? currentPrice - previousPrice : null;
  const priceChangePercent =
    previousPrice !== null && previousPrice !== 0
      ? ((currentPrice - previousPrice) / previousPrice) * 100
      : null;
  const averagePrice =
    prices.reduce((sum, p) => sum + p, 0) / prices.length;

  return {
    hasData: true,
    observationCount: sorted.length,
    lowestPrice,
    highestPrice,
    currentPrice,
    previousPrice,
    priceChange: priceChange !== null ? Math.round(priceChange * 100) / 100 : null,
    priceChangePercent:
      priceChangePercent !== null ? Math.round(priceChangePercent * 100) / 100 : null,
    averagePrice: Math.round(averagePrice * 100) / 100,
    firstObservedAt: sorted[0].observedAt,
    lastObservedAt: sorted[sorted.length - 1].observedAt,
  };
}

/**
 * Mark stale listings (not checked within threshold).
 */
export async function markStaleListings() {
  const staleThreshold = new Date(
    Date.now() - config.priceStaleThresholdHours * 60 * 60 * 1000
  );

  try {
    const result = await StoreListing.updateMany(
      {
        lastSuccessfulCheckAt: { $lt: staleThreshold },
        dataStatus: 'fresh',
      },
      { $set: { dataStatus: 'stale' } }
    );
    return result.modifiedCount;
  } catch (err) {
    console.error('Failed to mark stale listings:', err.message);
    return 0;
  }
}
