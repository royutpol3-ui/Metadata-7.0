import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  adminCreatePassKey,
  adminDeletePassKey,
  adminDisablePassKey,
  adminGrantUserPro,
  adminGrantUserVideoPro,
  adminListPassKeys,
  adminListUsers,
  adminResetUserDailyQuota,
  adminRestoreUsedPassKey,
  adminRevokeUserPro,
  adminRevokeUserVideoPro,
  adminUpdatePassKeyStatus,
  getRemainingProDays,
  getRemainingVideoProDays,
  PassKeyRecord,
  PaymentSettings,
  PRO_ONE_MONTH_DAYS,
  PRO_SIX_MONTH_DAYS,
  PRO_SIX_MONTH_PRICE_BDT,
  PRO_VIDEO_DEFAULT_DAYS,
  PRO_VIDEO_DEFAULT_PRICE_BDT,
  savePaymentSettings,
  UserProfile,
} from '../services/accountService';
import {
  clampDurationDays,
  clampPriceBdt,
  isLikelyVideoPassKey,
  resolvePassKeyType,
  resolveVideoDurationDays,
  resolveVideoPriceBdt,
} from '../utils/paymentPricing';
import { copyTextToClipboard } from '../utils/csvExporter';

interface OwnerAdminModalProps {
  open: boolean;
  onClose: () => void;
  adminUid: string;
  paymentSettings: PaymentSettings;
  onPaymentSettingsUpdated: (next: PaymentSettings) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type AdminTab = 'keys' | 'users' | 'payment';

export function OwnerAdminModal({
  open,
  onClose,
  adminUid,
  paymentSettings,
  onPaymentSettingsUpdated,
  onToast,
}: OwnerAdminModalProps) {
  const [tab, setTab] = useState<AdminTab>('keys');
  const [keys, setKeys] = useState<PassKeyRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);

  // New pass-key form
  const [keyPlan, setKeyPlan] = useState<'1m' | '6m' | 'video'>('1m');
  const [noteInput, setNoteInput] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [keyFilter, setKeyFilter] = useState<'all' | 'active' | 'used' | 'revoked'>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  // Payment settings form
  const [bkash, setBkash] = useState(paymentSettings.bkashNumber);
  const [nagad, setNagad] = useState(paymentSettings.nagadNumber);
  const [rocket, setRocket] = useState(paymentSettings.rocketNumber);
  const [priceBdt, setPriceBdt] = useState(String(paymentSettings.priceBdt));
  const [durationDays, setDurationDays] = useState(String(paymentSettings.durationDays));
  const [videoPriceBdt, setVideoPriceBdt] = useState(
    String(resolveVideoPriceBdt(paymentSettings))
  );
  const [videoDurationDays, setVideoDurationDays] = useState(
    String(resolveVideoDurationDays(paymentSettings))
  );
  const [contactNote, setContactNote] = useState(paymentSettings.contactNote);
  const [whatsappNumber, setWhatsappNumber] = useState(paymentSettings.whatsappNumber ?? '');
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setBkash(paymentSettings.bkashNumber);
    setNagad(paymentSettings.nagadNumber);
    setRocket(paymentSettings.rocketNumber);
    setPriceBdt(String(paymentSettings.priceBdt));
    setDurationDays(String(paymentSettings.durationDays));
    setVideoPriceBdt(String(resolveVideoPriceBdt(paymentSettings)));
    setVideoDurationDays(String(resolveVideoDurationDays(paymentSettings)));
    setContactNote(paymentSettings.contactNote);
    setWhatsappNumber(paymentSettings.whatsappNumber ?? '');
  }, [paymentSettings]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [keyList, userList] = await Promise.all([
        adminListPassKeys(),
        adminListUsers(),
      ]);
      setKeys(keyList);
      setUsers(userList);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'অ্যাডমিন ডাটা লোড করা যায়নি।',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (!open) return;
    void loadData();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, loadData]);

  if (!open) return null;

  const regularPriceNum = clampPriceBdt(priceBdt, 99);
  const regularDaysNum = clampDurationDays(durationDays, PRO_ONE_MONTH_DAYS);
  const videoPriceNum = clampPriceBdt(videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT);
  const videoDaysNum = clampDurationDays(videoDurationDays, PRO_VIDEO_DEFAULT_DAYS);

  const selectedKeyDays =
    keyPlan === '6m'
      ? PRO_SIX_MONTH_DAYS
      : keyPlan === 'video'
        ? videoDaysNum
        : regularDaysNum;
  const selectedKeyPrice =
    keyPlan === '6m'
      ? PRO_SIX_MONTH_PRICE_BDT
      : keyPlan === 'video'
        ? videoPriceNum
        : regularPriceNum;

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const passType = keyPlan === 'video' ? 'video' : 'metadata';
      const created = await adminCreatePassKey(
        adminUid,
        noteInput,
        selectedKeyPrice,
        customCode.trim() || undefined,
        selectedKeyDays,
        passType
      );
      setKeys((prev) => [created, ...prev]);
      setNoteInput('');
      setCustomCode('');
      await copyTextToClipboard(created.code);
      setCopiedCode(created.code);
      window.setTimeout(() => setCopiedCode(null), 2000);
      const planLabel = keyPlan === 'video' ? 'ভিডিও প্রো' : keyPlan === '6m' ? '৬ মাস প্রো' : 'মেটাডেটা প্রো';
      onToast(
        `নতুন ${planLabel} — ${created.durationDays} দিনের (${created.priceBdt}৳) পাস-কি তৈরি ও কপি হয়েছে: ${created.code}`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'পাস-কি তৈরি হয়নি।', 'error');
    }
  };

  const handleCopyMessage = async (k: PassKeyRecord) => {
    const isVideoKey =
      k.passType === 'video' ||
      (!k.passType && isLikelyVideoPassKey(k.priceBdt, k.durationDays, regularPriceNum));
    const planText = isVideoKey
      ? 'শুধু ভিডিও প্রো (আনলিমিটেড 4K ভিডিও)'
      : 'মেটাডেটা প্রো (মাসে ৫টি ভিডিও ফ্রি)';
    const durationText = k.durationDays >= 180 ? `৬ মাস (${k.durationDays} দিন)` : `${k.durationDays} দিন`;
    const msg = `ধন্যবাদ! Roy Metadata Pro-এর ${durationText} ${planText} অ্যাক্টিভেশন পাস-কি (${k.priceBdt}৳):\n\nPass-Key: ${k.code}\n\nব্যবহারের নিয়ম:\n১) সাইটে আপনার Google/ইমেইল দিয়ে লগইন করুন।\n২) উপরে "প্রো মোড" বাটনে ক্লিক করুন।\n৩) এই পাস-কি বসিয়ে "আনলক করুন" চাপুন।\n\n(এই কি টি একবারই ব্যবহারযোগ্য এবং ${durationText} চলবে।)`;
    const ok = await copyTextToClipboard(msg);
    if (ok) onToast('কাস্টমারকে পাঠানোর মেসেজ কপি হয়েছে!', 'success');
  };

  const handleCopyCode = async (code: string) => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopiedCode(code);
      onToast(`পাস-কি কপি হয়েছে: ${code}`, 'success');
      window.setTimeout(() => setCopiedCode(null), 1500);
    }
  };

  const handleDisableKey = async (k: PassKeyRecord) => {
    setBusyCode(k.code);
    try {
      const result = await adminDisablePassKey(k);
      setKeys((prev) => prev.map((x) => (x.code === k.code ? { ...x, status: 'revoked' } : x)));
      if (result.downgradedUser) {
        setUsers((prev) =>
          prev.map((u) =>
            u.uid === k.usedByUid ? { ...u, plan: 'free', proExpiresAt: null } : u
          )
        );
        onToast(
          `পাস-কি ${k.code} ডিজেবল করা হয়েছে এবং ${result.targetEmail || 'ইউজারের'} প্রো অ্যাক্সেস সাথে সাথে বন্ধ হয়েছে!`,
          'info'
        );
      } else if (result.activeNewerKey) {
        onToast(
          `পাস-কি ${k.code} ডিজেবল হয়েছে (ইউজার ${result.targetEmail || ''} নতুন অন্য একটি কোডে প্রো চালাচ্ছেন)।`,
          'info'
        );
      } else {
        onToast(`পাস-কি ${k.code} ডিজেবল করা হয়েছে — আর ব্যবহার করা যাবে না।`, 'info');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ডিজেবল করা যায়নি।', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  const handleEnableKey = async (k: PassKeyRecord) => {
    setBusyCode(k.code);
    try {
      if (!k.usedByUid) {
        await adminUpdatePassKeyStatus(k.code, 'active');
        setKeys((prev) => prev.map((x) => (x.code === k.code ? { ...x, status: 'active' } : x)));
        onToast(`পাস-কি ${k.code} আবার চালু করা হয়েছে!`, 'success');
      } else {
        const restoreDays = Math.max(1, Number(k.durationDays) || PRO_ONE_MONTH_DAYS);
        await adminRestoreUsedPassKey(k, restoreDays);
        onToast(
          `পাস-কি ${k.code} পুনরায় চালু হয়েছে এবং ${k.usedByEmail || 'ইউজারকে'} ${restoreDays} দিনের প্রো দেওয়া হয়েছে।`,
          'success'
        );
        void loadData();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'চালু করা যায়নি।', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  const handleDeleteKey = async (code: string) => {
    setBusyCode(code);
    try {
      await adminDeletePassKey(code);
      setKeys((prev) => prev.filter((x) => x.code !== code));
      onToast(`পাস-কি ${code} মুছে ফেলা হয়েছে।`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'মুছতে সমস্যা হয়েছে।', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const next: PaymentSettings = {
        bkashNumber: bkash.trim(),
        nagadNumber: nagad.trim(),
        rocketNumber: rocket.trim(),
        priceBdt: clampPriceBdt(priceBdt, 99),
        durationDays: clampDurationDays(durationDays, PRO_ONE_MONTH_DAYS),
        videoPriceBdt: clampPriceBdt(videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT),
        videoDurationDays: clampDurationDays(videoDurationDays, PRO_VIDEO_DEFAULT_DAYS),
        contactNote: contactNote.trim(),
        whatsappNumber: whatsappNumber.trim(),
      };
      await savePaymentSettings(next);
      onPaymentSettingsUpdated(next);
      onToast('পেমেন্ট তথ্য, ভিডিও রেট ও WhatsApp নম্বর সেভ হয়েছে!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'সেভ করা যায়নি।', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredKeys = keys.filter((k) => keyFilter === 'all' || k.status === keyFilter);
  const activeKeyCount = keys.filter((k) => k.status === 'active').length;
  const usedKeyCount = keys.filter((k) => k.status === 'used').length;
  const revokedKeyCount = keys.filter((k) => k.status === 'revoked').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-surface border border-line rounded-2xl shadow-lg overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line bg-accent-soft">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-accent-text" />
            <div>
              <h2 className="text-base font-bold text-ink">ওনার অ্যাডমিন প্যানেল</h2>
              <p className="text-[11px] text-ink-muted">
                ৩০ দিন, ৬ মাস ({PRO_SIX_MONTH_PRICE_BDT}৳) ও ভিডিও প্রো ({videoPriceNum}৳) পাস-কি, ইউজার ও পেমেন্ট সেটিংস
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-line hover:border-accent text-xs text-ink cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              রিফ্রেশ
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-line bg-surface overflow-x-auto">
          {[
            {
              id: 'keys' as const,
              label: `পাস-কি (${activeKeyCount} ফ্রি / ${usedKeyCount} ব্যবহৃত / ${revokedKeyCount} ডিজেবল)`,
              icon: KeyRound,
            },
            { id: 'users' as const, label: `ইউজার (${users.length})`, icon: Users },
            { id: 'payment' as const, label: 'পেমেন্ট নম্বর সেটিংস', icon: Settings2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-accent text-accent-ink'
                    : 'bg-surface-subtle text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'keys' && (
            <>
              <form
                onSubmit={handleGenerateKey}
                className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-ink-muted mr-1">প্ল্যান:</span>
                  <button
                    type="button"
                    onClick={() => setKeyPlan('1m')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      keyPlan === '1m'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-surface border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    ১ মাস ({regularDaysNum} দিন) — {regularPriceNum}৳
                  </button>
                  <button
                    type="button"
                    onClick={() => setKeyPlan('6m')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      keyPlan === '6m'
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-surface border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    ৬ মাস ({PRO_SIX_MONTH_DAYS} দিন) — {PRO_SIX_MONTH_PRICE_BDT}৳
                  </button>
                  <button
                    type="button"
                    onClick={() => setKeyPlan('video')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      keyPlan === 'video'
                        ? 'bg-amber-500 text-[#1c1300] border-amber-500'
                        : 'bg-surface border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
                    }`}
                  >
                    ভিডিও প্রো ({videoDaysNum} দিন) — {videoPriceNum}৳
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                      কাস্টমারের নাম / TrxID নোট
                    </label>
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="যেমন: Rahim - bKash TRX123"
                      className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                      কাস্টম কোড (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={customCode}
                      onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                      placeholder="ফাঁকা রাখলে অটো তৈরি হবে"
                      className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs font-mono uppercase text-ink"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      নতুন {selectedKeyDays} দিনের পাস-কি তৈরি
                    </button>
                  </div>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(['all', 'active', 'used', 'revoked'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setKeyFilter(f)}
                    className={`px-3 py-1 rounded-md border cursor-pointer ${
                      keyFilter === f
                        ? 'bg-accent-soft border-accent text-ink font-semibold'
                        : 'bg-surface-subtle border-line text-ink-muted'
                    }`}
                  >
                    {f === 'all' ? 'সব' : f === 'active' ? 'সক্রিয়' : f === 'used' ? 'ব্যবহৃত' : 'ডিজেবল'}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {filteredKeys.length === 0 ? (
                  <p className="text-center text-xs text-ink-muted py-8">
                    কোনো পাস-কি নেই। উপরে থেকে নতুন ১ মাস বা ৬ মাসের পাস-কি তৈরি করুন।
                  </p>
                ) : (
                  filteredKeys.map((k) => (
                    <div
                      key={k.code}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/70 p-3.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-ink tracking-wide">
                            {k.code}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                              k.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                : k.status === 'used'
                                  ? 'bg-accent-soft text-accent-text border-accent/40'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40'
                            }`}
                          >
                            {k.status === 'active' ? 'READY' : k.status === 'used' ? 'USED' : 'DISABLED'}
                          </span>
                          <span className="text-[11px] text-ink-muted">
                            {k.durationDays} দিন • {k.priceBdt}৳
                          </span>
                          {(resolvePassKeyType(k) === 'video' ||
                            (!k.passType && isLikelyVideoPassKey(k.priceBdt, k.durationDays, regularPriceNum))) && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40">
                              VIDEO PRO
                            </span>
                          )}
                        </div>
                        {k.note && (
                          <p className="text-[11px] text-ink-muted truncate">নোট: {k.note}</p>
                        )}
                        {k.usedByEmail && (
                          <p
                            className={`text-[11px] ${
                              k.status === 'revoked' ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            ব্যবহারকারী: {k.usedByEmail}
                            {k.usedAt ? ` • ${k.usedAt.toDate().toLocaleDateString('bn-BD')}` : ''}
                            {k.status === 'revoked' ? ' • ডিজেবল করা হয়েছে' : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(k.code)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line hover:border-accent text-[11px] text-ink cursor-pointer"
                        >
                          {copiedCode === k.code ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          কোড
                        </button>
                        {k.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(k)}
                            className="px-2.5 py-1.5 rounded-lg bg-accent-soft hover:bg-accent-soft-hover text-[11px] text-ink font-medium cursor-pointer"
                          >
                            মেসেজ কপি
                          </button>
                        )}
                        {k.status !== 'revoked' ? (
                          <button
                            type="button"
                            disabled={busyCode === k.code}
                            onClick={() => handleDisableKey(k)}
                            title={
                              k.status === 'used'
                                ? 'কোড ডিজেবল ও ব্যবহারকারীর প্রো অ্যাক্সেস বন্ধ করুন'
                                : 'কোডটি ডিজেবল করুন যাতে কেউ ব্যবহার করতে না পারে'
                            }
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white disabled:opacity-50 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            <Ban className="w-3 h-3" />
                            {busyCode === k.code
                              ? 'বন্ধ হচ্ছে...'
                              : k.status === 'used'
                                ? 'ডিজেবল (প্রো বন্ধ)'
                                : 'ডিজেবল'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyCode === k.code}
                            onClick={() => handleEnableKey(k)}
                            title={
                              k.usedByUid
                                ? `আবার চালু করে ইউজারকে ${k.durationDays || 30} দিনের প্রো দিন`
                                : 'কোডটি আবার ব্যবহারের জন্য চালু করুন'
                            }
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white disabled:opacity-50 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {busyCode === k.code
                              ? 'চালু হচ্ছে...'
                              : k.usedByUid
                                ? 'আবার প্রো দিন'
                                : 'চালু করুন'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyCode === k.code}
                          onClick={() => handleDeleteKey(k.code)}
                          title="মুছুন"
                          className="p-1.5 rounded-lg bg-surface border border-line text-ink-muted hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {tab === 'users' && (
            <div className="space-y-2">
              {users.length === 0 ? (
                <p className="text-center text-xs text-ink-muted py-8">এখনো কোনো ইউজার লগইন করেনি।</p>
              ) : (
                users.map((u) => {
                  const days = getRemainingProDays(u);
                  const videoDays = getRemainingVideoProDays(u);
                  const isPro = u.plan === 'pro' && days > 0;
                  const isVideoPro = u.videoPlan === 'pro' && videoDays > 0;
                  return (
                    <div
                      key={u.uid}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/70 p-3.5"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-ink truncate">
                            {u.displayName}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                              isPro
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                : 'bg-surface border-line text-ink-muted'
                            }`}
                          >
                            {isPro ? `PRO (${days} দিন)` : 'META FREE'}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                              isVideoPro
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                                : 'bg-surface border-line text-ink-muted'
                            }`}
                          >
                            {isVideoPro ? `VIDEO PRO (${videoDays} দিন)` : 'VIDEO FREE'}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-ink-muted truncate">{u.email}</p>
                        <p className="text-[11px] text-ink-muted tabular-nums">
                          আজকের কাজ: <span className="text-ink">{u.dailyUsageCount}/10</span> • ভিডিও (মাস):{' '}
                          <span className="text-ink">{u.monthlyVideoCount ?? 0}/5</span> • মোট:{' '}
                          <span className="text-ink">{u.totalJobsCompleted}</span>
                          {u.lastPassKeyCode ? ` • প্রো কি: ${u.lastPassKeyCode}` : ''}
                          {u.lastVideoPassKeyCode ? ` • ভিডিও কি: ${u.lastVideoPassKeyCode}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminGrantUserPro(u.uid, 30);
                              onToast(`${u.email}-কে ৩০ দিনের মেটাডেটা প্রো দেওয়া হয়েছে।`, 'success');
                              void loadData();
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'প্রো চালু করা যায়নি।',
                                'error'
                              );
                            }
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Crown className="w-3 h-3" />
                          +৩০ দিন প্রো
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminGrantUserPro(u.uid, PRO_SIX_MONTH_DAYS);
                              onToast(`${u.email}-কে ৬ মাসের মেটাডেটা প্রো দেওয়া হয়েছে।`, 'success');
                              void loadData();
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'প্রো চালু করা যায়নি।',
                                'error'
                              );
                            }
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600/20 border border-violet-500/40 text-violet-700 dark:text-violet-300 hover:bg-violet-600 hover:text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Crown className="w-3 h-3" />
                          +৬ মাস প্রো
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminGrantUserVideoPro(u.uid, videoDaysNum);
                              onToast(`${u.email}-কে ${videoDaysNum} দিনের ভিডিও প্রো দেওয়া হয়েছে।`, 'success');
                              void loadData();
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'ভিডিও প্রো চালু করা যায়নি।',
                                'error'
                              );
                            }
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500 hover:text-[#1c1300] text-[11px] font-semibold cursor-pointer"
                        >
                          +ভিডিও প্রো
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminResetUserDailyQuota(u.uid);
                              onToast(`${u.email}-এর আজকের ও মাসিক ভিডিও লিমিট রিসেট হয়েছে।`, 'info');
                              void loadData();
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'লিমিট রিসেট করা যায়নি।',
                                'error'
                              );
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-ink-muted hover:text-ink text-[11px] cursor-pointer"
                        >
                          লিমিট রিসেট
                        </button>
                        {isPro && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminRevokeUserPro(u.uid);
                                onToast(`${u.email}-এর মেটাডেটা প্রো বন্ধ হয়েছে।`, 'info');
                                void loadData();
                              } catch (err) {
                                onToast(
                                  err instanceof Error ? err.message : 'বন্ধ করা যায়নি।',
                                  'error'
                                );
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] cursor-pointer"
                          >
                            প্রো বন্ধ
                          </button>
                        )}
                        {isVideoPro && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminRevokeUserVideoPro(u.uid);
                                onToast(`${u.email}-এর ভিডিও প্রো বন্ধ হয়েছে।`, 'info');
                                void loadData();
                              } catch (err) {
                                onToast(
                                  err instanceof Error ? err.message : 'ভিডিও বন্ধ করা যায়নি।',
                                  'error'
                                );
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] cursor-pointer"
                          >
                            ভিডিও বন্ধ
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'payment' && (
            <form onSubmit={handleSavePayment} className="space-y-4 max-w-lg">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-pink-600 dark:text-pink-400 mb-1">
                    বিকাশ নম্বর (bKash)
                  </label>
                  <input
                    type="text"
                    value={bkash}
                    onChange={(e) => setBkash(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-orange-600 dark:text-orange-400 mb-1">
                    নগদ নম্বর (Nagad)
                  </label>
                  <input
                    type="text"
                    value={nagad}
                    onChange={(e) => setNagad(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-violet-600 dark:text-violet-400 mb-1">
                    রকেট নম্বর (Rocket)
                  </label>
                  <input
                    type="text"
                    value={rocket}
                    onChange={(e) => setRocket(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs font-mono text-ink"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-ink-muted mb-1">
                      প্রো মূল্য (৳)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      value={priceBdt}
                      onChange={(e) => setPriceBdt(e.target.value)}
                      className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs font-mono text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink-muted mb-1">
                      প্রো মেয়াদ (দিন)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={durationDays}
                      onChange={(e) => setDurationDays(e.target.value)}
                      className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs font-mono text-ink"
                    />
                  </div>
                </div>
              </div>

              {/* Separate Higher Rate Box for Video Generation (Super Pro) */}
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5">
                <div>
                  <p className="text-xs font-bold text-ink">
                    ভিডিও প্রো / Super Pro রেট (আলাদা বেশি পেমেন্ট)
                  </p>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    সাধারণ প্রো রেট ({regularPriceNum}৳) আগের মতই থাকবে। আনলিমিটেড 4K ভিডিও বানানোর জন্য এখানে আলাদা বেশি মূল্য সেট করুন।
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-amber-800 dark:text-amber-300 mb-1">
                      ভিডিও প্ল্যান মূল্য (৳)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      value={videoPriceBdt}
                      onChange={(e) => setVideoPriceBdt(e.target.value)}
                      placeholder={String(PRO_VIDEO_DEFAULT_PRICE_BDT)}
                      className="w-full rounded-lg border border-amber-500/40 bg-surface px-3 py-2 text-xs font-mono text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-amber-800 dark:text-amber-300 mb-1">
                      ভিডিও মেয়াদ (দিন)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={videoDurationDays}
                      onChange={(e) => setVideoDurationDays(e.target.value)}
                      placeholder={String(PRO_VIDEO_DEFAULT_DAYS)}
                      className="w-full rounded-lg border border-amber-500/40 bg-surface px-3 py-2 text-xs font-mono text-ink"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                  হোয়াটসঅ্যাপ হেল্প নম্বর (WhatsApp Help)
                </label>
                <input
                  type="text"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="যেমন: 017XXXXXXXX অথবা +88017XXXXXXXX"
                  className="w-full rounded-lg border border-emerald-500/40 bg-surface-subtle px-3 py-2 text-xs font-mono text-ink"
                />
                <p className="text-[10.5px] text-ink-muted mt-1">
                  এখানে নম্বর দিলে ইউজাররা প্রো ইনফো-এর পাশে থাকা Help বাটন থেকে সরাসরি আপনার WhatsApp-এ মেসেজ দিতে পারবে।
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1">
                  কাস্টমারদের জন্য নির্দেশনা / পেমেন্ট নোট
                </label>
                <textarea
                  rows={3}
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs text-ink"
                />
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-60 text-accent-ink text-xs font-bold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingSettings ? 'সেভ হচ্ছে...' : 'পেমেন্ট সেটিংস সেভ করুন'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
