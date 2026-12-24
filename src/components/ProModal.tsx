import { useEffect, useState } from 'react';
import { Check, Copy, Crown, KeyRound, ShieldCheck, X } from 'lucide-react';
import {
  getEffectiveUsedToday,
  getEffectiveUsedVideosThisMonth,
  getRemainingProDays,
  isProCurrentlyActive,
  PaymentSettings,
  PRO_SIX_MONTH_DAYS,
  PRO_SIX_MONTH_PRICE_BDT,
  UserProfile,
} from '../services/accountService';
import { DAILY_FREE_LIMIT, MONTHLY_FREE_VIDEO_LIMIT } from '../services/firebase';
import { copyTextToClipboard } from '../utils/csvExporter';

interface ProModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  isAdmin: boolean;
  paymentSettings: PaymentSettings;
  initialPlan?: '1m' | '6m';
  onRedeemKey: (code: string) => Promise<void>;
  onOpenAdmin?: () => void;
  onOpenPricing?: () => void;
  onCopyFeedback: (msg: string) => void;
}

export function ProModal({
  open,
  onClose,
  profile,
  isAdmin,
  paymentSettings,
  initialPlan = '1m',
  onRedeemKey,
  onOpenAdmin,
  onOpenPricing,
  onCopyFeedback,
}: ProModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<'1m' | '6m'>(initialPlan);
  const [passKey, setPassKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPlan(initialPlan);
    }
  }, [open, initialPlan]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const oneMonthPrice = Number(paymentSettings.priceBdt) || 99;
  const oneMonthDays = Number(paymentSettings.durationDays) || 30;
  const sixMonthSavings = Math.max(0, oneMonthPrice * 6 - PRO_SIX_MONTH_PRICE_BDT);
  const activePlanPrice = selectedPlan === '6m' ? PRO_SIX_MONTH_PRICE_BDT : oneMonthPrice;
  const activePlanDays = selectedPlan === '6m' ? PRO_SIX_MONTH_DAYS : oneMonthDays;
  const activePlanLabel = selectedPlan === '6m' ? '৬ মাস' : '১ মাস';

  const proActive = isProCurrentlyActive(profile, isAdmin);
  const remainingDays = getRemainingProDays(profile);
  const usedToday = getEffectiveUsedToday(profile);
  const usedVideosThisMonth = getEffectiveUsedVideosThisMonth(profile);

  const handleCopy = async (label: string, value: string) => {
    if (!value) return;
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedField(label);
      onCopyFeedback(`${label} নম্বর কপি হয়েছে: ${value}`);
      window.setTimeout(() => setCopiedField(null), 1600);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = passKey.trim().toUpperCase();
    if (!cleaned) {
      setError('অনুগ্রহ করে আপনার ১ মাস বা ৬ মাসের পাস-কি লিখুন।');
      return;
    }
    setSubmitting(true);
    try {
      await onRedeemKey(cleaned);
      setPassKey('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পাস-কি যাচাই করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-surface border border-line rounded-2xl p-5 sm:p-6 shadow-lg space-y-4 animate-scale-in">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
              <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h2 id="pro-modal-title" className="text-base font-bold text-ink">
                প্রো মোড অ্যাক্টিভেশন ({activePlanPrice}৳ / {activePlanDays} দিন)
              </h2>
              <p className="text-[11px] text-ink-muted">
                আনলিমিটেড AI মেটাডেটা + প্রম্পট + কোনো API ঝামেলা নেই
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account Status */}
        <div className="rounded-xl border border-line bg-surface-subtle p-3.5 space-y-2 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-ink-muted">ইমেইল:</span>
            <span className="font-mono text-ink truncate max-w-[220px]">
              {profile?.email || '—'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-muted">বর্তমান প্ল্যান:</span>
            <span
              className={`font-bold ${
                isAdmin
                  ? 'text-accent-text'
                  : proActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isAdmin
                ? 'অ্যাডমিন / ওনার (আনলিমিটেড)'
                : proActive
                  ? `প্রো মোড (${remainingDays} দিন বাকি)`
                  : `ফ্রি (দিনে ${DAILY_FREE_LIMIT}টি কাজ · মাসে ${MONTHLY_FREE_VIDEO_LIMIT}টি ভিডিও)`}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-muted">আজকের AI কাজ:</span>
            <span className="font-mono font-semibold text-ink tabular-nums">
              {proActive ? 'Unlimited' : `${usedToday} / ${DAILY_FREE_LIMIT}`}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-muted">এই মাসের ভিডিও:</span>
            <span className="font-mono font-semibold text-ink tabular-nums">
              {proActive ? 'Unlimited' : `${usedVideosThisMonth} / ${MONTHLY_FREE_VIDEO_LIMIT}`}
            </span>
          </div>
          {!isAdmin && profile?.proExpiresAt && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">মেয়াদ শেষ:</span>
              <span className="font-mono text-ink">
                {profile.proExpiresAt.toDate().toLocaleDateString('bn-BD')}
              </span>
            </div>
          )}
        </div>

        {/* Plan Selection (1 Month vs 6 Months) */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink">প্ল্যান বেছে নিন:</p>
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Subscription plan">
            <button
              type="button"
              role="radio"
              aria-checked={selectedPlan === '1m'}
              onClick={() => setSelectedPlan('1m')}
              className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                selectedPlan === '1m'
                  ? 'border-indigo-500 bg-indigo-500/12 ring-1 ring-indigo-500/40'
                  : 'border-line bg-surface-subtle hover:border-line-strong'
              }`}
            >
              <div className="text-[11px] font-semibold text-ink-muted">১ মাস ({oneMonthDays} দিন)</div>
              <div className="mt-1 text-lg font-bold text-ink tabular-nums">{oneMonthPrice}৳</div>
              <div className="text-[10px] text-ink-muted mt-0.5">মাসিক পাস-কি</div>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={selectedPlan === '6m'}
              onClick={() => setSelectedPlan('6m')}
              className={`relative rounded-xl border p-3 text-left transition-all cursor-pointer ${
                selectedPlan === '6m'
                  ? 'border-violet-500 bg-violet-500/14 ring-1 ring-violet-500/40'
                  : 'border-line bg-surface-subtle hover:border-line-strong'
              }`}
            >
              {sixMonthSavings > 0 && (
                <span className="absolute -top-2 right-2 rounded-full bg-amber-500 text-[#1c1300] px-1.5 py-0.5 text-[9.5px] font-bold leading-none shadow-xs">
                  {sixMonthSavings}৳ সাশ্রয়
                </span>
              )}
              <div className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                ৬ মাস ({PRO_SIX_MONTH_DAYS} দিন)
              </div>
              <div className="mt-1 text-lg font-bold text-ink tabular-nums">
                {PRO_SIX_MONTH_PRICE_BDT}৳
              </div>
              <div className="text-[10px] text-ink-muted mt-0.5 tabular-nums">
                ~{Math.round(PRO_SIX_MONTH_PRICE_BDT / 6)}৳ / মাস
              </div>
            </button>
          </div>
        </div>

        {/* Payment Methods */}
        <div className="rounded-xl border border-accent/35 bg-accent-soft/25 p-3.5 space-y-2.5 text-xs">
          <p className="font-bold text-ink">
            পেমেন্ট করার নিয়ম ({activePlanLabel} — Send Money {activePlanPrice} টাকা)
          </p>
          <div className="space-y-1.5">
            {[
              { label: 'বিকাশ (bKash)', value: paymentSettings.bkashNumber, color: 'text-pink-600 dark:text-pink-400' },
              { label: 'নগদ (Nagad)', value: paymentSettings.nagadNumber, color: 'text-orange-600 dark:text-orange-400' },
              { label: 'রকেট (Rocket)', value: paymentSettings.rocketNumber, color: 'text-violet-600 dark:text-violet-400' },
            ].map((m) => (
              <div
                key={m.label}
                className="flex items-center justify-between gap-2 rounded-lg bg-surface/85 border border-line px-3 py-2"
              >
                <span className={`font-semibold ${m.color}`}>{m.label}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-ink">{m.value}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(m.label, m.value)}
                    className="p-1 rounded bg-surface-subtle hover:bg-accent-soft-hover text-ink-muted hover:text-ink cursor-pointer"
                    title="কপি করুন"
                  >
                    {copiedField === m.label ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {paymentSettings.contactNote && (
            <p className="text-[11px] text-ink-muted leading-relaxed">
              {paymentSettings.contactNote}
            </p>
          )}
        </div>

        {/* Pass-Key Redemption Form */}
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <label
            htmlFor="pro-pass-key-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-ink"
          >
            <KeyRound className="w-3.5 h-3.5 text-accent-text" />
            আপনার {activePlanLabel} ({activePlanDays} দিন) পাস-কি দিন:
          </label>
          <div className="flex items-center gap-2">
            <input
              id="pro-pass-key-input"
              type="text"
              value={passKey}
              onChange={(e) => setPassKey(e.target.value.toUpperCase())}
              placeholder="ROY-XXXX-XXXX"
              className="flex-1 rounded-xl border border-line bg-surface-subtle px-3 py-2.5 text-xs font-mono uppercase tracking-wider text-ink placeholder:text-ink-muted/70"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-60 text-accent-ink text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            >
              {submitting ? 'যাচাই...' : 'আনলক করুন'}
            </button>
          </div>
          {error && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-relaxed">{error}</p>
          )}
          <p className="text-[10px] text-ink-muted">
            প্রতিটি পাস-কি একবারই ব্যবহারযোগ্য। ১ মাস ({oneMonthDays} দিন) বা ৬ মাস ({PRO_SIX_MONTH_DAYS} দিন) — যে পাস-কি দেবেন, সেই মেয়াদেই আনলিমিটেড চালু হবে।
          </p>
        </form>

        {onOpenPricing && (
          <button
            type="button"
            onClick={onOpenPricing}
            className="w-full py-2 text-center text-xs font-semibold text-accent-text hover:underline cursor-pointer"
          >
            সব প্ল্যান ও প্রাইসিং তুলনা করুন (Free / Pro / Super Pro) →
          </button>
        )}

        {/* Admin Quick Access */}
        {isAdmin && onOpenAdmin && (
          <div className="pt-2 border-t border-line">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdmin();
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-accent-soft hover:bg-accent-soft-hover border border-accent/40 text-ink text-xs font-semibold cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-accent-text" />
              ওনার অ্যাডমিন প্যানেল খুলুন (পাস-কি তৈরি ও ম্যানেজ)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
