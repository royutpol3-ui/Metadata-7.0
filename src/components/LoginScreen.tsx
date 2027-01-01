import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Lock,
  Moon,
  ShieldCheck,
  Star,
  Sun,
  Wand2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ThemeMode } from '../hooks/useTheme';
import {
  DEFAULT_FREE_QUOTA_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  type FreeQuotaSettings,
  type PaymentSettings,
  type SiteNotice,
} from '../services/accountService';
import {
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
import {
  buildAndroidChromeIntentUrl,
  isAndroidDevice,
  isInIframe,
  type AuthErrorHint,
} from '../services/firebase';
import {
  computeReviewsSummary,
  formatReviewDate,
  type UserReview,
} from '../services/reviewsService';
import { LiveNoticeBar } from './LiveNoticeBar';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  onSignIn: () => void;
  onSignInRedirect?: () => void;
  signingIn: boolean;
  error: string | null;
  errorHint?: AuthErrorHint;
  inAppBrowserName?: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  paymentSettings?: PaymentSettings;
  siteNotice?: SiteNotice;
  reviews?: UserReview[];
  quotaSettings?: FreeQuotaSettings;
}

function BrandKnotMark({ size = 36 }: { size?: number }) {
  return (
    <img
      src="/brand-icon.png"
      alt="MetaLOOM"
      width={size}
      height={size}
      className="rounded-xl object-cover shrink-0 border border-line"
      style={{ width: size, height: size }}
    />
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function PublicReviewAvatar({
  name,
  photoUrl,
}: {
  name: string;
  photoUrl: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const initial = (name.trim()[0] || 'U').toUpperCase();

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  return (
    <div className="w-8 h-8 rounded-full overflow-hidden ring-1 ring-line-strong bg-[#1c1c1e] dark:bg-[#323238] flex items-center justify-center shrink-0">
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="text-[11px] font-bold text-white">{initial}</span>
      )}
    </div>
  );
}

export function LoginScreen({
  onSignIn,
  onSignInRedirect,
  signingIn,
  error,
  errorHint = null,
  inAppBrowserName = null,
  theme,
  onToggleTheme,
  paymentSettings = DEFAULT_PAYMENT_SETTINGS,
  siteNotice,
  reviews = [],
  quotaSettings = DEFAULT_FREE_QUOTA_SETTINGS,
}: LoginScreenProps) {
  const [linkCopied, setLinkCopied] = useState(false);
  const priceBdt = Number(paymentSettings.priceBdt) || 99;
  const durationDays = Number(paymentSettings.durationDays) || 30;
  const twoMonthPriceBdt = resolveTwoMonthPriceBdt(paymentSettings);
  const twoMonthDurationDays = resolveTwoMonthDurationDays(paymentSettings);
  const sixMonthPriceBdt = resolveSixMonthPriceBdt(paymentSettings);
  const sixMonthDurationDays = resolveSixMonthDurationDays(paymentSettings);
  const videoPriceBdt = resolveVideoPriceBdt(paymentSettings);
  const videoDurationDays = resolveVideoDurationDays(paymentSettings);
  const videoTwoMonthPriceBdt = resolveVideoTwoMonthPriceBdt(paymentSettings);
  const videoTwoMonthDurationDays = resolveVideoTwoMonthDurationDays(paymentSettings);
  const videoSixMonthPriceBdt = resolveVideoSixMonthPriceBdt(paymentSettings);
  const videoSixMonthDurationDays = resolveVideoSixMonthDurationDays(paymentSettings);
  const proSavings = calcTwoMonthSavings(priceBdt, twoMonthPriceBdt);
  const videoSavings = calcTwoMonthSavings(videoPriceBdt, videoTwoMonthPriceBdt);
  const reviewSummary = useMemo(() => computeReviewsSummary(reviews), [reviews]);
  const inIframe = useMemo(() => isInIframe(), []);
  const chromeIntentUrl = useMemo(() => {
    if (typeof window === 'undefined' || !isAndroidDevice()) return null;
    return buildAndroidChromeIntentUrl(window.location.href);
  }, []);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2400);
    } catch {
      // Fallback for older WebViews
      const el = document.createElement('textarea');
      el.value = window.location.href;
      el.setAttribute('readonly', 'true');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2400);
    }
  };

  return (
    <div className="cosmic-shell min-h-screen w-full text-ink relative overflow-x-clip flex flex-col">
      {siteNotice && (
        <LiveNoticeBar
          notice={siteNotice}
          isAdmin={false}
          onOpenOffer={onSignIn}
        />
      )}
      {/* Clean minimal header bar */}
      <header className="relative z-10 w-full bg-surface border-b border-line">
        <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandKnotMark size={34} />
            <span className="text-[15.5px] sm:text-[17px] font-bold tracking-tight whitespace-nowrap truncate text-ink">
              MetaLOOM
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink-secondary hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-ink-secondary shrink-0" aria-hidden="true" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main balanced two-column split */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-2 pb-10 lg:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 xl:gap-16 items-center">
          {/* Left column: Editorial product overview */}
          <section className="order-2 lg:order-1 lg:col-span-7 space-y-8 animate-fade-in">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                <span className="h-px w-6 bg-line-strong" aria-hidden="true" />
                <span>Adobe / Shutterstock / Freepik</span>
              </div>

              <h1 className="text-[clamp(2rem,3.6vw,3.15rem)] font-bold tracking-[-0.03em] leading-[1.12] text-ink [text-wrap:balance]">
                MetaLOOM
              </h1>

              <p className="text-[15px] sm:text-[17px] text-ink-secondary leading-[1.7] max-w-[54ch]">
                প্রতিটি ইমেজ দেখে নিখুঁত SEO টাইটেল, কিওয়ার্ড, প্রম্পট ও অফলাইন EXIF/XMP মেটাডেটা তৈরি করুন — নিজের Gemini API Key দিয়ে।
              </p>
            </div>

            {/* Clean hairline-divided highlights (no nested box clutter) */}
            <ul className="divide-y divide-line border-y border-line">
              <li className="flex items-start gap-4 py-4">
                <span className="w-9 h-9 rounded-lg bg-surface border border-line text-ink-secondary flex items-center justify-center shrink-0 mt-0.5">
                  <ImageIcon className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-ink">ফ্রি প্ল্যান</p>
                  <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                    প্রতিদিন মেটাডেটা{' '}
                    <span className="text-ink font-semibold tabular-nums">
                      {quotaSettings.freeDailyMetadataLimit}টি
                    </span>
                    , প্রম্পট{' '}
                    <span className="text-ink font-semibold tabular-nums">
                      {quotaSettings.freeDailyPromptLimit}টি
                    </span>
                    , ট্র্যাকার{' '}
                    <span className="text-ink font-semibold tabular-nums">
                      {quotaSettings.freeDailyTrackerLimit}টি
                    </span>
                    , নিস{' '}
                    <span className="text-ink font-semibold tabular-nums">
                      {quotaSettings.freeDailyTrendsLimit}টি
                    </span>{' '}
                    ও মাসে{' '}
                    <span className="text-ink font-semibold tabular-nums">
                      {quotaSettings.freeMonthlyVideoLimit}টি ভিডিও
                    </span>{' '}
                    ফ্রি
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-4 py-4">
                <span className="w-9 h-9 rounded-lg bg-surface border border-line text-ink-secondary flex items-center justify-center shrink-0 mt-0.5">
                  <Crown className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-ink">প্রো মোড</p>
                  <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                    <span className="text-ink font-semibold tabular-nums">
                      {priceBdt}৳ / {durationDays} দিন
                    </span>
                    <span className="mx-1.5 text-ink-muted" aria-hidden="true">·</span>
                    <span className="text-ink font-semibold tabular-nums">
                      {twoMonthPriceBdt}৳ / {twoMonthDurationDays} দিন
                    </span>
                    <span className="mx-1.5 text-ink-muted" aria-hidden="true">·</span>
                    <span className="text-ink font-semibold tabular-nums">
                      {sixMonthPriceBdt}৳ / {sixMonthDurationDays} দিন
                    </span>
                    <span className="mx-1.5 text-ink-muted" aria-hidden="true">·</span>
                    <span className="text-ink font-semibold tabular-nums">
                      ভিডিও {videoPriceBdt}৳ / {videoTwoMonthPriceBdt}৳ / {videoSixMonthPriceBdt}৳
                    </span>{' '}
                    <span className="text-ink-muted">(বিকাশ / নগদ / রকেট)</span>
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-4 py-4">
                <span className="w-9 h-9 rounded-lg bg-surface border border-line text-ink-secondary flex items-center justify-center shrink-0 mt-0.5">
                  <Wand2 className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-ink">ডুয়াল API সাপোর্ট</p>
                  <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                    নিজের ১টি বা ২টি Gemini API Key সেট করে নির্বিঘ্নে কাজ করুন
                  </p>
                </div>
              </li>
            </ul>

            {/* Quiet unboxed marketplace & security meta row */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <ShieldCheck className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span>সুরক্ষিত Google লগইন</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-line-strong">·</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5 text-ink-secondary shrink-0" aria-hidden="true" />
                <span>Adobe / Shutterstock / Freepik</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-line-strong">·</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>বিকাশ / নগদ / রকেট</span>
              </span>
            </div>
          </section>

          {/* Right column: Clean flat login card */}
          <section className="order-1 lg:order-2 lg:col-span-5 w-full max-w-[440px] mx-auto lg:mx-0 lg:ml-auto animate-scale-in">
            <div className="relative surface-card rounded-2xl overflow-hidden">

              <div className="p-7 sm:p-9 space-y-6">
                <div className="flex flex-col items-center text-center space-y-3">
                  <BrandKnotMark size={52} />
                  <div className="space-y-1.5">
                    <h2 className="text-[22px] font-bold tracking-tight text-ink">
                      অ্যাকাউন্টে লগইন করুন
                    </h2>
                    <p className="text-[13px] text-ink-muted leading-relaxed">
                      লগইন করে আপনার API Key সেট করুন
                    </p>
                  </div>
                </div>

                {/* Compact pricing & free quota summary aligned cleanly */}
                <dl className="divide-y divide-line border-y border-line text-[13px]">
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-ink-muted shrink-0">ফ্রি প্ল্যান</dt>
                    <dd className="text-right font-semibold text-ink tabular-nums text-[12px]">
                      মেটা {quotaSettings.freeDailyMetadataLimit} · প্রম্পট {quotaSettings.freeDailyPromptLimit} · ট্র্যাকার {quotaSettings.freeDailyTrackerLimit} · নিস {quotaSettings.freeDailyTrendsLimit}/দিন · ভিডিও {quotaSettings.freeMonthlyVideoLimit}/মাস
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-ink-muted shrink-0">প্রো মোড</dt>
                    <dd className="text-right font-semibold text-ink tabular-nums text-[12px]">
                      {priceBdt}৳ ({durationDays} দিন) · {twoMonthPriceBdt}৳ ({twoMonthDurationDays} দিন) · {sixMonthPriceBdt}৳ ({sixMonthDurationDays} দিন)
                      {proSavings.isCheaper && (
                        <span className="ml-1.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                          {proSavings.amount}৳ সাশ্রয়
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-ink-muted shrink-0">ভিডিও প্রো</dt>
                    <dd className="text-right font-semibold text-ink tabular-nums text-[12px]">
                      {videoPriceBdt}৳ ({videoDurationDays} দিন) · {videoTwoMonthPriceBdt}৳ ({videoTwoMonthDurationDays} দিন) · {videoSixMonthPriceBdt}৳ ({videoSixMonthDurationDays} দিন)
                      {videoSavings.isCheaper && (
                        <span className="ml-1.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                          {videoSavings.amount}৳ সাশ্রয়
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {inAppBrowserName && !error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/12 px-3.5 py-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>
                        আপনি {inAppBrowserName}-এর ভেতরের ব্রাউজারে আছেন। এখানে Google লগইন কাজ করে না — নিচের লিংক কপি করে Chrome বা Safari-তে খুলুন।
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {chromeIntentUrl && (
                        <a
                          href={chromeIntentUrl}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Chrome-এ খুলুন</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyLink()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-white/80 dark:bg-amber-950/50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-100 hover:bg-white dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
                      >
                        {linkCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{linkCopied ? 'লিংক কপি হয়েছে' : 'লিংক কপি করুন'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/12 px-3.5 py-3 text-xs text-rose-700 dark:text-rose-200 leading-relaxed space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                    {errorHint === 'copy_link' && (
                      <div className="pl-6 flex flex-wrap items-center gap-2">
                        {chromeIntentUrl && (
                          <a
                            href={chromeIntentUrl}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Chrome-এ খুলুন</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyLink()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-white/80 dark:bg-rose-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 dark:text-rose-100 hover:bg-white dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                        >
                          {linkCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{linkCopied ? 'লিংক কপি হয়েছে' : 'লিংক কপি করুন'}</span>
                        </button>
                      </div>
                    )}
                    {errorHint === 'try_redirect' && onSignInRedirect && !inIframe && (
                      <div className="pl-6">
                        <button
                          type="button"
                          onClick={onSignInRedirect}
                          disabled={signingIn}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          <GoogleMark />
                          <span>একই ট্যাবে লগইন করুন</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={signingIn}
                    className="w-full h-12 flex items-center justify-center gap-3 rounded-xl bg-white hover:bg-[#f5f4f0] active:bg-[#eeece6] dark:bg-[#242429] dark:hover:bg-[#2c2c32] border border-line-strong text-[#1c1c1e] dark:text-[#f4f4f5] font-semibold text-[14px] px-4 transition-colors cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin text-ink-secondary shrink-0" aria-hidden="true" />
                    ) : (
                      <GoogleMark />
                    )}
                    <span>{signingIn ? 'লগইন হচ্ছে...' : 'Google / ইমেইল দিয়ে লগইন করুন'}</span>
                  </button>

                  {onSignInRedirect && !inAppBrowserName && !inIframe && (
                    <button
                      type="button"
                      onClick={onSignInRedirect}
                      disabled={signingIn}
                      className="w-full h-9 flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong hover:border-ink/40 bg-transparent hover:bg-surface-subtle text-[12px] font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      <span>পপ-আপ সমস্যা হলে একই ট্যাবে লগইন করুন</span>
                    </button>
                  )}

                  <PWAInstallButton variant="login" />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-1 text-[11.5px] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5 text-ink-secondary shrink-0" aria-hidden="true" />
                    <span>সুরক্ষিত Google লগইন</span>
                  </span>
                  <span aria-hidden="true" className="hidden sm:inline text-line-strong">·</span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Lock className="w-3 h-3 text-ink-secondary shrink-0" aria-hidden="true" />
                    <span>নিজের API Key সাপোর্ট</span>
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Public User Reviews Section (Visible Before Login) */}
      {reviews.length > 0 && (
        <section
          aria-label="User reviews"
          className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pb-12 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-8">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-ink">
                ইউজারদের রিভিউ
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-amber-400/45 bg-amber-500/14 text-xs font-bold text-amber-700 dark:text-amber-200 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                {reviewSummary.average.toFixed(1)} / 5.0
              </span>
              <span className="text-xs text-ink-muted tabular-nums">
                ({reviewSummary.total}টি রিভিউ)
              </span>
            </div>
            <p className="text-[11.5px] text-ink-muted">
              ভেরিফাইড কন্ট্রিবিউটরদের আসল মতামত
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {reviews.slice(0, 6).map((rev) => (
              <article
                key={rev.uid}
                className="surface-card rounded-2xl p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PublicReviewAvatar name={rev.authorName} photoUrl={rev.authorPhotoUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-ink truncate">
                      {rev.authorName}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`w-3 h-3 ${
                              n <= rev.rating
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-slate-400/35 dark:text-slate-700'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      <span className="text-[10.5px] text-ink-muted truncate">
                        {formatReviewDate(rev.updatedAt ?? rev.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {rev.comment.trim() ? (
                  <p className="text-[12.5px] text-ink-secondary leading-relaxed line-clamp-4 break-words">
                    “{rev.comment}”
                  </p>
                ) : (
                  <p className="text-[11.5px] italic text-ink-muted">
                    {rev.rating} স্টার রেটিং দিয়েছেন
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
