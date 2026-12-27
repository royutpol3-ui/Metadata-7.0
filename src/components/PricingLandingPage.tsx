import {
  ArrowRight,
  Check,
  HelpCircle,
  MessageCircle,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ThemeMode } from '../hooks/useTheme';
import {
  DEFAULT_PAYMENT_SETTINGS,
  PRO_SIX_MONTH_PRICE_BDT,
  type PaymentSettings,
} from '../services/accountService';
import {
  buildWhatsAppHelpUrl,
  resolveVideoDurationDays,
  resolveVideoPriceBdt,
} from '../utils/paymentPricing';
import {
  FREE_DAILY_METADATA_LIMIT,
  FREE_DAILY_PROMPT_LIMIT,
  FREE_DAILY_TRACKER_LIMIT,
  FREE_DAILY_TRENDS_LIMIT,
  MONTHLY_FREE_VIDEO_LIMIT,
} from '../services/firebase';
import { PWAInstallButton } from './PWAInstallButton';

export type BillingCycle = '1m' | '6m' | '1y';
export type PricingRegion = 'BD' | 'GLOBAL';

const REGION_STORAGE_KEY = 'roy-metadata-pro:pricing-region:v1';

interface PricingLandingPageProps {
  onStartFree: () => void;
  onSelectPaidPlan?: (plan: 'pro' | 'super_pro', cycle?: BillingCycle) => void;
  signingIn?: boolean;
  error?: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  paymentSettings?: PaymentSettings;
  isAuthenticated?: boolean;
  onBackToWorkspace?: () => void;
}

const BILLING_LABELS: Record<BillingCycle, { short: string; suffix: string; months: number; discount: number }> = {
  '1m': { short: '1 Month', suffix: '/ 1 Month', months: 1, discount: 1 },
  '6m': { short: '6 Months', suffix: '/ 6 Months', months: 6, discount: 0.9 },
  '1y': { short: '1 Year', suffix: '/ 1 Year', months: 12, discount: 0.8 },
};

function loadInitialRegion(): PricingRegion {
  try {
    const saved = window.localStorage.getItem(REGION_STORAGE_KEY);
    if (saved === 'GLOBAL' || saved === 'BD') return saved;
  } catch {
    // ignore storage errors
  }
  return 'BD';
}

function formatPlanPrice(
  monthlyBdt: number,
  monthlyUsd: number,
  cycle: BillingCycle,
  region: PricingRegion,
  overrideTotalBdt?: number
): { amount: string; unit: string; note: string | null } {
  const cfg = BILLING_LABELS[cycle];
  if (region === 'BD') {
    const baseTotal = monthlyBdt * cfg.months;
    const total = overrideTotalBdt ?? Math.round(baseTotal * cfg.discount);
    const perMonth = Math.round(total / cfg.months);
    const savePct = baseTotal > total ? Math.round((1 - total / baseTotal) * 100) : 0;
    return {
      amount: `${total} Tk`,
      unit: cfg.suffix,
      note:
        cfg.months > 1
          ? savePct > 0
            ? `${perMonth} Tk / month · ${savePct}% save`
            : `${perMonth} Tk / month`
          : null,
    };
  }
  const totalUsd = Number((monthlyUsd * cfg.months * cfg.discount).toFixed(1));
  const display = Number.isInteger(totalUsd) ? `$${totalUsd}` : `$${totalUsd.toFixed(2)}`;
  const perMonthUsd = (totalUsd / cfg.months).toFixed(2);
  return {
    amount: display,
    unit: cfg.suffix,
    note: cfg.months > 1 ? `$${perMonthUsd} / month · ${Math.round((1 - cfg.discount) * 100)}% save` : null,
  };
}

const FEATURES_LIST = [
  {
    index: '01',
    color: 'text-indigo-700 dark:text-indigo-400',
    title: 'AI Metadata & CSV',
    desc: 'Adobe Stock, Shutterstock, Freepik, Magnific, Vecteezy ও Dreamstime-এর জন্য এরোর-ফ্রি CSV এক্সপোর্ট।',
  },
  {
    index: '02',
    color: 'text-violet-700 dark:text-violet-400',
    title: 'Image to Prompt',
    desc: 'যেকোনো ইমেজ দেখে Google Flow ও Adobe Firefly-এর জন্য নিখুঁত প্রম্পট তৈরি।',
  },
  {
    index: '03',
    color: 'text-sky-700 dark:text-sky-400',
    title: 'Offline SEO Embedding',
    desc: 'JPG, EPS, AI ও SVG ফাইলের ভেতরেই সরাসরি Title, Keywords ও XMP মেটাডেটা এম্বেড।',
  },
  {
    index: '04',
    color: 'text-amber-700 dark:text-amber-400',
    title: 'Adobe Live Tracker',
    desc: 'আপলোড তারিখ, কত দিন আগে আপলোড হয়েছে, Title/Keyword কপি ও ইমেজ ডাউনলোড সুবিধা।',
  },
  {
    index: '05',
    color: 'text-rose-700 dark:text-rose-400',
    title: '4K Motion Studio',
    desc: 'প্রম্পট বা ইমেজ থেকে সিমলেস লুপিং 4K H.264 MP4 স্টক ভিডিও তৈরি।',
  },
  {
    index: '06',
    color: 'text-teal-700 dark:text-teal-400',
    title: 'Free Desktop AI Upscale',
    desc: 'কম্পিউটারে ফ্রি ওপেন-সোর্স Upscayl ইনস্টল করে অফলাইনে 4x ছবি আপস্কেল করার ডাইরেক্ট ডাউনলোড গাইড।',
  },
];

export function PricingLandingPage({
  onStartFree,
  onSelectPaidPlan,
  signingIn = false,
  error = null,
  theme,
  onToggleTheme,
  paymentSettings = DEFAULT_PAYMENT_SETTINGS,
  isAuthenticated = false,
  onBackToWorkspace,
}: PricingLandingPageProps) {
  const [region, setRegion] = useState<PricingRegion>(loadInitialRegion);
  const [cycle, setCycle] = useState<BillingCycle>('1m');
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(REGION_STORAGE_KEY, region);
    } catch {
      // ignore storage errors
    }
  }, [region]);

  useEffect(() => {
    if (!helpOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHelpOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [helpOpen]);

  const baseProBdt = Math.max(10, Number(paymentSettings.priceBdt) || 99);
  const baseVideoProBdt = Math.max(10, resolveVideoPriceBdt(paymentSettings));
  const videoProDays = resolveVideoDurationDays(paymentSettings);
  const proPrice = formatPlanPrice(
    baseProBdt,
    1,
    cycle,
    region,
    cycle === '6m' && region === 'BD' ? PRO_SIX_MONTH_PRICE_BDT : undefined
  );
  const superProPrice = formatPlanPrice(
    baseVideoProBdt,
    Math.max(1, Number((baseVideoProBdt / 100).toFixed(1))),
    cycle,
    region
  );

  const handleToggleRegion = () => {
    setRegion((prev) => (prev === 'BD' ? 'GLOBAL' : 'BD'));
  };

  const handlePaidClick = (plan: 'pro' | 'super_pro') => {
    if (onSelectPaidPlan) {
      onSelectPaidPlan(plan, cycle);
      return;
    }
    onStartFree();
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Clean 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-line">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line wordmark */}
          <a
            href="#pricing"
            onClick={(e) => {
              e.preventDefault();
              if (isAuthenticated && onBackToWorkspace) onBackToWorkspace();
            }}
            className="inline-flex items-center gap-2.5 text-[16px] font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 flex items-center justify-center shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="4" y="4" width="10" height="10" rx="2" stroke="#FFFFFF" strokeWidth="2.2" />
                <path d="M16.5 6.5H20M16.5 11H20" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
                <path d="M7 18.5H20" stroke="#BAE6FD" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </span>
            <span>Roy Metadata Pro</span>
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-[13.5px] font-medium text-ink-secondary">
            <a href="#pricing" className="hover:text-ink transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
            <a href="#features" className="hover:text-ink transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Help
            </button>
          </nav>

          {/* Zone 3: Single primary action + theme switch */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'লাইট মোড' : 'ডার্ক মোড'}
              className="inline-flex items-center justify-center h-9 w-9 rounded-full border border-line bg-surface hover:bg-surface-subtle text-ink-secondary hover:text-ink transition-colors shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {isAuthenticated && onBackToWorkspace ? (
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open App</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartFree}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 h-9 px-4 sm:px-5 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{signingIn ? 'Signing in...' : 'Start free'}</span>
                {!signingIn && <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Editorial Pricing Hero (inspired by CSVGen Pro layout) */}
        <section id="pricing" className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-14">
          <div className="text-center max-w-3xl mx-auto">
            <p className="text-[11.5px] font-semibold tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
              Pricing
            </p>
            <h1 className="mt-2.5 font-display font-bold tracking-tight text-ink leading-[1.06] text-[clamp(2.1rem,4.2vw,3.4rem)] text-balance">
              One plan for metadata.{' '}
              <span className="italic font-semibold text-violet-600 dark:text-violet-400">
                Video Pro
              </span>{' '}
              for 4K motion.
            </h1>
            <p className="mt-3 text-[14.5px] sm:text-[15.5px] text-ink-muted max-w-xl mx-auto leading-relaxed">
              Free gives you {FREE_DAILY_METADATA_LIMIT} metadata, {FREE_DAILY_PROMPT_LIMIT} prompts, {FREE_DAILY_TRACKER_LIMIT} Adobe Tracker search, and {FREE_DAILY_TRENDS_LIMIT} trending niche selection daily — plus {MONTHLY_FREE_VIDEO_LIMIT} monthly 4K videos.
              Pro and Video Pro are separate subscriptions.
            </p>

            {/* Sign-in Error Feedback */}
            {error && (
              <div className="mt-5 max-w-md mx-auto rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-200 leading-relaxed">
                {error}
              </div>
            )}

            {/* Region & Billing Controls Row */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {/* Country / Currency Control */}
              <div className="inline-flex items-center gap-3.5 rounded-full border border-line bg-surface px-4 py-2 shadow-xs">
                <div className="text-left leading-tight">
                  <div className="text-[12.5px] font-semibold text-ink whitespace-nowrap">
                    {region === 'BD' ? 'BD Bangladesh' : 'Global USD'}
                  </div>
                  <div className="text-[10.5px] text-ink-muted whitespace-nowrap">
                    Your currency, remembered
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleRegion}
                  className="px-3.5 py-1.5 rounded-full border border-line hover:border-indigo-400/60 bg-surface-subtle hover:bg-surface-hover text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Change
                </button>
              </div>

              {/* Billing Cycle Segmented Control */}
              <div
                role="tablist"
                aria-label="Billing cycle"
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-xs"
              >
                {(['1m', '6m', '1y'] as const).map((id) => {
                  const active = cycle === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCycle(id)}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#0b1120] dark:bg-ink text-white dark:text-[#0b1120]'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {BILLING_LABELS[id].short}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3-Column Plan Cards Grid */}
          <div className="mt-7 grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {/* Plan 1: Free */}
            <article className="surface-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-sky-700 dark:text-sky-400">
                  Starter
                </p>
                <h2 className="mt-2 text-xl font-bold text-ink">Free Plan</h2>
                <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-4xl font-bold tracking-tight text-ink">Free</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  লগইন করে আপনার Gemini API Key সেট করুন
                </p>

                <ul className="mt-4 space-y-2 text-[13px] leading-snug text-ink-secondary">
                  {[
                    `প্রতিদিন ${FREE_DAILY_METADATA_LIMIT}টি মেটাডেটা ও CSV তৈরি`,
                    `প্রতিদিন ${FREE_DAILY_PROMPT_LIMIT}টি Image to Prompt`,
                    `প্রতিদিন ${FREE_DAILY_TRACKER_LIMIT}টি Adobe Tracker ও ${FREE_DAILY_TRENDS_LIMIT}টি ট্রেন্ডিং নিস সিলেকশন`,
                    `প্রতি মাসে ${MONTHLY_FREE_VIDEO_LIMIT}টি 4K মোশন ভিডিও ফ্রি`,
                    'Embed Metadata (JPG, EPS, AI, SVG)',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={onStartFree}
                disabled={signingIn}
                className="mt-5 w-full h-11 rounded-xl border border-line-strong bg-surface-subtle hover:bg-surface-hover text-ink text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {isAuthenticated ? 'Continue Free' : signingIn ? 'Signing in...' : 'Start free →'}
              </button>
            </article>

            {/* Plan 2: Pro */}
            <article className="surface-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-indigo-700 dark:text-indigo-400">
                  Metadata Pro
                </p>
                <h2 className="mt-2 text-xl font-bold text-ink">Pro</h2>
                <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-4xl font-bold tracking-tight text-ink">
                    {proPrice.amount}
                  </span>
                  <span className="text-xs font-medium text-ink-muted">{proPrice.unit}</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted min-h-[16px]">
                  {proPrice.note ?? 'বিকাশ / নগদ / রকেট পাস-কি দিয়ে চালু'}
                </p>

                <ul className="mt-4 space-y-2 text-[13px] leading-snug text-ink-secondary">
                  {[
                    'আনলিমিটেড AI মেটাডেটা ও কিওয়ার্ড',
                    'আনলিমিটেড Image to Prompt',
                    'Embed Metadata (JPG, EPS, AI, SVG)',
                    'ব্যাচ প্রসেসিং ও 6টি স্টক CSV',
                    `প্রতি মাসে ${MONTHLY_FREE_VIDEO_LIMIT}টি 4K মোশন ভিডিও`,
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handlePaidClick('pro')}
                disabled={signingIn}
                className="mt-5 w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                Buy Pro
              </button>
            </article>

            {/* Plan 3: Super Pro (Highlighted Indigo → Violet → Sky Card) */}
            <article className="rounded-3xl p-5 sm:p-6 flex flex-col justify-between bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-600 text-white shadow-sm">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-amber-200">
                  Motion Studio Only
                </p>
                <h2 className="mt-2 text-xl font-bold text-white">Video Pro Only</h2>
                <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-4xl font-bold tracking-tight text-white">
                    {superProPrice.amount}
                  </span>
                  <span className="text-xs font-medium text-white/85">
                    {cycle === '1m' ? `/ ${videoProDays} Days` : superProPrice.unit}
                  </span>
                </div>
                <p className="mt-1 text-xs text-white/85 min-h-[16px]">
                  {superProPrice.note ?? 'আলাদা ভিডিও সাবস্ক্রিপশন (মেটাডেটার জন্য আলাদা পেমেন্ট)'}
                </p>

                <ul className="mt-4 space-y-2 text-[13px] leading-snug text-white/95">
                  {[
                    'আনলিমিটেড 4K Motion Studio ভিডিও',
                    'ইমেজ ও প্রম্পট থেকে সিমলেস লুপ MP4',
                    'নিচে লেয়ার এডিটর ও স্টক-সেফ ইউনিকনেস',
                    `মেটাডেটা ও প্রম্পট দৈনিক ${FREE_DAILY_METADATA_LIMIT}টি করে ফ্রি`,
                    'নিজের ডুয়াল Gemini API Key সাপোর্ট',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-amber-200 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handlePaidClick('super_pro')}
                disabled={signingIn}
                className="mt-5 w-full h-11 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                Buy Video Pro
              </button>
            </article>
          </div>

          {/* Standalone Install Prompt (PWA) */}
          {!isAuthenticated && (
            <div className="mt-8 max-w-sm mx-auto">
              <PWAInstallButton variant="login" />
            </div>
          )}
        </section>

        {/* Clean Hairline Features Overview */}
        <section id="features" className="border-t border-line bg-surface/60">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
            <h2 className="text-lg font-bold tracking-tight text-ink">
              What is inside Roy Metadata Pro
            </h2>
            <div className="mt-6 divide-y divide-line border-t border-b border-line">
              {FEATURES_LIST.map((feat) => (
                <div
                  key={feat.index}
                  className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6"
                >
                  <span className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${feat.color}`}>
                    {feat.index}.
                  </span>
                  <h3 className="text-sm font-semibold text-ink sm:w-52 shrink-0">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-ink-muted">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-line py-6 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ink-muted">
          <span>© {new Date().getFullYear()} Roy Metadata Pro</span>
          <span>Adobe Stock · Shutterstock · Freepik · Magnific · Vecteezy · Dreamstime</span>
        </div>
      </footer>

      {/* Floating Help Button (matching screenshot) */}
      <button
        type="button"
        onClick={() => setHelpOpen(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 h-11 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-md transition-colors cursor-pointer"
        aria-label="Help and payment guide"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
        <span>Help</span>
      </button>

      {/* Help & Payment Guide Dialog */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-dialog-title"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface border border-line p-6 space-y-4 shadow-lg animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="help-dialog-title" className="text-base font-bold text-ink">
                  সাহায্য ও পেমেন্ট নির্দেশনা
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  কীভাবে প্রো মোড অ্যাক্টিভ করবেন
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Close help"
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-ink-secondary leading-relaxed">
              <p>
                ১. <strong className="text-ink">Start free</strong> বাটনে ক্লিক করে Google দিয়ে লগইন করলেই প্রতিদিন মেটাডেটা {FREE_DAILY_METADATA_LIMIT}টি, প্রম্পট {FREE_DAILY_PROMPT_LIMIT}টি, Adobe Tracker {FREE_DAILY_TRACKER_LIMIT}টি, ট্রেন্ডিং নিস সিলেকশন {FREE_DAILY_TRENDS_LIMIT}টি এবং মাসে {MONTHLY_FREE_VIDEO_LIMIT}টি 4K ভিডিও ফ্রি ব্যবহার করতে পারবেন।
              </p>
              <p>
                ২. প্রো নিতে নিচের নম্বরে Send Money করে লগইনের পর প্রো মোডাল থেকে পাস-কি দিয়ে আনলক করুন।
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-subtle p-3.5 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="font-sans text-ink-muted">bKash:</span>
                <span className="font-semibold text-ink">{paymentSettings.bkashNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-sans text-ink-muted">Nagad:</span>
                <span className="font-semibold text-ink">{paymentSettings.nagadNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-sans text-ink-muted">Rocket:</span>
                <span className="font-semibold text-ink">{paymentSettings.rocketNumber}</span>
              </div>
            </div>

            {paymentSettings.contactNote && (
              <p className="text-[11.5px] text-ink-muted leading-relaxed">
                {paymentSettings.contactNote}
              </p>
            )}

            {buildWhatsAppHelpUrl(paymentSettings) && (
              <a
                href={buildWhatsAppHelpUrl(paymentSettings)!}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                সরাসরি WhatsApp-এ মেসেজ দিন
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                setHelpOpen(false);
                if (!isAuthenticated) onStartFree();
              }}
              className="w-full h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {isAuthenticated ? 'ঠিক আছে' : 'Google দিয়ে লগইন করুন'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
