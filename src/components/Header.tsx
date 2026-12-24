import { Crown, HelpCircle, KeyRound, LogOut, MessageCircle, Moon, RotateCcw, ShieldCheck, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ThemeMode } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  itemCount: number;
  userEmail: string;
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
}

export function Header({
  itemCount,
  userEmail,
  isAdmin,
  isProActive,
  remainingProDays,
  isVideoProActive = false,
  remainingVideoProDays = 0,
  remainingFreeToday,
  dailyFreeLimit,
  remainingFreeVideos,
  monthlyFreeVideoLimit,
  aiConfigured,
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
}: HeaderProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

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
          ? `Free ${remainingFreeToday}/${dailyFreeLimit} · Video Pro ${remainingVideoProDays}d`
          : hasVideoQuota
            ? `Free ${remainingFreeToday}/${dailyFreeLimit} · Video ${remainingFreeVideos}/${monthlyFreeVideoLimit}`
            : `Free ${remainingFreeToday}/${dailyFreeLimit}`;

  return (
    <>
      <header className="sticky top-0 z-30 h-14 bg-surface/95 backdrop-blur-sm border-b border-line px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Crisp single-line wordmark + quiet unboxed metadata */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 flex items-center justify-center shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold tracking-tight text-ink whitespace-nowrap truncate leading-tight">
              Roy Metadata Pro
            </h1>
            <p className="hidden sm:flex items-center gap-1.5 text-[11px] text-ink-muted truncate leading-tight mt-0.5 tabular-nums">
              <span className="truncate max-w-[180px]">{userEmail}</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{planLabel}</span>
              {aiConfigured !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      aiConfigured
                        ? 'text-sky-700 dark:text-sky-400 font-medium whitespace-nowrap'
                        : 'text-amber-700 dark:text-amber-400 font-medium whitespace-nowrap'
                    }
                  >
                    {aiConfigured ? 'AI Ready' : 'AI Pending'}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Right: Clean, lightweight action controls + Theme Switch */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton variant="header" />

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'হোয়াইট (লাইট) মোডে যান' : 'ডার্ক মোডে যান'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-ink-secondary hover:text-ink text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden md:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
                <span className="hidden md:inline">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            title={hasOwnApiKey ? 'নিজের API Key চালু আছে' : 'নিজের Gemini API Key দিন'}
            aria-label="API Key settings"
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hasOwnApiKey
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
                : 'border-line bg-surface hover:bg-surface-subtle text-ink'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
            <span className="hidden sm:inline">{hasOwnApiKey ? 'API Key ✓' : 'API Key'}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminModal}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
              <span className="hidden md:inline">Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProModal}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              (isProActive || isVideoProActive) && !isAdmin
                ? 'border border-violet-500/35 dark:border-violet-400/40 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25'
                : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
            }`}
          >
            <Crown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isAdmin
                ? 'Pro Info'
                : isProActive && isVideoProActive
                  ? `Pro + Video`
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
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSignOut}
            title="লগআউট করুন"
            aria-label="Sign out"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-line bg-surface hover:bg-rose-50 dark:hover:bg-rose-500/15 text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-300 dark:hover:border-rose-500/40 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-surface border border-line p-6 animate-scale-in"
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
                className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-4 py-2 rounded-lg bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap cursor-pointer"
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
