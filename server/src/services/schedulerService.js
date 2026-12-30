/**
 * Scheduler Service
 * 
 * Runs periodic price checks for all active store listings.
 * Uses node-cron for in-process scheduling.
 * 
 * IMPORTANT: This scheduler runs inside the Node.js process.
 * It stops when the server stops. For continuous production monitoring,
 * use a persistent process manager (PM2) or managed scheduler.
 */

import cron from 'node-cron';
import StoreListing from '../models/StoreListing.js';
import { recordPriceObservation, markStaleListings } from './priceService.js';
import { evaluateAlerts } from './alertService.js';
import { getProvider, PROVIDER_STATUS } from '../providers/storeProviders.js';
import { config } from '../config/config.js';

let schedulerTask = null;
let schedulerStatus = {
  running: false,
  lastRun: null,
  lastRunResult: null,
  totalRuns: 0,
  consecutiveErrors: 0,
};

const MAX_RETRIES = 3;
const BACKOFF_BASE_MS = 5000;

/**
 * Process a single store listing: fetch price, save observation, evaluate alerts.
 */
async function processListing(listing) {
  const provider = getProvider(listing.store);
  if (!provider) return { status: 'no_provider' };

  // Lock the listing to prevent concurrent processing
  const locked = await StoreListing.findOneAndUpdate(
    { _id: listing._id, checkLocked: false },
    { $set: { checkLocked: true, lastCheckedAt: new Date() } },
    { new: false }
  );
  if (!locked) return { status: 'locked' }; // Another process has it

  try {
    const result = await provider.getCurrentPrice(listing.productUrl);

    if (result.status !== PROVIDER_STATUS.SUCCESS) {
      const update = { checkLocked: false };
      if (result.status !== PROVIDER_STATUS.NOT_CONFIGURED) {
        update.dataStatus = 'error';
      }
      await StoreListing.findByIdAndUpdate(listing._id, { $set: update });
      return { status: result.status, message: result.message };
    }

    const saveResult = await recordPriceObservation({
      storeListingId: listing._id,
      productId: listing.productId,
      price: result.price,
      source: 'api',
      observedAt: new Date(),
      currency: result.currency || 'INR',
      verificationStatus: 'verified',
    });

    if (saveResult.success && saveResult.isNew) {
      await evaluateAlerts({
        storeListingId: listing._id,
        productId: listing.productId,
        currentPrice: result.price,
        observation: saveResult.observation,
      });
    }

    await StoreListing.findByIdAndUpdate(listing._id, {
      $set: {
        checkLocked: false,
        ...(result.inStock !== undefined
          ? { availability: result.inStock ? 'in_stock' : 'out_of_stock' }
          : {}),
      },
    });

    return { status: 'success', price: result.price };
  } catch (err) {
    await StoreListing.findByIdAndUpdate(listing._id, {
      $set: { checkLocked: false, dataStatus: 'error' },
    });
    return { status: 'error', message: err.message };
  }
}

/**
 * Run a full price check cycle for all active listings.
 */
async function runPriceCheckCycle() {
  schedulerStatus.totalRuns++;
  schedulerStatus.lastRun = new Date();

  let processed = 0, succeeded = 0, skipped = 0, failed = 0;

  try {
    const listings = await StoreListing.find({ isActive: true }).lean();

    for (const listing of listings) {
      const result = await processListing(listing);
      processed++;

      if (result.status === 'success') succeeded++;
      else if (result.status === 'locked' || result.status === PROVIDER_STATUS.NOT_CONFIGURED) skipped++;
      else failed++;
    }

    // Mark stale listings
    await markStaleListings();

    schedulerStatus.lastRunResult = { processed, succeeded, skipped, failed };
    schedulerStatus.consecutiveErrors = 0;

    console.log(
      `[Scheduler] Cycle complete: ${succeeded} updated, ${skipped} skipped, ${failed} failed of ${processed} listings.`
    );
  } catch (err) {
    schedulerStatus.consecutiveErrors++;
    schedulerStatus.lastRunResult = { error: err.message };
    console.error('[Scheduler] Cycle error:', err.message);
  }
}

export function buildCronExpression(intervalMinutes) {
  const mins = Math.max(parseInt(intervalMinutes, 10) || 60, 1);
  if (mins < 60) {
    return `*/${mins} * * * *`;
  }
  if (mins % 60 === 0) {
    const hours = Math.min(Math.floor(mins / 60), 23);
    return hours === 1 ? '0 * * * *' : `0 */${hours} * * *`;
  }
  return '*/59 * * * *';
}

export function startScheduler() {
  if (!config.schedulerEnabled) {
    console.log('[Scheduler] Disabled via SCHEDULER_ENABLED=false');
    return;
  }

  const intervalMinutes = config.priceCheckIntervalMinutes;
  const cronExpression = buildCronExpression(intervalMinutes);

  if (!cron.validate(cronExpression)) {
    console.error(`[Scheduler] Invalid cron expression: ${cronExpression}`);
    return;
  }

  schedulerTask = cron.schedule(cronExpression, runPriceCheckCycle, {
    scheduled: true,
    timezone: 'UTC',
  });

  schedulerStatus.running = true;
  console.log(`[Scheduler] Started. Price checks every ${intervalMinutes} minute(s).`);
}

export function stopScheduler() {
  if (schedulerTask) {
    schedulerTask.stop();
    schedulerStatus.running = false;
    console.log('[Scheduler] Stopped.');
  }
}

export function getSchedulerStatus() {
  return {
    ...schedulerStatus,
    enabled: config.schedulerEnabled,
    intervalMinutes: config.priceCheckIntervalMinutes,
    staleThresholdHours: config.priceStaleThresholdHours,
  };
}

/**
 * Manually trigger a price check for a specific listing.
 * Used by the manual refresh endpoint.
 */
export async function manualPriceCheck(listingId) {
  const listing = await StoreListing.findById(listingId);
  if (!listing) throw new Error('Listing not found');
  if (!listing.isActive) throw new Error('Listing is not active');

  return processListing(listing);
}
