# PriceWatch – Database Schema

## Collections Overview

MongoDB database: `pricewatch`

```
pricewatch/
├── users
├── products
├── storelistings
├── pricehistories
├── trackedproducts
├── pricealerts
└── notifications
```

---

## 1. Users

Stores registered user accounts.

```javascript
{
  _id: ObjectId,
  name: {
    type: String,
    required: true,
    trim: true,
    minLength: 2,
    maxLength: 100
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  passwordHash: {
    type: String,
    required: true
    // bcryptjs hash, never returned in API responses
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: Date,  // auto-managed by timestamps
  updatedAt: Date
}
```

**Indexes:**
- `email` (unique)

---

## 2. Products

Canonical product records, independent of any specific store.

```javascript
{
  _id: ObjectId,
  name: {
    type: String,
    required: true,
    trim: true
  },
  normalizedProductName: {
    type: String,  // lowercase, stripped, for search matching
    index: true
  },
  brand: String,
  category: {
    type: String,
    enum: ['electronics', 'mobile', 'laptop', 'appliances', 'fashion',
           'books', 'sports', 'home', 'beauty', 'other'],
    default: 'other'
  },
  imageUrl: String,
  description: String,
  isDemoData: {
    type: Boolean,
    default: false
    // true = clearly labeled sample/demo record
  },
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:**
- `normalizedProductName` (text index for search)
- `category`
- `isDemoData`

---

## 3. StoreListings

One record per (product, store) combination. Stores the current price and metadata for a product on a specific e-commerce platform.

```javascript
{
  _id: ObjectId,
  productId: {
    type: ObjectId,
    ref: 'Product',
    required: true,
    index: true
  },
  store: {
    type: String,
    enum: ['amazon_in', 'flipkart'],
    required: true
  },
  productUrl: {
    type: String,
    required: true
  },
  externalProductId: String,  // ASIN for Amazon, product ID for Flipkart
  currentPrice: {
    type: Number,
    min: 0
    // null when price is unknown
  },
  currency: {
    type: String,
    default: 'INR'
  },
  availability: {
    type: String,
    enum: ['in_stock', 'out_of_stock', 'unknown'],
    default: 'unknown'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastCheckedAt: Date,         // last attempt (success or failure)
  lastSuccessfulCheckAt: Date, // last successful price retrieval
  dataSource: {
    type: String,
    enum: ['api', 'affiliate_api', 'manual_import', 'csv_import', 'demo'],
    default: 'manual_import'
  },
  dataStatus: {
    type: String,
    enum: ['fresh', 'stale', 'unverified', 'error'],
    default: 'unverified'
  },
  checkLocked: {
    type: Boolean,
    default: false
    // prevents overlapping scheduler jobs for same listing
  },
  isDemoData: {
    type: Boolean,
    default: false
  },
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:**
- `productId`
- `store`
- `dataStatus`
- `lastCheckedAt`
- Compound: `{ productId, store }` (unique)

---

## 4. PriceHistory

Immutable log of price observations. Never modified after creation.

```javascript
{
  _id: ObjectId,
  productId: {
    type: ObjectId,
    ref: 'Product',
    required: true,
    index: true
  },
  storeListingId: {
    type: ObjectId,
    ref: 'StoreListing',
    required: true,
    index: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    default: 'INR'
  },
  observedAt: {
    type: Date,
    required: true,
    index: true
    // UTC timestamp of when this observation was recorded
  },
  source: {
    type: String,
    enum: ['api', 'affiliate_api', 'manual_import', 'csv_import', 'demo'],
    required: true
  },
  verificationStatus: {
    type: String,
    enum: ['verified', 'unverified', 'demo'],
    default: 'unverified'
  },
  isDemoData: {
    type: Boolean,
    default: false
  }
}
```

**Indexes:**
- `storeListingId`
- `productId`
- `observedAt`
- Compound: `{ storeListingId, observedAt }` (unique – prevents duplicate observations at same timestamp)

**Business Rules:**
- Do not insert a new record if a record already exists for the same `storeListingId` at the same `observedAt` timestamp.
- Store periodic observations even at unchanged prices so that charts accurately represent the monitoring schedule.
- Never generate fake historical observations.

---

## 5. TrackedProducts

Links a user to a product/listing they are monitoring.

```javascript
{
  _id: ObjectId,
  userId: {
    type: ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  productId: {
    type: ObjectId,
    ref: 'Product',
    required: true
  },
  storeListingId: {
    type: ObjectId,
    ref: 'StoreListing'
    // null = tracking product across all stores
  },
  targetPrice: {
    type: Number,
    min: 0
    // null = no target price set
  },
  isTracking: {
    type: Boolean,
    default: true
  },
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:**
- `userId`
- `productId`
- Compound: `{ userId, productId, storeListingId }` (unique)

---

## 6. PriceAlerts

Stores target-price alert configurations and their current state.

```javascript
{
  _id: ObjectId,
  userId: {
    type: ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  trackedProductId: {
    type: ObjectId,
    ref: 'TrackedProduct',
    required: true
  },
  targetPrice: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['active', 'triggered', 'paused', 'dismissed'],
    default: 'active'
  },
  lastTriggeredAt: Date,
  lastTriggeredPrice: Number,
  lastTriggeredObservationId: {
    type: ObjectId,
    ref: 'PriceHistory'
  },
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:**
- `userId`
- `trackedProductId`
- `status`

---

## 7. Notifications

In-app notifications for alert triggers and system events.

```javascript
{
  _id: ObjectId,
  userId: {
    type: ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  alertId: {
    type: ObjectId,
    ref: 'PriceAlert'
  },
  type: {
    type: String,
    enum: ['price_alert', 'price_drop', 'price_rise', 'system'],
    default: 'price_alert'
  },
  title: {
    type: String,
    required: true
  },
  message: {
    type: String,
    required: true
  },
  readAt: Date,  // null = unread
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:**
- `userId`
- `readAt`
- `createdAt`

---

## Relationships Diagram

```
User
 ├── TrackedProduct (1:many)
 │    └── PriceAlert (1:many per TrackedProduct)
 │         └── Notification (1:many)
 └── Notification (1:many)

Product
 └── StoreListing (1:many, one per store)
      └── PriceHistory (1:many, time series)
           └── PriceAlert.lastTriggeredObservationId (ref)

TrackedProduct
 ├── User (ref)
 ├── Product (ref)
 └── StoreListing (optional ref)
```

---

## Data Quality Rules

| Rule | Enforcement |
|------|-------------|
| Prices must be positive numbers | Mongoose `min: 0` + validator |
| Currency must be INR for Indian stores | Validator |
| No duplicate observations (same listing, same timestamp) | Compound unique index |
| Passwords never stored in plaintext | bcryptjs pre-save hook |
| Demo data clearly flagged | `isDemoData: true` field |
| Stale data labeled | `dataStatus: 'stale'` field |
| Timestamps in UTC | JavaScript Date (UTC natively) |

---

## Indexes Summary

| Collection | Index |
|-----------|-------|
| users | `email` (unique) |
| products | `normalizedProductName` (text), `category`, `isDemoData` |
| storelistings | `productId`, `store`, `dataStatus`, `(productId, store)` (unique) |
| pricehistories | `storeListingId`, `productId`, `observedAt`, `(storeListingId, observedAt)` (unique) |
| trackedproducts | `userId`, `productId`, `(userId, productId, storeListingId)` (unique) |
| pricealerts | `userId`, `trackedProductId`, `status` |
| notifications | `userId`, `readAt`, `createdAt` |
