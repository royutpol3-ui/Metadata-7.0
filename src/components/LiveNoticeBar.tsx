import { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, Megaphone, Pencil, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_SITE_NOTICE,
  saveSiteNotice,
  type SiteNotice,
} from '../services/accountService';

interface LiveNoticeBarProps {
  notice: SiteNotice;
  isAdmin: boolean;
  adminUid?: string;
  onOpenOffer?: () => void;
  onToast?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const EXAMPLE_NOTICE =
  'বিশেষ অফার! মেটাডাটা এবং ভিডিও একসাথে নিলে ২৫০ টাকায় পাচ্ছেন — ৪০% ছাড়!';

export function LiveNoticeBar({
  notice,
  isAdmin,
  adminUid,
  onOpenOffer,
  onToast,
}: LiveNoticeBarProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftText, setDraftText] = useState(notice.text);
  const [draftBadge, setDraftBadge] = useState(
    notice.badgeLabel || DEFAULT_SITE_NOTICE.badgeLabel
  );
  const [draftEnabled, setDraftEnabled] = useState(notice.enabled);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!editorOpen) {
      setDraftText(notice.text);
      setDraftBadge(notice.badgeLabel || DEFAULT_SITE_NOTICE.badgeLabel);
      setDraftEnabled(notice.enabled);
      setSaveError(null);
    }
  }, [notice, editorOpen]);

  useEffect(() => {
    if (!editorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setEditorOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorOpen, saving]);

  const trimmedText = notice.text.trim();
  const isVisibleToUsers = notice.enabled && trimmedText.length > 0;

  // Hide completely for regular users when notice is disabled or empty
  if (!isVisibleToUsers && !isAdmin) {
    return null;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUid) return;
    if (draftEnabled && draftText.trim().length === 0) {
      setSaveError('নোটিশ চালু রাখতে হলে কিছু টেক্সট লিখুন।');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await saveSiteNotice(
        {
          text: draftText,
          enabled: draftEnabled,
          badgeLabel: draftBadge,
        },
        adminUid
      );
      setEditorOpen(false);
      onToast?.(
        draftEnabled
          ? 'লাইভ নোটিশ সেভ হয়েছে এবং সবার জন্য চালু হয়েছে!'
          : 'লাইভ নোটিশ বন্ধ করে রাখা হয়েছে।',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('Missing or insufficient permissions')
          ? 'নোটিশ সেভ করার অনুমতি পাওয়া যায়নি। পেজ রিলোড করে আবার চেষ্টা করুন।'
          : 'নোটিশ সেভ করা যায়নি। আবার চেষ্টা করুন।';
      setSaveError(msg);
      onToast?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {isVisibleToUsers ? (
        <div
          role="region"
          aria-label="Live site notice"
          className="relative z-40 w-full border-b border-cyan-500/25 dark:border-cyan-400/25 bg-gradient-to-r from-indigo-50 via-violet-50 to-sky-50 dark:from-[#0f1730] dark:via-[#181739] dark:to-[#0f1e35]"
        >
          <div className="max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 py-2 flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-center justify-center gap-x-2.5 gap-y-1 text-center sm:text-left">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-amber-500 to-orange-400 text-slate-950 text-[10.5px] font-extrabold tracking-wide whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.35)]">
                <Megaphone className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{notice.badgeLabel || DEFAULT_SITE_NOTICE.badgeLabel}</span>
              </span>

              {onOpenOffer ? (
                <button
                  type="button"
                  onClick={onOpenOffer}
                  className="text-[12px] sm:text-[13px] font-semibold text-indigo-950 dark:text-slate-100 hover:text-indigo-700 dark:hover:text-cyan-300 transition-colors cursor-pointer leading-snug"
                >
                  {trimmedText}
                </button>
              ) : (
                <p className="text-[12px] sm:text-[13px] font-semibold text-indigo-950 dark:text-slate-100 leading-snug">
                  {trimmedText}
                </p>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-cyan-500/40 bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/18 text-[11px] font-semibold text-indigo-900 dark:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="লাইভ নোটিশ ইডিট করুন"
              >
                <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>ইডিট করুন</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="relative z-40 w-full border-b border-line bg-surface-subtle/75 px-3 sm:px-5 lg:px-6 py-1.5 flex items-center justify-center gap-2.5 text-[11px] text-ink-muted">
          <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>লাইভ নোটিশ এখন সবার জন্য বন্ধ আছে</span>
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-semibold cursor-pointer transition-colors"
          >
            <Pencil className="w-2.5 h-2.5" aria-hidden="true" />
            <span>নোটিশ লিখুন / চালু করুন</span>
          </button>
        </div>
      )}

      {/* Owner Live Notice Editor Modal */}
      {editorOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 dark:bg-black/75 backdrop-blur-xs p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-notice-editor-title"
          onClick={() => {
            if (!saving) setEditorOpen(false);
          }}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg surface-card rounded-2xl overflow-hidden shadow-2xl animate-scale-in"
          >
            <div
              aria-hidden="true"
              className="h-[2px] w-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500"
            />
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="cosmic-icon-glow w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                  </div>
                  <div>
                    <h2
                      id="live-notice-editor-title"
                      className="text-[15px] font-bold text-ink"
                    >
                      লাইভ নোটিশ ইডিট করুন
                    </h2>
                    <p className="text-[11.5px] text-ink-muted">
                      সেভ করলেই সাইটের উপরে সবার স্ক্রিনে সাথে সাথে আপডেট হবে।
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditorOpen(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Visibility Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/70 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  {draftEnabled ? (
                    <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                  )}
                  <span>{draftEnabled ? 'নোটিশ চালু আছে (সবার জন্য দৃশ্যমান)' : 'নোটিশ বন্ধ আছে (লুকানো)'}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftEnabled}
                  onClick={() => setDraftEnabled((v) => !v)}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    draftEnabled
                      ? 'bg-gradient-to-r from-cyan-500 to-indigo-500'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      draftEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Badge label */}
              <div className="space-y-1.5">
                <label
                  htmlFor="live-notice-badge"
                  className="block text-[11.5px] font-semibold text-ink-secondary"
                >
                  ব্যাজ লেবেল (সংক্ষিপ্ত)
                </label>
                <input
                  id="live-notice-badge"
                  type="text"
                  maxLength={40}
                  value={draftBadge}
                  onChange={(e) => setDraftBadge(e.target.value)}
                  placeholder="বিশেষ অফার / লাইভ নোটিশ"
                  className="cosmic-input w-full rounded-xl px-3.5 py-2 text-xs text-ink"
                />
              </div>

              {/* Main Notice Text */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="live-notice-text"
                    className="block text-[11.5px] font-semibold text-ink-secondary"
                  >
                    নোটিশের লেখা
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                    {draftText.length}/500
                  </span>
                </div>
                <textarea
                  id="live-notice-text"
                  rows={3}
                  maxLength={500}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={EXAMPLE_NOTICE}
                  className="cosmic-input w-full rounded-xl px-3.5 py-2.5 text-[13px] text-ink leading-relaxed resize-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setDraftBadge('বিশেষ অফার');
                    setDraftText(EXAMPLE_NOTICE);
                    setDraftEnabled(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>৪০% ছাড়ের উদাহরণ লেখা বসান</span>
                </button>
              </div>

              {/* Live Preview */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-ink-muted">
                  লাইভ প্রিভিউ
                </span>
                <div className="rounded-xl border border-cyan-500/25 bg-gradient-to-r from-indigo-50 via-violet-50 to-sky-50 dark:from-[#0f1730] dark:via-[#181739] dark:to-[#0f1e35] px-3 py-2 flex flex-wrap items-center justify-center gap-2 text-center">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-amber-500 to-orange-400 text-slate-950 text-[10px] font-extrabold whitespace-nowrap">
                    <Megaphone className="w-2.5 h-2.5" aria-hidden="true" />
                    {draftBadge.trim() || DEFAULT_SITE_NOTICE.badgeLabel}
                  </span>
                  <span className="text-xs font-semibold text-indigo-950 dark:text-slate-100">
                    {draftText.trim() || 'আপনার নোটিশ এখানে দেখাবে...'}
                  </span>
                </div>
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/12 px-3 py-2 text-xs text-rose-700 dark:text-rose-200"
                >
                  {saveError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditorOpen(false)}
                  className="h-9 px-4 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover text-xs font-semibold text-ink-secondary cursor-pointer transition-colors"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cosmic-cta h-9 px-5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer transition-all"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>সেভ হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>সেভ ও লাইভ করুন</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
