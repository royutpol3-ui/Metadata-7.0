import { useEffect, useState } from 'react';
import { Check, Copy, Crown, KeyRound, MessageCircle, ShieldCheck, X } from 'lucide-react';
import {
  DEFAULT_FREE_QUOTA_SETTINGS,
  FreeQuotaSettings,
  getEffectiveFeatureUsedToday,
  getEffectiveUsedVideosThisMonth,
  getProCountdownInfo,
  getRemainingProDays,
  getRemainingVideoProDays,
  isProCurrentlyActive,
  isVideoProCurrentlyActive,
  PaymentSettings,
  PRO_SIX_MONTH_DAYS,
  PRO_SIX_MONTH_PRICE_BDT,
  UserProfile,
} from '../services/accountService';
import {
  buildWhatsAppHelpUrl,
  resolveVideoDurationDays,
  resolveVideoPriceBdt,
} from '../utils/paymentPricing';
import { copyTextToClipboard } from '../utils/csvExporter';

interface ProModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  isAdmin: boolean;
  paymentSettings: PaymentSettings;
  quotaSettings?: FreeQuotaSettings;
  initialPlan?: '1m' | '6m' | 'video';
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
  quotaSettings = DEFAULT_FREE_QUOTA_SETTINGS,
  initialPlan = '1m',
  onRedeemKey,
  onOpenAdmin,
  onOpenPricing,
  onCopyFeedback,
}: ProModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<'1m' | '6m' | 'video'>(initialPlan);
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
  const videoPrice = resolveVideoPriceBdt(paymentSettings);
  const videoDays = resolveVideoDurationDays(paymentSettings);
  const sixMonthSavings = Math.max(0, oneMonthPrice * 6 - PRO_SIX_MONTH_PRICE_BDT);
  const activePlanPrice =
    selectedPlan === '6m'
      ? PRO_SIX_MONTH_PRICE_BDT
      : selectedPlan === 'video'
        ? videoPrice
        : oneMonthPrice;
  const activePlanDays =
    selectedPlan === '6m'
      ? PRO_SIX_MONTH_DAYS
      : selectedPlan === 'video'
        ? videoDays
        : oneMonthDays;
  const activePlanLabel =
    selectedPlan === '6m'
      ? '৬ মাস প্রো'
      : selectedPlan === 'video'
        ? 'ভিডিও প্রো (4K সহ)'
        : '১ মাস প্রো';

  const proActive = isProCurrentlyActive(profile, isAdmin);
  const videoProActive = isVideoProCurrentlyActive(profile, isAdmin);
  const remainingDays = getRemainingProDays(profile);
  const remainingVideoDays = getRemainingVideoProDays(profile);
  const proCountdown = proActive && !isAdmin
    ? getProCountdownInfo(profile?.proStartedAt, profile?.proExpiresAt)
    : null;
  const videoCountdown = videoProActive && !isAdmin
    ? getProCountdownInfo(profile?.videoStartedAt, profile?.videoExpiresAt)
    : null;
  const usedMetaToday = getEffectiveFeatureUsedToday(profile, 'metadata');
  const usedPromptToday = getEffectiveFeatureUsedToday(profile, 'prompt');
  const usedTrackerToday = getEffectiveFeatureUsedToday(profile, 'tracker');
  const usedTrendsToday = getEffectiveFeatureUsedToday(profile, 'trends');
  const usedVideosThisMonth = getEffectiveUsedVideosThisMonth(profile);
  const whatsappUrl = buildWhatsAppHelpUrl(
    paymentSettings,
    `হ্যালো! Roy Metadata Pro (${activePlanLabel} — ${activePlanPrice}৳) নিয়ে সাহায্য দরকার। ইমেইল: ${profile?.email || ''}`
  );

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
      setError('অনুগ্রহ করে আপনার প্রো বা ভিডিও প্রো পাস-কি লিখুন।');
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
                {selectedPlan === 'video' ? 'ভিডিও প্রো' : 'প্রো মোড'} অ্যাক্টিভেশন ({activePlanPrice}৳ / {activePlanDays} দিন)
              </h2>
              <p className="text-[11px] text-ink-muted">
                {selectedPlan === 'video'
                  ? 'আনলিমিটেড মেটাডেটা + আনলিমিটেড 4K Motion Studio ভিডিও'
                  : 'আনলিমিটেড AI মেটাডেটা + প্রম্পট + ডুয়াল API সাপোর্ট'}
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

        {/* Account Status + Direct WhatsApp Help right beside Pro Info */}
        <div className="rounded-xl border border-line bg-surface-subtle p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-line/70">
            <span className="font-bold text-ink">আপনার প্রো ইনফো</span>
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                WhatsApp হেল্প
              </a>
            ) : (
              <span className="text-[10.5px] text-ink-muted">সাপোর্ট নম্বর সেট হয়নি</span>
            )}
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-muted">ইমেইল:</span>
            <span className="font-mono text-ink truncate max-w-[220px]">
              {profile?.email || '—'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-muted">মেটাডেটা প্রো (99৳):</span>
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
                ? 'অ্যাডমিন (আনলিমিটেড)'
                : proActive
                  ? proCountdown?.hasStartDate
                    ? `চালু (দিন ${proCountdown.elapsedDays}/${proCountdown.totalDays} · ${remainingDays} দিন বাকি)`
                    : `চালু (${remainingDays} দিন বাকি)`
                  : `ফ্রি (মেটা ${usedMetaToday}/${quotaSettings.freeDailyMetadataLimit} · প্রম্পট ${usedPromptToday}/${quotaSettings.freeDailyPromptLimit})`}
            </span>
          </div>
          {!isAdmin && !proActive && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">ট্র্যাকার ও নিস (ফ্রি):</span>
              <span className="font-mono text-ink">
                ট্র্যাকার {usedTrackerToday}/{quotaSettings.freeDailyTrackerLimit} · নিস {usedTrendsToday}/{quotaSettings.freeDailyTrendsLimit} / দিন
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-ink-muted">ভিডিও প্রো (4K):</span>
            <span
              className={`font-bold ${
                isAdmin
                  ? 'text-accent-text'
                  : videoProActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isAdmin
                ? 'অ্যাডমিন (আনলিমিটেড)'
                : videoProActive
                  ? videoCountdown?.hasStartDate
                    ? `চালু (দিন ${videoCountdown.elapsedDays}/${videoCountdown.totalDays} · ${remainingVideoDays} দিন বাকি)`
                    : `চালু (${remainingVideoDays} দিন বাকি)`
                  : `ফ্রি (${usedVideosThisMonth}/${quotaSettings.freeMonthlyVideoLimit} এই মাসে)`}
            </span>
          </div>
          {!isAdmin && proCountdown?.startDateLabel && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">মেটাডেটা শুরু:</span>
              <span className="font-mono text-ink">{proCountdown.startDateLabel}</span>
            </div>
          )}
          {!isAdmin && profile?.proExpiresAt && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">মেটাডেটা মেয়াদ শেষ:</span>
              <span className="font-mono text-ink">
                {profile.proExpiresAt.toDate().toLocaleDateString('bn-BD')}
              </span>
            </div>
          )}
          {!isAdmin && videoCountdown?.startDateLabel && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">ভিডিও শুরু:</span>
              <span className="font-mono text-ink">{videoCountdown.startDateLabel}</span>
            </div>
          )}
          {!isAdmin && profile?.videoExpiresAt && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">ভিডিও মেয়াদ শেষ:</span>
              <span className="font-mono text-ink">
                {profile.videoExpiresAt.toDate().toLocaleDateString('bn-BD')}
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
              <div className="text-[10px] text-ink-muted mt-0.5">মেটাডেটা · ভিডিও {quotaSettings.freeMonthlyVideoLimit}টি/মাস</div>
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
                মেটাডেটা · ভিডিও {quotaSettings.freeMonthlyVideoLimit}টি/মাস
              </div>
            </button>
          </div>
          <button
            type="button"
            role="radio"
            aria-checked={selectedPlan === 'video'}
            onClick={() => setSelectedPlan('video')}
            className={`w-full rounded-xl border p-3 text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
              selectedPlan === 'video'
                ? 'border-amber-500 bg-amber-500/14 ring-1 ring-amber-500/50'
                : 'border-amber-500/35 bg-amber-500/5 hover:border-amber-500/70'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  শুধু ভিডিও প্রো ({videoDays} দিন)
                </span>
              </div>
              <div className="text-[10.5px] text-ink-muted mt-0.5">
                শুধু আনলিমিটেড 4K ভিডিও। মেটাডেটা প্রো নিতে হলে আলাদা পেমেন্ট করতে হবে।
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-lg font-bold text-ink tabular-nums leading-none">
                {videoPrice}৳
              </div>
              <div className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold mt-0.5">
                আলাদা প্যাক
              </div>
            </div>
          </button>
          <p className="text-[10.5px] text-ink-muted leading-relaxed">
            * মেটাডেটা প্রো ({oneMonthPrice}৳) এবং ভিডিও প্রো ({videoPrice}৳) দুটি আলাদা সাবস্ক্রিপশন। শুধু {oneMonthPrice}৳ প্যাক নিলে মাসে {quotaSettings.freeMonthlyVideoLimit}টির বেশি ভিডিও হবে না; দুটিই আনলিমিটেড চাইলে আলাদা আলাদা পেমেন্ট করে ২টি পাস-কি নিতে হবে।
          </p>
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
            প্রতিটি পাস-কি একবারই ব্যবহারযোগ্য। ১ মাস ({oneMonthDays} দিন), ৬ মাস ({PRO_SIX_MONTH_DAYS} দিন) বা ভিডিও প্রো ({videoDays} দিন / {videoPrice}৳) — যে পাস-কি দেবেন, সেই মেয়াদেই চালু হবে।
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
