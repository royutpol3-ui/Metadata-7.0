import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  clearUserGeminiApiKey,
  clearUserGeminiBackupApiKey,
  setUserGeminiApiKey,
  setUserGeminiBackupApiKey,
  verifyUserGeminiApiKey,
} from '../services/aiService';

export const GOOGLE_AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey';

interface UserApiKeyPanelProps {
  activeKey: string;
  onKeyChange: (nextKey: string) => void;
  backupKey?: string;
  onBackupKeyChange?: (nextKey: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  defaultExpanded?: boolean;
  modalMode?: boolean;
  onVerified?: () => void;
}

interface KeySlotCardProps {
  slot: 1 | 2;
  title: string;
  subtitle: string;
  savedKey: string;
  otherKey: string;
  onSave: (key: string) => void;
  onRemove: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function maskKey(key: string): string {
  const cleaned = key.trim();
  if (cleaned.length < 12) return '';
  return `${cleaned.slice(0, 6)}••••••${cleaned.slice(-4)}`;
}

function KeySlotCard({
  slot,
  title,
  subtitle,
  savedKey,
  otherKey,
  onSave,
  onRemove,
  onToast,
}: KeySlotCardProps) {
  const [draft, setDraft] = useState(savedKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraft(savedKey);
  }, [savedKey]);

  const hasSaved = savedKey.trim().length >= 20;

  const handleTestAndSave = async () => {
    const cleaned = draft.trim();
    if (cleaned.length < 20) {
      setStatusMsg({ ok: false, text: 'সঠিক Google Gemini API Key লিখুন (কমপক্ষে ২০ অক্ষর)।' });
      return;
    }
    if (otherKey.trim() && cleaned === otherKey.trim()) {
      setStatusMsg({
        ok: false,
        text: 'দুটি ঘরে একই Key দেওয়া যাবে না। ব্যাকআপের জন্য আলাদা একটি API Key দিন।',
      });
      return;
    }
    setTesting(true);
    setStatusMsg(null);
    try {
      const result = await verifyUserGeminiApiKey(cleaned);
      if (result.ok) {
        onSave(cleaned);
        const speedText = result.latencyMs > 0 ? ` (${result.latencyMs}ms)` : '';
        setStatusMsg({
          ok: true,
          text:
            slot === 1
              ? `API Key 1 সংযুক্ত ও সচল${speedText}!`
              : `API Key 2 (ব্যাকআপ) সংযুক্ত ও সচল${speedText}! অটো-শিফট চালু।`,
        });
        onToast(
          slot === 1
            ? `API Key 1 চালু হয়েছে${speedText}!`
            : `API Key 2 (ব্যাকআপ) চালু হয়েছে${speedText}!`,
          'success'
        );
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
    onRemove();
    setDraft('');
    setStatusMsg(null);
    onToast(
      slot === 1
        ? 'API Key 1 মুছে ফেলা হয়েছে।'
        : 'API Key 2 (ব্যাকআপ) মুছে ফেলা হয়েছে।',
      'info'
    );
  };

  return (
    <div
      className={`rounded-xl border p-3 space-y-2 transition-colors ${
        hasSaved
          ? 'border-emerald-400/45 bg-emerald-500/6 dark:bg-emerald-500/10'
          : 'border-line bg-surface'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10.5px] font-black shrink-0 ${
                hasSaved
                  ? 'bg-emerald-500 text-white'
                  : slot === 1
                    ? 'bg-[#1c1c1e] dark:bg-[#f4f4f5] text-white dark:text-[#141416]'
                    : 'bg-zinc-600 dark:bg-zinc-400 text-white dark:text-[#141416]'
              }`}
            >
              {slot}
            </span>
            <span className="text-xs font-bold text-ink">{title}</span>
            {hasSaved && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Zap className="w-2.5 h-2.5" aria-hidden="true" />
                সচল ✓
              </span>
            )}
          </div>
          <p className="text-[11px] text-ink-muted mt-0.5 pl-7">{subtitle}</p>
        </div>
        {hasSaved && (
          <span className="font-mono text-[10.5px] text-ink-muted pl-7 sm:pl-0">
            {maskKey(savedKey)}
          </span>
        )}
      </div>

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
            placeholder={
              slot === 1
                ? 'AIza... (১ম Google Gemini API Key পেস্ট করুন)'
                : 'AIza... (২য় ব্যাকআপ API Key — ঐচ্ছিক)'
            }
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-lg border border-line bg-surface pl-3 pr-9 py-2 text-xs font-mono text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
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
          className="cosmic-cta inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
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

        {hasSaved && (
          <button
            type="button"
            onClick={handleRemove}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Remove
          </button>
        )}
      </div>

      {statusMsg && (
        <p
          className={`text-[11px] font-medium ${
            statusMsg.ok
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'
          }`}
        >
          {statusMsg.text}
        </p>
      )}
    </div>
  );
}

export function UserApiKeyPanel({
  activeKey,
  onKeyChange,
  backupKey = '',
  onBackupKeyChange,
  onToast,
  defaultExpanded = false,
  modalMode = false,
  onVerified,
}: UserApiKeyPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded || modalMode);

  const hasPrimary = activeKey.trim().length >= 20;
  const hasBackup = backupKey.trim().length >= 20 && backupKey.trim() !== activeKey.trim();
  const activeCount = (hasPrimary ? 1 : 0) + (hasBackup ? 1 : 0);

  const slotsContent = (
    <div className="space-y-2.5">
      {activeCount === 2 && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>২টি API একসাথে সচল আছে — ভারি কাজে একটি ব্যর্থ হলে অন্যটিতে অটো-শিফট হবে।</span>
        </div>
      )}

      <KeySlotCard
        slot={1}
        title="API Key 1 (Primary)"
        subtitle="মূল সচল Google Gemini API Key"
        savedKey={activeKey}
        otherKey={backupKey}
        onSave={(cleaned) => {
          const saved = setUserGeminiApiKey(cleaned);
          onKeyChange(saved);
        }}
        onRemove={() => {
          clearUserGeminiApiKey();
          onKeyChange('');
        }}
        onToast={onToast}
      />

      <KeySlotCard
        slot={2}
        title="API Key 2 (Backup · Auto-Failover)"
        subtitle="ভারি কাজে ১ম Key ফেল/লিমিট হলে অটো এখানে শিফট হবে"
        savedKey={backupKey}
        otherKey={activeKey}
        onSave={(cleaned) => {
          const saved = setUserGeminiBackupApiKey(cleaned);
          onBackupKeyChange?.(saved);
        }}
        onRemove={() => {
          clearUserGeminiBackupApiKey();
          onBackupKeyChange?.('');
        }}
        onToast={onToast}
      />

      {modalMode && activeCount > 0 && onVerified && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onVerified}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-sm"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            {activeCount === 2 ? '২টি API সেভ সম্পন্ন — কাজ শুরু করুন' : 'সম্পন্ন — কাজ শুরু করুন'}
          </button>
        </div>
      )}

      {!modalMode && (
        <p className="text-[11px] text-ink-muted leading-relaxed">
          দুটি Key শুধুমাত্র আপনার ব্রাউজারেই সেভ থাকে (কারো সাথে শেয়ার হয় না)। ফ্রি Key নিতে:{' '}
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
    return slotsContent;
  }

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 space-y-2.5 transition-colors ${
        activeCount > 0
          ? 'border-emerald-400/35 bg-emerald-500/5 dark:bg-emerald-500/8'
          : 'border-amber-400/55 bg-amber-500/10 dark:bg-amber-500/10'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0 text-[12px]">
          {activeCount > 0 ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                <Zap className="w-3 h-3" aria-hidden="true" />
                {activeCount === 2 ? '2 APIs Ready ✓' : 'API Ready ✓'}
              </span>
              <span className="font-mono text-ink-muted text-[11px] truncate">
                {hasPrimary ? maskKey(activeKey) : maskKey(backupKey)}
                {activeCount === 2 ? ' + Backup' : ''}
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-2 text-ink">
              <KeyRound className="w-4 h-4 text-amber-500 dark:text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                কাজ শুরু করতে আপনার <strong className="font-bold">১–২টি ফ্রি Google API Key</strong> বসান — অটো-শিফটসহ পুরো প্রজেক্ট রান করবে!
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCount < 2 && (
            <a
              href={GOOGLE_AI_STUDIO_KEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[11.5px] font-medium text-ink transition-colors whitespace-nowrap"
            >
              Get Free API
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
              activeCount > 0
                ? 'border-emerald-600/30 bg-emerald-500/8 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-600/35 bg-amber-500/10 hover:bg-amber-500/18 text-amber-800 dark:text-amber-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            {expanded
              ? 'বন্ধ করুন'
              : activeCount === 2
                ? 'API পরিচালনা'
                : activeCount === 1
                  ? '+ ২য় ব্যাকআপ API'
                  : 'Set API'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="rounded-lg border border-accent/35 bg-surface-subtle p-3">
          {slotsContent}
        </div>
      )}
    </div>
  );
}
