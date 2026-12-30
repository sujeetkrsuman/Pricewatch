import crypto from 'crypto';

/**
 * Ephemeral in-memory fallback store used only when MongoDB is not connected
 * (e.g. serverless deployment without MONGODB_URI configured).
 */
const state = {
  products: new Map(),
  listings: new Map(),
  history: new Map(), // listingId -> Observation[]
  tracked: new Map(), // id -> TrackedProduct
  alerts: new Map(), // id -> PriceAlert
  notifications: new Map(), // id -> Notification
};

function makeId(prefix, seed) {
  if (seed) {
    return `${prefix}_${crypto.createHash('sha1').update(String(seed)).digest('hex').slice(0, 18)}`;
  }
  return `${prefix}_${crypto.randomBytes(9).toString('hex')}`;
}

export function ephemUpsertProduct({ id, name, brand, imageUrl, category = 'other' }) {
  const existing = id ? state.products.get(id) : null;
  if (existing) {
    if (name && !existing.name) existing.name = name;
    if (brand && !existing.brand) existing.brand = brand;
    if (imageUrl && !existing.imageUrl) existing.imageUrl = imageUrl;
    existing.updatedAt = new Date().toISOString();
    return existing;
  }

  const finalId = id || makeId('prod', name);
  const now = new Date().toISOString();
  const doc = {
    _id: finalId,
    name,
    normalizedProductName: String(name || '').toLowerCase().trim(),
    brand: brand || undefined,
    category,
    imageUrl: imageUrl || undefined,
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };
  state.products.set(finalId, doc);
  return doc;
}

export function ephemUpsertListing({
  id,
  productId,
  store,
  storeDomain,
  productUrl,
  externalProductId,
  currentPrice,
  currency = 'INR',
  availability = 'unknown',
  dataSource = 'manual_import',
  dataStatus = 'unverified',
}) {
  let existing = id ? state.listings.get(id) : null;
  if (!existing && externalProductId) {
    existing = [...state.listings.values()].find(
      (l) => l.store === store && l.externalProductId === externalProductId
    );
  }
  if (!existing && productUrl) {
    const base = productUrl.split('?')[0].toLowerCase();
    existing = [...state.listings.values()].find(
      (l) => (l.productUrl || '').split('?')[0].toLowerCase() === base
    );
  }

  const now = new Date().toISOString();
  if (existing) {
    if (currentPrice !== null && currentPrice !== undefined) {
      existing.currentPrice = currentPrice;
      existing.dataStatus = 'fresh';
      existing.lastSuccessfulCheckAt = now;
    }
    if (availability && availability !== 'unknown') existing.availability = availability;
    existing.lastCheckedAt = now;
    existing.updatedAt = now;
    return existing;
  }

  const finalId = id || makeId('lst', `${productId}:${store}:${productUrl || externalProductId || ''}`);
  const doc = {
    _id: finalId,
    productId,
    store,
    storeDomain,
    productUrl,
    externalProductId: externalProductId || undefined,
    currentPrice: currentPrice ?? null,
    currency,
    availability,
    isActive: true,
    dataSource,
    dataStatus: currentPrice != null ? 'fresh' : dataStatus,
    lastCheckedAt: currentPrice != null ? now : undefined,
    lastSuccessfulCheckAt: currentPrice != null ? now : undefined,
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };
  state.listings.set(finalId, doc);
  return doc;
}

export function ephemRecordObservation({ storeListingId, productId, price, currency = 'INR', observedAt = new Date(), source = 'manual_import' }) {
  const list = state.history.get(storeListingId) || [];
  const obs = {
    _id: makeId('obs'),
    storeListingId,
    productId,
    price: Math.round(price * 100) / 100,
    currency,
    observedAt: new Date(observedAt).toISOString(),
    source,
    isDemoData: false,
  };
  list.push(obs);
  state.history.set(storeListingId, list);

  const listing = state.listings.get(storeListingId);
  if (listing) {
    listing.currentPrice = obs.price;
    listing.dataStatus = 'fresh';
    listing.lastCheckedAt = obs.observedAt;
    listing.lastSuccessfulCheckAt = obs.observedAt;
    listing.updatedAt = obs.observedAt;
  }
  return obs;
}

export function ephemGetProduct(id) {
  const product = state.products.get(id) || null;
  if (!product) return null;
  const listings = [...state.listings.values()].filter((l) => l.productId === id);
  return { ...product, listings };
}

export function ephemGetHistory(listingId, fromDate) {
  const list = state.history.get(listingId) || [];
  const fromMs = fromDate ? new Date(fromDate).getTime() : 0;
  return list.filter((o) => new Date(o.observedAt).getTime() >= fromMs);
}

export function ephemSearch(queryText = '', storeFilter = '') {
  const tokens = String(queryText || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchedProducts = [...state.products.values()].filter((p) => {
    if (tokens.length === 0) return true;
    const hay = `${p.name || ''} ${p.brand || ''}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });

  const prodMap = new Map(matchedProducts.map((p) => [p._id, p]));
  const listings = [...state.listings.values()].filter((l) => {
    if (!prodMap.has(l.productId)) return false;
    if (storeFilter && l.store !== storeFilter) return false;
    return true;
  });
  return { products: matchedProducts, listings };
}

export function ephemGetAllProducts() {
  const products = [...state.products.values()];
  return products.map((p) => ({
    ...p,
    listings: [...state.listings.values()].filter((l) => l.productId === p._id),
  }));
}

export function ephemTrackProduct({ userId, productId, storeListingId, targetPrice = null }) {
  const existing = [...state.tracked.values()].find(
    (t) => t.userId === userId && t.productId === productId
  );
  const now = new Date().toISOString();
  if (existing) {
    existing.isTracking = true;
    if (storeListingId) existing.storeListingId = storeListingId;
    if (targetPrice != null) existing.targetPrice = targetPrice;
    existing.updatedAt = now;
    return existing;
  }

  const doc = {
    _id: makeId('trk'),
    userId,
    productId,
    storeListingId: storeListingId || null,
    targetPrice,
    isTracking: true,
    createdAt: now,
    updatedAt: now,
  };
  state.tracked.set(doc._id, doc);
  return doc;
}

export function ephemGetTracked(userId) {
  return [...state.tracked.values()]
    .filter((t) => t.userId === userId)
    .map((t) => ({
      ...t,
      productId: state.products.get(t.productId) || t.productId,
      storeListingId: state.listings.get(t.storeListingId) || t.storeListingId,
    }));
}

export function ephemGetStats() {
  return {
    products: state.products.size,
    listings: state.listings.size,
    history: [...state.history.values()].reduce((s, arr) => s + arr.length, 0),
  };
}
