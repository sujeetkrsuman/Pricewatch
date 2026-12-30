import { getDatabaseStatus, isDbConnected } from '../config/database.js';
import { ephemGetStats } from '../services/ephemeralStore.js';
import { getSchedulerStatus } from '../services/schedulerService.js';
import { markStaleListings } from '../services/priceService.js';
import { manualPriceCheck } from '../services/schedulerService.js';
import Product from '../models/Product.js';
import StoreListing from '../models/StoreListing.js';
import PriceHistory from '../models/PriceHistory.js';
import User from '../models/User.js';
import { providers } from '../providers/storeProviders.js';
import { getEmailStatus } from '../services/emailService.js';
import multer from 'multer';
import { importHistoricalPricesFromCSV } from '../services/importService.js';

// GET /api/price-check/status
export async function getPriceCheckStatus(req, res, next) {
  try {
    const schedulerStatus = getSchedulerStatus();
    const dbStatus = getDatabaseStatus();

    const providerStatus = Object.fromEntries(
      Object.entries(providers).map(([key, p]) => [
        key,
        { name: p.displayName, configured: p.isConfigured() },
      ])
    );

    if (!isDbConnected()) {
      const eStats = ephemGetStats();
      return res.json({
        success: true,
        data: {
          database: dbStatus,
          scheduler: schedulerStatus,
          providers: providerStatus,
          email: getEmailStatus(),
          stats: {
            totalProducts: eStats.products,
            totalListings: eStats.listings,
            totalHistory: eStats.history,
            totalUsers: 0,
            staleListings: 0,
            freshListings: eStats.listings,
            errorListings: 0,
          },
          lastSuccessfulPriceUpdate: null,
        },
      });
    }

    const staleCount = await StoreListing.countDocuments({ dataStatus: 'stale' });
    const freshCount = await StoreListing.countDocuments({ dataStatus: 'fresh' });
    const errorCount = await StoreListing.countDocuments({ dataStatus: 'error' });
    const totalProducts = await Product.countDocuments();
    const totalListings = await StoreListing.countDocuments();
    const totalHistory = await PriceHistory.countDocuments();
    const totalUsers = await User.countDocuments();

    const lastUpdate = await StoreListing.findOne(
      { lastSuccessfulCheckAt: { $ne: null } },
      { lastSuccessfulCheckAt: 1 }
    )
      .sort('-lastSuccessfulCheckAt')
      .lean();

    res.json({
      success: true,
      data: {
        database: dbStatus,
        scheduler: schedulerStatus,
        providers: providerStatus,
        email: getEmailStatus(),
        stats: {
          totalProducts,
          totalListings,
          totalHistory,
          totalUsers,
          staleListings: staleCount,
          freshListings: freshCount,
          errorListings: errorCount,
        },
        lastSuccessfulPriceUpdate: lastUpdate?.lastSuccessfulCheckAt || null,
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/price-check/:listingId
export async function triggerManualPriceCheck(req, res, next) {
  try {
    const result = await manualPriceCheck(req.params.listingId);

    if (result.status === 'provider_not_configured') {
      return res.json({
        success: false,
        message: 'Store API provider is not configured. Set up API credentials in .env to enable live price checks.',
        providerStatus: result.status,
      });
    }

    if (result.status === 'success') {
      return res.json({
        success: true,
        message: `Price updated: ₹${result.price}`,
        data: { price: result.price, status: result.status },
      });
    }

    res.json({
      success: false,
      message: result.message || 'Price check failed',
      status: result.status,
    });
  } catch (err) {
    if (err.message === 'Listing not found') {
      return res.status(404).json({ success: false, message: err.message });
    }
    next(err);
  }
}

// CSV Import
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are accepted'));
    }
  },
});

export const uploadCSVMiddleware = upload.single('file');

export async function importHistoricalPrices(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No CSV file uploaded' });
    }

    const results = await importHistoricalPricesFromCSV(req.file.buffer, req.file.originalname);

    res.json({
      success: true,
      message: `Import complete: ${results.accepted} accepted, ${results.skipped} skipped (duplicates), ${results.rejected} rejected`,
      data: results,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/dashboard/stats
export async function getDashboardStats(req, res, next) {
  try {
    const userId = req.user._id;

    if (!isDbConnected()) {
      const { ephemGetTracked } = await import('../services/ephemeralStore.js');
      const recentTracked = ephemGetTracked(userId).slice(0, 5);
      return res.json({
        success: true,
        data: {
          stats: {
            totalTracked: recentTracked.length,
            activeAlerts: 0,
            triggeredAlerts: 0,
            unreadNotifications: 0,
          },
          recentTracked,
        },
      });
    }

    const [TrackedProduct, PriceAlert, Notification] = await Promise.all([
      import('../models/TrackedProduct.js').then((m) => m.default),
      import('../models/PriceAlert.js').then((m) => m.default),
      import('../models/Notification.js').then((m) => m.default),
    ]);

    const [
      totalTracked,
      activeAlerts,
      triggeredAlerts,
      unreadNotifications,
    ] = await Promise.all([
      TrackedProduct.countDocuments({ userId, isTracking: true }),
      PriceAlert.countDocuments({ userId, status: 'active' }),
      PriceAlert.countDocuments({ userId, status: 'triggered' }),
      Notification.countDocuments({ userId, readAt: null }),
    ]);

    // Recent tracked products with price changes
    const recentTracked = await TrackedProduct.find({ userId })
      .populate('productId')
      .populate('storeListingId')
      .sort('-updatedAt')
      .limit(5)
      .lean();

    res.json({
      success: true,
      data: {
        stats: {
          totalTracked,
          activeAlerts,
          triggeredAlerts,
          unreadNotifications,
        },
        recentTracked,
      },
    });
  } catch (err) {
    next(err);
  }
}
