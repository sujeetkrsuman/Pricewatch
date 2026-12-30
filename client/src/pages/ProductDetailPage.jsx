import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  ArrowLeft, ExternalLink, BookmarkPlus, BookmarkCheck,
  Bell, GitCompare, RefreshCw, Package, AlertCircle, PlusCircle, Info
} from 'lucide-react';
import { productsAPI, trackedAPI, alertsAPI, priceCheckAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatPrice, getStoreLabel, getStoreBadgeClass, timeAgo } from '../utils/formatters';
import PriceHistoryChart from '../components/PriceHistoryChart';

function AlertModal({ listing, onClose, onSave }) {
  const [targetPrice, setTargetPrice] = useState('');
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  const handleSave = async () => {
    const tp = parseFloat(targetPrice);
    if (isNaN(tp) || tp <= 0) { addToast('Enter a valid target price', 'error'); return; }
    setLoading(true);
    try {
      await onSave(listing._id, tp);
      addToast('Price alert created!', 'success');
      onClose();
    } catch (err) {
      addToast(err.message || 'Failed to create alert', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="card p-6 w-full max-w-sm animate-slide-up">
        <h3 className="font-display font-bold text-slate-900 mb-1">Set Price Alert</h3>
        <p className="text-sm text-slate-500 mb-4">
          Get notified when the price on {getStoreLabel(listing.store)} drops to your target.
        </p>
        <label className="form-label" htmlFor="alert-price">Target price (₹)</label>
        <input
          id="alert-price"
          type="number"
          min="1"
          step="1"
          value={targetPrice}
          onChange={(e) => setTargetPrice(e.target.value)}
          placeholder={`Current: ${formatPrice(listing.currentPrice)}`}
          className="form-input mb-4"
          autoFocus
        />
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button onClick={handleSave} disabled={loading} className="btn-primary">
            {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Bell className="w-4 h-4" />}
            Set alert
          </button>
        </div>
      </div>
    </div>
  );
}

function ObservationModal({ listing, onClose, onSave }) {
  const [price, setPrice] = useState(listing.currentPrice ?? '');
  const [observedAt, setObservedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  const handleSave = async () => {
    const p = parseFloat(price);
    if (isNaN(p) || p < 0) { addToast('Enter a valid non-negative price', 'error'); return; }
    setLoading(true);
    try {
      const isoDate = observedAt ? new Date(`${observedAt}T12:00:00`).toISOString() : undefined;
      await onSave(listing._id, p, isoDate);
      addToast('Price observation recorded!', 'success');
      onClose();
    } catch (err) {
      addToast(err.message || 'Failed to record price', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="card p-6 w-full max-w-sm animate-slide-up">
        <h3 className="font-display font-bold text-slate-900 mb-1">Log Observed Price</h3>
        <p className="text-sm text-slate-500 mb-4">
          Record an actual observed price for {getStoreLabel(listing.store, listing.storeDomain)} to build its price history chart.
        </p>
        <div className="space-y-3 mb-4">
          <div>
            <label className="form-label" htmlFor="obs-price">Observed price (₹)</label>
            <input
              id="obs-price"
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="e.g. 24990"
              className="form-input"
              autoFocus
            />
          </div>
          <div>
            <label className="form-label" htmlFor="obs-date">Date observed</label>
            <input
              id="obs-date"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={observedAt}
              onChange={(e) => setObservedAt(e.target.value)}
              className="form-input"
            />
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button onClick={handleSave} disabled={loading} className="btn-primary">
            {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <PlusCircle className="w-4 h-4" />}
            Save price
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();
  const urlLookupResult = location.state?.urlLookupResult;

  const [product, setProduct]     = useState(null);
  const [listings, setListings]   = useState([]);
  const [history, setHistory]     = useState([]);
  const [range, setRange]         = useState('30d');
  const [tracked, setTracked]     = useState(null); // TrackedProduct doc or null
  const [loading, setLoading]     = useState(true);
  const [histLoading, setHistLoading] = useState(false);
  const [histError, setHistError] = useState(null);
  const [alertModal, setAlertModal] = useState(null); // listing for which alert is being created
  const [obsModal, setObsModal]     = useState(null); // listing for manual price observation
  const [checking, setChecking]   = useState(null);

  const getCachedFallback = () => {
    if (urlLookupResult?.product?._id === id) return urlLookupResult;
    try {
      const raw = sessionStorage.getItem(`pw_product_cache_${id}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const loadProduct = async () => {
    try {
      const [pRes, tRes] = await Promise.allSettled([
        productsAPI.getById(id),
        trackedAPI.getAll(),
      ]);
      if (pRes.status === 'fulfilled') {
        const data = pRes.value.data.data;
        const p = data.product || data;
        setProduct(p);
        setListings(p.listings || data.storeListings || []);
      } else {
        const cached = getCachedFallback();
        if (cached?.product) {
          setProduct(cached.product);
          setListings(cached.listing ? [cached.listing] : []);
          if (cached.trackedProduct) setTracked(cached.trackedProduct);
        }
      }
      if (tRes.status === 'fulfilled') {
        const d = tRes.value.data.data;
        const list = Array.isArray(d) ? d : (d?.trackedProducts || []);
        const tp = list.find((t) => (t.productId?._id || t.productId || t.product?._id) === id);
        if (tp) setTracked(tp);
      }
    } catch (err) {
      addToast(err.message || 'Failed to load product', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async (r) => {
    setHistLoading(true);
    setHistError(null);
    try {
      const res = await productsAPI.getHistory(id, { range: r });
      const d = res.data.data;
      if (Array.isArray(d)) {
        setHistory(d);
      } else if (Array.isArray(d?.listingHistories)) {
        const firstWithObs = d.listingHistories.find((lh) => lh.observations?.length > 0) || d.listingHistories[0];
        setHistory(firstWithObs?.observations || []);
      } else {
        setHistory([]);
      }
    } catch (err) {
      const cached = getCachedFallback();
      if (cached?.listing?.currentPrice != null) {
        setHistory([{
          _id: 'cached_obs',
          price: cached.listing.currentPrice,
          observedAt: cached.listing.lastSuccessfulCheckAt || cached.listing.updatedAt || new Date().toISOString(),
        }]);
        setHistError(null);
      } else {
        setHistError(err.message || 'Failed to load history');
      }
    } finally {
      setHistLoading(false);
    }
  };

  useEffect(() => { loadProduct(); }, [id]);
  useEffect(() => { loadHistory(range); }, [id, range]);

  const handleTrack = async (listing) => {
    if (tracked) {
      try {
        await trackedAPI.remove(tracked._id);
        setTracked(null);
        addToast('Removed from watchlist.', 'info');
      } catch (err) { addToast(err.message || 'Error', 'error'); }
    } else {
      try {
        const res = await trackedAPI.add({ productId: id, storeListingId: listing._id });
        const d = res.data.data;
        setTracked(d?.trackedProduct || d);
        addToast('Added to your watchlist!', 'success');
      } catch (err) { addToast(err.message || 'Error', 'error'); }
    }
  };

  const handleCreateAlert = async (listingId, targetPrice) => {
    if (tracked?._id) {
      await alertsAPI.create({ trackedProductId: tracked._id, targetPrice });
      setTracked((prev) => ({ ...prev, targetPrice }));
    } else {
      const res = await trackedAPI.add({ productId: id, storeListingId: listingId, targetPrice });
      const d = res.data.data;
      setTracked(d?.trackedProduct || d);
    }
  };

  const handleAddObservation = async (listingId, price, observedAt) => {
    await productsAPI.addObservation(id, { storeListingId: listingId, price, observedAt });
    await Promise.all([loadProduct(), loadHistory(range)]);
  };

  const handlePriceCheck = async (listingId) => {
    setChecking(listingId);
    try {
      const res = await priceCheckAPI.trigger(listingId);
      if (res.data?.success) {
        addToast(res.data.message || 'Live price updated!', 'success');
        await Promise.all([loadProduct(), loadHistory(range)]);
      } else {
        addToast(res.data?.message || 'Store API provider is not configured in .env.', 'error');
      }
    } catch (err) { addToast(err.message || 'Price check failed', 'error'); }
    finally { setChecking(null); }
  };

  if (loading) {
    return (
      <div className="page-container page-section">
        <div className="skeleton h-8 w-32 mb-6 rounded-lg" />
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="card p-6"><div className="skeleton h-8 w-2/3 mb-3" /><div className="skeleton h-4 w-1/3" /></div>
            <div className="card p-5 skeleton h-64" />
          </div>
          <div className="space-y-4">
            {[...Array(2)].map((_, i) => <div key={i} className="card p-4 skeleton h-32" />)}
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="page-container page-section">
        <div className="card empty-state py-20">
          <AlertCircle className="empty-state-icon text-red-300" />
          <p className="empty-state-title">Product not found</p>
          <button onClick={() => navigate(-1)} className="btn-secondary mt-4"><ArrowLeft className="w-4 h-4" />Go back</button>
        </div>
      </div>
    );
  }

  const primaryListing = listings[0];
  const targetPrice = tracked?.targetPrice;

  return (
    <div className="page-container page-section">
      {alertModal && (
        <AlertModal
          listing={alertModal}
          onClose={() => setAlertModal(null)}
          onSave={handleCreateAlert}
        />
      )}
      {obsModal && (
        <ObservationModal
          listing={obsModal}
          onClose={() => setObsModal(null)}
          onSave={handleAddObservation}
        />
      )}

      {/* Back */}
      <button onClick={() => navigate(-1)} className="btn-ghost btn-sm mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {(history.length === 0 || listings.some((l) => l.currentPrice == null)) && (
        <div className="card p-4 mb-5 bg-amber-50 border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900">
              <p className="font-semibold">
                {urlLookupResult?.liveLookupStatus === 'provider_not_configured' || listings.some((l) => l.currentPrice == null)
                  ? 'Live store price could not be auto-fetched yet'
                  : 'Tracking started — no prior price history yet'}
              </p>
              <p className="text-amber-800 mt-0.5">
                {urlLookupResult?.providerMessage ||
                  'Add API credentials (AMAZON_*, FLIPKART_*, or SERPAPI_KEY) in .env for automatic live price fetching, or log the current price manually to start your chart.'}
              </p>
            </div>
          </div>
          {primaryListing && (
            <button
              onClick={() => setObsModal(primaryListing)}
              className="btn-primary btn-sm whitespace-nowrap self-start sm:self-center"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Log Current Price
            </button>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: details + chart */}
        <div className="lg:col-span-2 space-y-5">
          {/* Product header */}
          <div className="card p-6">
            <div className="flex gap-4">
              {primaryListing?.productUrl ? (
                <a
                  href={primaryListing.productUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open on ${getStoreLabel(primaryListing.store, primaryListing.storeDomain)}`}
                  className="w-24 h-24 flex-shrink-0 bg-white rounded-xl border border-slate-100 flex items-center justify-center text-4xl hover:border-primary-300 transition-colors overflow-hidden"
                >
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} referrerPolicy="no-referrer" className="w-full h-full object-contain p-2" />
                  ) : '📦'}
                </a>
              ) : (
                <div className="w-24 h-24 flex-shrink-0 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-center text-4xl">
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} referrerPolicy="no-referrer" className="w-full h-full object-contain p-2" />
                  ) : '📦'}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {product.isDemoData && <span className="demo-badge mb-2 inline-block">Sample Data</span>}
                    {primaryListing?.productUrl ? (
                      <a
                        href={primaryListing.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xl font-display font-bold text-slate-900 hover:text-primary-600 leading-tight inline-flex items-start gap-1.5 transition-colors"
                      >
                        <span>{product.name}</span>
                        <ExternalLink className="w-4 h-4 mt-1 flex-shrink-0 text-primary-500" />
                      </a>
                    ) : (
                      <h1 className="text-xl font-display font-bold text-slate-900 leading-tight">{product.name}</h1>
                    )}
                    {product.brand && <p className="text-slate-500 text-sm mt-0.5">{product.brand}</p>}
                    {product.category && (
                      <span className="badge-gray capitalize mt-2 inline-block">{product.category}</span>
                    )}
                  </div>

                  <div className="flex gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => primaryListing && handleTrack(primaryListing)}
                      title={tracked ? 'Remove from watchlist' : 'Track this product'}
                      className={`btn btn-sm ${tracked ? 'btn-secondary text-primary-600' : 'btn-secondary'}`}
                    >
                      {tracked ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
                      {tracked ? 'Tracked' : 'Track'}
                    </button>
                    {listings.length > 0 && (
                      <Link to={`/products/${id}/compare`} className="btn-secondary btn-sm">
                        <GitCompare className="w-4 h-4" /> Compare
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Price history */}
          <PriceHistoryChart
            observations={history}
            range={range}
            onRangeChange={setRange}
            targetPrice={targetPrice}
            loading={histLoading}
            error={histError}
          />
        </div>

        {/* Right: store listings */}
        <div className="space-y-4">
          <h2 className="font-semibold text-slate-800">Store Listings</h2>
          {listings.length === 0 ? (
            <div className="card p-6 empty-state">
              <Package className="empty-state-icon" />
              <p className="empty-state-title text-sm">No listings found</p>
            </div>
          ) : (
            listings.map((listing) => (
              <div key={listing._id} className="card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className={getStoreBadgeClass(listing.store)}>
                    {getStoreLabel(listing.store, listing.storeDomain)}
                  </span>
                  {listing.dataStatus === 'stale' && <span className="stale-badge">Stale</span>}
                  {listing.isDemoData && <span className="demo-badge">Sample</span>}
                </div>

                <div>
                  <p className="text-3xl font-display font-bold text-slate-900">
                    {formatPrice(listing.currentPrice)}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Last updated {timeAgo(listing.lastCheckedAt || listing.updatedAt)}
                  </p>
                </div>

                {listing.availability === 'out_of_stock' && (
                  <p className="text-xs text-red-500 font-medium">Out of stock</p>
                )}

                <div className="flex flex-col gap-2">
                  {listing.productUrl && (
                    <a
                      href={listing.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary btn-sm w-full justify-center"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Buy / Open on {getStoreLabel(listing.store, listing.storeDomain)}
                    </a>
                  )}
                  <button
                    onClick={() => setObsModal(listing)}
                    className="btn-secondary btn-sm w-full justify-center"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Log observed price
                  </button>
                  <button
                    onClick={() => setAlertModal(listing)}
                    className="btn-ghost btn-sm w-full justify-center"
                  >
                    <Bell className="w-3.5 h-3.5" /> Set price alert
                  </button>
                  <button
                    onClick={() => handlePriceCheck(listing._id)}
                    disabled={checking === listing._id}
                    className="btn-ghost btn-sm w-full justify-center text-slate-400"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checking === listing._id ? 'animate-spin' : ''}`} />
                    {checking === listing._id ? 'Checking…' : 'Check price now'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
