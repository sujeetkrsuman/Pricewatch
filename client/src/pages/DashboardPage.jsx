import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Package, Bell, TrendingDown, ArrowRight,
  BookmarkCheck, AlertTriangle, Activity, RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { trackedAPI, alertsAPI, notificationsAPI, dashboardAPI } from '../services/api';
import { formatPrice, timeAgo } from '../utils/formatters';
import UrlLookupCard from '../components/UrlLookupCard';

function StatCard({ icon: Icon, label, value, sub, color = 'text-primary-600', bg = 'bg-primary-50' }) {
  return (
    <div className="card p-5 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${bg}`}>
        <Icon className={`w-6 h-6 ${color}`} />
      </div>
      <div>
        <p className="text-2xl font-display font-bold text-slate-900">{value ?? '—'}</p>
        <p className="text-sm text-slate-500">{label}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function SectionHeader({ title, to, linkLabel }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="font-semibold text-slate-800">{title}</h2>
      {to && (
        <Link to={to} className="text-sm text-primary-600 hover:underline flex items-center gap-1">
          {linkLabel} <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [tracked, setTracked]   = useState([]);
  const [alerts, setAlerts]     = useState([]);
  const [notifs, setNotifs]     = useState([]);
  const [stats, setStats]       = useState(null);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [trackedRes, alertsRes, notifsRes] = await Promise.allSettled([
        trackedAPI.getAll(),
        alertsAPI.getAll({ limit: 5 }),
        notificationsAPI.getAll({ limit: 5, unreadOnly: true }),
      ]);
      if (trackedRes.status === 'fulfilled') {
        const d = trackedRes.value.data.data;
        setTracked(Array.isArray(d) ? d : (d?.trackedProducts || []));
      }
      if (alertsRes.status === 'fulfilled') {
        const d = alertsRes.value.data.data;
        setAlerts(Array.isArray(d) ? d : (d?.alerts || []));
      }
      if (notifsRes.status === 'fulfilled') {
        const d = notifsRes.value.data.data;
        setNotifs(Array.isArray(d) ? d : (d?.notifications || []));
      }

      // Stats are optional (endpoint may not exist)
      try {
        const statsRes = await dashboardAPI.getStats();
        setStats(statsRes.data.data);
      } catch { /* ignore */ }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    load();
  };

  const activeAlerts = alerts.filter((a) => a.status === 'active');
  const triggeredAlerts = alerts.filter((a) => a.status === 'triggered');

  return (
    <div className="page-container page-section">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="section-title">
            {user?.name ? `Hello, ${user.name.split(' ')[0]} 👋` : 'PriceWatch Dashboard 👋'}
          </h1>
          <p className="section-subtitle">Here's your price tracking overview.</p>
        </div>
        <button
          id="dashboard-refresh"
          onClick={handleRefresh}
          disabled={refreshing}
          className="btn-secondary btn-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Paste product URL */}
      <UrlLookupCard />

      {/* Stats grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="card p-5 flex items-center gap-4">
              <div className="skeleton w-12 h-12 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton-text w-16 h-6" />
                <div className="skeleton-text w-24 h-4" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard
            icon={BookmarkCheck}
            label="Tracked Products"
            value={stats?.stats?.totalTracked ?? stats?.trackedCount ?? tracked.length}
            color="text-primary-600"
            bg="bg-primary-50"
          />
          <StatCard
            icon={Bell}
            label="Active Alerts"
            value={stats?.stats?.activeAlerts ?? stats?.activeAlerts ?? activeAlerts.length}
            color="text-violet-600"
            bg="bg-violet-50"
          />
          <StatCard
            icon={TrendingDown}
            label="Triggered Alerts"
            value={stats?.stats?.triggeredAlerts ?? stats?.triggeredAlerts ?? triggeredAlerts.length}
            sub="prices hit target"
            color="text-emerald-600"
            bg="bg-emerald-50"
          />
          <StatCard
            icon={Activity}
            label="Unread Notifications"
            value={stats?.stats?.unreadNotifications ?? notifs.length}
            sub="alerts & updates"
            color="text-amber-600"
            bg="bg-amber-50"
          />
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Tracked products */}
        <div className="lg:col-span-2">
          <SectionHeader title="Recently Tracked" to="/tracked" linkLabel="View all" />
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => <div key={i} className="card p-4 skeleton h-20" />)}
            </div>
          ) : tracked.length === 0 ? (
            <div className="card p-8 empty-state">
              <Package className="empty-state-icon" />
              <p className="empty-state-title">No tracked products yet</p>
              <p className="empty-state-text">Search for a product and click Track to get started.</p>
              <Link to="/search" className="btn-primary btn-sm mt-4">
                <Package className="w-4 h-4" /> Search Products
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {tracked.slice(0, 5).map((tp) => {
                const p = tp.product || (typeof tp.productId === 'object' ? tp.productId : null);
                const sl = tp.storeListing || (typeof tp.storeListingId === 'object' ? tp.storeListingId : null);
                const pid = p?._id || tp.productId;
                return (
                  <Link
                    key={tp._id}
                    to={`/products/${pid}`}
                    className="card p-4 flex items-center gap-3 hover:shadow-card-hover hover:-translate-y-0.5 transition-all"
                  >
                    <div className="w-12 h-12 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-center text-2xl flex-shrink-0">
                      {p?.imageUrl ? (
                        <img src={p.imageUrl} alt={p?.name} referrerPolicy="no-referrer" className="w-full h-full object-contain p-1" />
                      ) : '📦'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-800 text-sm truncate">{p?.name || 'Unknown product'}</p>
                      <p className="text-xs text-slate-500 truncate">{p?.brand}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="font-bold text-slate-900 font-display">{formatPrice(sl?.currentPrice)}</p>
                      {tp.targetPrice && (
                        <p className="text-xs text-violet-600">Target: {formatPrice(tp.targetPrice)}</p>
                      )}
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div>
          <SectionHeader title="Recent Notifications" to="/alerts" linkLabel="See all" />
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => <div key={i} className="card p-4 skeleton h-16" />)}
            </div>
          ) : notifs.length === 0 ? (
            <div className="card p-6 text-center">
              <Bell className="w-8 h-8 text-slate-200 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No new notifications</p>
            </div>
          ) : (
            <div className="space-y-2">
              {notifs.map((n) => (
                <div key={n._id} className="card p-3 flex items-start gap-3">
                  <Bell className="w-4 h-4 text-violet-500 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700 line-clamp-2">{n.message}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{timeAgo(n.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quick links */}
          <div className="mt-4 card p-4">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Quick links</p>
            <div className="space-y-1">
              <Link to="/search" className="flex items-center gap-2 text-sm text-slate-700 hover:text-primary-600 py-1.5 transition-colors">
                <Package className="w-4 h-4" /> Browse products
              </Link>
              <Link to="/alerts" className="flex items-center gap-2 text-sm text-slate-700 hover:text-primary-600 py-1.5 transition-colors">
                <AlertTriangle className="w-4 h-4" /> Manage alerts
              </Link>
              <Link to="/tracked" className="flex items-center gap-2 text-sm text-slate-700 hover:text-primary-600 py-1.5 transition-colors">
                <BookmarkCheck className="w-4 h-4" /> My tracked products
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
