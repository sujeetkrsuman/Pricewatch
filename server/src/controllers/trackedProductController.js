import TrackedProduct from '../models/TrackedProduct.js';
import Product from '../models/Product.js';
import StoreListing from '../models/StoreListing.js';
import PriceAlert from '../models/PriceAlert.js';
import PriceHistory from '../models/PriceHistory.js';
import { body } from 'express-validator';
import { isDbConnected } from '../config/database.js';
import { ephemGetTracked, ephemTrackProduct, ephemGetProduct } from '../services/ephemeralStore.js';

// GET /api/tracked-products
export async function getTrackedProducts(req, res, next) {
  try {
    if (!isDbConnected()) {
      return res.json({ success: true, data: { trackedProducts: ephemGetTracked(req.user._id) } });
    }
    const trackedProducts = await TrackedProduct.find({ userId: req.user._id })
      .populate('productId')
      .populate('storeListingId')
      .sort('-createdAt')
      .lean();

    // Enrich with latest price observation
    const enriched = await Promise.all(
      trackedProducts.map(async (tp) => {
        const listingId = tp.storeListingId?._id || tp.storeListingId;
        let latestObservation = null;

        if (listingId) {
          latestObservation = await PriceHistory.findOne({ storeListingId: listingId })
            .sort('-observedAt')
            .lean();
        }

        return { ...tp, latestObservation };
      })
    );

    res.json({ success: true, data: { trackedProducts: enriched } });
  } catch (err) {
    next(err);
  }
}

// POST /api/tracked-products
export const addTrackedProductValidators = [
  body('productId').notEmpty().withMessage('productId is required'),
  body('targetPrice')
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage('Target price must be a non-negative number'),
];

export async function addTrackedProduct(req, res, next) {
  try {
    const { productId, storeListingId, targetPrice } = req.body;

    if (!isDbConnected()) {
      const ephem = ephemGetProduct(productId);
      if (!ephem) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }
      const tp = ephemTrackProduct({ userId: req.user._id, productId, storeListingId, targetPrice });
      return res.status(201).json({
        success: true,
        message: 'Product added to tracking list',
        data: { trackedProduct: tp },
      });
    }

    // Verify product exists
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Verify listing if provided
    if (storeListingId) {
      const listing = await StoreListing.findOne({ _id: storeListingId, productId });
      if (!listing) {
        return res.status(404).json({ success: false, message: 'Store listing not found for this product' });
      }
    }

    const tp = await TrackedProduct.create({
      userId: req.user._id,
      productId,
      storeListingId: storeListingId || null,
      targetPrice: targetPrice !== undefined ? targetPrice : null,
    });

    // Create alert if target price is set
    if (targetPrice !== null && targetPrice !== undefined) {
      await PriceAlert.create({
        userId: req.user._id,
        trackedProductId: tp._id,
        targetPrice,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Product added to tracking list',
      data: { trackedProduct: tp },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'You are already tracking this product.',
      });
    }
    next(err);
  }
}

// PATCH /api/tracked-products/:id
export async function updateTrackedProduct(req, res, next) {
  try {
    const tp = await TrackedProduct.findOne({ _id: req.params.id, userId: req.user._id });
    if (!tp) {
      return res.status(404).json({ success: false, message: 'Tracked product not found' });
    }

    const { targetPrice, isTracking } = req.body;

    if (targetPrice !== undefined) tp.targetPrice = targetPrice;
    if (isTracking !== undefined) tp.isTracking = isTracking;
    await tp.save();

    // Update or create alert if target price changed
    if (targetPrice !== undefined) {
      await PriceAlert.findOneAndUpdate(
        { trackedProductId: tp._id, userId: req.user._id },
        { targetPrice, status: 'active' },
        { upsert: true, new: true }
      );
    }

    res.json({ success: true, message: 'Tracking updated', data: { trackedProduct: tp } });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/tracked-products/:id
export async function removeTrackedProduct(req, res, next) {
  try {
    const tp = await TrackedProduct.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!tp) {
      return res.status(404).json({ success: false, message: 'Tracked product not found' });
    }

    // Remove associated alerts
    await PriceAlert.deleteMany({ trackedProductId: tp._id });

    res.json({ success: true, message: 'Product removed from tracking list' });
  } catch (err) {
    next(err);
  }
}
