import mongoose from 'mongoose';

const trackedProductSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    storeListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreListing',
      default: null, // null = track across all stores
    },
    targetPrice: {
      type: Number,
      min: [0, 'Target price cannot be negative'],
      default: null,
    },
    isTracking: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Unique: one tracking record per (user, product, store listing)
trackedProductSchema.index(
  { userId: 1, productId: 1, storeListingId: 1 },
  { unique: true }
);
trackedProductSchema.index({ userId: 1 });
trackedProductSchema.index({ productId: 1 });

export default mongoose.model('TrackedProduct', trackedProductSchema);
