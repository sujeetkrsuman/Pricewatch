import mongoose from 'mongoose';

const priceAlertSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    trackedProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TrackedProduct',
      required: true,
    },
    targetPrice: {
      type: Number,
      required: [true, 'Target price is required'],
      min: [0, 'Target price cannot be negative'],
    },
    status: {
      type: String,
      enum: ['active', 'triggered', 'paused', 'dismissed'],
      default: 'active',
    },
    lastTriggeredAt: Date,
    lastTriggeredPrice: Number,
    lastTriggeredObservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PriceHistory',
    },
  },
  {
    timestamps: true,
  }
);

priceAlertSchema.index({ userId: 1 });
priceAlertSchema.index({ trackedProductId: 1 });
priceAlertSchema.index({ status: 1 });

export default mongoose.model('PriceAlert', priceAlertSchema);
