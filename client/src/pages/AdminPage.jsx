import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Activity, Database, RefreshCw, Upload, CheckCircle,
  XCircle, Mail, ChevronDown, ChevronUp, Cpu, Lock, LogOut
} from 'lucide-react';
import { priceCheckAPI, importAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { timeAgo } from '../utils/formatters';

function StatusDot({ ok }) {
  return (
    <span className={`inline-block w-2.5 h-2.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-red-400'}`} />
  );
}

function Section({ title, icon: Icon, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="card overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-5 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <Icon className="w-5 h-5 text-primary-600" />
          <span className="font-semibold text-slate-800">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </div>
  );
}

const ADMIN_SESSION_KEY = 'pw_admin_secret';

export default function AdminPage() {
  const { addToast } = useToast();
  const fileRef = useRef(null);

  const [adminSecret, setAdminSecret] = useState(() => {
    try { return sessionStorage.getItem(ADMIN_SESSION_KEY) || ''; } catch { return ''; }
  });
  const [secretInput, setSecretInput] = useState('');
  const [unlocking, setUnlocking]     = useState(false);
  const [authError, setAuthError]     = useState('');

  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const loadStatus = useCallback(async (secretToUse = adminSecret) => {
    if (!secretToUse) return;
    setStatusLoading(true);
    try {
      const res = await priceCheckAPI.getStatus(secretToUse);
      setStatus(res.data.data || res.data);
      setAuthError('');
    } catch (err) {
      setStatus(null);
      setAdminSecret('');
      try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch { /* ignore */ }
      setAuthError(err.message || 'Invalid admin secret.');
    } finally {
      setStatusLoading(false);
    }
  }, [adminSecret]);

  useEffect(() => {
    if (adminSecret) {
      loadStatus(adminSecret);
    }
  }, [adminSecret, loadStatus]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    const trimmed = secretInput.trim();
    if (!trimmed) return;
    setUnlocking(true);
    setAuthError('');
    try {
      const res = await priceCheckAPI.getStatus(trimmed);
      try { sessionStorage.setItem(ADMIN_SESSION_KEY, trimmed); } catch { /* ignore */ }
      setAdminSecret(trimmed);
      setStatus(res.data.data || res.data);
      setSecretInput('');
      addToast('Admin diagnostics unlocked.', 'success');
    } catch (err) {
      setAuthError(err.message || 'Invalid admin secret.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleLock = () => {
    setAdminSecret('');
    setStatus(null);
    setImportResult(null);
    try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch { /* ignore */ }
  };

  const handleImport = async () => {
    if (!csvFile) { addToast('Select a CSV file first', 'error'); return; }
    setImporting(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      const res = await importAPI.uploadCSV(fd, adminSecret);
      setImportResult(res.data);
      addToast(`Import complete: ${res.data.data?.accepted ?? 0} accepted`, 'success');
    } catch (err) {
      addToast(err.message || 'Import failed', 'error');
      setImportResult({ error: err.message });
    } finally {
      setImporting(false);
    }
  };

  if (!adminSecret) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-12 px-4">
        <div className="card p-8 w-full max-w-md animate-slide-up">
          <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto mb-5">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-display font-bold text-slate-900 text-center mb-1">
            Admin Access Required
          </h1>
          <p className="text-sm text-slate-500 text-center mb-6">
            Enter your configured <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">ADMIN_SECRET</code> to view diagnostics.
          </p>

          {authError && (
            <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {authError}
            </div>
          )}

          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <label className="form-label" htmlFor="admin-secret-input">Admin Secret</label>
              <input
                id="admin-secret-input"
                type="password"
                required
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder="Enter ADMIN_SECRET"
                className="form-input"
                autoFocus
              />
            </div>
            <button type="submit" disabled={unlocking || !secretInput.trim()} className="btn-primary w-full">
              {unlocking ? 'Verifying…' : 'Unlock Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const scheduler = status?.scheduler;
  const db = status?.database;

  return (
    <div className="page-container page-section">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="section-title mb-1">Admin Diagnostics</h1>
          <p className="section-subtitle">System health, API integrations, scheduler status, and CSV import tools.</p>
        </div>
        <button onClick={handleLock} className="btn-secondary btn-sm">
          <LogOut className="w-3.5 h-3.5" /> Lock
        </button>
      </div>

      <div className="space-y-4">
        {/* System status */}
        <Section title="System Status" icon={Activity}>
          <div className="flex justify-end mb-3">
            <button onClick={() => loadStatus()} disabled={statusLoading} className="btn-ghost btn-sm">
              <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          {statusLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => <div key={i} className="skeleton h-8 rounded" />)}
            </div>
          ) : !status ? (
            <p className="text-red-500 text-sm">Could not fetch status. Is the server running?</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-slate-50 rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" /> Database
                </p>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">Connection</span>
                  <span className="flex items-center gap-1.5">
                    <StatusDot ok={db?.connected} />
                    {db?.connected ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
                {db?.name && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Database</span>
                    <span className="text-slate-800 font-mono text-xs">{db.name}</span>
                  </div>
                )}
              </div>

              <div className="bg-slate-50 rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" /> Scheduler
                </p>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">Status</span>
                  <span className="flex items-center gap-1.5">
                    <StatusDot ok={scheduler?.running} />
                    {scheduler?.running ? 'Running' : 'Stopped'}
                  </span>
                </div>
                {scheduler?.lastRun && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Last run</span>
                    <span className="text-slate-700">{timeAgo(scheduler.lastRun)}</span>
                  </div>
                )}
                {scheduler?.nextRun && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Next run</span>
                    <span className="text-slate-700">{timeAgo(scheduler.nextRun)}</span>
                  </div>
                )}
                {scheduler?.intervalMinutes && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Interval</span>
                    <span className="text-slate-700">{scheduler.intervalMinutes} min</span>
                  </div>
                )}
              </div>

              {status.providers && (
                <div className="bg-slate-50 rounded-xl p-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Store Providers</p>
                  <div className="space-y-2">
                    {Object.entries(status.providers).map(([store, info]) => (
                      <div key={store} className="flex items-center justify-between text-sm">
                        <span className="text-slate-600">{info.name || store}</span>
                        <span className="flex items-center gap-1.5">
                          <StatusDot ok={info.configured} />
                          {info.configured ? 'Configured' : 'Not configured'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {status.email && (
                <div className="bg-slate-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> Email Alerts (SMTP)
                  </p>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Status</span>
                    <span className="flex items-center gap-1.5">
                      <StatusDot ok={status.email.ready} />
                      {status.email.ready
                        ? 'Active'
                        : status.email.enabled
                          ? 'Missing SMTP credentials'
                          : 'Disabled in .env'}
                    </span>
                  </div>
                  {status.email.host && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">SMTP Host</span>
                      <span className="text-slate-800 font-mono text-xs">{status.email.host}:{status.email.port}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </Section>

        {/* CSV Import */}
        <Section title="Import Historical Price Data (CSV)" icon={Upload} defaultOpen={false}>
          <p className="text-sm text-slate-600 mb-4">
            Import historical price observations from a CSV file. Required columns:
            <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs mx-1">product_name</code>,
            <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs mx-1">store</code>,
            <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs mx-1">price</code>,
            <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs mx-1">observed_at</code>.
          </p>

          <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center hover:border-primary-300 transition-colors cursor-pointer"
            onClick={() => fileRef.current?.click()}>
            <Upload className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            {csvFile ? (
              <p className="text-sm font-medium text-slate-700">{csvFile.name}</p>
            ) : (
              <p className="text-sm text-slate-400">Click to select a CSV file</p>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => { setCsvFile(e.target.files[0] || null); setImportResult(null); }}
          />

          <div className="flex gap-2 mt-3">
            <button
              onClick={handleImport}
              disabled={importing || !csvFile}
              className="btn-primary"
            >
              {importing ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {importing ? 'Importing…' : 'Import CSV'}
            </button>
            {csvFile && (
              <button onClick={() => { setCsvFile(null); fileRef.current.value = ''; setImportResult(null); }}
                className="btn-secondary">
                Clear
              </button>
            )}
          </div>

          {importResult && (
            <div className={`mt-4 p-4 rounded-xl text-sm ${importResult.error ? 'bg-red-50 border border-red-200' : 'bg-emerald-50 border border-emerald-200'}`}>
              {importResult.error ? (
                <p className="text-red-700 flex items-center gap-2">
                  <XCircle className="w-4 h-4" /> {importResult.error}
                </p>
              ) : (
                <div className="text-emerald-800">
                  <p className="flex items-center gap-2 font-semibold mb-2">
                    <CheckCircle className="w-4 h-4" /> Import successful
                  </p>
                  {importResult.data && (
                    <ul className="text-xs space-y-0.5">
                      <li>Accepted: {importResult.data.accepted ?? 0} records</li>
                      {importResult.data.skipped != null && <li>Skipped (duplicates): {importResult.data.skipped}</li>}
                      {importResult.data.rejected != null && <li>Rejected: {importResult.data.rejected}</li>}
                      {importResult.data.errors?.length > 0 && <li>Errors: {importResult.data.errors.length}</li>}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </Section>

        {/* Raw status JSON */}
        {status && (
          <Section title="Raw Status Response" icon={Database} defaultOpen={false}>
            <pre className="text-xs bg-slate-900 text-emerald-300 p-4 rounded-xl overflow-auto max-h-80 font-mono">
              {JSON.stringify(status, null, 2)}
            </pre>
          </Section>
        )}
      </div>
    </div>
  );
}
