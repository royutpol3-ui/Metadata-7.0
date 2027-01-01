import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  ExternalLink,
  Import,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdobeTrackerEntry,
  AdobeTrackerInput,
  AdobeTrackerStatus,
  createAdobeTrackerEntry,
  deleteAdobeTrackerEntry,
  listAdobeTrackerEntries,
  updateAdobeTrackerEntry,
} from '../services/adobeTrackerService';
import { type QuotaUpdate } from '../services/aiService';
import { MediaItem } from '../types/metadata';
import { downloadTextFile, escapeCsvCell } from '../utils/csvExporter';
import { LiveAdobeTracker } from './LiveAdobeTracker';

interface AdobeTrackerTabProps {
  userId: string;
  sourceItems: MediaItem[];
  onBeforeRun?: () => boolean;
  onQuotaUpdate?: (q: QuotaUpdate) => void;
  onQuotaExceeded?: (msg: string) => void;
  onRecordActivity?: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const USD_RATE_STORAGE_KEY = 'roy-metadata-pro:usd-bdt-rate:v1';

function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function loadUsdRate(): number {
  try {
    const val = Number(window.localStorage.getItem(USD_RATE_STORAGE_KEY));
    return Number.isFinite(val) && val > 0 ? val : 120;
  } catch {
    return 120;
  }
}

const EMPTY_FORM: AdobeTrackerInput = {
  date: todayIso(),
  batchName: '',
  submittedCount: 0,
  approvedCount: 0,
  rejectedCount: 0,
  downloads: 0,
  earningsUsd: 0,
  status: 'pending',
  note: '',
};

export function AdobeTrackerTab({
  userId,
  sourceItems,
  onBeforeRun,
  onQuotaUpdate,
  onQuotaExceeded,
  onRecordActivity,
  onToast,
}: AdobeTrackerTabProps) {
  const [subTab, setSubTab] = useState<'live' | 'log'>('live');
  const [entries, setEntries] = useState<AdobeTrackerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AdobeTrackerInput>({ ...EMPTY_FORM, date: todayIso() });
  const [usdRate, setUsdRate] = useState<number>(loadUsdRate);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AdobeTrackerStatus | 'rejected'>('all');

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAdobeTrackerEntries(userId);
      setEntries(data);
    } catch (err) {
      onToast(
        err instanceof Error && err.message.includes('Missing or insufficient permissions')
          ? 'Adobe Tracker লোড করতে পারমিশন এরর হয়েছে। পেজ রিলোড করুন।'
          : 'Adobe Tracker ডাটা লোড করা যায়নি।',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [userId, onToast]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  useEffect(() => {
    try {
      window.localStorage.setItem(USD_RATE_STORAGE_KEY, String(usdRate));
    } catch {
      // Ignore storage error
    }
  }, [usdRate]);

  const handleImportFromWorkspace = () => {
    if (sourceItems.length === 0) {
      onToast('Tab 1-এ এখনো কোনো ফাইল লোড করা হয়নি।', 'info');
      return;
    }
    setEditingId(null);
    setForm({
      date: todayIso(),
      batchName: `Adobe Batch ${todayIso()} (${sourceItems.length} files)`,
      submittedCount: sourceItems.length,
      approvedCount: 0,
      rejectedCount: 0,
      downloads: 0,
      earningsUsd: 0,
      status: 'pending',
      note: 'Tab 1 থেকে ইমপোর্ট করা হয়েছে',
    });
    onToast(`Tab 1-এর ${sourceItems.length}টি ফাইল ফর্মে বসানো হয়েছে। সেভ চাপুন!`, 'info');
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, date: todayIso() });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.batchName.trim()) {
      onToast('ব্যাচ বা ফোল্ডারের নাম লিখুন।', 'info');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const updated = await updateAdobeTrackerEntry(userId, editingId, form);
        setEntries((prev) =>
          prev
            .map((item) => (item.id === editingId ? { ...item, ...updated } : item))
            .sort((a, b) => b.date.localeCompare(a.date))
        );
        onRecordActivity?.();
        onToast('Adobe Stock এন্ট্রি আপডেট হয়েছে!', 'success');
      } else {
        const created = await createAdobeTrackerEntry(userId, form);
        setEntries((prev) => [created, ...prev].sort((a, b) => b.date.localeCompare(a.date)));
        onRecordActivity?.();
        onToast('নতুন Adobe Stock ব্যাচ ট্র্যাকারে যোগ হয়েছে!', 'success');
      }
      resetForm();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'সেভ করা যায়নি।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (entry: AdobeTrackerEntry) => {
    setEditingId(entry.id);
    setForm({
      date: entry.date,
      batchName: entry.batchName,
      submittedCount: entry.submittedCount,
      approvedCount: entry.approvedCount,
      rejectedCount: entry.rejectedCount,
      downloads: entry.downloads,
      earningsUsd: entry.earningsUsd,
      status: entry.status,
      note: entry.note,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickAdjust = async (
    entry: AdobeTrackerEntry,
    patch: Partial<Pick<AdobeTrackerInput, 'approvedCount' | 'rejectedCount' | 'downloads'>>
  ) => {
    setBusyId(entry.id);
    try {
      const nextInput: AdobeTrackerInput = {
        date: entry.date,
        batchName: entry.batchName,
        submittedCount: entry.submittedCount,
        approvedCount: Math.max(0, patch.approvedCount ?? entry.approvedCount),
        rejectedCount: Math.max(0, patch.rejectedCount ?? entry.rejectedCount),
        downloads: Math.max(0, patch.downloads ?? entry.downloads),
        earningsUsd: entry.earningsUsd,
        status: entry.status,
        note: entry.note,
      };
      const updated = await updateAdobeTrackerEntry(userId, entry.id, nextInput);
      setEntries((prev) => prev.map((it) => (it.id === entry.id ? { ...it, ...updated } : it)));
      onRecordActivity?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে।', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (entry: AdobeTrackerEntry) => {
    setBusyId(entry.id);
    try {
      await deleteAdobeTrackerEntry(userId, entry.id);
      setEntries((prev) => prev.filter((it) => it.id !== entry.id));
      if (editingId === entry.id) resetForm();
      onToast(`"${entry.batchName}" মুছে ফেলা হয়েছে।`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'মুছতে সমস্যা হয়েছে।', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const rows = [
      [
        'Date',
        'Batch Name',
        'Submitted',
        'Approved',
        'Rejected',
        'Pending',
        'Downloads',
        'Earnings (USD)',
        'Status',
        'Note',
      ],
      ...entries.map((e) => [
        e.date,
        e.batchName,
        String(e.submittedCount),
        String(e.approvedCount),
        String(e.rejectedCount),
        String(e.pendingCount),
        String(e.downloads),
        e.earningsUsd.toFixed(2),
        e.status,
        e.note,
      ]),
    ];
    const body = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    downloadTextFile(body, `adobe-stock-tracker-${todayIso()}.csv`, 'text/csv;charset=utf-8;');
    onToast('Adobe Tracker CSV ডাউনলোড হয়েছে!', 'success');
  };

  const totals = useMemo(() => {
    let submitted = 0;
    let approved = 0;
    let rejected = 0;
    let pending = 0;
    let downloads = 0;
    let earningsUsd = 0;
    for (const e of entries) {
      submitted += e.submittedCount;
      approved += e.approvedCount;
      rejected += e.rejectedCount;
      pending += e.pendingCount;
      downloads += e.downloads;
      earningsUsd += e.earningsUsd;
    }
    const reviewed = approved + rejected;
    const approvalRate = reviewed > 0 ? Math.round((approved / reviewed) * 100) : 0;
    const earningsBdt = Math.round(earningsUsd * usdRate);
    return { submitted, approved, rejected, pending, downloads, earningsUsd, earningsBdt, approvalRate };
  }, [entries, usdRate]);

  const monthlySummary = useMemo(() => {
    const map = new Map<
      string,
      { month: string; submitted: number; approved: number; downloads: number; earnings: number }
    >();
    for (const e of entries) {
      const m = e.date.slice(0, 7);
      const curr = map.get(m) ?? { month: m, submitted: 0, approved: 0, downloads: 0, earnings: 0 };
      curr.submitted += e.submittedCount;
      curr.approved += e.approvedCount;
      curr.downloads += e.downloads;
      curr.earnings += e.earningsUsd;
      map.set(m, curr);
    }
    return Array.from(map.values())
      .sort((a, b) => b.month.localeCompare(a.month))
      .slice(0, 6);
  }, [entries]);

  const maxMonthlySubmitted = Math.max(1, ...monthlySummary.map((m) => m.submitted));

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (statusFilter === 'rejected' && e.rejectedCount === 0) return false;
      if (statusFilter !== 'all' && statusFilter !== 'rejected' && e.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.batchName.toLowerCase().includes(q) ||
        e.note.toLowerCase().includes(q) ||
        e.date.includes(q)
      );
    });
  }, [entries, searchQuery, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Sub-tab switcher: Live Portfolio Tracker vs Personal Income Log */}
      <div className="surface-card inline-flex flex-wrap items-center gap-1.5 rounded-xl p-1">
        <button
          type="button"
          onClick={() => setSubTab('live')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-all ${
            subTab === 'live'
              ? 'bg-gradient-to-r from-cyan-500/20 via-indigo-500/25 to-violet-500/25 border border-cyan-400/45 text-ink shadow-[0_0_14px_rgba(56,189,248,0.18)]'
              : 'text-ink-muted hover:text-ink border border-transparent'
          }`}
        >
          <Search className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
          লাইভ ডাউনলোড ট্র্যাকার (যেকোনো ID)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('log')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-all ${
            subTab === 'log'
              ? 'bg-gradient-to-r from-cyan-500/20 via-indigo-500/25 to-violet-500/25 border border-cyan-400/45 text-ink shadow-[0_0_14px_rgba(56,189,248,0.18)]'
              : 'text-ink-muted hover:text-ink border border-transparent'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" />
          আমার ইনকাম ও ব্যাচ লগ ({entries.length})
        </button>
      </div>

      {subTab === 'live' ? (
        <LiveAdobeTracker
          onBeforeRun={onBeforeRun}
          onQuotaUpdate={onQuotaUpdate}
          onQuotaExceeded={onQuotaExceeded}
          onRecordActivity={onRecordActivity}
          onToast={onToast}
        />
      ) : (
        <>
          {/* Top Header */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
            Adobe Stock Contributor Tracker
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            প্রতিদিনের সাবমিট, অ্যাপ্রুভ, রিজেক্ট, ডাউনলোড ও আয় (USD / BDT) ক্লাউডে সেভ করে রাখুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://contributor.stock.adobe.com/en/uploads"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-subtle border border-line hover:border-cyan-400/50 text-xs font-semibold text-ink transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
            Adobe Portal
          </a>
          <button
            type="button"
            onClick={handleImportFromWorkspace}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-subtle border border-line hover:border-violet-400/50 text-xs font-semibold text-ink cursor-pointer transition-colors"
          >
            <Import className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" />
            Tab 1 থেকে নিন ({sourceItems.length})
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={entries.length === 0}
            className="cosmic-cta inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl disabled:opacity-45 text-xs font-bold text-white cursor-pointer transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            CSV Export
          </button>
          <button
            type="button"
            onClick={() => void loadEntries()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-subtle border border-line hover:border-cyan-400/50 text-xs text-ink-muted hover:text-ink cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="surface-card rounded-xl p-4">
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span>মোট সাবমিট</span>
            <TrendingUp className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">
            {totals.submitted}
          </p>
          <p className="text-[11px] text-ink-muted mt-0.5">{entries.length} টি ব্যাচ</p>
        </div>

        <div className="surface-card rounded-xl border-emerald-500/35 p-4">
          <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-300">
            <span>অ্যাপ্রুভড</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
            {totals.approved}
          </p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            অ্যাপ্রুভাল রেট: <span className="text-emerald-700 dark:text-emerald-300 font-semibold">{totals.approvalRate}%</span>
          </p>
        </div>

        <div className="surface-card rounded-xl border-amber-500/35 p-4">
          <div className="flex items-center justify-between text-[11px] text-amber-700 dark:text-amber-300">
            <span>পেন্ডিং</span>
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-1">
            {totals.pending}
          </p>
          <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5 flex items-center gap-1">
            <XCircle className="w-3 h-3" /> রিজেক্ট: {totals.rejected}
          </p>
        </div>

        <div className="surface-card rounded-xl p-4">
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span>ডাউনলোড</span>
            <Download className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-300 mt-1">
            {totals.downloads}
          </p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            গড় আয়:{' '}
            {totals.downloads > 0
              ? `$${(totals.earningsUsd / totals.downloads).toFixed(2)}`
              : '$0.00'}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 surface-card rounded-xl border-cyan-400/40 p-4">
          <div className="flex items-center justify-between text-[11px] text-cyan-700 dark:text-cyan-300">
            <span>মোট আয়</span>
            <DollarSign className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">
            ${totals.earningsUsd.toFixed(2)}
          </p>
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted mt-0.5">
            <span className="font-mono text-emerald-700 dark:text-emerald-300">≈ {totals.earningsBdt.toLocaleString()}৳</span>
            <label className="inline-flex items-center gap-1 text-[10px]">
              1$=
              <input
                type="number"
                min={50}
                max={300}
                value={usdRate}
                onChange={(e) => setUsdRate(Math.max(1, Number(e.target.value) || 120))}
                className="w-11 rounded bg-surface border border-line px-1 py-0.5 text-[10px] font-mono text-ink"
              />
              ৳
            </label>
          </div>
        </div>
      </section>

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-ink">
            {editingId ? 'ব্যাচ এন্ট্রি এডিট করুন' : 'নতুন Adobe Stock ব্যাচ যোগ করুন'}
          </h3>
          {(editingId ||
            form.batchName ||
            form.submittedCount > 0 ||
            form.approvedCount > 0 ||
            form.rejectedCount > 0 ||
            form.downloads > 0 ||
            form.earningsUsd > 0 ||
            form.note) && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              {editingId ? 'বাতিল' : 'ফর্ম ক্লিয়ার'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-ink-muted mb-1">তারিখ</label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="w-full rounded-lg border border-line bg-surface-subtle px-2.5 py-2 text-xs text-ink"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-ink-muted mb-1">
              ব্যাচ / ক্যাটাগরি নাম *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={form.batchName}
              onChange={(e) => setForm((f) => ({ ...f, batchName: e.target.value }))}
              placeholder="যেমন: Ramazan Vector Icons #1"
              className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-ink-muted mb-1">সাবমিট</label>
            <input
              type="number"
              min={0}
              value={form.submittedCount}
              onChange={(e) =>
                setForm((f) => ({ ...f, submittedCount: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-lg border border-line bg-surface-subtle px-2.5 py-2 text-xs font-mono text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mb-1">অ্যাপ্রুভড</label>
            <input
              type="number"
              min={0}
              value={form.approvedCount}
              onChange={(e) =>
                setForm((f) => ({ ...f, approvedCount: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-lg border border-line bg-surface-subtle px-2.5 py-2 text-xs font-mono text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-rose-700 dark:text-rose-300 mb-1">রিজেক্টেড</label>
            <input
              type="number"
              min={0}
              value={form.rejectedCount}
              onChange={(e) =>
                setForm((f) => ({ ...f, rejectedCount: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-lg border border-line bg-surface-subtle px-2.5 py-2 text-xs font-mono text-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-accent-text mb-1">ডাউনলোড</label>
            <input
              type="number"
              min={0}
              value={form.downloads}
              onChange={(e) =>
                setForm((f) => ({ ...f, downloads: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-lg border border-line bg-surface-subtle px-2.5 py-2 text-xs font-mono text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mb-1">আয় (USD $)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.earningsUsd}
              onChange={(e) =>
                setForm((f) => ({ ...f, earningsUsd: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-lg border border-line bg-surface-subtle px-2.5 py-2 text-xs font-mono text-ink"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[11px] font-semibold text-ink-muted mb-1">
              নোট / রিজেক্টের কারণ (ঐচ্ছিক)
            </label>
            <input
              type="text"
              maxLength={300}
              value={form.note || ''}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder="যেমন: 2টি Quality issues এর জন্য রিজেক্ট"
              className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs text-ink"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-ink text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'সেভ হচ্ছে...' : editingId ? 'আপডেট করুন' : 'যোগ করুন'}
            </button>
          </div>
        </div>
      </form>

      {/* Monthly Mini Summary */}
      {monthlySummary.length > 0 && (
        <section className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
          <h3 className="text-xs font-bold text-ink">মাসিক সারসংক্ষেপ</h3>
          <div className="space-y-2">
            {monthlySummary.map((m) => (
              <div key={m.month} className="grid grid-cols-12 items-center gap-2 text-xs">
                <span className="col-span-3 sm:col-span-2 font-mono text-ink-muted">{m.month}</span>
                <div className="col-span-5 sm:col-span-6 h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(4, Math.round((m.submitted / maxMonthlySubmitted) * 100))}%` }}
                  />
                </div>
                <span className="col-span-4 text-right font-mono tabular-nums text-[11px] text-ink">
                  {m.submitted}↑ · <span className="text-emerald-700 dark:text-emerald-300">{m.approved}✓</span> ·{' '}
                  <span className="text-accent-text">${m.earnings.toFixed(2)}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ব্যাচ নাম, তারিখ বা নোট খুঁজুন..."
            className="w-full rounded-lg bg-surface border border-line pl-8 pr-3 py-1.5 text-xs text-ink"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'all', label: 'সব' },
              { id: 'pending', label: 'পেন্ডিং' },
              { id: 'reviewing', label: 'চলমান' },
              { id: 'completed', label: 'সম্পন্ন' },
              { id: 'rejected', label: 'রিজেক্ট আছে' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1 rounded-md border cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-accent-soft border-accent text-ink font-semibold'
                  : 'bg-surface border-line text-ink-muted hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
          {(searchQuery.trim() || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              ক্লিয়ার
            </button>
          )}
        </div>
      </div>

      {/* Entries List */}
      {loading ? (
        <div className="rounded-xl border border-line bg-surface py-10 text-center text-xs text-ink-muted">
          Adobe Stock ট্র্যাকার লোড হচ্ছে...
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface/80 py-10 text-center text-xs text-ink-muted">
          এখনো কোনো ট্র্যাকার এন্ট্রি নেই। উপরে থেকে নতুন ব্যাচ যোগ করুন বা <strong>Tab 1 থেকে নিন</strong> চাপুন।
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleEntries.map((entry) => {
            const busy = busyId === entry.id;
            const statusClass =
              entry.status === 'completed'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                : entry.status === 'reviewing'
                  ? 'bg-accent-soft text-accent-text border-accent/40'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40';
            const statusLabel =
              entry.status === 'completed'
                ? 'COMPLETED'
                : entry.status === 'reviewing'
                  ? 'REVIEWING'
                  : 'PENDING';

            return (
              <div
                key={entry.id}
                className="rounded-xl border border-line bg-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-muted">{entry.date}</span>
                    <span className="text-sm font-bold text-ink truncate">
                      {entry.batchName}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusClass}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                    <span className="text-ink-muted">
                      সাবমিট: <strong className="text-ink">{entry.submittedCount}</strong>
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-300">
                      অ্যাপ্রুভড: <strong>{entry.approvedCount}</strong>
                    </span>
                    <span className="text-amber-700 dark:text-amber-300">
                      পেন্ডিং: <strong>{entry.pendingCount}</strong>
                    </span>
                    <span className="text-rose-700 dark:text-rose-300">
                      রিজেক্ট: <strong>{entry.rejectedCount}</strong>
                    </span>
                    <span className="text-accent-text">
                      ডাউনলোড: <strong>{entry.downloads}</strong>
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                      ${entry.earningsUsd.toFixed(2)}
                    </span>
                  </div>
                  {entry.note && <p className="text-[11px] text-ink-muted">{entry.note}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleQuickAdjust(entry, { approvedCount: entry.approvedCount + 1 })
                    }
                    className="px-2 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                  >
                    +1 অ্যাপ্রুভ
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleQuickAdjust(entry, { rejectedCount: entry.rejectedCount + 1 })
                    }
                    className="px-2 py-1 rounded-md bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                  >
                    +1 রিজেক্ট
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleQuickAdjust(entry, { downloads: entry.downloads + 1 })
                    }
                    className="px-2 py-1 rounded-md bg-accent-soft border border-accent/45 text-accent-text hover:bg-accent-soft-hover disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                  >
                    +1 সেল
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStartEdit(entry)}
                    title="এডিট"
                    className="p-1.5 rounded-md bg-surface-subtle border border-line text-ink-muted hover:text-accent-text cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(entry)}
                    title="মুছুন"
                    className="p-1.5 rounded-md bg-surface-subtle border border-line text-ink-muted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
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
