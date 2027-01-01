import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Clock,
  Copy,
  Crown,
  Film,
  KeyRound,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  DEFAULT_FREE_QUOTA_SETTINGS,
  FreeQuotaSettings,
  getEffectiveFeatureUsedToday,
  getEffectiveUsedVideosThisMonth,
  getProCountdownInfo,
  isProCurrentlyActive,
  isVideoProCurrentlyActive,
  PaymentSettings,
  type ProCountdownInfo,
  UserProfile,
} from '../services/accountService';
import {
  buildWhatsAppHelpUrl,
  calcMultiMonthSavings,
  calcTwoMonthSavings,
  resolveSixMonthDurationDays,
  resolveSixMonthPriceBdt,
  resolveTwoMonthDurationDays,
  resolveTwoMonthPriceBdt,
  resolveVideoDurationDays,
  resolveVideoPriceBdt,
  resolveVideoSixMonthDurationDays,
  resolveVideoSixMonthPriceBdt,
  resolveVideoTwoMonthDurationDays,
  resolveVideoTwoMonthPriceBdt,
} from '../utils/paymentPricing';
import { copyTextToClipboard } from '../utils/csvExporter';

interface ProModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  nowMs?: number;
  isAdmin: boolean;
  paymentSettings: PaymentSettings;
  quotaSettings?: FreeQuotaSettings;
  initialPlan?: '1m' | '6m' | 'video';
  initialDuration?: '1m' | '2m' | '6m';
  quotaNotice?: string | null;
  onRedeemKey: (code: string) => Promise<void>;
  onOpenAdmin?: () => void;
  onOpenPricing?: () => void;
  onCopyFeedback: (msg: string) => void;
}

const PROGRESS_WIDTH_CLASSES = [
  'w-0',
  'w-[5%]',
  'w-[10%]',
  'w-[15%]',
  'w-[20%]',
  'w-[25%]',
  'w-[30%]',
  'w-[35%]',
  'w-[40%]',
  'w-[45%]',
  'w-[50%]',
  'w-[55%]',
  'w-[60%]',
  'w-[65%]',
  'w-[70%]',
  'w-[75%]',
  'w-[80%]',
  'w-[85%]',
  'w-[90%]',
  'w-[95%]',
  'w-full',
] as const;

function getProgressWidthClass(percent: number | null): string {
  if (percent === null || percent <= 0) return 'w-0';
  const bucket = Math.min(20, Math.max(1, Math.round(percent / 5)));
  return PROGRESS_WIDTH_CLASSES[bucket] ?? 'w-full';
}

function ActiveCountdownCard({
  title,
  subtitle,
  countdown,
  tone,
}: {
  title: string;
  subtitle: string;
  countdown: ProCountdownInfo;
  tone: 'emerald' | 'amber';
}) {
  const isEmerald = tone === 'emerald';
  return (
    <div
      className={`rounded-2xl border p-4 space-y-3 ${
        isEmerald
          ? 'border-emerald-500/35 bg-emerald-500/8'
          : 'border-amber-500/35 bg-amber-500/8'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {isEmerald ? (
              <Crown className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            ) : (
              <Film className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            )}
            <span className="text-xs font-bold text-ink">{title}</span>
          </div>
          <p className="text-[11px] text-ink-muted mt-0.5">{subtitle}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
            isEmerald
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" aria-hidden="true" />
          সক্রিয় চালু
        </span>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
        <div className="flex items-baseline gap-2">
          <span
            className={`text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums ${
              isEmerald
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-amber-800 dark:text-amber-300'
            }`}
          >
            আর {countdown.remainingSummaryBn}
          </span>
        </div>
        {countdown.hasStartDate && (
          <span className="text-[11px] font-mono font-semibold text-ink-secondary tabular-nums">
            দিন {countdown.elapsedDays}/{countdown.totalDays}
          </span>
        )}
      </div>

      {countdown.progressPercent !== null && (
        <div className="h-2 rounded-full bg-surface border border-line/70 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isEmerald ? 'bg-emerald-500' : 'bg-amber-500'
            } ${getProgressWidthClass(countdown.progressPercent)}`}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-ink-muted pt-0.5">
        <div className="inline-flex items-center gap-1.5">
          <CalendarClock className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
          <span>
            {countdown.startDateLabel ? `শুরু: ${countdown.startDateLabel}` : 'সক্রিয় মেম্বারশিপ'}
          </span>
        </div>
        <div className="inline-flex items-center gap-1.5 sm:justify-end">
          <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
          <span className="font-medium text-ink-secondary">
            মেয়াদ শেষ: {countdown.expiryDateTimeLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

type PaymentMethodId = 'bkash' | 'nagad' | 'rocket';

function StepBadge({ num }: { num: number }) {
  return (
    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent text-accent-ink text-[12px] font-bold tabular-nums shrink-0">
      {num}
    </span>
  );
}

export function ProModal({
  open,
  onClose,
  profile,
  nowMs,
  isAdmin,
  paymentSettings,
  quotaSettings = DEFAULT_FREE_QUOTA_SETTINGS,
  initialPlan = '1m',
  initialDuration = '1m',
  quotaNotice = null,
  onRedeemKey,
  onOpenAdmin,
  onOpenPricing,
  onCopyFeedback,
}: ProModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<'1m' | 'video'>(
    initialPlan === 'video' ? 'video' : '1m'
  );
  const [duration, setDuration] = useState<'1m' | '2m' | '6m'>(initialDuration);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [senderError, setSenderError] = useState<string | null>(null);
  const [passKey, setPassKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPlan(initialPlan === 'video' ? 'video' : '1m');
      setDuration(initialDuration);
      setSenderError(null);
      setError(null);
    }
  }, [open, initialPlan, initialDuration]);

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
  const twoMonthPrice = resolveTwoMonthPriceBdt(paymentSettings);
  const twoMonthDays = resolveTwoMonthDurationDays(paymentSettings);
  const sixMonthPrice = resolveSixMonthPriceBdt(paymentSettings);
  const sixMonthDays = resolveSixMonthDurationDays(paymentSettings);
  const videoPrice = resolveVideoPriceBdt(paymentSettings);
  const videoDays = resolveVideoDurationDays(paymentSettings);
  const videoTwoMonthPrice = resolveVideoTwoMonthPriceBdt(paymentSettings);
  const videoTwoMonthDays = resolveVideoTwoMonthDurationDays(paymentSettings);
  const videoSixMonthPrice = resolveVideoSixMonthPriceBdt(paymentSettings);
  const videoSixMonthDays = resolveVideoSixMonthDurationDays(paymentSettings);

  const isVideo = selectedPlan === 'video';
  const isTwoMonths = duration === '2m';
  const isSixMonths = duration === '6m';
  const basePrice = isVideo ? videoPrice : oneMonthPrice;
  const baseDays = isVideo ? videoDays : oneMonthDays;
  const planTwoMonthPrice = isVideo ? videoTwoMonthPrice : twoMonthPrice;
  const planTwoMonthDays = isVideo ? videoTwoMonthDays : twoMonthDays;
  const planSixMonthPrice = isVideo ? videoSixMonthPrice : sixMonthPrice;
  const planSixMonthDays = isVideo ? videoSixMonthDays : sixMonthDays;
  const twoMonthSavings = calcTwoMonthSavings(basePrice, planTwoMonthPrice);
  const sixMonthSavings = calcMultiMonthSavings(basePrice, planSixMonthPrice, 6);
  const activePlanPrice = isSixMonths
    ? planSixMonthPrice
    : isTwoMonths
      ? planTwoMonthPrice
      : basePrice;
  const activePlanDays = isSixMonths
    ? planSixMonthDays
    : isTwoMonths
      ? planTwoMonthDays
      : baseDays;
  const activePlanTitle = isVideo ? 'Video Pro' : 'Pro';
  const activePlanShort = isSixMonths
    ? `${activePlanTitle} • ৬ মাস`
    : isTwoMonths
      ? `${activePlanTitle} • ২ মাস`
      : `${activePlanTitle} • ১ মাস`;
  const activePlanSub = isVideo
    ? `সব ফিচার + আনলিমিটেড 4K ভিডিও · ${activePlanDays} দিন`
    : `শুধু মেটাডেটা প্রো, আনলিমিটেড · ${activePlanDays} দিন`;

  const effectiveNowMs = nowMs ?? Date.now();
  const proCountdown = getProCountdownInfo(
    profile?.proStartedAt,
    profile?.proExpiresAt,
    effectiveNowMs
  );
  const videoCountdown = getProCountdownInfo(
    profile?.videoStartedAt,
    profile?.videoExpiresAt,
    effectiveNowMs
  );
  const hasOwnMetadataPro =
    !isAdmin &&
    profile?.plan === 'pro' &&
    Boolean(proCountdown?.isActive);
  const hasOwnVideoPro =
    !isAdmin &&
    profile?.videoPlan === 'pro' &&
    Boolean(videoCountdown?.isActive);
  const proActive = isProCurrentlyActive(profile, isAdmin, effectiveNowMs);
  const videoProActive = isVideoProCurrentlyActive(profile, isAdmin, effectiveNowMs);
  const hasAnyUserPro = hasOwnMetadataPro || hasOwnVideoPro;
  const expiredMetaNotice =
    !isAdmin && !hasOwnMetadataPro && !hasOwnVideoPro && Boolean(proCountdown?.isExpired);
  const expiredVideoNotice =
    !isAdmin && !hasOwnVideoPro && Boolean(videoCountdown?.isExpired);
  const usedMetaToday = getEffectiveFeatureUsedToday(profile, 'metadata');
  const usedPromptToday = getEffectiveFeatureUsedToday(profile, 'prompt');
  const usedTrackerToday = getEffectiveFeatureUsedToday(profile, 'tracker');
  const usedTrendsToday = getEffectiveFeatureUsedToday(profile, 'trends');
  const usedVideosThisMonth = getEffectiveUsedVideosThisMonth(profile);

  const methods: Array<{
    id: PaymentMethodId;
    name: string;
    short: string;
    number: string;
    dial: string;
    tagColor: string;
    dotColor: string;
  }> = [
    {
      id: 'bkash',
      name: 'bKash',
      short: 'বিকাশ',
      number: paymentSettings.bkashNumber,
      dial: '*247#',
      tagColor: 'text-pink-600 dark:text-pink-400',
      dotColor: 'bg-pink-500',
    },
    {
      id: 'nagad',
      name: 'Nagad',
      short: 'নগদ',
      number: paymentSettings.nagadNumber,
      dial: '*167#',
      tagColor: 'text-orange-600 dark:text-orange-400',
      dotColor: 'bg-orange-500',
    },
    {
      id: 'rocket',
      name: 'Rocket',
      short: 'রকেট',
      number: paymentSettings.rocketNumber,
      dial: '*322#',
      tagColor: 'text-violet-600 dark:text-violet-400',
      dotColor: 'bg-violet-500',
    },
  ];
  const activeMethod = methods.find((m) => m.id === paymentMethod) ?? methods[0];

  const includedFeatures = isVideo
    ? [
        { label: 'আনলিমিটেড AI মেটাডেটা ও CSV', ok: true },
        { label: 'Embed Metadata (JPG, EPS, AI, SVG)', ok: true },
        { label: 'আনলিমিটেড Image to Prompt', ok: true },
        { label: 'আনলিমিটেড Stock Tracker ও নিস ট্রেন্ডস', ok: true },
        { label: 'ডুয়াল Gemini API সাপোর্ট', ok: true },
        { label: 'WhatsApp সাপোর্ট', ok: true },
        { label: 'আনলিমিটেড 4K Motion Studio ভিডিও', ok: true },
        { label: 'প্রম্পট ও ইমেজ থেকে সিমলেস লুপ MP4', ok: true },
      ]
    : [
        { label: 'আনলিমিটেড AI মেটাডেটা ও CSV', ok: true },
        { label: 'Embed Metadata (JPG, EPS, AI, SVG)', ok: true },
        { label: 'আনলিমিটেড Image to Prompt', ok: true },
        { label: 'আনলিমিটেড Stock Tracker ও নিস ট্রেন্ডস', ok: true },
        { label: 'ডুয়াল Gemini API সাপোর্ট', ok: true },
        { label: 'WhatsApp সাপোর্ট', ok: true },
        {
          label: `আনলিমিটেড 4K মোশন ভিডিও (ফ্রি ${quotaSettings.freeMonthlyVideoLimit}টি/মাস)`,
          ok: false,
        },
      ];

  const whatsappHelpUrl = buildWhatsAppHelpUrl(
    paymentSettings,
    `হ্যালো! MetaLOOM (${activePlanShort} — ${activePlanPrice} টাকা) নিয়ে সাহায্য দরকার।\nইমেইল: ${profile?.email || ''}`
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

  const handleSendPaymentWhatsApp = () => {
    const cleanedSender = senderNumber.trim();
    if (!cleanedSender || cleanedSender.length < 10) {
      setSenderError('যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি লিখুন (কমপক্ষে ১১ ডিজিট)।');
      return;
    }
    setSenderError(null);
    const cleanedTrx = trxId.trim();
    const messageLines = [
      `হ্যালো অ্যাডমিন, আমি পেমেন্ট করেছি। আমার অ্যাকাউন্ট চালু করে দিন:`,
      `প্ল্যান: ${activePlanTitle} (${activePlanDays} দিন — ${activePlanPrice} টাকা)`,
      `পেমেন্ট মেথড: ${activeMethod.name} (${activeMethod.short})`,
      `প্রেরক নাম্বার: ${cleanedSender}`,
      ...(cleanedTrx ? [`TrxID: ${cleanedTrx}`] : []),
      `ইমেইল: ${profile?.email || '—'}`,
    ];
    const url = buildWhatsAppHelpUrl(paymentSettings, messageLines.join('\n'));
    if (!url) {
      setSenderError('অ্যাডমিনের WhatsApp নম্বর এখনো সেট করা হয়নি।');
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  };

  const handleRedeemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = passKey.trim().toUpperCase();
    if (!cleaned) {
      setError('অনুগ্রহ করে আপনার অ্যাক্টিভেশন পাস-কি লিখুন।');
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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto bg-canvas border border-line rounded-3xl shadow-xl animate-scale-in">
        {/* Top Modal Header */}
        <div className="sticky top-0 z-10 bg-canvas/95 backdrop-blur-sm border-b border-line px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-ink shrink-0" aria-hidden="true" />
              <h2 id="pro-modal-title" className="text-base sm:text-lg font-bold tracking-tight text-ink truncate">
                {hasAnyUserPro ? 'আপনার প্রো মেম্বারশিপ ও প্ল্যান' : 'প্ল্যান কিনুন ও প্রো ইনফো'}
              </h2>
            </div>
            <p className="text-[11.5px] text-ink-muted truncate mt-0.5">
              BD বাংলাদেশ · {activePlanTitle}
              {profile?.email ? ` · ${profile.email}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {whatsappHelpUrl && (
              <a
                href={whatsappHelpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface border border-line hover:border-line-strong text-ink text-[11px] font-semibold whitespace-nowrap transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                হেল্প
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-line bg-surface hover:bg-surface-hover text-ink-muted hover:text-ink cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {quotaNotice && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/45 bg-rose-500/10 px-4 py-3 flex items-start gap-3 text-xs"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন
                </p>
                <p className="text-[11px] text-ink-secondary leading-relaxed">
                  {quotaNotice}
                </p>
              </div>
            </div>
          )}

          {/* Active Pro / Video Pro Live Countdown Hero */}
          {hasAnyUserPro && (
            <div className="space-y-3">
              {hasOwnMetadataPro && proCountdown && (
                <ActiveCountdownCard
                  title="মেটাডেটা প্রো প্ল্যান"
                  subtitle="আনলিমিটেড AI মেটাডেটা, প্রম্পট, ট্র্যাকার, নিস ট্রেন্ডস ও চেকার"
                  countdown={proCountdown}
                  tone="emerald"
                />
              )}
              {hasOwnVideoPro && videoCountdown && (
                <ActiveCountdownCard
                  title="ভিডিও প্রো 4K প্ল্যান"
                  subtitle="সব প্রো টুলস + আনলিমিটেড 4K Motion Studio ভিডিও"
                  countdown={videoCountdown}
                  tone="amber"
                />
              )}
              {hasOwnMetadataPro && !hasOwnVideoPro && (
                <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-muted">মাসিক ফ্রি 4K ভিডিও ব্যবহৃত:</span>
                  <span className="font-mono font-bold text-ink tabular-nums">
                    {usedVideosThisMonth}/{quotaSettings.freeMonthlyVideoLimit}টি (এই মাসে)
                  </span>
                </div>
              )}
              <p className="text-[11px] text-ink-muted leading-relaxed px-1">
                * মেয়াদ শেষ হওয়ার সাথে সাথেই প্রো সুবিধা স্বয়ংক্রিয়ভাবে বন্ধ হয়ে অ্যাকাউন্ট ফ্রি প্ল্যানে ফিরে যাবে।
              </p>
            </div>
          )}

          {/* Auto-Expired Notice when Pro recently ended */}
          {(expiredMetaNotice || expiredVideoNotice) && (
            <div
              role="status"
              className="rounded-2xl border border-rose-500/35 bg-rose-500/8 px-4 py-3 space-y-1 text-xs"
            >
              <p className="font-bold text-rose-700 dark:text-rose-300">
                প্রো মেম্বারশিপের মেয়াদ শেষ হয়েছে — কাজ স্বয়ংক্রিয়ভাবে ফ্রি প্ল্যানে ফিরে এসেছে
              </p>
              {expiredMetaNotice && proCountdown && (
                <p className="text-[11px] text-ink-secondary">
                  মেটাডেটা প্রো মেয়াদ শেষ: {proCountdown.expiryDateTimeLabel}
                </p>
              )}
              {expiredVideoNotice && videoCountdown && (
                <p className="text-[11px] text-ink-secondary">
                  ভিডিও প্রো মেয়াদ শেষ: {videoCountdown.expiryDateTimeLabel}
                </p>
              )}
              <p className="text-[11px] text-ink-muted">
                আবার প্রো সুবিধা চালু করতে নিচের থেকে প্ল্যান সিলেক্ট করে রিনিউ করুন।
              </p>
            </div>
          )}

          {/* Compact Free / Admin Status Card when user has NO active Pro */}
          {!hasAnyUserPro && (
            <div className="rounded-2xl bg-surface border border-line p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink">আপনার বর্তমান স্ট্যাটাস</span>
                <span className="font-mono text-[11px] text-ink-muted truncate max-w-[200px]">
                  {profile?.email || '—'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-surface-subtle border border-line px-3 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-ink-muted">মেটাডেটা ({oneMonthPrice}৳)</span>
                    <span
                      className={`text-[11px] font-bold ${
                        isAdmin ? 'text-ink' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isAdmin ? 'অ্যাডমিন' : 'ফ্রি'}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-ink tabular-nums">
                    {isAdmin
                      ? 'আনলিমিটেড অ্যাক্সেস'
                      : `মেটা ${usedMetaToday}/${quotaSettings.freeDailyMetadataLimit} · প্রম্পট ${usedPromptToday}/${quotaSettings.freeDailyPromptLimit}`}
                  </p>
                  {!isAdmin && !proActive && (
                    <p className="text-[10px] text-ink-muted tabular-nums">
                      ট্র্যাকার {usedTrackerToday}/{quotaSettings.freeDailyTrackerLimit} · নিস {usedTrendsToday}/{quotaSettings.freeDailyTrendsLimit} / দিন
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-surface-subtle border border-line px-3 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-ink-muted">ভিডিও 4K ({videoPrice}৳)</span>
                    <span
                      className={`text-[11px] font-bold ${
                        isAdmin ? 'text-ink' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isAdmin ? 'অ্যাডমিন' : 'ফ্রি'}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-ink tabular-nums">
                    {isAdmin
                      ? 'আনলিমিটেড অ্যাক্সেস'
                      : `${usedVideosThisMonth}/${quotaSettings.freeMonthlyVideoLimit}টি ভিডিও (এই মাসে)`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: Plan Selection + Included Features + Total + Pass-Key */}
          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <StepBadge num={1} />
                <h3 className="text-sm font-bold text-ink">
                  {hasAnyUserPro ? 'মেয়াদ বাড়ান বা নতুন প্ল্যান নিন' : 'প্ল্যান বেছে নিন'}
                </h3>
              </div>
              <span className="text-[11px] font-medium text-ink-muted">১ মাস / ২ মাস / ৬ মাস</span>
            </div>

            {/* Segmented Pill Toggle: Pro vs Video Pro */}
            <div
              role="tablist"
              aria-label="Subscription plan"
              className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-subtle border border-line"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isVideo}
                onClick={() => setSelectedPlan('1m')}
                className={`rounded-full px-3 py-2 text-center transition-all cursor-pointer ${
                  !isVideo
                    ? 'bg-surface border border-line-strong shadow-xs text-ink'
                    : 'border border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                <div className="text-xs font-bold leading-tight">Pro</div>
                <div className="text-[10px] text-ink-muted mt-0.5 leading-tight">শুধু মেটাডেটা প্রো</div>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isVideo}
                onClick={() => setSelectedPlan('video')}
                className={`rounded-full px-3 py-2 text-center transition-all cursor-pointer ${
                  isVideo
                    ? 'bg-surface border border-line-strong shadow-xs text-ink'
                    : 'border border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                <div className="text-xs font-bold leading-tight">Video Pro</div>
                <div className="text-[10px] text-ink-muted mt-0.5 leading-tight">সব ফিচার + 4K ভিডিও</div>
              </button>
            </div>

            {/* Selectable 1-Month, 2-Month & 6-Month Plan Cards */}
            <div className="space-y-2.5" role="radiogroup" aria-label="Plan duration">
              {[
                {
                  id: '1m' as const,
                  title: `${activePlanTitle} • ১ মাস`,
                  sub: isVideo
                    ? `সব ফিচার + আনলিমিটেড 4K ভিডিও · ${baseDays} দিন`
                    : `শুধু মেটাডেটা প্রো, আনলিমিটেড · ${baseDays} দিন`,
                  price: basePrice,
                  badge: null as string | null,
                },
                {
                  id: '2m' as const,
                  title: `${activePlanTitle} • ২ মাস`,
                  sub: isVideo
                    ? `সব ফিচার + আনলিমিটেড 4K ভিডিও · ${planTwoMonthDays} দিন`
                    : `শুধু মেটাডেটা প্রো, আনলিমিটেড · ${planTwoMonthDays} দিন`,
                  price: planTwoMonthPrice,
                  badge: twoMonthSavings.isCheaper
                    ? `সাশ্রয়ী • ${twoMonthSavings.amount}৳ সাশ্রয় (${twoMonthSavings.percent}%)`
                    : null,
                },
                {
                  id: '6m' as const,
                  title: `${activePlanTitle} • ৬ মাস`,
                  sub: isVideo
                    ? `সব ফিচার + আনলিমিটেড 4K ভিডিও · ${planSixMonthDays} দিন`
                    : `শুধু মেটাডেটা প্রো, আনলিমিটেড · ${planSixMonthDays} দিন`,
                  price: planSixMonthPrice,
                  badge: sixMonthSavings.isCheaper
                    ? `সাশ্রয়ী • ${sixMonthSavings.amount}৳ সাশ্রয় (${sixMonthSavings.percent}%)`
                    : null,
                },
              ].map((opt) => {
                const selected = duration === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDuration(opt.id)}
                    className={`w-full rounded-xl border p-3.5 flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-line-strong bg-surface-subtle ring-1 ring-accent/20'
                        : 'border-line bg-surface hover:bg-surface-subtle/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0 border ${
                          selected
                            ? 'bg-accent border-accent text-accent-ink'
                            : 'border-line-strong bg-surface'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-bold text-ink truncate">{opt.title}</span>
                          {opt.badge && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap tabular-nums">
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate mt-0.5">{opt.sub}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-[15px] font-bold tabular-nums ${
                          selected ? 'text-emerald-700 dark:text-emerald-400' : 'text-ink'
                        }`}
                      >
                        {opt.price} টাকা
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Feature Checklist Card */}
            <div className="rounded-xl border border-line bg-surface-subtle/70 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-ink">
                {activePlanTitle} প্ল্যানে যা যা আছে
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[11.5px] leading-snug">
                {includedFeatures.map((feat) => (
                  <li key={feat.label} className="flex items-start gap-2">
                    {feat.ok ? (
                      <Check
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <X
                        className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span className={feat.ok ? 'text-ink-secondary' : 'text-ink-muted'}>
                      {feat.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Total Summary Box */}
            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>
                  {activePlanShort} ({activePlanDays} দিন)
                </span>
                <span className="font-semibold text-ink tabular-nums">{activePlanPrice} টাকা</span>
              </div>
              <div className="border-t border-dashed border-line pt-2 flex items-center justify-between">
                <span className="text-xs font-bold text-ink">মোট দিতে হবে</span>
                <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {activePlanPrice} টাকা
                </span>
              </div>
            </div>

            {/* Optional Pass-Key / Activation Code Box */}
            <form onSubmit={handleRedeemSubmit} className="space-y-2 pt-0.5">
              <label
                htmlFor="pro-pass-key-input"
                className="flex items-center gap-1.5 text-xs font-bold text-ink"
              >
                <KeyRound className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
                পাস-কি / অ্যাক্টিভেশন কোড (থাকলে)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="pro-pass-key-input"
                  type="text"
                  value={passKey}
                  onChange={(e) => setPassKey(e.target.value.toUpperCase())}
                  placeholder="ROY-XXXX-XXXX"
                  className="cosmic-input flex-1 rounded-full px-4 py-2.5 text-xs font-mono uppercase tracking-wider text-ink placeholder:text-ink-muted/70"
                />
                <button
                  type="submit"
                  disabled={submitting || !passKey.trim()}
                  className="px-4 py-2.5 rounded-full bg-accent hover:bg-accent-hover disabled:opacity-45 text-accent-ink text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                >
                  {submitting ? 'যাচাই...' : 'অ্যাপ্লাই করুন'}
                </button>
              </div>
              {error && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-relaxed">{error}</p>
              )}
              <p className="text-[10.5px] text-ink-muted">
                * Video Pro-তে মেটাডেটাসহ সাইটের সব ফিচার আনলিমিটেড আনলক থাকে।
              </p>
            </form>
          </section>

          {/* STEP 2: Payment Method Selector */}
          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <StepBadge num={2} />
              <h3 className="text-sm font-bold text-ink">পেমেন্ট মেথড সিলেক্ট করুন</h3>
            </div>
            <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Payment method">
              {methods.map((m) => {
                const selected = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPaymentMethod(m.id)}
                    className={`rounded-xl border px-3 py-3 text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                      selected
                        ? 'border-line-strong bg-surface-subtle ring-1 ring-accent/25 shadow-xs'
                        : 'border-line bg-surface hover:bg-surface-subtle/70'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${m.dotColor}`} aria-hidden="true" />
                    <span className={`text-xs font-bold ${selected ? 'text-ink' : m.tagColor}`}>
                      {m.name}
                    </span>
                    <span className="text-[10px] text-ink-muted">{m.short}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* STEP 3: Send Money Instructions */}
          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <StepBadge num={3} />
              <h3 className="text-sm font-bold text-ink">টাকা পাঠান</h3>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-bold text-ink">
                {activeMethod.name}-এ{' '}
                <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {activePlanPrice} টাকা
                </span>{' '}
                পাঠান
              </p>

              <div className="rounded-xl bg-surface-subtle border border-line px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-muted">
                    {activeMethod.name} (Personal) নাম্বার
                  </p>
                  <p className="text-lg font-extrabold font-mono text-ink tracking-wide tabular-nums mt-0.5">
                    {activeMethod.number || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(activeMethod.name, activeMethod.number)}
                  disabled={!activeMethod.number}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface border border-line-strong hover:bg-surface-hover text-xs font-semibold text-ink cursor-pointer transition-colors disabled:opacity-50"
                >
                  {copiedField === activeMethod.name ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      কপি হয়েছে
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      কপি করুন
                    </>
                  )}
                </button>
              </div>

              <ol className="space-y-2 text-xs text-ink-secondary leading-relaxed">
                {[
                  `${activeMethod.short} অ্যাপ বা ${activeMethod.dial} ডায়াল করে Send Money অপশনে যান।`,
                  `${activeMethod.number || 'উপরের'} নাম্বারে দেখানো ${activePlanPrice} টাকা পাঠিয়ে দিন।`,
                  'টাকা পাঠানো শেষ হলে আপনি যে নাম্বার থেকে পাঠিয়েছেন সেটি ও TrxID নিচের বক্সে লিখে WhatsApp-এ পাঠান।',
                ].map((line, i) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface-subtle border border-line text-[10.5px] font-bold text-ink shrink-0 mt-0.5">
                      {['১', '২', '৩'][i]}
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* STEP 4: Sender Number + TrxID + WhatsApp Submit */}
          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <StepBadge num={4} />
              <h3 className="text-sm font-bold text-ink">আপনার নাম্বার দিন</h3>
            </div>

            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="pro-sender-number"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  যে {activeMethod.name} (Personal) নাম্বার থেকে টাকা পাঠিয়েছেন
                </label>
                <input
                  id="pro-sender-number"
                  type="text"
                  inputMode="tel"
                  value={senderNumber}
                  onChange={(e) => {
                    setSenderNumber(e.target.value);
                    if (senderError) setSenderError(null);
                  }}
                  placeholder="আপনার নাম্বার (01XXXXXXXXX)"
                  className="cosmic-input w-full rounded-xl px-3.5 py-2.5 text-xs font-mono text-ink placeholder:text-ink-muted/70"
                />
              </div>

              <div>
                <label
                  htmlFor="pro-trx-id"
                  className="block text-[11px] font-medium text-ink-muted mb-1"
                >
                  TrxID (ঐচ্ছিক — দ্রুত যাচাইয়ের জন্য)
                </label>
                <input
                  id="pro-trx-id"
                  type="text"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                  placeholder="যেমন: BH12ABC345"
                  className="cosmic-input w-full rounded-xl px-3.5 py-2.5 text-xs font-mono uppercase text-ink placeholder:text-ink-muted/70"
                />
              </div>

              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                নোট: পেমেন্টের পর আপনার নাম্বার ও TrxID না দিলে অ্যাডমিন ভেরিফাই করে অ্যাকাউন্ট চালু করতে পারবেন না।
              </div>

              {senderError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-relaxed">
                  {senderError}
                </p>
              )}

              <button
                type="button"
                onClick={handleSendPaymentWhatsApp}
                className="w-full h-11 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                WhatsApp-এ পেমেন্ট তথ্য পাঠান
              </button>

              {paymentSettings.contactNote && (
                <p className="text-[11px] text-ink-muted text-center leading-relaxed pt-1">
                  {paymentSettings.contactNote}
                </p>
              )}
            </div>
          </section>

          {/* Footer Links */}
          <div className="space-y-2 pt-1">
            {onOpenPricing && (
              <button
                type="button"
                onClick={onOpenPricing}
                className="w-full py-2 text-center text-xs font-semibold text-ink-secondary hover:text-ink hover:underline cursor-pointer"
              >
                সব প্ল্যান ও প্রাইসিং তুলনা করুন (Free / Pro / Video Pro) →
              </button>
            )}

            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-surface hover:bg-surface-hover border border-line-strong text-ink text-xs font-semibold cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                ওনার অ্যাডমিন প্যানেল খুলুন
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
