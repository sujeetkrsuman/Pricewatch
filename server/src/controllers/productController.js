import Product from '../models/Product.js';
import StoreListing from '../models/StoreListing.js';
import PriceHistory from '../models/PriceHistory.js';
import TrackedProduct from '../models/TrackedProduct.js';
import PriceAlert from '../models/PriceAlert.js';
import { calculatePriceAnalytics, recordPriceObservation } from '../services/priceService.js';
import { evaluateAlerts } from '../services/alertService.js';
import { parseEcommerceUrl, resolveShortProductUrl } from '../utils/urlParser.js';
import { getProvider, amazonProvider, flipkartProvider, serpApiProvider, PROVIDER_STATUS } from '../providers/storeProviders.js';
import { fetchPublicLinkPreview } from '../services/linkPreviewService.js';
import { getCatalogSuggestions, buildStoreSearchLinks } from '../utils/searchSuggestions.js';
import { isDbConnected } from '../config/database.js';
import {
  ephemUpsertProduct,
  ephemUpsertListing,
  ephemRecordObservation,
  ephemGetProduct,
  ephemGetHistory,
  ephemSearch,
  ephemGetAllProducts,
  ephemTrackProduct,
} from '../services/ephemeralStore.js';

// GET /api/products
export async function getProducts(req, res, next) {
  try {
    const { page = 1, limit = 20, category, store, sort = '-createdAt' } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    if (!isDbConnected()) {
      const all = ephemGetAllProducts()
        .filter((p) => !category || p.category === category)
        .map((p) => ({
          ...p,
          listings: store ? p.listings.filter((l) => l.store === store) : p.listings,
        }))
        .filter((p) => !store || p.listings.length > 0);
      const paged = all.slice(skip, skip + parseInt(limit));
      return res.json({
        success: true,
        data: {
          products: paged,
          pagination: { page: parseInt(page), limit: parseInt(limit), total: all.length, pages: Math.ceil(all.length / parseInt(limit)) },
        },
      });
    }

    const productQuery = {};
    if (category) productQuery.category = category;

    const products = await Product.find(productQuery)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const productIds = products.map((p) => p._id);
    const listings = await StoreListing.find({
      productId: { $in: productIds },
      ...(store ? { store } : {}),
    }).lean();

    const listingsByProduct = {};
    listings.forEach((l) => {
      const id = l.productId.toString();
      if (!listingsByProduct[id]) listingsByProduct[id] = [];
      listingsByProduct[id].push(l);
    });

    const enriched = products
      .map((p) => ({
        ...p,
        listings: listingsByProduct[p._id.toString()] || [],
      }))
      .filter((p) => !store || p.listings.length > 0);

    const total = await Product.countDocuments(productQuery);

    res.json({
      success: true,
      data: {
        products: enriched,
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) },
      },
    });
  } catch (err) {
    next(err);
  }
}

function buildTokenRegexQuery(trimmedQ) {
  const tokens = trimmedQ.split(/\s+/).filter(Boolean).slice(0, 6);
  if (tokens.length <= 1) {
    const safeQ = escapeRegex(trimmedQ);
    const searchRegex = new RegExp(safeQ, 'i');
    return {
      $or: [
        { name: searchRegex },
        { brand: searchRegex },
        { normalizedProductName: { $regex: safeQ.toLowerCase(), $options: 'i' } },
      ],
    };
  }
  return {
    $and: tokens.map((tok) => {
      const rx = new RegExp(escapeRegex(tok), 'i');
      return { $or: [{ name: rx }, { brand: rx }, { normalizedProductName: rx }] };
    }),
  };
}

// GET /api/products/suggestions?q=...
export async function getProductSuggestions(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ success: true, data: { products: [], queries: [] } });
    }

    let dbProducts = [];
    let dbListings = [];
    if (isDbConnected()) {
      dbProducts = await Product.find(buildTokenRegexQuery(q)).limit(6).lean();
      const dbProductIds = dbProducts.map((p) => p._id);
      dbListings = dbProductIds.length
        ? await StoreListing.find({ productId: { $in: dbProductIds } }).lean()
        : [];
    } else {
      const ephem = ephemSearch(q);
      dbProducts = ephem.products.slice(0, 6);
      dbListings = ephem.listings;
    }

    const listingsByPid = {};
    for (const l of dbListings) {
      const key = l.productId.toString();
      if (!listingsByPid[key]) listingsByPid[key] = [];
      listingsByPid[key].push(l);
    }

    const productSuggestions = dbProducts.map((p) => {
      const pListings = (listingsByPid[p._id.toString()] || []).sort(
        (a, b) => (a.currentPrice ?? Infinity) - (b.currentPrice ?? Infinity)
      );
      const priced = pListings.filter((l) => l.currentPrice != null);
      return {
        _id: p._id,
        name: p.name,
        brand: p.brand || null,
        imageUrl: p.imageUrl || null,
        category: p.category,
        lowestPrice: priced.length ? priced[0].currentPrice : null,
        stores: pListings.map((l) => ({
          _id: l._id,
          store: l.store,
          storeDomain: l.storeDomain,
          currentPrice: l.currentPrice,
          productUrl: l.productUrl,
        })),
      };
    });

    const catalogSuggestions = getCatalogSuggestions(q, 6);
    const seenNames = new Set(productSuggestions.map((p) => p.name.toLowerCase()));
    const querySuggestions = [
      ...productSuggestions.map((p) => ({ text: p.name, source: 'saved', productId: p._id })),
      ...catalogSuggestions
        .filter((c) => !seenNames.has(c.name.toLowerCase()))
        .map((c) => ({ text: c.name, brand: c.brand, category: c.category, source: 'catalog' })),
    ].slice(0, 8);

    res.json({
      success: true,
      data: {
        products: productSuggestions,
        queries: querySuggestions,
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/products/search?q=...
export async function searchProducts(req, res, next) {
  try {
    const { q, store, sort = 'price', page = 1, limit = 20, category } = req.query;

    if (!q || q.trim().length < 1) {
      return res.status(400).json({
        success: false,
        message: 'Search query is required.',
      });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const trimmedQ = q.trim();

    let products = [];
    let listings = [];

    if (isDbConnected()) {
      const productQuery = buildTokenRegexQuery(trimmedQ);
      if (category) productQuery.category = category;

      products = await Product.find(productQuery).lean();
      const productIds = products.map((p) => p._id);

      const listingQuery = { productId: { $in: productIds } };
      if (store) listingQuery.store = store;

      listings = await StoreListing.find(listingQuery).lean();
    } else {
      const ephem = ephemSearch(trimmedQ, store || '');
      products = ephem.products;
      listings = ephem.listings;
    }

    // On page 1, query configured live providers across multiple stores in parallel
    if (parseInt(page, 10) === 1) {
      const existingStores = new Set(listings.map((l) => l.store));
      const tasks = [];

      if ((!store || store === 'amazon_in') && amazonProvider.isConfigured() && !existingStores.has('amazon_in')) {
        tasks.push(
          amazonProvider.searchProducts(trimmedQ).then((r) => ({ store: 'amazon_in', res: r }))
        );
      }
      if ((!store || store === 'flipkart') && flipkartProvider.isConfigured() && !existingStores.has('flipkart')) {
        tasks.push(
          flipkartProvider.searchProducts(trimmedQ).then((r) => ({ store: 'flipkart', res: r }))
        );
      }
      if (serpApiProvider.isConfigured() && listings.length === 0) {
        tasks.push(
          serpApiProvider.searchProducts(trimmedQ).then((r) => ({ store: store || 'other', res: r }))
        );
      }

      if (tasks.length > 0) {
        const settled = await Promise.allSettled(tasks);
        const newListings = [];
        for (const outcome of settled) {
          if (outcome.status !== 'fulfilled') continue;
          const { store: targetStore, res: liveSearch } = outcome.value;
          if (liveSearch.status === PROVIDER_STATUS.SUCCESS && liveSearch.data.length > 0) {
            const upserted = await Promise.all(
              liveSearch.data.map((item) => upsertLiveCatalogItem(item, targetStore))
            );
            newListings.push(...upserted.filter(Boolean));
          }
        }

        if (newListings.length > 0) {
          const seenListingIds = new Set(listings.map((l) => l._id.toString()));
          for (const nl of newListings) {
            if (!seenListingIds.has(nl._id.toString())) {
              listings.push(nl);
              seenListingIds.add(nl._id.toString());
            }
          }
          const existingProductIds = new Set(products.map((p) => p._id.toString()));
          const newProductIds = newListings
            .map((l) => l.productId)
            .filter((pid) => !existingProductIds.has(pid.toString()));
          if (newProductIds.length > 0) {
            const freshProducts = isDbConnected()
              ? await Product.find({ _id: { $in: newProductIds } }).lean()
              : newProductIds.map((pid) => ephemGetProduct(pid)).filter(Boolean);
            products.push(...freshProducts);
          }
        }
      }
    }

    // Sort listings
    if (sort === 'price') {
      listings = listings.sort((a, b) => (a.currentPrice ?? Infinity) - (b.currentPrice ?? Infinity));
    } else if (sort === '-price') {
      listings = listings.sort((a, b) => (b.currentPrice ?? 0) - (a.currentPrice ?? 0));
    } else if (sort === '-updatedAt') {
      listings = listings.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    }

    const productMap = {};
    products.forEach((p) => (productMap[p._id.toString()] = p));

    const enrichedListings = listings.map((l) => ({
      ...l,
      product: productMap[l.productId.toString()] || null,
    }));

    // Build unified multi-store product comparison groups
    const groupedMap = new Map();
    for (const item of enrichedListings) {
      if (!item.product) continue;
      const pid = item.product._id.toString();
      if (!groupedMap.has(pid)) {
        groupedMap.set(pid, {
          product: item.product,
          listings: [],
        });
      }
      groupedMap.get(pid).listings.push(item);
    }

    const groupedProducts = [...groupedMap.values()]
      .map((group) => {
        const sortedListings = [...group.listings].sort(
          (a, b) => (a.currentPrice ?? Infinity) - (b.currentPrice ?? Infinity)
        );
        const priced = sortedListings.filter((l) => l.currentPrice != null);
        const lowestListing = priced[0] || null;
        return {
          product: group.product,
          listings: sortedListings,
          lowestPrice: lowestListing ? lowestListing.currentPrice : null,
          bestStore: lowestListing ? lowestListing.store : null,
          storeCount: sortedListings.length,
        };
      })
      .sort((a, b) => (a.lowestPrice ?? Infinity) - (b.lowestPrice ?? Infinity));

    // Paginate listings for backwards compatibility
    const total = enrichedListings.length;
    const paginated = enrichedListings.slice(skip, skip + parseInt(limit));

    res.json({
      success: true,
      data: {
        query: q,
        listings: paginated,
        groupedProducts,
        storeSearchLinks: buildStoreSearchLinks(trimmedQ),
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) },
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/products/:id
export async function getProductById(req, res, next) {
  try {
    if (!isDbConnected()) {
      const ephem = ephemGetProduct(req.params.id);
      if (!ephem) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }
      return res.json({ success: true, data: { product: ephem } });
    }

    const product = await Product.findById(req.params.id).lean();
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const listings = await StoreListing.find({ productId: product._id }).lean();

    res.json({
      success: true,
      data: { product: { ...product, listings } },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/products/:id/history?store=&range=30d
export async function getProductHistory(req, res, next) {
  try {
    const { range = '30d', store, listingId } = req.query;
    const rangeDays = parseRange(range);
    const from = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000);

    if (!isDbConnected()) {
      const ephem = ephemGetProduct(req.params.id);
      if (!ephem) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }
      const filteredListings = ephem.listings.filter(
        (l) => (!store || l.store === store) && (!listingId || l._id === listingId)
      );
      let totalObs = 0;
      const listingHistories = filteredListings.map((l) => {
        const obs = ephemGetHistory(l._id, from);
        totalObs += obs.length;
        return { listing: l, observations: obs, analytics: calculatePriceAnalytics(obs) };
      });
      return res.json({
        success: true,
        data: { product: ephem, range, rangeDays, from, listingHistories, totalObservations: totalObs },
      });
    }

    const product = await Product.findById(req.params.id).lean();
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const listingQuery = { productId: product._id };
    if (store) listingQuery.store = store;
    if (listingId) listingQuery._id = listingId;

    const listings = await StoreListing.find(listingQuery).lean();
    const listingIds = listings.map((l) => l._id);

    const history = await PriceHistory.find({
      storeListingId: { $in: listingIds },
      observedAt: { $gte: from },
    })
      .sort({ observedAt: 1 })
      .lean();

    // Group by listing
    const byListing = {};
    history.forEach((h) => {
      const key = h.storeListingId.toString();
      if (!byListing[key]) byListing[key] = [];
      byListing[key].push(h);
    });

    const listingHistories = listings.map((l) => {
      const obs = byListing[l._id.toString()] || [];
      return {
        listing: l,
        observations: obs,
        analytics: calculatePriceAnalytics(obs),
      };
    });

    res.json({
      success: true,
      data: {
        product,
        range,
        rangeDays,
        from,
        listingHistories,
        totalObservations: history.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/products/:id/compare
export async function compareProductPrices(req, res, next) {
  try {
    let product = null;
    let listings = [];

    if (!isDbConnected()) {
      const ephem = ephemGetProduct(req.params.id);
      if (!ephem) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }
      product = ephem;
      listings = ephem.listings;
    } else {
      product = await Product.findById(req.params.id).lean();
      if (!product) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }
      listings = await StoreListing.find({ productId: product._id }).lean();
    }

    const staleThresholdMs = 24 * 60 * 60 * 1000; // 24h
    const now = Date.now();

    const comparison = listings.map((l) => {
      const lastCheck = l.lastSuccessfulCheckAt ? new Date(l.lastSuccessfulCheckAt).getTime() : null;
      const isStale = !lastCheck || now - lastCheck > staleThresholdMs;
      return {
        ...l,
        isStale,
        dataAge: lastCheck ? Math.round((now - lastCheck) / 1000 / 60) + ' minutes' : 'never checked',
      };
    });

    // Find the lowest fresh price
    const freshListings = comparison.filter((l) => !l.isStale && l.currentPrice !== null);
    const lowestPrice = freshListings.length > 0
      ? Math.min(...freshListings.map((l) => l.currentPrice))
      : null;

    res.json({
      success: true,
      data: {
        product,
        comparison,
        lowestVerifiedPrice: lowestPrice,
        hasStaleData: comparison.some((l) => l.isStale),
      },
    });
  } catch (err) {
    next(err);
  }
}

function parseRange(range) {
  const map = { '1d': 1, '7d': 7, '30d': 30, '90d': 90, '180d': 180, '365d': 365 };
  return map[range] || 30;
}

async function upsertLiveCatalogItem(item, defaultStore = 'amazon_in') {
  const externalId = item?.asin || item?.pid || null;
  const parsedItemUrl = item?.productUrl ? parseEcommerceUrl(item.productUrl) : null;
  const store = parsedItemUrl?.valid ? parsedItemUrl.store : defaultStore;
  const storeDomain = parsedItemUrl?.valid
    ? parsedItemUrl.storeDomain
    : store === 'flipkart'
      ? 'flipkart.com'
      : store === 'amazon_in'
        ? 'amazon.in'
        : undefined;

  if (!item?.title && !externalId) return null;

  if (!isDbConnected()) {
    const prod = ephemUpsertProduct({
      name: item.title || `${store} Product (${externalId})`,
      brand: item.brand,
      imageUrl: item.imageUrl,
    });
    const lst = ephemUpsertListing({
      productId: prod._id,
      store,
      storeDomain,
      productUrl: item.productUrl,
      externalProductId: externalId,
      currentPrice: item.price,
      currency: item.currency || 'INR',
      availability: item.inStock === false ? 'out_of_stock' : item.inStock === true ? 'in_stock' : 'unknown',
      dataSource: 'api',
      dataStatus: item.price !== null ? 'fresh' : 'unverified',
    });
    if (item.price !== null) {
      ephemRecordObservation({
        storeListingId: lst._id,
        productId: prod._id,
        price: item.price,
        currency: item.currency || 'INR',
        source: 'api',
      });
    }
    return lst;
  }

  let listing = externalId
    ? await StoreListing.findOne({ store, externalProductId: externalId })
    : item.productUrl
      ? await StoreListing.findOne({ productUrl: item.productUrl })
      : null;

  let product = listing ? await Product.findById(listing.productId) : null;

  if (!listing || !product) {
    const normalizedTitle = item.title ? item.title.toLowerCase().trim() : '';
    if (normalizedTitle) {
      product = await Product.findOne({ normalizedProductName: normalizedTitle });
    }
    if (!product) {
      product = await Product.create({
        name: item.title || `${store} Product (${externalId})`,
        brand: item.brand || undefined,
        imageUrl: item.imageUrl || undefined,
        category: 'other',
        isDemoData: false,
      });
    } else {
      let updated = false;
      if (!product.imageUrl && item.imageUrl) { product.imageUrl = item.imageUrl; updated = true; }
      if (!product.brand && item.brand) { product.brand = item.brand; updated = true; }
      if (updated) await product.save();
    }

    listing = await StoreListing.findOneAndUpdate(
      { productId: product._id, store },
      {
        $setOnInsert: {
          productId: product._id,
          store,
          isDemoData: false,
        },
        $set: {
          storeDomain,
          productUrl: item.productUrl || undefined,
          externalProductId: externalId || undefined,
          currentPrice: item.price,
          currency: item.currency || 'INR',
          availability: item.inStock === false ? 'out_of_stock' : item.inStock === true ? 'in_stock' : 'unknown',
          dataSource: 'api',
          dataStatus: item.price !== null ? 'fresh' : 'unverified',
        },
      },
      { upsert: true, new: true }
    );
  }

  if (item.price !== null) {
    await recordPriceObservation({
      storeListingId: listing._id,
      productId: product._id,
      price: item.price,
      currency: item.currency || 'INR',
      source: 'api',
      observedAt: new Date(),
      verificationStatus: 'verified',
      isDemoData: false,
    });
    listing = await StoreListing.findById(listing._id).lean();
  } else {
    listing = listing.toObject ? listing.toObject() : listing;
  }

  return listing;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function ensureTrackedAndAlert({ userId, productId, storeListingId, targetPrice }) {
  const parsedTarget = targetPrice !== undefined && targetPrice !== null && targetPrice !== ''
    ? Number(targetPrice)
    : undefined;

  let tracked = await TrackedProduct.findOne({ userId, productId });
  if (!tracked) {
    tracked = await TrackedProduct.create({
      userId,
      productId,
      storeListingId,
      targetPrice: Number.isFinite(parsedTarget) && parsedTarget >= 0 ? parsedTarget : null,
      isTracking: true,
    });
  } else {
    let changed = false;
    if (!tracked.isTracking) {
      tracked.isTracking = true;
      changed = true;
    }
    if (!tracked.storeListingId && storeListingId) {
      tracked.storeListingId = storeListingId;
      changed = true;
    }
    if (Number.isFinite(parsedTarget) && parsedTarget >= 0) {
      tracked.targetPrice = parsedTarget;
      changed = true;
    }
    if (changed) await tracked.save();
  }

  if (Number.isFinite(parsedTarget) && parsedTarget >= 0) {
    await PriceAlert.findOneAndUpdate(
      { userId, trackedProductId: tracked._id },
      { targetPrice: parsedTarget, status: 'active' },
      { upsert: true, new: true }
    );
  }

  return tracked;
}

// POST /api/products/lookup-url
export async function lookupOrTrackProductByUrl(req, res, next) {
  try {
    const { url, productName, currentPrice, targetPrice, productId: targetProductId, autoTrack = true } = req.body;

    const resolvedUrl = await resolveShortProductUrl(url);
    const parsed = parseEcommerceUrl(resolvedUrl);
    if (!parsed.valid) {
      return res.status(400).json({ success: false, message: parsed.error });
    }

    const parsedPrice = currentPrice !== undefined && currentPrice !== null && currentPrice !== ''
      ? Number(currentPrice)
      : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      return res.status(400).json({ success: false, message: 'Current price must be a non-negative number.' });
    }

    // Match existing listing by externalProductId first, then by normalized URL prefix
    let listing = null;
    if (isDbConnected()) {
      if (parsed.externalProductId) {
        listing = await StoreListing.findOne({
          store: parsed.store,
          externalProductId: parsed.externalProductId,
        });
      }
      if (!listing) {
        const baseWithoutQuery = parsed.normalizedUrl.split('?')[0];
        listing = await StoreListing.findOne({
          productUrl: { $regex: `^${escapeRegex(baseWithoutQuery)}/?(\\?.*)?$`, $options: 'i' },
        });
      }
    }

    let product = null;
    let created = false;
    let liveDetails = null;
    let liveLookupStatus = 'skipped';
    let providerMessage = null;

    const provider = getProvider(parsed.store);
    if (parsedPrice === null && provider) {
      if (provider.isConfigured()) {
        const lookupQuery = productName?.trim() || parsed.inferredName;
        const detailsRes = await provider.getProductDetails(parsed.normalizedUrl, { query: lookupQuery });
        liveLookupStatus = detailsRes.status;
        providerMessage = detailsRes.message || null;
        if (detailsRes.status === PROVIDER_STATUS.SUCCESS && detailsRes.data) {
          liveDetails = detailsRes.data;
        }
      } else {
        liveLookupStatus = PROVIDER_STATUS.NOT_CONFIGURED;
      }
    }

    // Standard public OpenGraph / JSON-LD link preview fallback (for title, image, brand, and offer price)
    if (!liveDetails || !liveDetails.imageUrl || liveDetails.price == null) {
      const preview = await fetchPublicLinkPreview(parsed.normalizedUrl);
      if (preview) {
        liveDetails = {
          title: liveDetails?.title || preview.title,
          brand: liveDetails?.brand || preview.brand,
          imageUrl: liveDetails?.imageUrl || preview.imageUrl,
          price: liveDetails?.price ?? (parsedPrice === null ? preview.price : null),
          currency: liveDetails?.currency || preview.currency || 'INR',
          inStock: liveDetails?.inStock ?? preview.inStock,
          productUrl: liveDetails?.productUrl || parsed.normalizedUrl,
        };
        if (liveDetails.price != null) {
          liveLookupStatus = 'link_preview';
          providerMessage = null;
        }
      }
    }

    if (!providerMessage && liveLookupStatus === PROVIDER_STATUS.NOT_CONFIGURED && liveDetails?.price == null) {
      providerMessage = `${provider.displayName} live price API is not configured in .env. Enter the observed price manually or add API keys.`;
    }

    // Stateless / ephemeral mode when MongoDB is not connected (e.g. Vercel without MONGODB_URI)
    if (!isDbConnected()) {
      const finalName = productName && productName.trim().length >= 2
        ? productName.trim()
        : (liveDetails?.title || parsed.inferredName);
      const effectivePrice = parsedPrice !== null ? parsedPrice : (liveDetails?.price ?? null);
      const parsedTarget = targetPrice !== undefined && targetPrice !== null && targetPrice !== ''
        ? Number(targetPrice)
        : null;

      const prod = ephemUpsertProduct({
        id: targetProductId || undefined,
        name: finalName,
        brand: liveDetails?.brand,
        imageUrl: liveDetails?.imageUrl,
      });

      const lst = ephemUpsertListing({
        productId: prod._id,
        store: parsed.store,
        storeDomain: parsed.storeDomain,
        productUrl: liveDetails?.productUrl || parsed.normalizedUrl,
        externalProductId: parsed.externalProductId,
        currentPrice: effectivePrice,
        currency: liveDetails?.currency || 'INR',
        availability: liveDetails?.inStock === false ? 'out_of_stock' : liveDetails?.inStock === true ? 'in_stock' : 'unknown',
        dataSource: liveLookupStatus === PROVIDER_STATUS.SUCCESS ? 'api' : 'manual_import',
        dataStatus: effectivePrice !== null ? 'fresh' : 'unverified',
      });

      if (effectivePrice !== null) {
        ephemRecordObservation({
          storeListingId: lst._id,
          productId: prod._id,
          price: effectivePrice,
          currency: liveDetails?.currency || 'INR',
          source: liveLookupStatus === PROVIDER_STATUS.SUCCESS ? 'api' : 'manual_import',
        });
      }

      const trackedProduct = autoTrack && req.user
        ? ephemTrackProduct({
            userId: req.user._id,
            productId: prod._id,
            storeListingId: lst._id,
            targetPrice: Number.isFinite(parsedTarget) ? parsedTarget : null,
          })
        : null;

      const observations = ephemGetHistory(lst._id);
      const analytics = calculatePriceAnalytics(observations);

      return res.status(201).json({
        success: true,
        message: liveDetails?.price != null
          ? `Live price fetched: ₹${liveDetails.price.toLocaleString('en-IN')}.`
          : 'Product loaded. Add MONGODB_URI in environment variables for permanent history.',
        data: {
          found: false,
          created: true,
          ephemeral: true,
          liveLookupStatus,
          providerMessage,
          product: prod,
          listing: lst,
          trackedProduct,
          historyCount: observations.length,
          analytics,
        },
      });
    }

    if (listing) {
      product = await Product.findById(listing.productId);
      if (product && liveDetails) {
        let productUpdated = false;
        if (liveDetails.title && (!product.name || product.name === parsed.inferredName)) {
          product.name = liveDetails.title;
          productUpdated = true;
        }
        if (liveDetails.brand && !product.brand) {
          product.brand = liveDetails.brand;
          productUpdated = true;
        }
        if (liveDetails.imageUrl && !product.imageUrl) {
          product.imageUrl = liveDetails.imageUrl;
          productUpdated = true;
        }
        if (productUpdated) await product.save();
      }
      if (liveDetails?.inStock !== undefined) {
        const nextAvail = liveDetails.inStock ? 'in_stock' : 'out_of_stock';
        if (listing.availability !== nextAvail) {
          listing.availability = nextAvail;
          await listing.save();
        }
      }
    }

    const effectivePrice = parsedPrice !== null ? parsedPrice : (liveDetails?.price ?? null);
    const effectiveSource = parsedPrice !== null
      ? 'manual_import'
      : liveLookupStatus === PROVIDER_STATUS.SUCCESS
        ? 'api'
        : liveDetails?.price != null
          ? 'manual_import'
          : 'manual_import';
    const effectiveVerification = parsedPrice !== null
      ? 'unverified'
      : liveLookupStatus === PROVIDER_STATUS.SUCCESS && liveDetails?.price != null
        ? 'verified'
        : 'unverified';

    if (!listing || !product) {
      created = true;
      const finalName = productName && productName.trim().length >= 2
        ? productName.trim()
        : (liveDetails?.title || parsed.inferredName);

      if (targetProductId) {
        product = await Product.findById(targetProductId);
      }

      if (!product) {
        product = await Product.create({
          name: finalName,
          brand: liveDetails?.brand || undefined,
          imageUrl: liveDetails?.imageUrl || undefined,
          category: 'other',
          isDemoData: false,
        });
      } else {
        let updated = false;
        if (!product.imageUrl && liveDetails?.imageUrl) { product.imageUrl = liveDetails.imageUrl; updated = true; }
        if (!product.brand && liveDetails?.brand) { product.brand = liveDetails.brand; updated = true; }
        if (updated) await product.save();
      }

      listing = await StoreListing.findOneAndUpdate(
        { productId: product._id, store: parsed.store },
        {
          $setOnInsert: {
            productId: product._id,
            store: parsed.store,
            isDemoData: false,
          },
          $set: {
            storeDomain: parsed.storeDomain,
            productUrl: liveDetails?.productUrl || parsed.normalizedUrl,
            externalProductId: parsed.externalProductId,
            currentPrice: effectivePrice,
            currency: liveDetails?.currency || 'INR',
            availability: liveDetails?.inStock === false ? 'out_of_stock' : liveDetails?.inStock === true ? 'in_stock' : 'unknown',
            dataSource: effectiveSource,
            dataStatus: effectivePrice !== null ? 'fresh' : 'unverified',
          },
        },
        { upsert: true, new: true }
      );
    }

    if (effectivePrice !== null) {
      const saveResult = await recordPriceObservation({
        storeListingId: listing._id,
        productId: product._id,
        price: effectivePrice,
        currency: liveDetails?.currency || 'INR',
        source: effectiveSource,
        observedAt: new Date(),
        verificationStatus: effectiveVerification,
        isDemoData: false,
      });

      if (saveResult.success && saveResult.isNew) {
        await evaluateAlerts({
          storeListingId: listing._id,
          productId: product._id,
          currentPrice: effectivePrice,
          observation: saveResult.observation,
        });
      }
      listing = await StoreListing.findById(listing._id);
    }

    let trackedProduct = null;
    if (autoTrack && req.user) {
      trackedProduct = await ensureTrackedAndAlert({
        userId: req.user._id,
        productId: product._id,
        storeListingId: listing._id,
        targetPrice,
      });
    }

    const observations = await PriceHistory.find({ storeListingId: listing._id })
      .sort({ observedAt: 1 })
      .lean();
    const analytics = calculatePriceAnalytics(observations);

    res.status(created ? 201 : 200).json({
      success: true,
      message: liveDetails?.price != null
        ? `Live price fetched: ₹${liveDetails.price.toLocaleString('en-IN')}.`
        : created
          ? 'Product added and tracking started. No prior price history exists before today.'
          : `Found ${observations.length} recorded price observation${observations.length === 1 ? '' : 's'}.`,
      data: {
        found: !created,
        created,
        liveLookupStatus,
        providerMessage,
        product,
        listing,
        trackedProduct,
        historyCount: observations.length,
        analytics,
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/products/:id/observations
export async function addManualObservation(req, res, next) {
  try {
    const { storeListingId, price, observedAt } = req.body;
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return res.status(400).json({ success: false, message: 'Price must be a valid non-negative number.' });
    }

    const obsDate = observedAt ? new Date(observedAt) : new Date();
    if (Number.isNaN(obsDate.getTime()) || obsDate.getTime() > Date.now() + 60_000) {
      return res.status(400).json({ success: false, message: 'Observation date must be a valid date not in the future.' });
    }

    if (!isDbConnected()) {
      const ephem = ephemGetProduct(req.params.id);
      const obs = ephemRecordObservation({
        storeListingId,
        productId: ephem?._id || req.params.id,
        price: numericPrice,
        observedAt: obsDate,
      });
      return res.status(201).json({
        success: true,
        message: 'Price observation recorded.',
        data: { observation: obs, isNew: true },
      });
    }

    const listing = await StoreListing.findOne({ _id: storeListingId, productId: req.params.id });
    if (!listing) {
      return res.status(404).json({ success: false, message: 'Store listing not found for this product.' });
    }

    const saveResult = await recordPriceObservation({
      storeListingId: listing._id,
      productId: listing.productId,
      price: numericPrice,
      source: 'manual_import',
      observedAt: obsDate,
      verificationStatus: 'unverified',
      isDemoData: false,
    });

    if (!saveResult.success) {
      return res.status(400).json({ success: false, message: saveResult.message });
    }

    if (saveResult.isNew) {
      await evaluateAlerts({
        storeListingId: listing._id,
        productId: listing.productId,
        currentPrice: numericPrice,
        observation: saveResult.observation,
      });
    }

    res.status(201).json({
      success: true,
      message: saveResult.isNew ? 'Price observation recorded.' : saveResult.message,
      data: { observation: saveResult.observation, isNew: saveResult.isNew },
    });
  } catch (err) {
    next(err);
  }
}
