import mongoose from 'mongoose';

const storeListingSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    store: {
      type: String,
      enum: [
        'amazon_in',
        'flipkart',
        'myntra',
        'ajio',
        'croma',
        'reliancedigital',
        'meesho',
        'nykaa',
        'tatacliq',
        'snapdeal',
        'other',
      ],
      required: true,
    },
    storeDomain: String,
    productUrl: {
      type: String,
      required: true,
    },
    externalProductId: String, // ASIN for Amazon, PID/slug ID for other stores
    currentPrice: {
      type: Number,
      min: [0, 'Price cannot be negative'],
      default: null,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    availability: {
      type: String,
      enum: ['in_stock', 'out_of_stock', 'unknown'],
      default: 'unknown',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastCheckedAt: Date,
    lastSuccessfulCheckAt: Date,
    dataSource: {
      type: String,
      enum: ['api', 'affiliate_api', 'manual_import', 'csv_import', 'demo'],
      default: 'manual_import',
    },
    dataStatus: {
      type: String,
      enum: ['fresh', 'stale', 'unverified', 'error'],
      default: 'unverified',
    },
    checkLocked: {
      type: Boolean,
      default: false,
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Unique constraint: one listing per (product, store)
storeListingSchema.index({ productId: 1, store: 1 }, { unique: true });
storeListingSchema.index({ store: 1 });
storeListingSchema.index({ store: 1, externalProductId: 1 });
storeListingSchema.index({ productUrl: 1 });
storeListingSchema.index({ dataStatus: 1 });
storeListingSchema.index({ lastCheckedAt: 1 });

export default mongoose.model('StoreListing', storeListingSchema);
