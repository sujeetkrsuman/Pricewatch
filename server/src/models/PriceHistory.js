import mongoose from 'mongoose';

const priceHistorySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    storeListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreListing',
      required: true,
      index: true,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
      validate: {
        validator: (v) => Number.isFinite(v) && v >= 0,
        message: 'Price must be a valid non-negative number',
      },
    },
    currency: {
      type: String,
      default: 'INR',
    },
    observedAt: {
      type: Date,
      required: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['api', 'affiliate_api', 'manual_import', 'csv_import', 'demo'],
      required: true,
    },
    verificationStatus: {
      type: String,
      enum: ['verified', 'unverified', 'demo'],
      default: 'unverified',
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  {
    // No timestamps: observedAt IS the meaningful timestamp
  }
);

// Prevent duplicate observations at the exact same timestamp for the same listing
priceHistorySchema.index({ storeListingId: 1, observedAt: 1 }, { unique: true });
priceHistorySchema.index({ productId: 1, observedAt: -1 });

export default mongoose.model('PriceHistory', priceHistorySchema);
