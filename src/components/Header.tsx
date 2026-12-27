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
  activeKeyCount?: number;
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
  activeKeyCount,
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
      <header className="sticky top-0 z-30 h-[64px] bg-surface border-b border-line px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3">
        {/* Left: Crisp minimal charcoal code mark + clean wordmark */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#1c1c1e] dark:bg-[#f4f4f5] text-white dark:text-[#141416] flex items-center justify-center shrink-0">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="8 7 3 12 8 17" />
              <polyline points="16 7 21 12 16 17" />
              <line x1="14" y1="4" x2="10" y2="20" />
            </svg>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-[15px] sm:text-[17px] font-bold tracking-tight whitespace-nowrap truncate leading-none text-ink">
                Roy Metadata Pro 7.0
              </h1>
              <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md border border-line bg-surface-subtle text-[11px] font-medium text-ink-secondary whitespace-nowrap shrink-0">
                {planLabel}
              </span>
              {hasOwnApiKey ? (
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-emerald-400/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:bg-emerald-500/20 transition-colors"
                >
                  {activeKeyCount === 2 ? '2 APIs Active ✓' : 'API Set ✓'}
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

        {/* Right: Clean lightweight flat control bar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton variant="header" />

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'হোয়াইট (লাইট) মোডে যান' : 'ডার্ক মোডে যান'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-ink-secondary hover:text-ink text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden lg:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
                <span className="hidden lg:inline">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            title={hasOwnApiKey ? 'আপনার Google API Key চালু আছে' : 'আপনার ফ্রি Google API Key বসান'}
            aria-label="Set API Key"
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hasOwnApiKey
                ? 'border-emerald-600/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                : 'border-amber-600/35 bg-amber-500/10 hover:bg-amber-500/18 text-amber-800 dark:text-amber-200'
            }`}
          >
            <KeyRound
              className={`w-3.5 h-3.5 ${
                hasOwnApiKey ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {hasOwnApiKey
                ? activeKeyCount === 2
                  ? '2 APIs ✓'
                  : 'API Ready ✓'
                : 'Set API'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenReviewsModal}
            title="ইউজার রিভিউ দেখুন ও ৫ স্টার দিন"
            aria-label="Reviews"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Reviews</span>
            {reviewCount > 0 && (
              <span className="hidden lg:inline font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                {reviewAverage.toFixed(1)}
              </span>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminModal}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
              <span className="hidden md:inline">Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProModal}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              (isProActive || isVideoProActive) && !isAdmin
                ? 'border border-line-strong bg-surface-subtle text-ink hover:bg-surface-hover'
                : 'cosmic-cta text-white'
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
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-ink-secondary hover:text-ink text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-ink-secondary hover:text-ink text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg border border-line bg-surface hover:bg-surface-hover text-ink-muted hover:text-ink transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSignOut}
            title="লগআউট করুন"
            aria-label="Sign out"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-line bg-surface hover:bg-rose-500/10 text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-400/40 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {/* Clean Circular User Avatar */}
          <div
            title={userEmail}
            className="hidden sm:flex w-8 h-8 rounded-full overflow-hidden border border-line-strong bg-[#1c1c1e] dark:bg-[#3f3f46] items-center justify-center shrink-0 ml-0.5"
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
