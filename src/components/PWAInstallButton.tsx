import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'login';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClass =
    variant === 'login'
      ? 'w-full flex items-center justify-center gap-2 rounded-xl border border-accent/45 bg-accent-soft hover:bg-accent-soft-hover text-accent-text font-semibold text-xs py-2.5 px-4 transition-colors cursor-pointer'
      : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-accent/55 bg-accent-soft text-xs font-semibold text-accent-text hover:bg-accent-soft-hover transition-colors whitespace-nowrap cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={buttonClass}>
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{variant === 'login' ? 'অ্যাপ হিসেবে ইনস্টল করুন' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={buttonClass}
        >
          <Share className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{variant === 'login' ? 'ফোনে অ্যাপ হিসেবে অ্যাড করুন' : 'Install'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 p-4 animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl bg-surface border border-line p-5 shadow-lg space-y-4 animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 id="ios-install-title" className="text-sm font-bold text-ink">
                  iPhone / iPad-এ অ্যাপ হিসেবে ইনস্টল করুন
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-ink-secondary list-decimal list-inside leading-relaxed">
                <li>
                  Safari-এর নিচের <strong>Share</strong> বাটনে ট্যাপ করুন।
                </li>
                <li>
                  নিচে স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।
                </li>
                <li>
                  উপরে <strong>Add</strong> চাপলেই অ্যাপের মতো হোম স্ক্রিনে চলে আসবে।
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-accent hover:bg-accent-hover text-accent-ink font-bold text-xs py-2 cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
