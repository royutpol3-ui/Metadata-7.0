import { Crown, Image as ImageIcon, Lock, Moon, ShieldCheck, Sun, Wand2 } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import {
  DEFAULT_PAYMENT_SETTINGS,
  PRO_SIX_MONTH_PRICE_BDT,
  type PaymentSettings,
} from '../services/accountService';
import { resolveVideoPriceBdt } from '../utils/paymentPricing';
import { DAILY_FREE_LIMIT, MONTHLY_FREE_VIDEO_LIMIT } from '../services/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  onSignIn: () => void;
  signingIn: boolean;
  error: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  paymentSettings?: PaymentSettings;
}

export function LoginScreen({
  onSignIn,
  signingIn,
  error,
  theme,
  onToggleTheme,
  paymentSettings = DEFAULT_PAYMENT_SETTINGS,
}: LoginScreenProps) {
  const priceBdt = Number(paymentSettings.priceBdt) || 99;
  const durationDays = Number(paymentSettings.durationDays) || 30;
  const videoPriceBdt = resolveVideoPriceBdt(paymentSettings);

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center p-4 sm:p-6 relative">
      {/* Subtle Theme Switch at top right */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="absolute top-4 right-4 sm:top-6 sm:right-6 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Light Mode</span>
          </>
        ) : (
          <>
            <Moon className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
            <span>Dark Mode</span>
          </>
        )}
      </button>

      <div className="w-full max-w-[420px] surface-card rounded-2xl overflow-hidden animate-scale-in">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-indigo-600 via-violet-500 via-50% to-sky-500"
        />
        <div className="p-7 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 flex items-center justify-center shadow-xs">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect
                  x="3"
                  y="4"
                  width="11"
                  height="11"
                  rx="2"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <path
                  d="M17 6H21M17 10H21"
                  stroke="#FDE68A"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M7 19H21"
                  stroke="#BAE6FD"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-ink">
                Roy Metadata Pro
              </h1>
              <p className="text-[13px] text-ink-muted mt-1.5 leading-relaxed">
                প্রতিটি ইমেজ দেখে নিখুঁত SEO টাইটেল, কিওয়ার্ড, প্রম্পট ও অফলাইন EXIF/XMP মেটাডেটা তৈরি করুন — কোনো API Key ছাড়াই।
              </p>
            </div>
          </div>

          {/* Clean hairline-divided feature list with multi-color semantic icons */}
          <ul className="divide-y divide-line border-y border-line text-[13px]">
            <li className="flex items-center gap-3 py-3">
              <span className="w-7 h-7 rounded-lg bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-ink-secondary">
                <strong className="text-ink font-semibold">ফ্রি প্ল্যান:</strong> প্রতিদিন{' '}
                <span className="text-indigo-700 dark:text-indigo-300 font-semibold tabular-nums">{DAILY_FREE_LIMIT}টি AI কাজ</span> ও মাসে{' '}
                <span className="text-sky-700 dark:text-sky-300 font-semibold tabular-nums">{MONTHLY_FREE_VIDEO_LIMIT}টি ভিডিও</span> ফ্রি
              </span>
            </li>
            <li className="flex items-center gap-3 py-3">
              <span className="w-7 h-7 rounded-lg bg-amber-500/14 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-ink-secondary">
                <strong className="text-ink font-semibold">প্রো মোড:</strong>{' '}
                <span className="text-amber-700 dark:text-amber-400 font-semibold tabular-nums">{priceBdt}৳ / {durationDays} দিন</span>
                {' · '}
                <span className="text-indigo-700 dark:text-indigo-300 font-semibold tabular-nums">{PRO_SIX_MONTH_PRICE_BDT}৳ / ৬ মাস</span>
                {' · '}
                <span className="text-violet-700 dark:text-violet-300 font-semibold tabular-nums">ভিডিও {videoPriceBdt}৳</span>{' '}
                (বিকাশ / নগদ / রকেট)
              </span>
            </li>
            <li className="flex items-center gap-3 py-3">
              <span className="w-7 h-7 rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                <Wand2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-ink-secondary">
                <strong className="text-ink font-semibold">কোনো API ঝামেলা নেই:</strong> লগইন করলেই সাথে সাথে কাজ শুরু
              </span>
            </li>
          </ul>

          {error && (
            <div className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-600 hover:from-indigo-700 hover:via-violet-700 hover:to-sky-700 disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-all cursor-pointer shadow-xs"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {signingIn ? 'লগইন হচ্ছে...' : 'Google / ইমেইল দিয়ে লগইন করুন'}
          </button>

          <PWAInstallButton variant="login" />

          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
              <span>সুরক্ষিত Google লগইন</span>
            </span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Lock className="w-3 h-3 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
              <span>Adobe / Shutterstock / Freepik</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
