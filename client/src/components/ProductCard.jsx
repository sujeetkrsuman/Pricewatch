import { ExternalLink, BookmarkPlus, BookmarkCheck, LineChart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPrice, getStoreLabel, getStoreBadgeClass } from '../utils/formatters';

export default function ProductCard({ listing, product, isTracked, onTrack }) {
  const p = product || listing?.product;
  if (!p) return null;

  const price = listing?.currentPrice;
  const isDemo = p.isDemoData || listing?.isDemoData;
  const isStale = listing?.dataStatus === 'stale';
  const storeName = listing?.store ? getStoreLabel(listing.store, listing.storeDomain) : 'Store';
  const storeUrl = listing?.productUrl;

  const handleCardClick = () => {
    if (storeUrl) {
      window.open(storeUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      onClick={handleCardClick}
      className={`card-hover group ${storeUrl ? 'cursor-pointer' : ''}`}
      title={storeUrl ? `Open on ${storeName}` : undefined}
    >
      <div className="p-4">
        {/* Image + badges */}
        <div className="flex gap-3">
          <div className="w-24 h-24 flex-shrink-0 bg-white rounded-lg overflow-hidden border border-slate-100 flex items-center justify-center">
            {p.imageUrl ? (
              <img
                src={p.imageUrl}
                alt={p.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain p-1.5 group-hover:scale-105 transition-transform duration-200"
                onError={(e) => { e.target.src = ''; e.target.style.display = 'none'; e.target.parentNode.innerHTML = '<span class="text-slate-300 text-2xl">📦</span>'; }}
              />
            ) : (
              <span className="text-slate-300 text-2xl">📦</span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-800 text-sm leading-tight line-clamp-2 group-hover:text-primary-700 transition-colors">
                  {p.name}
                </h3>
                {p.brand && (
                  <p className="text-xs text-slate-500 mt-0.5">{p.brand}</p>
                )}
              </div>

              {onTrack && (
                <button
                  onClick={(e) => { e.stopPropagation(); onTrack(listing, p); }}
                  title={isTracked ? 'Tracking active' : 'Track this product'}
                  className={`flex-shrink-0 p-1.5 rounded-lg transition-all ${
                    isTracked
                      ? 'text-primary-600 bg-primary-50 hover:bg-primary-100'
                      : 'text-slate-400 hover:text-primary-600 hover:bg-primary-50'
                  }`}
                >
                  {isTracked ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
                </button>
              )}
            </div>

            {/* Store + badges */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {listing?.store && (
                <span className={getStoreBadgeClass(listing.store)}>
                  {storeName}
                </span>
              )}
              {isDemo && <span className="demo-badge">Sample Data</span>}
              {isStale && <span className="stale-badge">Stale</span>}
              {p.category && p.category !== 'other' && (
                <span className="badge-gray capitalize">{p.category}</span>
              )}
            </div>
          </div>
        </div>

        {/* Price section */}
        <div className="mt-3 pt-3 border-t border-slate-50">
          <div className="flex items-end justify-between gap-2">
            <div>
              {price != null ? (
                <>
                  <div className="text-2xl font-display font-bold text-slate-900">
                    {formatPrice(price)}
                  </div>
                  {listing?.dataStatus && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {isStale ? 'Stale price – not recently verified' : 'Last recorded price'}
                    </p>
                  )}
                </>
              ) : (
                <div className="text-slate-400 text-sm">Price unavailable</div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {p._id && (
                <Link
                  to={`/products/${p._id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="btn-ghost btn-sm text-xs"
                  title="View price history & set alerts"
                >
                  <LineChart className="w-3.5 h-3.5" />
                  History
                </Link>
              )}
              {storeUrl && (
                <a
                  href={storeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary btn-sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open {storeName}
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
