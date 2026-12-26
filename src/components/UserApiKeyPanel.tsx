import { CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, Loader2, Trash2, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  clearUserGeminiApiKey,
  setUserGeminiApiKey,
  verifyUserGeminiApiKey,
} from '../services/aiService';

export const GOOGLE_AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey';

interface UserApiKeyPanelProps {
  activeKey: string;
  onKeyChange: (nextKey: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  defaultExpanded?: boolean;
  modalMode?: boolean;
  onVerified?: () => void;
}

export function UserApiKeyPanel({
  activeKey,
  onKeyChange,
  onToast,
  defaultExpanded = false,
  modalMode = false,
  onVerified,
}: UserApiKeyPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded || modalMode);
  const [draft, setDraft] = useState(activeKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraft(activeKey);
  }, [activeKey]);

  const hasKey = activeKey.trim().length >= 20;

  const handleTestAndSave = async () => {
    const cleaned = draft.trim();
    if (cleaned.length < 20) {
      setStatusMsg({ ok: false, text: 'সঠিক Google Gemini API Key লিখুন (কমপক্ষে ২০ অক্ষর)।' });
      return;
    }
    setTesting(true);
    setStatusMsg(null);
    try {
      const result = await verifyUserGeminiApiKey(cleaned);
      if (result.ok) {
        const saved = setUserGeminiApiKey(cleaned);
        onKeyChange(saved);
        const speedText = result.latencyMs > 0 ? ` (${result.latencyMs}ms)` : '';
        setStatusMsg({
          ok: true,
          text: `সংযুক্ত! আপনার ফ্রি API দিয়ে পুরো প্রজেক্ট চালু হয়েছে${speedText}।`,
        });
        onToast(`আপনার Google API Key চালু হয়েছে${speedText}!`, 'success');
        if (modalMode) {
          onVerified?.();
        } else {
          setExpanded(false);
        }
      } else {
        setStatusMsg({ ok: false, text: result.message });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'API Key যাচাই করা যায়নি।',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleRemove = () => {
    clearUserGeminiApiKey();
    setDraft('');
    setStatusMsg(null);
    onKeyChange('');
    onToast('API Key মুছে ফেলা হয়েছে। আবার কাজ করতে নতুন ফ্রি Google API Key বসান।', 'info');
  };

  const maskedKey = hasKey
    ? `${activeKey.slice(0, 6)}••••••${activeKey.slice(-4)}`
    : '';

  const formContent = (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            type={showKey ? 'text' : 'password'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !testing && draft.trim().length >= 20) {
                void handleTestAndSave();
              }
            }}
            placeholder="AIza... (আপনার Google Gemini API Key পেস্ট করুন)"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-lg border border-line bg-surface pl-3 pr-9 py-2.5 text-xs font-mono text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
          >
            {showKey ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <button
          type="button"
          disabled={testing || draft.trim().length < 20}
          onClick={() => void handleTestAndSave()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-500 hover:brightness-110 disabled:opacity-40 text-white text-xs font-bold cursor-pointer whitespace-nowrap shadow-sm"
        >
          {testing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              যাচাই হচ্ছে...
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Test &amp; Save
            </>
          )}
        </button>

        {hasKey && (
          <button
            type="button"
            onClick={handleRemove}
            className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-lg border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Remove
          </button>
        )}
      </div>

      {statusMsg && (
        <p
          className={`text-[11.5px] font-medium ${
            statusMsg.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
          }`}
        >
          {statusMsg.text}
        </p>
      )}

      {!modalMode && (
        <p className="text-[11px] text-ink-muted leading-relaxed">
          আপনার Key শুধুমাত্র আপনার ব্রাউজারেই সেভ থাকে (কারো সাথে শেয়ার হয় না)। ফ্রি Key নিতে:{' '}
          <a
            href={GOOGLE_AI_STUDIO_KEY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-text font-semibold underline hover:text-sky-400"
          >
            aistudio.google.com/apikey ↗
          </a>
        </p>
      )}
    </div>
  );

  if (modalMode) {
    return (
      <div className="space-y-2">
        {hasKey && (
          <div className="flex items-center gap-2 text-[11.5px] text-emerald-700 dark:text-emerald-300 font-medium">
            <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>বর্তমান Key চালু আছে:</span>
            <span className="font-mono text-ink-secondary">{maskedKey}</span>
          </div>
        )}
        {formContent}
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 space-y-2.5 transition-colors ${
        hasKey
          ? 'border-emerald-400/35 bg-emerald-500/5 dark:bg-emerald-500/8'
          : 'border-amber-400/55 bg-amber-500/10 dark:bg-amber-500/10'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0 text-[12px]">
          {hasKey ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                <Zap className="w-3 h-3" aria-hidden="true" />
                API Ready ✓
              </span>
              <span className="font-mono text-ink-muted text-[11px] truncate">{maskedKey}</span>
            </>
          ) : (
            <span className="inline-flex items-center gap-2 text-ink">
              <KeyRound className="w-4 h-4 text-amber-500 dark:text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                কাজ শুরু করতে আপনার নিজের <strong className="font-bold">ফ্রি Google API Key</strong> বসান — পুরো প্রজেক্ট রান করবে!
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasKey && (
            <a
              href={GOOGLE_AI_STUDIO_KEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-sky-400/50 bg-sky-500/12 hover:bg-sky-500/22 text-[11.5px] font-semibold text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap"
            >
              Get Free API
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              setDraft(activeKey);
              setStatusMsg(null);
              setExpanded((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-bold transition-all cursor-pointer whitespace-nowrap border ${
              hasKey
                ? 'border-emerald-400/45 bg-surface hover:bg-surface-hover text-emerald-700 dark:text-emerald-300'
                : 'border-amber-400/70 bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_2px_12px_rgba(251,191,36,0.35)]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            {expanded ? 'বন্ধ করুন' : hasKey ? 'API পরিবর্তন / মুছুন' : 'Set API'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="rounded-lg border border-accent/35 bg-surface-subtle p-3">
          {formContent}
        </div>
      )}
    </div>
  );
}

