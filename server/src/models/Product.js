import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    normalizedProductName: {
      type: String,
      index: true,
    },
    brand: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      enum: ['electronics', 'mobile', 'laptop', 'appliances', 'fashion', 'books', 'sports', 'home', 'beauty', 'other'],
      default: 'other',
    },
    imageUrl: String,
    description: String,
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Normalize name for search before saving
productSchema.pre('save', function (next) {
  if (this.isModified('name')) {
    this.normalizedProductName = this.name.toLowerCase().trim();
  }
  next();
});

productSchema.index({ name: 'text', brand: 'text', normalizedProductName: 'text' });
productSchema.index({ category: 1 });
productSchema.index({ isDemoData: 1 });

export default mongoose.model('Product', productSchema);
