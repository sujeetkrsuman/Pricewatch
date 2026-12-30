import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookmarkCheck, ArrowRight, Trash2, Bell, Package, ExternalLink } from 'lucide-react';
import { trackedAPI, alertsAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatPrice, getStoreLabel, getStoreBadgeClass, timeAgo } from '../utils/formatters';

export default function TrackedPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState(null);

  useEffect(() => {
    trackedAPI.getAll()
      .then((res) => {
        const d = res.data.data;
        setItems(Array.isArray(d) ? d : (d?.trackedProducts || []));
      })
      .catch((err) => addToast(err.message || 'Failed to load tracked products', 'error'))
      .finally(() => setLoading(false));
  }, []);

  const handleRemove = async (id) => {
    if (!window.confirm('Stop tracking this product?')) return;
    setRemoving(id);
    try {
      await trackedAPI.remove(id);
      setItems((prev) => prev.filter((t) => t._id !== id));
      addToast('Removed from watchlist.', 'info');
    } catch (err) {
      addToast(err.message || 'Failed to remove', 'error');
    } finally {
      setRemoving(null);
    }
  };

  const handleSetAlert = async (tp) => {
    const p = tp.product || (typeof tp.productId === 'object' ? tp.productId : null);
    const raw = window.prompt(`Set target price for ${p?.name || 'this product'} (₹):`);
    if (!raw) return;
    const targetPrice = parseFloat(raw);
    if (isNaN(targetPrice) || targetPrice <= 0) { addToast('Invalid price', 'error'); return; }
    try {
      await alertsAPI.create({
        trackedProductId: tp._id,
        targetPrice,
      });
      setItems((prev) => prev.map((item) => item._id === tp._id ? { ...item, targetPrice } : item));
      addToast('Price alert created!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to create alert', 'error');
    }
  };

  return (
    <div className="page-container page-section">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="section-title mb-1">My Tracked Products</h1>
          <p className="section-subtitle">Products you&apos;re watching for price changes.</p>
        </div>
        <Link to="/search" className="btn-primary btn-sm">
          <Package className="w-4 h-4" /> Add product
        </Link>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => <div key={i} className="card p-4 skeleton h-40" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="card empty-state py-24">
          <BookmarkCheck className="empty-state-icon" />
          <p className="empty-state-title">No tracked products yet</p>
          <p className="empty-state-text">
            Search for products and click the bookmark icon to start tracking.
          </p>
          <Link to="/search" className="btn-primary btn-sm mt-4">
            <Package className="w-4 h-4" /> Search Products
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((tp) => {
            const p   = tp.product || (typeof tp.productId === 'object' ? tp.productId : null);
            const sl  = tp.storeListing || (typeof tp.storeListingId === 'object' ? tp.storeListingId : null);
            const pid = p?._id || tp.productId;
            return (
              <div key={tp._id} className="card group hover:shadow-card-hover hover:-translate-y-0.5 transition-all">
                <div className="p-4">
                  {/* Image + name */}
                  <div className="flex gap-3 mb-3">
                    <div className="w-14 h-14 flex-shrink-0 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-center text-2xl">
                      {p?.imageUrl ? (
                        <img src={p.imageUrl} alt={p.name} referrerPolicy="no-referrer" className="w-full h-full object-contain p-1" />
                      ) : '📦'}
                    </div>
                    <div className="min-w-0">
                      <h3
                        className="font-semibold text-slate-800 text-sm leading-tight line-clamp-2 hover:text-primary-600 cursor-pointer transition-colors"
                        onClick={() => pid && navigate(`/products/${pid}`)}
                      >
                        {p?.name || 'Unknown product'}
                      </h3>
                      {p?.brand && <p className="text-xs text-slate-500 mt-0.5">{p.brand}</p>}
                      {sl && (
                        <span className={`${getStoreBadgeClass(sl.store)} mt-1 inline-flex`}>
                          {getStoreLabel(sl.store)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Prices */}
                  <div className="flex items-end justify-between mb-3 pt-2 border-t border-slate-50">
                    <div>
                      <p className="text-2xl font-display font-bold text-slate-900">
                        {formatPrice(sl?.currentPrice)}
                      </p>
                      {tp.targetPrice && (
                        <p className="text-xs text-violet-600 mt-0.5">
                          Target: {formatPrice(tp.targetPrice)}
                          {sl?.currentPrice <= tp.targetPrice && (
                            <span className="ml-1 text-emerald-600 font-semibold">🎉 Hit!</span>
                          )}
                        </p>
                      )}
                    </div>
                    {sl?.dataStatus === 'stale' && <span className="stale-badge">Stale</span>}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleSetAlert(tp)}
                      className="btn-ghost btn-sm flex-1 text-xs"
                      title="Set alert"
                    >
                      <Bell className="w-3.5 h-3.5" /> Alert
                    </button>
                    {sl?.productUrl && (
                      <a
                        href={sl.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost btn-sm px-2"
                        title="Open in store"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      onClick={() => handleRemove(tp._id)}
                      disabled={removing === tp._id}
                      className="btn-ghost btn-sm px-2 text-red-500 hover:bg-red-50"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => pid && navigate(`/products/${pid}`)}
                      className="btn-ghost btn-sm px-2"
                      title="View details"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
