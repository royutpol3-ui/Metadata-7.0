import { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_SITE_NOTICE,
  saveSiteNotice,
  type SiteNotice,
} from '../services/accountService';
import {
  DEFAULT_MARKER_NOTICE_TEXT,
  OFFER_HEADLINE_DEFAULTS,
  isLegacySiteNotice,
  parseOfferHeadline,
  type OfferHeadlineModel,
} from '../utils/offerHeadline';

interface LiveNoticeBarProps {
  notice: SiteNotice;
  isAdmin: boolean;
  adminUid?: string;
  onOpenOffer?: () => void;
  onToast?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

interface MarkerOfferCardProps {
  headline: OfferHeadlineModel;
  onClaim?: () => void;
  isAdmin?: boolean;
  onOpenEditor?: () => void;
  compactPreview?: boolean;
}

function MarkerOfferCard({
  headline,
  onClaim,
  isAdmin = false,
  onOpenEditor,
  compactPreview = false,
}: MarkerOfferCardProps) {
  const contentNode = (
    <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center sm:text-left">
      {headline.kicker && (
        <span className="font-extrabold text-red-600 dark:text-red-400 text-[13px] sm:text-[14px] whitespace-nowrap">
          {headline.kicker}
        </span>
      )}

      <span className="font-extrabold text-red-600 dark:text-red-400 text-[13px] sm:text-[14px] inline-flex items-center flex-wrap gap-1.5 justify-center sm:justify-start">
        {headline.prefix && <span>{headline.prefix}</span>}

        {headline.highlight && (
          <span className="relative inline-block whitespace-nowrap px-2 py-0.5 mx-0.5">
            {/* Cyan Marker Brush Stroke Backdrop */}
            <svg
              aria-hidden="true"
              viewBox="0 0 320 56"
              preserveAspectRatio="none"
              className="pointer-events-none select-none absolute -inset-x-1.5 inset-y-[4%] w-[calc(100%+12px)] h-[92%] z-0"
            >
              <path
                d="M10 11 C78 6, 224 5, 309 9 L302 15 L314 19 L305 27 L315 35 L303 44 C232 48, 86 49, 13 46 L4 41 L14 34 L3 27 L13 19 Z"
                fill="#1CC2DC"
              />
              <path
                d="M18 14 C105 9, 218 9, 299 13 L296 20 C205 17, 102 18, 16 21 Z"
                fill="#35D4EC"
                opacity="0.72"
              />
              <path
                d="M14 39 C96 42, 215 41, 304 37 L300 44 C216 47, 94 47, 12 44 Z"
                fill="#14ADC6"
                opacity="0.55"
              />
            </svg>

            {/* Highlighted Text */}
            <span className="relative z-10 text-[#0A0D12] font-bold">
              {headline.highlight}
            </span>

            {/* Hand-Drawn Double Cyan Underline */}
            <svg
              aria-hidden="true"
              viewBox="0 0 320 18"
              preserveAspectRatio="none"
              className="pointer-events-none select-none absolute left-0 -bottom-1 w-full h-2 z-10"
              fill="none"
            >
              <path
                d="M6 6.5 C98 2.2, 216 2.5, 314 5.5"
                stroke="#18BDD6"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d="M58 13 C138 10.2, 226 10.4, 292 12.6"
                stroke="#2AD0EA"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            </svg>
          </span>
        )}

        {headline.suffix && <span>{headline.suffix}</span>}
      </span>
    </div>
  );

  return (
    <div
      className={`relative w-full flex items-center justify-between gap-3 px-3 sm:px-5 py-2 rounded-xl border border-[#DDD8CC] dark:border-zinc-700/80 bg-[#FCFBF7] dark:bg-[#18181b] shadow-xs ${
        compactPreview ? 'scale-100' : ''
      }`}
    >
      <div className="flex-1 min-w-0 flex items-center justify-center sm:justify-start">
        {onClaim && !compactPreview ? (
          <button
            type="button"
            onClick={onClaim}
            className="text-left w-full sm:w-auto hover:opacity-90 transition-opacity cursor-pointer"
          >
            {contentNode}
          </button>
        ) : (
          contentNode
        )}
      </div>

      {isAdmin && onOpenEditor && !compactPreview && (
        <button
          type="button"
          onClick={onOpenEditor}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[#D4CFC2] dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-white/90 text-[11px] font-medium text-[#3D352A] dark:text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="লাইভ নোটিশ ইডিট করুন"
        >
          <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>ইডিট করুন</span>
        </button>
      )}
    </div>
  );
}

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
      const legacy = isLegacySiteNotice(notice.text, notice.badgeLabel);
      setDraftText(legacy ? DEFAULT_MARKER_NOTICE_TEXT : notice.text);
      setDraftBadge(
        legacy
          ? OFFER_HEADLINE_DEFAULTS.badgeLabel
          : notice.badgeLabel || DEFAULT_SITE_NOTICE.badgeLabel
      );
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

  const parsedHeadline = parseOfferHeadline(notice);
  const isVisibleToUsers = notice.enabled && (notice.text.trim().length > 0 || parsedHeadline.isPreset);

  // Hide completely for regular users when notice is disabled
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

  const previewHeadline = parseOfferHeadline({
    text: draftText.trim() || DEFAULT_MARKER_NOTICE_TEXT,
    badgeLabel: draftBadge.trim() || OFFER_HEADLINE_DEFAULTS.badgeLabel,
  });

  return (
    <>
      {isVisibleToUsers ? (
        <div
          role="region"
          aria-label="Live site notice"
          className="relative z-40 w-full border-b border-[#E5E1D5] dark:border-zinc-800 bg-[#F7F5EE] dark:bg-[#131316] px-3 sm:px-6 py-1.5"
        >
          <div className="max-w-[1200px] mx-auto">
            <MarkerOfferCard
              headline={parsedHeadline}
              onClaim={onOpenOffer}
              isAdmin={isAdmin}
              onOpenEditor={() => setEditorOpen(true)}
            />
          </div>
        </div>
      ) : (
        <div className="relative z-40 w-full border-b border-line bg-surface-subtle px-3 sm:px-5 lg:px-6 py-1.5 flex items-center justify-center gap-2.5 text-[11px] text-ink-muted">
          <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>লাইভ নোটিশ এখন সবার জন্য বন্ধ আছে</span>
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border border-line-strong bg-surface hover:bg-surface-hover text-ink font-medium cursor-pointer transition-colors"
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
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="cosmic-icon-glow w-9 h-9 rounded-lg flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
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
                      ? 'bg-[#1c1c1e] dark:bg-[#e4e4e7]'
                      : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      draftEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Main Notice Text */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="live-notice-text"
                    className="block text-[11.5px] font-semibold text-ink-secondary"
                  >
                    নোটিশের লেখা (হাইলাইট অংশ [[...]] এর ভেতর লিখুন)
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
                  placeholder={DEFAULT_MARKER_NOTICE_TEXT}
                  className="cosmic-input w-full rounded-xl px-3.5 py-2.5 text-[13px] text-ink leading-relaxed resize-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setDraftBadge(OFFER_HEADLINE_DEFAULTS.badgeLabel);
                    setDraftText(DEFAULT_MARKER_NOTICE_TEXT);
                    setDraftEnabled(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary hover:text-ink hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>অতিরিক্ত ১৫% ছাড়ের ডিফল্ট লেখা বসান</span>
                </button>
              </div>

              {/* Live Preview */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-ink-muted">
                  লাইভ প্রিভিউ
                </span>
                <div className="rounded-xl border border-[#E5E1D5] bg-[#F7F5EE] p-2">
                  <MarkerOfferCard headline={previewHeadline} compactPreview />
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
