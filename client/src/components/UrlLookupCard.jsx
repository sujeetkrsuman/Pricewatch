import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { productsAPI } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function UrlLookupCard({ onLookupComplete }) {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [url, setUrl] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [productName, setProductName] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    try {
      const payload = { url: url.trim(), autoTrack: true };
      if (productName.trim()) payload.productName = productName.trim();
      if (currentPrice !== '') payload.currentPrice = Number(currentPrice);
      if (targetPrice !== '') payload.targetPrice = Number(targetPrice);

      const res = await productsAPI.lookupUrl(payload);
      const result = res.data.data;

      if (result?.product?._id) {
        try {
          sessionStorage.setItem(`pw_product_cache_${result.product._id}`, JSON.stringify(result));
        } catch { /* ignore storage quota */ }
      }

      addToast(res.data.message, result.found || result.listing?.currentPrice != null ? 'success' : 'info');
      if (onLookupComplete) {
        onLookupComplete(result);
        return;
      }

      if (result.product?._id) {
        navigate(`/products/${result.product._id}`, {
          state: { urlLookupResult: result },
        });
      }
    } catch (err) {
      addToast(err.message || 'Could not process product link', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card p-5 mb-6 border-primary-100 bg-gradient-to-br from-white to-primary-50/40">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary-100 text-primary-700 flex items-center justify-center">
            <Link2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-slate-900 text-base">
              Check Price History by Product Link
            </h2>
            <p className="text-xs text-slate-500">
              Paste any e-commerce product URL (Amazon, Flipkart, Myntra, AJIO, Croma, etc.) to view recorded history or start tracking.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowOptions((v) => !v)}
          className="btn-ghost btn-sm text-xs"
        >
          {showOptions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          Add price / target ₹
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Link2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              id="url-lookup-input"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Paste product link here (e.g. https://www.amazon.in/.../dp/...)"
              className="form-input pl-10"
            />
          </div>
          <button
            id="url-lookup-submit"
            type="submit"
            disabled={loading || !url.trim()}
            className="btn-primary whitespace-nowrap"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
            {loading ? 'Checking…' : 'Check / Track Link'}
          </button>
        </div>

        {showOptions && (
          <div className="grid sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="form-label text-xs" htmlFor="lookup-name">Product name (optional)</label>
              <input
                id="lookup-name"
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Auto-detected from URL"
                className="form-input py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="lookup-price">Observed price ₹ (optional)</label>
              <input
                id="lookup-price"
                type="number"
                min="0"
                step="0.01"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
                placeholder="e.g. 1999"
                className="form-input py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="lookup-target">Target alert price ₹ (optional)</label>
              <input
                id="lookup-target"
                type="number"
                min="0"
                step="0.01"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="Notify me at ₹..."
                className="form-input py-1.5 text-sm"
              />
            </div>
          </div>
        )}

      </form>
    </div>
  );
}
