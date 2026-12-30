import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search, X, SlidersHorizontal, ExternalLink, Sparkles, ArrowUpRight
} from 'lucide-react';
import { productsAPI, trackedAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatPrice, getStoreLabel, getStoreBadgeClass } from '../utils/formatters';
import ProductCard from '../components/ProductCard';
import MultiStoreCompareCard from '../components/MultiStoreCompareCard';
import UrlLookupCard from '../components/UrlLookupCard';

const CATEGORIES = ['all', 'mobile', 'laptop', 'electronics', 'fashion', 'home', 'books', 'other'];

export default function SearchPage() {
  const { addToast } = useToast();
  const inputRef = useRef(null);
  const searchBoxRef = useRef(null);

  const [query, setQuery]               = useState('');
  const [category, setCategory]         = useState('all');
  const [store, setStore]               = useState('all');
  const [results, setResults]           = useState([]);
  const [groupedProducts, setGroupedProducts] = useState([]);
  const [storeSearchLinks, setStoreSearchLinks] = useState([]);
  const [trackedIds, setTrackedIds]     = useState(new Set());
  const [loading, setLoading]           = useState(false);
  const [searched, setSearched]         = useState(false);
  const [isUrlResult, setIsUrlResult]   = useState(false);
  const [page, setPage]                 = useState(1);
  const [totalPages, setTotalPages]     = useState(1);

  // Autocomplete suggestion state
  const [suggestions, setSuggestions]   = useState({ products: [], queries: [] });
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeIndex, setActiveIndex]   = useState(-1);

  // Load tracked IDs for bookmark icons
  useEffect(() => {
    trackedAPI.getAll()
      .then((res) => {
        const d = res.data.data;
        const list = Array.isArray(d) ? d : (d?.trackedProducts || []);
        const ids = new Set(list.map((tp) => tp.productId?._id || tp.productId || tp.product?._id));
        setTrackedIds(ids);
      })
      .catch(() => {});
  }, []);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch autocomplete suggestions as user types a product name
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || /^(https?:\/\/|www\.)/i.test(trimmed)) {
      setSuggestions({ products: [], queries: [] });
      setShowDropdown(false);
      setActiveIndex(-1);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await productsAPI.suggestions({ q: trimmed });
        const d = res.data.data || { products: [], queries: [] };
        setSuggestions(d);
        setActiveIndex(-1);
      } catch {
        setSuggestions({ products: [], queries: [] });
      }
    }, 160);

    return () => clearTimeout(timer);
  }, [query]);

  const loadBrowse = useCallback(async (cat = 'all', st = 'all', pg = 1) => {
    setLoading(true);
    setIsUrlResult(false);
    setGroupedProducts([]);
    setStoreSearchLinks([]);
    try {
      const params = { page: pg, limit: 12 };
      if (cat !== 'all') params.category = cat;
      if (st !== 'all') params.store = st;
      const res = await productsAPI.getAll(params);
      const d = res.data.data;
      const productsList = Array.isArray(d) ? d : (d?.products || []);
      const mapped = productsList.flatMap((p) =>
        (p.listings && p.listings.length > 0)
          ? p.listings.map((l) => ({ ...l, product: p }))
          : [{ _id: p._id, product: p }]
      );
      setResults(mapped);
      setTotalPages(d?.pagination?.pages || 1);
      setPage(pg);
    } catch (err) {
      addToast(err.message || 'Failed to load products', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  const doSearch = useCallback(async (q, cat, st, pg = 1) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSearched(false);
      loadBrowse(cat, st, pg);
      return;
    }

    // If user pasted a product URL into the search box, fetch product details & display the clickable store card
    if (/^(https?:\/\/|www\.)/i.test(trimmed)) {
      setLoading(true);
      setSearched(true);
      setIsUrlResult(true);
      setShowDropdown(false);
      setGroupedProducts([]);
      setStoreSearchLinks([]);
      try {
        const res = await productsAPI.lookupUrl({ url: trimmed, autoTrack: true });
        const result = res.data.data;
        if (result?.product?._id) {
          try {
            sessionStorage.setItem(`pw_product_cache_${result.product._id}`, JSON.stringify(result));
          } catch { /* ignore */ }
        }
        addToast(res.data.message, result.found || result.listing?.currentPrice != null ? 'success' : 'info');
        if (result.listing && result.product) {
          setResults([{ ...result.listing, product: result.product }]);
          setTotalPages(1);
          setPage(1);
          setTrackedIds((prev) => new Set([...prev, result.product._id]));
        }
      } catch (err) {
        addToast(err.message || 'Could not process product link', 'error');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setSearched(true);
    setIsUrlResult(false);
    try {
      const params = { q: trimmed, page: pg, limit: 12 };
      if (cat !== 'all') params.category = cat;
      if (st !== 'all') params.store = st;
      const res = await productsAPI.search(params);
      const d = res.data.data;
      setResults(Array.isArray(d) ? d : (d?.listings || []));
      setGroupedProducts(d?.groupedProducts || []);
      setStoreSearchLinks(d?.storeSearchLinks || []);
      setTotalPages(d?.pagination?.pages || res.data.pagination?.totalPages || 1);
      setPage(pg);
    } catch (err) {
      addToast(err.message || 'Search failed', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, loadBrowse]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearched(false);
      loadBrowse(category, store, 1);
      return;
    }
    if (/^(https?:\/\/|www\.)/i.test(trimmed)) return;
    const timer = setTimeout(() => {
      doSearch(trimmed, category, store, 1);
    }, 300);
    return () => clearTimeout(timer);
  }, [category, store, query, loadBrowse, doSearch]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowDropdown(false);
    doSearch(query, category, store, 1);
  };

  const handleSelectSuggestion = (text) => {
    setQuery(text);
    setShowDropdown(false);
    doSearch(text, category, store, 1);
  };

  const handleInputKeyDown = (e) => {
    const queryItems = suggestions.queries || [];
    if (!showDropdown || queryItems.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % queryItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? queryItems.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && queryItems[activeIndex]) {
      e.preventDefault();
      handleSelectSuggestion(queryItems[activeIndex].text);
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
    }
  };

  const handleTrack = async (listing, product) => {
    const productId = product?._id;
    const listingId = listing?._id;
    if (!productId || !listingId) return;

    if (trackedIds.has(productId)) {
      addToast('Already tracking this product.', 'info');
      return;
    }
    try {
      await trackedAPI.add({ productId, storeListingId: listingId });
      setTrackedIds((prev) => new Set([...prev, productId]));
      addToast('Product added to your watchlist!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to track product', 'error');
    }
  };

  const hasSuggestions = (suggestions.products?.length > 0 || suggestions.queries?.length > 0);

  return (
    <div className="page-container page-section">
      {/* Header */}
      <div className="mb-6">
        <h1 className="section-title mb-1">Search &amp; Compare Products</h1>
        <p className="section-subtitle">
          Search by product name for live suggestions &amp; multi-store price comparison, or paste any store product link.
        </p>
      </div>

      <UrlLookupCard
        onLookupComplete={(result) => {
          if (result?.listing && result?.product) {
            setSearched(true);
            setIsUrlResult(true);
            setGroupedProducts([]);
            setResults([{ ...result.listing, product: result.product }]);
            setTrackedIds((prev) => new Set([...prev, result.product._id]));
          }
        }}
      />

      {/* Search form with autocomplete dropdown */}
      <form onSubmit={handleSubmit} className="card p-4 mb-6 relative z-20">
        <div className="flex gap-3 mb-4">
          <div className="relative flex-1" ref={searchBoxRef}>
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              ref={inputRef}
              id="search-input"
              type="text"
              value={query}
              onFocus={() => { if (query.trim()) setShowDropdown(true); }}
              onChange={(e) => { setQuery(e.target.value); setShowDropdown(true); }}
              onKeyDown={handleInputKeyDown}
              placeholder="Search for iPhone 15, Samsung S24, Sony headphones… or paste link"
              className="form-input pl-10 pr-8"
              autoComplete="off"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setGroupedProducts([]);
                  setStoreSearchLinks([]);
                  setSearched(false);
                  setShowDropdown(false);
                  inputRef.current?.focus();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Autocomplete Suggestions Dropdown */}
            {showDropdown && hasSuggestions && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden z-30">
                {suggestions.products?.length > 0 && (
                  <div className="border-b border-slate-100">
                    <p className="px-3.5 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Tracked Products
                    </p>
                    {suggestions.products.map((sp) => (
                      <button
                        key={sp._id}
                        type="button"
                        onClick={() => handleSelectSuggestion(sp.name)}
                        className="w-full px-3.5 py-2 flex items-center gap-3 text-left hover:bg-primary-50/60 transition-colors"
                      >
                        <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {sp.imageUrl ? (
                            <img src={sp.imageUrl} alt={sp.name} referrerPolicy="no-referrer" className="w-full h-full object-contain p-0.5" />
                          ) : (
                            <span className="text-sm">📦</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">{sp.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {sp.stores?.slice(0, 3).map((st) => (
                              <span key={st._id} className={`${getStoreBadgeClass(st.store)} text-[10px] py-0 px-1.5`}>
                                {getStoreLabel(st.store, st.storeDomain)}
                                {st.currentPrice != null ? ` · ${formatPrice(st.currentPrice)}` : ''}
                              </span>
                            ))}
                          </div>
                        </div>
                        {sp.lowestPrice != null && (
                          <span className="text-sm font-display font-bold text-emerald-700 flex-shrink-0">
                            {formatPrice(sp.lowestPrice)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {suggestions.queries?.length > 0 && (
                  <div className="py-1">
                    <p className="px-3.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Suggestions
                    </p>
                    {suggestions.queries.map((item, idx) => (
                      <button
                        key={`${item.text}-${idx}`}
                        type="button"
                        onClick={() => handleSelectSuggestion(item.text)}
                        className={`w-full px-3.5 py-2 flex items-center justify-between text-left text-sm transition-colors ${
                          idx === activeIndex ? 'bg-primary-50 text-primary-700' : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-3.5 h-3.5 text-primary-500 flex-shrink-0" />
                          <span className="truncate">{item.text}</span>
                        </span>
                        {item.category && (
                          <span className="text-xs text-slate-400 capitalize ml-2 flex-shrink-0">{item.category}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button id="search-submit" type="submit" disabled={loading || !query.trim()} className="btn-primary">
            {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Search className="w-4 h-4" />}
            Search
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2 items-center">
          <SlidersHorizontal className="w-4 h-4 text-slate-400" />
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => { setCategory(cat); }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all capitalize ${
                  category === cat ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat === 'all' ? 'All categories' : cat}
              </button>
            ))}
          </div>
          <div className="ml-auto">
            <select
              value={store}
              onChange={(e) => setStore(e.target.value)}
              className="form-input py-1.5 text-xs w-auto pr-8"
              id="store-filter"
            >
              <option value="all">All stores</option>
              <option value="amazon_in">Amazon India</option>
              <option value="flipkart">Flipkart</option>
              <option value="myntra">Myntra</option>
              <option value="ajio">AJIO</option>
              <option value="croma">Croma</option>
            </select>
          </div>
        </div>
      </form>

      {/* Results */}
      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="card p-5 space-y-3">
              <div className="flex gap-3">
                <div className="skeleton w-20 h-20 rounded-lg" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="skeleton-text w-1/2" />
                  <div className="skeleton-text w-1/3" />
                  <div className="skeleton w-24 h-5 rounded-full" />
                </div>
              </div>
              <div className="skeleton-text w-full h-10 mt-2" />
            </div>
          ))}
        </div>
      ) : searched && !isUrlResult && groupedProducts.length > 0 ? (
        <div className="space-y-5">
          <p className="text-sm text-slate-500">
            Found {groupedProducts.length} product{groupedProducts.length !== 1 ? 's' : ''} — prices compared across stores
          </p>

          <div className="space-y-4">
            {groupedProducts.map((group) => (
              <MultiStoreCompareCard
                key={group.product._id}
                group={group}
                isTracked={trackedIds.has(group.product._id)}
                onTrack={handleTrack}
                onListingAdded={() => doSearch(query, category, store, page)}
              />
            ))}
          </div>

          {storeSearchLinks.length > 0 && (
            <div className="card p-4 bg-slate-50 border-slate-200">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2.5">
                Compare &ldquo;{query.trim()}&rdquo; live across Indian stores
              </p>
              <div className="flex flex-wrap gap-2">
                {storeSearchLinks.map((s) => (
                  <a
                    key={s.store}
                    href={s.searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary btn-sm bg-white"
                  >
                    {s.label} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : searched && results.length === 0 ? (
        <div className="card p-8 text-center">
          <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="font-display font-bold text-slate-800 text-lg mb-1">
            No saved prices for &ldquo;{query.trim()}&rdquo; yet
          </p>
          <p className="text-sm text-slate-500 max-w-lg mx-auto mb-5">
            Open any store below to view live prices for &ldquo;{query.trim()}&rdquo;, then paste the product link above to track its image, price, and history here.
          </p>

          {storeSearchLinks.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2.5">
              {storeSearchLinks.map((s) => (
                <a
                  key={s.store}
                  href={s.searchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary btn-sm"
                >
                  Search on {s.label} <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              ))}
            </div>
          )}
        </div>
      ) : results.length > 0 ? (
        <>
          <p className="text-sm text-slate-500 mb-3">
            {results.length} result{results.length !== 1 ? 's' : ''} {isUrlResult ? 'from pasted link' : 'tracked'}
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.map((item) => {
              const listing = item.storeListing || item;
              const product = item.product || item;
              const pid = product?._id;
              return (
                <ProductCard
                  key={item._id}
                  listing={listing}
                  product={product}
                  isTracked={trackedIds.has(pid)}
                  onTrack={() => { handleTrack(listing, product); }}
                />
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-8">
              <button
                disabled={page <= 1 || loading}
                onClick={() => doSearch(query, category, store, page - 1)}
                className="btn-secondary btn-sm"
              >
                Previous
              </button>
              <span className="px-4 py-1.5 text-sm text-slate-600">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages || loading}
                onClick={() => doSearch(query, category, store, page + 1)}
                className="btn-secondary btn-sm"
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        /* Initial state */
        <div className="card empty-state py-20">
          <Search className="empty-state-icon" />
          <p className="empty-state-title">Search for a product</p>
          <p className="empty-state-text">
            Type a product name above for autocomplete suggestions and multi-store price comparison across Amazon, Flipkart, Croma, and more.
          </p>
        </div>
      )}
    </div>
  );
}
