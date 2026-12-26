import {
  Crown,
  HelpCircle,
  KeyRound,
  LogOut,
  MessageCircle,
  Moon,
  RotateCcw,
  ShieldCheck,
  Star,
  Sun,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ThemeMode } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  itemCount: number;
  userEmail: string;
  userPhotoUrl?: string | null;
  isAdmin: boolean;
  isProActive: boolean;
  remainingProDays: number;
  isVideoProActive?: boolean;
  remainingVideoProDays?: number;
  remainingFreeToday: number;
  dailyFreeLimit: number;
  remainingFreeVideos?: number;
  monthlyFreeVideoLimit?: number;
  aiConfigured: boolean | null;
  priceBdt: number;
  whatsappUrl?: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenProModal: () => void;
  onOpenAdminModal: () => void;
  onSignOut: () => void;
  onClearAll: () => void;
  hasOwnApiKey: boolean;
  onOpenApiKeyModal: () => void;
  onOpenReviewsModal: () => void;
  reviewCount?: number;
  reviewAverage?: number;
}

export function Header({
  itemCount,
  userEmail,
  userPhotoUrl = null,
  isAdmin,
  isProActive,
  remainingProDays,
  isVideoProActive = false,
  remainingVideoProDays = 0,
  remainingFreeToday,
  dailyFreeLimit,
  remainingFreeVideos,
  monthlyFreeVideoLimit,
  priceBdt,
  whatsappUrl = null,
  theme,
  onToggleTheme,
  onOpenProModal,
  onOpenAdminModal,
  onSignOut,
  onClearAll,
  hasOwnApiKey,
  onOpenApiKeyModal,
  onOpenReviewsModal,
  reviewCount = 0,
  reviewAverage = 0,
}: HeaderProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [userPhotoUrl]);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen]);

  const handleConfirm = () => {
    onClearAll();
    setConfirmOpen(false);
  };

  const hasVideoQuota = remainingFreeVideos !== undefined && monthlyFreeVideoLimit !== undefined;
  const planLabel = isAdmin
    ? 'Owner Unlimited'
    : isProActive && isVideoProActive
      ? `Pro ${remainingProDays}d · Video ${remainingVideoProDays}d`
      : isProActive
        ? hasVideoQuota
          ? `Pro ${remainingProDays}d · Video ${remainingFreeVideos}/${monthlyFreeVideoLimit}`
          : `Pro · ${remainingProDays}d left`
        : isVideoProActive
          ? `Meta ${remainingFreeToday}/${dailyFreeLimit} · Video Pro ${remainingVideoProDays}d`
          : hasVideoQuota
            ? `Meta ${remainingFreeToday}/${dailyFreeLimit} · Video ${remainingFreeVideos}/${monthlyFreeVideoLimit}`
            : `Meta ${remainingFreeToday}/${dailyFreeLimit}`;

  const initialLetter = (userEmail?.trim()[0] || 'U').toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-30 h-[68px] bg-surface/75 backdrop-blur-xl border-b border-line px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3">
        {/* Left: Glowing infinity/knot mark + gradient wordmark + compact status pills */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-xl bg-gradient-to-tr from-cyan-400/35 via-indigo-500/35 to-fuchsia-500/35 blur-md opacity-80"
            />
            <svg
              width="40"
              height="40"
              viewBox="0 0 48 48"
              fill="none"
              aria-hidden="true"
              className="relative drop-shadow-[0_0_10px_rgba(56,189,248,0.45)]"
            >
              <defs>
                <linearGradient id="roy-knot-a" x1="4" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="50%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#d946ef" />
                </linearGradient>
                <linearGradient id="roy-knot-b" x1="44" y1="8" x2="4" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#c084fc" />
                  <stop offset="55%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>
              <path
                d="M14 14C19.5 8.5 28.5 8.5 34 14C39.5 19.5 39.5 28.5 34 34C28.5 39.5 19.5 39.5 14 34C8.5 28.5 8.5 19.5 14 14Z"
                stroke="url(#roy-knot-a)"
                strokeWidth="4.2"
                strokeLinecap="round"
                opacity="0.92"
              />
              <path
                d="M12 24C12 15 24 9 32 16C40 23 36 37 24 37C15 37 12 31 12 24Z"
                stroke="url(#roy-knot-b)"
                strokeWidth="3.2"
                strokeLinecap="round"
                opacity="0.88"
              />
              <path
                d="M16 17C22 21 26 27 32 31M32 17C26 21 22 27 16 31"
                stroke="white"
                strokeWidth="2.4"
                strokeLinecap="round"
                opacity="0.72"
              />
            </svg>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-[15px] sm:text-[18px] lg:text-[20px] font-extrabold tracking-tight uppercase whitespace-nowrap truncate leading-none bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-600 dark:from-amber-200 dark:via-fuchsia-200 dark:to-violet-300 bg-clip-text text-transparent">
                Roy Metadata Pro 7.0
              </h1>
              <span className="hidden xl:inline-flex items-center px-2.5 py-0.5 rounded-full border border-line bg-surface-subtle/80 text-[11px] font-semibold text-ink-secondary whitespace-nowrap shrink-0">
                {planLabel}
              </span>
              {hasOwnApiKey ? (
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-emerald-400/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:bg-emerald-500/20 transition-colors"
                >
                  API Set ✓
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Set Free API
                </button>
              )}
            </div>
            <p className="hidden sm:flex items-center gap-1.5 text-[11px] text-ink-muted truncate leading-tight mt-1 tabular-nums">
              <span className="truncate max-w-[230px]">{userEmail}</span>
              <span className="xl:hidden inline-flex items-center gap-1.5">
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">{planLabel}</span>
              </span>
            </p>
          </div>
        </div>

        {/* Right: Single unified rounded-2xl glass control dock */}
        <div className="flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-2xl border border-line bg-surface-subtle/70 dark:bg-[#121830]/75 backdrop-blur-md shadow-[0_6px_24px_rgba(4,8,24,0.28)] shrink-0">
          <PWAInstallButton variant="header" />

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'হোয়াইট (লাইট) মোডে যান' : 'ডার্ক মোডে যান'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border border-line/80 bg-surface/65 hover:bg-surface-hover text-ink-secondary hover:text-ink text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span className="hidden lg:inline">Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                <span className="hidden lg:inline">Dark Mode</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            title={hasOwnApiKey ? 'আপনার Google API Key চালু আছে' : 'আপনার ফ্রি Google API Key বসান'}
            aria-label="Set API Key"
            className={`inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hasOwnApiKey
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                : 'border-amber-400/65 bg-amber-500/18 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200'
            }`}
          >
            <KeyRound
              className={`w-3.5 h-3.5 ${
                hasOwnApiKey ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{hasOwnApiKey ? 'API Ready ✓' : 'Set API'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenReviewsModal}
            title="ইউজার রিভিউ দেখুন ও ৫ স্টার দিন"
            aria-label="Reviews"
            className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border border-amber-400/40 bg-amber-500/12 hover:bg-amber-500/22 text-xs font-semibold text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300 fill-amber-400 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Reviews</span>
            {reviewCount > 0 && (
              <span className="hidden lg:inline font-mono text-[11px] font-bold text-amber-700 dark:text-amber-200 tabular-nums">
                {reviewAverage.toFixed(1)}
              </span>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminModal}
              className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border border-line/80 bg-surface/65 hover:bg-surface-hover text-xs font-semibold text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
              <span className="hidden md:inline">Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProModal}
            className={`inline-flex items-center gap-1.5 h-8 sm:h-9 px-3 sm:px-3.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              (isProActive || isVideoProActive) && !isAdmin
                ? 'border border-violet-400/50 bg-violet-500/18 text-violet-700 dark:text-violet-200 hover:bg-violet-500/28'
                : 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 hover:brightness-105 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.38)]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isAdmin
                ? 'Pro Info'
                : isProActive && isVideoProActive
                  ? 'Pro + Video'
                  : isProActive
                    ? `Pro (${remainingProDays}d)`
                    : isVideoProActive
                      ? `Video (${remainingVideoProDays}d)`
                      : `প্রো মোড (${priceBdt}৳)`}
            </span>
          </button>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="হোয়াটসঅ্যাপে সাহায্য নিন (Help)"
              aria-label="WhatsApp Help"
              className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border border-line/80 bg-surface/65 hover:border-emerald-400/50 hover:bg-emerald-500/15 text-ink-secondary hover:text-emerald-700 dark:hover:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Help</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onOpenProModal}
              title="হেল্প ও সাপোর্ট তথ্য"
              aria-label="Help"
              className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border border-line/80 bg-surface/65 hover:border-emerald-400/50 hover:bg-emerald-500/15 text-ink-secondary hover:text-emerald-700 dark:hover:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Help</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => (itemCount > 0 ? setConfirmOpen(true) : onClearAll())}
            title="Reset workspace"
            aria-label="Reset workspace"
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-xl border border-line/70 bg-surface/55 hover:bg-surface-hover text-ink-muted hover:text-ink transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSignOut}
            title="লগআউট করুন"
            aria-label="Sign out"
            className="inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-xl border border-line/70 bg-surface/55 hover:bg-rose-500/15 text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-400/50 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {/* Circular User Avatar / Initial Badge */}
          <div
            title={userEmail}
            className="hidden sm:flex w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden ring-2 ring-violet-400/55 bg-gradient-to-br from-cyan-500 via-indigo-500 to-fuchsia-500 items-center justify-center shrink-0 ml-0.5"
          >
            {userPhotoUrl && !avatarFailed ? (
              <img
                src={userPhotoUrl}
                alt={userEmail || 'User avatar'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold text-white">{initialLetter}</span>
            )}
          </div>
        </div>
      </header>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 dark:bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl surface-card p-6 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="reset-dialog-title" className="text-base font-semibold text-ink">
              Clear all files and drafts?
            </h2>
            <p className="mt-2 text-sm text-ink-muted leading-relaxed">
              This removes all{' '}
              <span className="text-ink font-mono tabular-nums font-medium">{itemCount}</span> loaded{' '}
              {itemCount === 1 ? 'file' : 'files'} from the workspace and clears saved browser drafts. Your original files on disk are untouched.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover text-xs font-semibold text-ink transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-4 py-2 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                Clear Everything
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
