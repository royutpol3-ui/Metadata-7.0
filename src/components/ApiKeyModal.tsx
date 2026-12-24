import { KeyRound, X } from 'lucide-react';
import { useEffect } from 'react';
import { UserApiKeyPanel } from './UserApiKeyPanel';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-surface border border-line p-5 animate-scale-in flex flex-col gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-accent-text" aria-hidden="true" />
            <h2 id="api-key-dialog-title" className="text-base font-semibold text-ink">
              Google Gemini API Key
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center h-7 w-7 rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-xs text-ink-muted leading-relaxed">
          নিজের ফ্রি Gemini API Key দিলে সব AI ফিচার (Metadata, Prompt, Motion Studio, Trending) আপনার নিজের কোটায় চলবে, এবং কোনো 401 / কোটা সমস্যা হবে না।
        </p>
        <UserApiKeyPanel
          activeKey={activeKey}
          onKeyChange={onKeyChange}
          onToast={onToast}
          defaultExpanded
        />
      </div>
    </div>
  );
}
