/**
 * Format a number as Indian Rupee price string.
 * @param {number|null|undefined} value
 * @returns {string}
 */
export function formatPrice(value) {
  if (value == null || isNaN(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Format a price change (absolute difference).
 * @param {number} change
 * @returns {string}
 */
export function formatPriceChange(change) {
  if (change == null || isNaN(change)) return '—';
  const prefix = change > 0 ? '+' : '';
  return `${prefix}${formatPrice(change)}`;
}

/**
 * Format a percentage.
 * @param {number} value  e.g. 0.12 → "12%" or 12 → "12%"
 * @param {boolean} normalized  if true, multiply by 100 first
 * @returns {string}
 */
export function formatPercent(value, normalized = false) {
  if (value == null || isNaN(value)) return '—';
  const pct = normalized ? value * 100 : value;
  const prefix = pct > 0 ? '+' : '';
  return `${prefix}${pct.toFixed(1)}%`;
}

/**
 * Return a human-readable store name.
 * @param {string} store  'amazon' | 'flipkart' | string
 * @returns {string}
 */
const STORE_LABELS = {
  amazon: 'Amazon India',
  amazon_in: 'Amazon India',
  flipkart: 'Flipkart',
  myntra: 'Myntra',
  ajio: 'AJIO',
  croma: 'Croma',
  reliancedigital: 'Reliance Digital',
  meesho: 'Meesho',
  nykaa: 'Nykaa',
  tatacliq: 'Tata CLiQ',
  snapdeal: 'Snapdeal',
};

export function getStoreLabel(store, storeDomain) {
  if (STORE_LABELS[store]) return STORE_LABELS[store];
  if (store === 'other' && storeDomain) return storeDomain;
  return store ? store.charAt(0).toUpperCase() + store.slice(1) : 'Unknown';
}

/**
 * Return the CSS class for a store badge.
 * @param {string} store
 * @returns {string}
 */
export function getStoreBadgeClass(store) {
  switch (store) {
    case 'amazon':
    case 'amazon_in':
      return 'store-amazon';
    case 'flipkart':
      return 'store-flipkart';
    default:
      return 'badge-gray';
  }
}

/**
 * Relative time string (e.g. "2 hours ago").
 * @param {string|Date} dateStr
 * @returns {string}
 */
export function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

/**
 * Truncate a string to a maximum length.
 */
export function truncate(str, max = 80) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max) + '…' : str;
}
