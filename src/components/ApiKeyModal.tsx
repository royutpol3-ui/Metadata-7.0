import { ExternalLink, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { GOOGLE_AI_STUDIO_KEY_URL, UserApiKeyPanel } from './UserApiKeyPanel';

interface ApiKeyModalProps {
  open: boolean;
  activeKey: string;
  backupKey?: string;
  onClose: () => void;
  onKeyChange: (nextKey: string) => void;
  onBackupKeyChange?: (nextKey: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ApiKeyModal({
  open,
  activeKey,
  backupKey = '',
  onClose,
  onKeyChange,
  onBackupKeyChange,
  onToast,
}: ApiKeyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/75 backdrop-blur-sm p-4 animate-fade-in overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl my-auto rounded-2xl bg-surface border border-line p-5 sm:p-6 shadow-2xl animate-scale-in flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 text-amber-500 dark:text-amber-300" aria-hidden="true" />
            </div>
            <div>
              <h2 id="api-key-dialog-title" className="text-base font-bold text-ink leading-tight">
                Set Dual Free Google API Keys
              </h2>
              <p className="text-[11.5px] text-ink-muted mt-0.5">
                একসাথে ২টি API সচল রাখুন — একটি Fail করলে অন্যটিতে অটো-শিফট হবে!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step 1: Direct link to Google AI Studio API Key page */}
        <div className="rounded-xl border border-line bg-surface-subtle p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-ink">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1c1c1e] dark:bg-[#f4f4f5] text-white dark:text-[#141416] text-[11px] font-bold shrink-0">
              1
            </span>
            <span>Google থেকে ১–২টি ফ্রি API Key তৈরি করে কপি করুন</span>
          </div>
          <p className="text-[11.5px] text-ink-muted leading-relaxed pl-7">
            নিচের বাটনে ক্লিক করে Google AI Studio থেকে <strong className="text-ink">&quot;Create API key&quot;</strong> দিয়ে আলাদা ২টি প্রজেক্ট/একাউন্টের <code className="font-mono text-[11px]">AIza...</code> Key কপি করুন।
          </p>
          <div className="pl-7">
            <a
              href={GOOGLE_AI_STUDIO_KEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="cosmic-cta inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2 rounded-lg text-white text-xs font-semibold transition-colors"
            >
              Google থেকে ফ্রি API Key নিন
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Step 2: Paste, Verify & Save both keys */}
        <div className="rounded-xl border border-line bg-surface-subtle/65 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-ink">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black shrink-0">
              2
            </span>
            <span>API Key 1 ও ব্যাকআপ API Key 2 পেস্ট করে Test &amp; Save করুন</span>
          </div>
          <UserApiKeyPanel
            activeKey={activeKey}
            onKeyChange={onKeyChange}
            backupKey={backupKey}
            onBackupKeyChange={onBackupKeyChange}
            onToast={onToast}
            defaultExpanded
            modalMode
            onVerified={onClose}
          />
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-emerald-500/8 border border-emerald-400/30 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-200 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            ইউজার ও এডমিন সবার জন্যই ২টি API একসাথে সচল থাকে—ভারি ব্যাচে একটি রেট-লিমিট বা Fail করলে অন্যটি অটোমেটিক কাজ চালিয়ে যাবে। সব Key শুধুমাত্র আপনার ব্রাউজারেই সেভ থাকে।
          </span>
        </div>
      </div>
    </div>
  );
}
