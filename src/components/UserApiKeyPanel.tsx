import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import {
  clearUserGeminiApiKey,
  setUserGeminiApiKey,
  verifyUserGeminiApiKey,
} from '../services/aiService';

interface UserApiKeyPanelProps {
  activeKey: string;
  onKeyChange: (nextKey: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  defaultExpanded?: boolean;
}

export function UserApiKeyPanel({ activeKey, onKeyChange, onToast, defaultExpanded = false }: UserApiKeyPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [draft, setDraft] = useState(activeKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const hasKey = activeKey.length >= 20;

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
          text: `সংযুক্ত! আল্ট্রা-ফাস্ট ব্যাচ মোড চালু হয়েছে${speedText}।`,
        });
        onToast(`নিজের Google API Key চালু হয়েছে${speedText}!`, 'success');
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
    onToast('নিজের API Key মুছে ফেলা হয়েছে। বিল্ট-ইন AI মোডে ফিরে গেছে।', 'info');
  };

  const maskedKey = hasKey
    ? `${activeKey.slice(0, 6)}••••••${activeKey.slice(-4)}`
    : '';

  return (
    <div className="rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0d1226]/70 px-3.5 py-2.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0 text-[12px]">
          {hasKey ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
                <Zap className="w-3 h-3" aria-hidden="true" />
                Own API Key (Ultra-Fast)
              </span>
              <span className="font-mono text-ink-muted text-[11px] truncate">{maskedKey}</span>
            </>
          ) : (
            <span className="inline-flex items-center gap-2 text-ink-secondary">
              <KeyRound className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                সুপার-ফাস্ট ও নিজের আনলিমিটেড কোটার জন্য নিজস্ব <strong className="text-ink font-semibold">Google API Key</strong> ব্যবহার করুন
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setDraft(activeKey);
            setStatusMsg(null);
            setExpanded((prev) => !prev);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-sky-500 via-indigo-500 to-fuchsia-500 hover:brightness-110 text-[11.5px] font-semibold text-white shadow-[0_3px_14px_rgba(99,102,241,0.35)] transition-all cursor-pointer whitespace-nowrap"
        >
          <KeyRound className="w-3 h-3" aria-hidden="true" />
          {expanded ? 'বন্ধ করুন' : hasKey ? 'Key পরিবর্তন / মুছুন' : 'নিজের API Key দিন'}
        </button>
      </div>

      {expanded && (
        <div className="rounded-lg border border-accent/40 bg-surface-subtle p-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                type={showKey ? 'text' : 'password'}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="AIza... (আপনার Google Gemini API Key পেস্ট করুন)"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-md border border-line bg-surface pl-3 pr-9 py-2 text-xs font-mono text-ink placeholder:text-ink-muted/55 focus:border-accent focus:outline-none"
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
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-40 text-accent-ink text-xs font-bold cursor-pointer whitespace-nowrap"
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
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-md border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Remove
              </button>
            )}
          </div>

          {statusMsg && (
            <p
              className={`text-[11px] font-medium ${
                statusMsg.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {statusMsg.text}
            </p>
          )}

          <p className="text-[11px] text-ink-muted leading-relaxed">
            আপনার Key শুধুমাত্র আপনার নিজের ব্রাউজারে সেভ থাকে (কোনো ডাটাবেজ বা অন্য ইউজারের সাথে শেয়ার হয় না)। ফ্রি Key নিতে ভিজিট করুন:{' '}
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-text underline hover:text-[#38BDF8]"
            >
              aistudio.google.com/apikey
            </a>
          </p>
        </div>
      )}
    </div>
  );
}
