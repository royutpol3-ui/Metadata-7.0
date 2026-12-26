import { ExternalLink, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { GOOGLE_AI_STUDIO_KEY_URL, UserApiKeyPanel } from './UserApiKeyPanel';

interface ApiKeyModalProps {
  open: boolean;
  activeKey: string;
  onClose: () => void;
  onKeyChange: (nextKey: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ApiKeyModal({ open, activeKey, onClose, onKeyChange, onToast }: ApiKeyModalProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-surface border border-line p-5 sm:p-6 shadow-2xl animate-scale-in flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 text-amber-500 dark:text-amber-300" aria-hidden="true" />
            </div>
            <div>
              <h2 id="api-key-dialog-title" className="text-base font-bold text-ink leading-tight">
                Set Free Google API Key
              </h2>
              <p className="text-[11.5px] text-ink-muted mt-0.5">
                ১টি ফ্রি Key বসালেই পুরো প্রজেক্ট রান করবে!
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
        <div className="rounded-xl border border-sky-400/40 bg-sky-500/8 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-ink">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-sky-500 text-white text-[11px] font-black shrink-0">
              1
            </span>
            <span>প্রথমে Google থেকে ফ্রি API Key তৈরি করে কপি করুন</span>
          </div>
          <p className="text-[11.5px] text-ink-muted leading-relaxed pl-7">
            নিচের বাটনে ক্লিক করলেই Google AI Studio-এর API Key পেজ খুলবে। সেখানে <strong className="text-ink">&quot;Create API key&quot;</strong> ক্লিক করে <code className="font-mono text-[11px]">AIza...</code> Key টি কপি করুন।
          </p>
          <div className="pl-7">
            <a
              href={GOOGLE_AI_STUDIO_KEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 hover:brightness-110 text-white text-xs font-bold shadow-[0_4px_16px_rgba(99,102,241,0.35)] transition-all"
            >
              Google থেকে ফ্রি API Key নিন
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Step 2: Paste, Verify & Save */}
        <div className="rounded-xl border border-line bg-surface-subtle/65 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-ink">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black shrink-0">
              2
            </span>
            <span>কপি করা API Key এখানে পেস্ট করে Test &amp; Save করুন</span>
          </div>
          <UserApiKeyPanel
            activeKey={activeKey}
            onKeyChange={onKeyChange}
            onToast={onToast}
            defaultExpanded
            modalMode
            onVerified={onClose}
          />
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-emerald-500/8 border border-emerald-400/30 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-200 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            এই ১টি ফ্রি Key দিয়েই <strong>Metadata, Image-to-Prompt, Motion Studio AI ও Trending Niches</strong> সব চলবে। আপনার Key শুধুমাত্র আপনার ব্রাউজারেই সেভ থাকে—অন্য কেউ বা কোনো ডাটাবেজ দেখতে পারে না।
          </span>
        </div>
      </div>
    </div>
  );
}

