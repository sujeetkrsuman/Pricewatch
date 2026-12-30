import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, BellOff, Trash2, RotateCcw, CheckCircle,
  PauseCircle, AlertCircle, Package, Plus
} from 'lucide-react';
import { alertsAPI, notificationsAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatPrice, getStoreLabel, timeAgo } from '../utils/formatters';

const STATUS_MAP = {
  active:    { label: 'Active',    cls: 'alert-active',    Icon: Bell },
  triggered: { label: 'Triggered', cls: 'alert-triggered', Icon: CheckCircle },
  paused:    { label: 'Paused',    cls: 'alert-paused',    Icon: PauseCircle },
  dismissed: { label: 'Dismissed', cls: 'alert-dismissed', Icon: BellOff },
};

function AlertCard({ alert, onDelete, onReset, onTogglePause }) {
  const status = STATUS_MAP[alert.status] || STATUS_MAP.active;
  const tracked = typeof alert.trackedProductId === 'object' ? alert.trackedProductId : null;
  const product = alert.product || (typeof tracked?.productId === 'object' ? tracked.productId : null);
  const storeListing = alert.storeListing || (typeof tracked?.storeListingId === 'object' ? tracked.storeListingId : null);
  const pid = product?._id || alert.productId || tracked?.productId;
  const triggeredAt = alert.triggeredAt || alert.lastTriggeredAt;

  return (
    <div className="card p-4 group hover:shadow-card-hover hover:-translate-y-0.5 transition-all">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={status.cls}>
              <status.Icon className="w-3 h-3" />
              {status.label}
            </span>
            {product?.isDemoData && <span className="demo-badge">Sample</span>}
          </div>
          <h3 className="font-medium text-slate-800 text-sm line-clamp-2">
            {product?.name || 'Unknown product'}
          </h3>
          {storeListing?.store && (
            <p className="text-xs text-slate-500 mt-0.5">
              {getStoreLabel(storeListing.store)}
            </p>
          )}
        </div>
      </div>

      {/* Price info */}
      <div className="flex items-center gap-4 mb-3 py-3 border-y border-slate-50">
        <div>
          <p className="text-xs text-slate-400">Target</p>
          <p className="font-display font-bold text-slate-900">{formatPrice(alert.targetPrice)}</p>
        </div>
        <div className="w-px h-8 bg-slate-100" />
        <div>
          <p className="text-xs text-slate-400">Current</p>
          <p className={`font-display font-bold ${
            storeListing?.currentPrice <= alert.targetPrice
              ? 'text-emerald-600' : 'text-slate-900'
          }`}>
            {formatPrice(storeListing?.currentPrice)}
          </p>
        </div>
        {alert.status === 'triggered' && triggeredAt && (
          <div className="ml-auto">
            <p className="text-xs text-slate-400">Triggered</p>
            <p className="text-xs text-emerald-600 font-medium">{timeAgo(triggeredAt)}</p>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5">
        {pid && (
          <Link to={`/products/${pid}`} className="btn-ghost btn-sm flex-1 text-xs">
            <Package className="w-3.5 h-3.5" /> View product
          </Link>
        )}
        {alert.status === 'triggered' && (
          <button onClick={() => onReset(alert._id)} className="btn-ghost btn-sm text-xs" title="Reset alert">
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        )}
        {(alert.status === 'active' || alert.status === 'paused') && (
          <button
            onClick={() => onTogglePause(alert)}
            className="btn-ghost btn-sm text-xs"
            title={alert.status === 'paused' ? 'Resume' : 'Pause'}
          >
            {alert.status === 'paused'
              ? <><Bell className="w-3.5 h-3.5" /> Resume</>
              : <><PauseCircle className="w-3.5 h-3.5" /> Pause</>
            }
          </button>
        )}
        <button
          onClick={() => onDelete(alert._id)}
          className="btn-ghost btn-sm px-2 text-red-500 hover:bg-red-50"
          title="Delete"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function AlertsPage() {
  const { addToast } = useToast();
  const [alerts, setAlerts]   = useState([]);
  const [notifs, setNotifs]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState('all');
  const [tab, setTab]         = useState('alerts'); // 'alerts' | 'notifications'

  useEffect(() => {
    Promise.allSettled([
      alertsAPI.getAll(),
      notificationsAPI.getAll({ limit: 50 }),
    ]).then(([alertsRes, notifsRes]) => {
      if (alertsRes.status === 'fulfilled') {
        const d = alertsRes.value.data.data;
        setAlerts(Array.isArray(d) ? d : (d?.alerts || []));
      }
      if (notifsRes.status === 'fulfilled') {
        const d = notifsRes.value.data.data;
        setNotifs(Array.isArray(d) ? d : (d?.notifications || []));
      }
    }).catch((err) => addToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this alert?')) return;
    try {
      await alertsAPI.delete(id);
      setAlerts((prev) => prev.filter((a) => a._id !== id));
      addToast('Alert deleted.', 'info');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const handleReset = async (id) => {
    try {
      await alertsAPI.reset(id);
      setAlerts((prev) => prev.map((a) => a._id === id ? { ...a, status: 'active', triggeredAt: null } : a));
      addToast('Alert reset to active.', 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const handleTogglePause = async (alert) => {
    const newStatus = alert.status === 'paused' ? 'active' : 'paused';
    try {
      await alertsAPI.update(alert._id, { status: newStatus });
      setAlerts((prev) => prev.map((a) => a._id === alert._id ? { ...a, status: newStatus } : a));
      addToast(`Alert ${newStatus === 'paused' ? 'paused' : 'resumed'}.`, 'info');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsAPI.markAllRead();
      setNotifs((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || new Date().toISOString() })));
      addToast('All notifications marked as read.', 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const handleMarkRead = async (id) => {
    try {
      await notificationsAPI.markRead(id);
      setNotifs((prev) => prev.map((n) => n._id === id ? { ...n, isRead: true, readAt: n.readAt || new Date().toISOString() } : n));
    } catch { /* ignore */ }
  };

  const filtered = filter === 'all' ? alerts : alerts.filter((a) => a.status === filter);
  const unreadCount = notifs.filter((n) => !(n.isRead || n.readAt)).length;

  return (
    <div className="page-container page-section">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="section-title mb-1">Alerts &amp; Notifications</h1>
          <p className="section-subtitle">Manage your price alerts and view past notifications.</p>
        </div>
        <Link to="/search" className="btn-primary btn-sm">
          <Plus className="w-4 h-4" /> New alert
        </Link>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 bg-slate-100 p-1 rounded-lg mb-6 w-fit">
        <button
          onClick={() => setTab('alerts')}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
            tab === 'alerts' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5" /> Alerts
            {alerts.filter((a) => a.status === 'triggered').length > 0 && (
              <span className="w-5 h-5 bg-emerald-500 text-white text-xs rounded-full flex items-center justify-center font-bold">
                {alerts.filter((a) => a.status === 'triggered').length}
              </span>
            )}
          </span>
        </button>
        <button
          onClick={() => setTab('notifications')}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
            tab === 'notifications' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" /> Notifications
            {unreadCount > 0 && (
              <span className="w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-bold">
                {unreadCount}
              </span>
            )}
          </span>
        </button>
      </div>

      {tab === 'alerts' ? (
        <>
          {/* Filter bar */}
          <div className="flex gap-1.5 flex-wrap mb-4">
            {['all', 'active', 'triggered', 'paused', 'dismissed'].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all capitalize ${
                  filter === f ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(4)].map((_, i) => <div key={i} className="card p-4 skeleton h-40" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="card empty-state py-20">
              <Bell className="empty-state-icon" />
              <p className="empty-state-title">No alerts{filter !== 'all' ? ` (${filter})` : ''}</p>
              <p className="empty-state-text">
                Go to a product page or your tracked products and set a target price to create an alert.
              </p>
              <Link to="/search" className="btn-primary btn-sm mt-4">
                <Package className="w-4 h-4" /> Find products
              </Link>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((alert) => (
                <AlertCard
                  key={alert._id}
                  alert={alert}
                  onDelete={handleDelete}
                  onReset={handleReset}
                  onTogglePause={handleTogglePause}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Notifications */}
          {unreadCount > 0 && (
            <div className="flex justify-end mb-3">
              <button onClick={handleMarkAllRead} className="btn-ghost btn-sm">
                Mark all as read
              </button>
            </div>
          )}
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => <div key={i} className="card p-4 skeleton h-16" />)}
            </div>
          ) : notifs.length === 0 ? (
            <div className="card empty-state py-20">
              <AlertCircle className="empty-state-icon" />
              <p className="empty-state-title">No notifications yet</p>
              <p className="empty-state-text">Notifications appear here when your price alerts are triggered.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {notifs.map((n) => {
                const isRead = Boolean(n.isRead || n.readAt);
                return (
                <div
                  key={n._id}
                  onClick={() => !isRead && handleMarkRead(n._id)}
                  className={`card p-4 flex items-start gap-3 cursor-pointer transition-all ${
                    !isRead ? 'border-l-4 border-l-primary-500 bg-primary-50/30' : 'opacity-70'
                  }`}
                >
                  <Bell className={`w-4 h-4 mt-0.5 flex-shrink-0 ${!isRead ? 'text-primary-500' : 'text-slate-400'}`} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm ${!isRead ? 'font-medium text-slate-800' : 'text-slate-600'}`}>
                      {n.message}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">{timeAgo(n.createdAt)}</p>
                  </div>
                  {!isRead && (
                    <span className="w-2 h-2 bg-primary-500 rounded-full flex-shrink-0 mt-1.5" />
                  )}
                </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
