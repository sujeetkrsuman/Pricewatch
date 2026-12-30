import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, TrendingDown, TrendingUp, Minus, AlertCircle } from 'lucide-react';
import { productsAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatPrice, getStoreLabel, getStoreBadgeClass, timeAgo } from '../utils/formatters';

function DiffBadge({ a, b }) {
  if (a == null || b == null) return <span className="text-slate-400">—</span>;
  const diff = a - b;
  const pct  = ((diff / b) * 100).toFixed(1);
  if (diff < 0) return (
    <span className="flex items-center gap-1 text-emerald-600 font-semibold">
      <TrendingDown className="w-4 h-4" /> {formatPrice(Math.abs(diff))} ({Math.abs(pct)}% cheaper)
    </span>
  );
  if (diff > 0) return (
    <span className="flex items-center gap-1 text-red-500 font-semibold">
      <TrendingUp className="w-4 h-4" /> {formatPrice(diff)} more
    </span>
  );
  return <span className="flex items-center gap-1 text-slate-500"><Minus className="w-4 h-4" /> Same price</span>;
}

export default function ComparePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    productsAPI.compare(id)
      .then((res) => setData(res.data.data))
      .catch((err) => addToast(err.message || 'Failed to load comparison', 'error'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="page-container page-section">
        <div className="skeleton h-8 w-32 mb-6" />
        <div className="grid md:grid-cols-2 gap-4">
          {[...Array(2)].map((_, i) => <div key={i} className="card p-6 skeleton h-64" />)}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-container page-section">
        <button onClick={() => navigate(-1)} className="btn-ghost btn-sm mb-4">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="card empty-state py-20">
          <AlertCircle className="empty-state-icon text-red-300" />
          <p className="empty-state-title">Comparison not available</p>
        </div>
      </div>
    );
  }

  const product  = data.product;
  const listings = data.comparison || data.storeListings || [];
  const best     = listings.reduce((b, l) => (l.currentPrice != null && (!b || l.currentPrice < b.currentPrice)) ? l : b, null);

  return (
    <div className="page-container page-section">
      <button onClick={() => navigate(-1)} className="btn-ghost btn-sm mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="mb-6">
        <h1 className="section-title mb-1">Price Comparison</h1>
        <p className="text-slate-600 font-medium">{product?.name}</p>
        {product?.brand && <p className="text-slate-500 text-sm">{product.brand}</p>}
        {product?.isDemoData && <span className="demo-badge mt-2 inline-block">Sample Data</span>}
      </div>

      {listings.length === 0 ? (
        <div className="card empty-state py-20">
          <AlertCircle className="empty-state-icon" />
          <p className="empty-state-title">No store listings to compare</p>
          <p className="empty-state-text">This product doesn't have listings on multiple stores yet.</p>
        </div>
      ) : (
        <>
          {/* Best deal banner */}
          {best && listings.length > 1 && (
            <div className="card p-4 mb-6 bg-emerald-50 border-emerald-200 flex items-center gap-3">
              <TrendingDown className="w-6 h-6 text-emerald-600 flex-shrink-0" />
              <div>
                <p className="font-semibold text-emerald-800">
                  Best deal: {getStoreLabel(best.store)} at {formatPrice(best.currentPrice)}
                </p>
                <p className="text-sm text-emerald-700">
                  You save {formatPrice(
                    Math.max(...listings.map((l) => l.currentPrice)) - best.currentPrice
                  )} vs the highest price
                </p>
              </div>
            </div>
          )}

          {/* Listings grid */}
          <div className="grid md:grid-cols-2 gap-4 mb-8">
            {listings.map((listing) => {
              const isBest = best && listing._id === best._id && listings.length > 1;
              return (
                <div
                  key={listing._id}
                  className={`card p-6 relative ${isBest ? 'ring-2 ring-emerald-400' : ''}`}
                >
                  {isBest && (
                    <span className="absolute -top-3 left-4 bg-emerald-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                      Best price
                    </span>
                  )}

                  <div className="flex items-center justify-between mb-4">
                    <span className={getStoreBadgeClass(listing.store)}>
                      {getStoreLabel(listing.store)}
                    </span>
                    <div className="flex gap-2">
                      {listing.dataStatus === 'stale' && <span className="stale-badge">Stale</span>}
                      {listing.isDemoData && <span className="demo-badge">Sample</span>}
                    </div>
                  </div>

                  <p className="text-4xl font-display font-bold text-slate-900 mb-1">
                    {formatPrice(listing.currentPrice)}
                  </p>
                  <p className="text-xs text-slate-400 mb-4">
                    Last updated {timeAgo(listing.lastCheckedAt || listing.updatedAt)}
                  </p>

                  {listing.inStock === false && (
                    <p className="text-xs text-red-500 font-medium mb-3">Out of stock</p>
                  )}

                  {listing.productUrl && (
                    <a
                      href={listing.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary w-full justify-center"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Buy on {getStoreLabel(listing.store)}
                    </a>
                  )}
                </div>
              );
            })}
          </div>

          {/* Comparison table */}
          {listings.length === 2 && (
            <div className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h2 className="font-semibold text-slate-800">Side-by-side Comparison</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wide">
                      <th className="px-5 py-3 text-left font-medium">Attribute</th>
                      {listings.map((l) => (
                        <th key={l._id} className="px-5 py-3 text-left font-medium">
                          {getStoreLabel(l.store)}
                        </th>
                      ))}
                      <th className="px-5 py-3 text-left font-medium">Difference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    <tr>
                      <td className="px-5 py-3.5 text-slate-600">Current Price</td>
                      {listings.map((l) => (
                        <td key={l._id} className="px-5 py-3.5 font-display font-bold text-slate-900">
                          {formatPrice(l.currentPrice)}
                        </td>
                      ))}
                      <td className="px-5 py-3.5">
                        <DiffBadge a={listings[0].currentPrice} b={listings[1].currentPrice} />
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3.5 text-slate-600">Data status</td>
                      {listings.map((l) => (
                        <td key={l._id} className="px-5 py-3.5 capitalize text-slate-700">
                          {l.dataStatus || 'unknown'}
                        </td>
                      ))}
                      <td className="px-5 py-3.5">—</td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3.5 text-slate-600">Last updated</td>
                      {listings.map((l) => (
                        <td key={l._id} className="px-5 py-3.5 text-slate-700">
                          {timeAgo(l.lastCheckedAt || l.updatedAt)}
                        </td>
                      ))}
                      <td className="px-5 py-3.5">—</td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3.5 text-slate-600">In stock</td>
                      {listings.map((l) => (
                        <td key={l._id} className="px-5 py-3.5">
                          {l.inStock === false
                            ? <span className="text-red-500">No</span>
                            : <span className="text-emerald-600">Yes</span>}
                        </td>
                      ))}
                      <td className="px-5 py-3.5">—</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
