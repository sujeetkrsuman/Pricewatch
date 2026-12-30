import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ExternalLink, BookmarkPlus, BookmarkCheck, LineChart,
  GitCompare, Plus, Check, TrendingDown
} from 'lucide-react';
import { productsAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatPrice, getStoreLabel, getStoreBadgeClass, timeAgo } from '../utils/formatters';

const MAJOR_STORES = [
  { store: 'amazon_in', label: 'Amazon India', buildSearchUrl: (q) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}` },
  { store: 'flipkart', label: 'Flipkart', buildSearchUrl: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}` },
  { store: 'croma', label: 'Croma', buildSearchUrl: (q) => `https://www.croma.com/searchB?q=${encodeURIComponent(q)}` },
  { store: 'reliancedigital', label: 'Reliance Digital', buildSearchUrl: (q) => `https://www.reliancedigital.in/search?q=${encodeURIComponent(q)}` },
];

export default function MultiStoreCompareCard({ group, isTracked, onTrack, onListingAdded }) {
  const { addToast } = useToast();
  const { product, listings = [], lowestPrice, bestStore } = group;
  const [addingStore, setAddingStore] = useState(null);
  const [storeUrlInput, setStoreUrlInput] = useState('');
  const [storePriceInput, setStorePriceInput] = useState('');
  const [saving, setSaving] = useState(false);

  if (!product) return null;

  const existingStores = new Set(listings.map((l) => l.store));
  const missingStores = MAJOR_STORES.filter((s) => !existingStores.has(s.store));
  const primaryListing = listings[0];
  const pricedListings = listings.filter((l) => l.currentPrice != null);
  const highestPrice = pricedListings.length > 1
    ? Math.max(...pricedListings.map((l) => l.currentPrice))
    : null;
  const savings = highestPrice != null && lowestPrice != null && highestPrice > lowestPrice
    ? highestPrice - lowestPrice
    : null;

  const handleAttachStore = async (e) => {
    e.preventDefault();
    if (!storeUrlInput.trim()) return;
    setSaving(true);
    try {
      const payload = {
        url: storeUrlInput.trim(),
        productId: product._id,
        autoTrack: true,
      };
      if (storePriceInput !== '') payload.currentPrice = Number(storePriceInput);
      const res = await productsAPI.lookupUrl(payload);
      addToast(res.data.message || 'Store listing added!', 'success');
      setAddingStore(null);
      setStoreUrlInput('');
      setStorePriceInput('');
      if (onListingAdded) onListingAdded(res.data.data);
    } catch (err) {
      addToast(err.message || 'Failed to add store listing', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row gap-4 justify-between">
        <div className="flex gap-4 min-w-0">
          <a
            href={primaryListing?.productUrl || undefined}
            target={primaryListing?.productUrl ? '_blank' : undefined}
            rel={primaryListing?.productUrl ? 'noopener noreferrer' : undefined}
            className="w-20 h-20 flex-shrink-0 bg-white rounded-xl border border-slate-100 flex items-center justify-center overflow-hidden"
          >
            {product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain p-1.5"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            ) : (
              <span className="text-3xl">📦</span>
            )}
          </a>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {lowestPrice != null && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <TrendingDown className="w-3 h-3" />
                  Best: {formatPrice(lowestPrice)} on {getStoreLabel(bestStore)}
                </span>
              )}
              {savings != null && (
                <span className="text-xs font-medium text-emerald-600">
                  Save {formatPrice(savings)}
                </span>
              )}
            </div>

            {primaryListing?.productUrl ? (
              <a
                href={primaryListing.productUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-display font-bold text-slate-900 text-base hover:text-primary-600 inline-flex items-center gap-1.5 transition-colors"
              >
                <span className="line-clamp-2">{product.name}</span>
                <ExternalLink className="w-3.5 h-3.5 flex-shrink-0 text-primary-500" />
              </a>
            ) : (
              <h3 className="font-display font-bold text-slate-900 text-base line-clamp-2">
                {product.name}
              </h3>
            )}

            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
              {product.brand && <span>{product.brand}</span>}
              <span>• {listings.length} store{listings.length !== 1 ? 's' : ''} tracked</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-start gap-2 flex-shrink-0">
          {onTrack && primaryListing && (
            <button
              onClick={() => onTrack(primaryListing, product)}
              className={`btn btn-sm ${isTracked ? 'btn-secondary text-primary-600' : 'btn-secondary'}`}
            >
              {isTracked ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
              {isTracked ? 'Tracked' : 'Track'}
            </button>
          )}
          <Link to={`/products/${product._id}`} className="btn-secondary btn-sm">
            <LineChart className="w-4 h-4" /> History
          </Link>
          {listings.length > 1 && (
            <Link to={`/products/${product._id}/compare`} className="btn-secondary btn-sm">
              <GitCompare className="w-4 h-4" /> Compare
            </Link>
          )}
        </div>
      </div>

      {/* Store Price Rows */}
      <div className="divide-y divide-slate-100">
        {listings.map((l, idx) => {
          const storeLabel = getStoreLabel(l.store, l.storeDomain);
          const isBest = idx === 0 && l.currentPrice != null && pricedListings.length > 1;
          return (
            <div
              key={l._id}
              className={`px-5 py-3 flex flex-wrap items-center justify-between gap-3 ${
                isBest ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={getStoreBadgeClass(l.store)}>{storeLabel}</span>
                {isBest && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <Check className="w-3.5 h-3.5" /> Lowest
                  </span>
                )}
                {l.availability === 'out_of_stock' && (
                  <span className="text-xs text-red-500 font-medium">Out of stock</span>
                )}
                <span className="text-xs text-slate-400">
                  {l.lastCheckedAt || l.updatedAt ? `Updated ${timeAgo(l.lastCheckedAt || l.updatedAt)}` : ''}
                </span>
              </div>

              <div className="flex items-center gap-4 ml-auto">
                <span className="text-lg font-display font-bold text-slate-900">
                  {l.currentPrice != null ? formatPrice(l.currentPrice) : 'Price unavailable'}
                </span>
                {l.productUrl && (
                  <a
                    href={l.productUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary btn-sm"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open {storeLabel}
                  </a>
                )}
              </div>
            </div>
          );
        })}

        {/* Missing stores — quick check & attach */}
        {missingStores.length > 0 && (
          <div className="px-5 py-3 bg-slate-50/60">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Check other sites:</span>
              {missingStores.map((ms) => (
                <div key={ms.store} className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <a
                    href={ms.buildSearchUrl(product.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 text-slate-700 hover:text-primary-600 hover:bg-primary-50/50 inline-flex items-center gap-1 transition-colors"
                  >
                    {ms.label} <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => { setAddingStore(addingStore === ms.store ? null : ms.store); setStoreUrlInput(''); setStorePriceInput(''); }}
                    title={`Attach ${ms.label} link & price to compare`}
                    className="px-2 py-1 border-l border-slate-200 text-primary-600 hover:bg-primary-50 inline-flex items-center gap-0.5 font-medium"
                  >
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>
              ))}
            </div>

            {addingStore && (
              <form onSubmit={handleAttachStore} className="mt-3 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  value={storeUrlInput}
                  onChange={(e) => setStoreUrlInput(e.target.value)}
                  placeholder={`Paste ${getStoreLabel(addingStore)} product URL…`}
                  className="form-input py-1.5 text-xs flex-1"
                  autoFocus
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={storePriceInput}
                  onChange={(e) => setStorePriceInput(e.target.value)}
                  placeholder="Price ₹ (optional)"
                  className="form-input py-1.5 text-xs w-full sm:w-36"
                />
                <button type="submit" disabled={saving} className="btn-primary btn-sm whitespace-nowrap">
                  {saving ? 'Adding…' : 'Save to Compare'}
                </button>
                <button type="button" onClick={() => setAddingStore(null)} className="btn-ghost btn-sm">
                  Cancel
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
