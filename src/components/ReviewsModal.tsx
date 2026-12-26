import {
  CheckCircle2,
  Loader2,
  MessageSquareText,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  REVIEW_MAX_COMMENT,
  REVIEW_MAX_NAME,
  computeReviewsSummary,
  deleteUserReview,
  formatReviewDate,
  saveUserReview,
  type UserReview,
} from '../services/reviewsService';

interface ReviewsModalProps {
  open: boolean;
  onClose: () => void;
  reviews: UserReview[];
  currentUserUid: string;
  currentUserName: string;
  currentUserPhotoUrl?: string | null;
  isAdmin: boolean;
  onToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'উন্নতি দরকার',
  2: 'মোটামুটি',
  3: 'ভালো',
  4: 'খুব ভালো',
  5: 'অসাধারণ!',
};

function ReviewAvatar({
  name,
  photoUrl,
}: {
  name: string;
  photoUrl: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const initial = (name.trim()[0] || 'U').toUpperCase();

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  return (
    <div className="w-9 h-9 rounded-full overflow-hidden ring-1 ring-violet-400/45 bg-gradient-to-br from-cyan-500 via-indigo-500 to-fuchsia-500 flex items-center justify-center shrink-0">
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="text-xs font-bold text-white">{initial}</span>
      )}
    </div>
  );
}

export function ReviewsModal({
  open,
  onClose,
  reviews,
  currentUserUid,
  currentUserName,
  currentUserPhotoUrl = null,
  isAdmin,
  onToast,
}: ReviewsModalProps) {
  const myExistingReview = useMemo(
    () => reviews.find((r) => r.uid === currentUserUid) ?? null,
    [reviews, currentUserUid]
  );

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [authorName, setAuthorName] = useState(currentUserName || 'Contributor');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (myExistingReview) {
      setRating(myExistingReview.rating);
      setComment(myExistingReview.comment);
      setAuthorName(myExistingReview.authorName);
    } else {
      setRating(5);
      setComment('');
      setAuthorName(currentUserName || 'Contributor');
    }
    setConfirmDeleteUid(null);
  }, [open, myExistingReview, currentUserName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const summary = useMemo(() => computeReviewsSummary(reviews), [reviews]);

  if (!open) return null;

  const activeStarDisplay = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await saveUserReview({
        uid: currentUserUid,
        authorName,
        authorPhotoUrl: currentUserPhotoUrl,
        rating,
        comment,
      });
      onToast(
        myExistingReview
          ? 'আপনার রিভিউ আপডেট হয়েছে! ধন্যবাদ।'
          : 'আপনার রিভিউ ও ৫ স্টার রেটিং সফলভাবে যোগ হয়েছে!',
        'success'
      );
    } catch {
      onToast('রিভিউ সেভ করা যায়নি। আবার চেষ্টা করুন।', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (targetUid: string) => {
    setDeletingUid(targetUid);
    try {
      await deleteUserReview(targetUid);
      setConfirmDeleteUid(null);
      onToast('রিভিউ মুছে ফেলা হয়েছে।', 'info');
    } catch {
      onToast('রিভিউ মুছতে সমস্যা হয়েছে।', 'error');
    } finally {
      setDeletingUid(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-3 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reviews-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl surface-card overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500 shrink-0"
        />

        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/16 border border-amber-400/45 flex items-center justify-center shrink-0">
              <Star className="w-5 h-5 text-amber-500 dark:text-amber-300 fill-amber-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="reviews-modal-title" className="text-base sm:text-lg font-bold text-ink leading-tight">
                ইউজার রিভিউ ও রেটিং
              </h2>
              <p className="text-[11.5px] text-ink-muted leading-snug">
                আপনার মতামত সবার সাথে শেয়ার করুন — লগইন পেজেও দেখা যাবে
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reviews modal"
            className="w-8 h-8 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover flex items-center justify-center text-ink-muted hover:text-ink transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Rating Summary Strip */}
          <div className="rounded-xl border border-line bg-surface-subtle/45 dark:bg-[#0b1022]/55 p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-4 text-center sm:border-r sm:border-line sm:pr-4">
              <p className="text-3xl font-extrabold font-mono tabular-nums text-ink leading-none">
                {summary.total > 0 ? summary.average.toFixed(1) : '—'}
              </p>
              <div className="flex items-center justify-center gap-0.5 mt-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      summary.total > 0 && n <= Math.round(summary.average)
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-400/40 dark:text-slate-600'
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
              <p className="text-[11px] text-ink-muted mt-1.5 font-medium tabular-nums">
                {summary.total > 0 ? `মোট ${summary.total}টি রিভিউ` : 'প্রথম রিভিউটি দিন'}
              </p>
            </div>

            <div className="sm:col-span-8 space-y-1.5">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = summary.distribution[star];
                const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-[11px]">
                    <span className="w-7 inline-flex items-center gap-0.5 font-mono font-semibold text-ink-secondary shrink-0">
                      {star}
                      <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" aria-hidden="true" />
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-slate-300/40 dark:bg-slate-800/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-fuchsia-400 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-7 text-right font-mono tabular-nums text-ink-muted shrink-0">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Write / Edit Review Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-indigo-400/35 bg-indigo-500/8 dark:bg-[#121833]/70 p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] font-bold text-ink inline-flex items-center gap-1.5">
                <MessageSquareText className="w-4 h-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                {myExistingReview ? 'আপনার রিভিউ আপডেট করুন' : 'আপনার রিভিউ দিন'}
              </span>
              <span className="text-[11.5px] font-semibold text-amber-600 dark:text-amber-300">
                {RATING_LABELS[activeStarDisplay]} ({activeStarDisplay}/5)
              </span>
            </div>

            {/* Interactive 1–5 Star Selector */}
            <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Select star rating">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeStarDisplay;
                return (
                  <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={rating === star}
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-1 rounded-lg hover:scale-110 transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        filled
                          ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.45)]'
                          : 'text-slate-400/50 dark:text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="block text-[11px] font-medium text-ink-muted">
                  আপনার নাম (পাবলিকভাবে দেখা যাবে)
                </span>
                <input
                  type="text"
                  maxLength={REVIEW_MAX_NAME}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="আপনার নাম লিখুন"
                  required
                  className="cosmic-input w-full h-9 rounded-lg px-3 text-[12.5px] text-ink"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-ink-muted">
                    আপনার মতামত (ঐচ্ছিক — না লিখলেও শুধু স্টার দিতে পারবেন)
                  </span>
                  <span className="font-mono tabular-nums text-ink-muted">
                    {comment.length}/{REVIEW_MAX_COMMENT}
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={REVIEW_MAX_COMMENT}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="সাইটটি আপনার কেমন লেগেছে? চাইলে কিছু লিখুন..."
                  className="cosmic-input w-full rounded-lg px-3 py-2 text-[12.5px] text-ink resize-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {myExistingReview ? (
                confirmDeleteUid === myExistingReview.uid ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-rose-600 dark:text-rose-300 font-medium">
                      নিশ্চিত?
                    </span>
                    <button
                      type="button"
                      disabled={deletingUid === myExistingReview.uid}
                      onClick={() => void handleDelete(myExistingReview.uid)}
                      className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                    >
                      হ্যাঁ, মুছুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUid(null)}
                      className="h-8 px-2 rounded-lg border border-line text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      না
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteUid(myExistingReview.uid)}
                    className="h-8 px-2.5 rounded-lg border border-line text-[11.5px] font-medium text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-400/50 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    মুছে ফেলুন
                  </button>
                )
              ) : (
                <span className="text-[11px] text-ink-muted inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                  আপনার ইমেইল গোপন থাকবে
                </span>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="cosmic-cta h-9 px-4 rounded-xl text-[12.5px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 whitespace-nowrap"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                {myExistingReview ? 'রিভিউ আপডেট করুন' : 'রিভিউ সাবমিট করুন'}
              </button>
            </div>
          </form>

          {/* All Community Reviews List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[12.5px] font-bold text-ink">
                সকল ইউজারের রিভিউ ({reviews.length})
              </h3>
              {isAdmin && (
                <span className="text-[10.5px] font-semibold text-cyan-600 dark:text-cyan-300">
                  Admin moderation চালু
                </span>
              )}
            </div>

            {reviews.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface-subtle/35 py-8 px-4 text-center">
                <p className="text-xs text-ink-muted">
                  এখনও কোনো রিভিউ জমা হয়নি। প্রথম রিভিউটি আপনিই দিন!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {reviews.map((rev) => {
                  const isMine = rev.uid === currentUserUid;
                  const canDelete = isMine || isAdmin;
                  return (
                    <article
                      key={rev.uid}
                      className={`rounded-xl border p-3.5 space-y-2 ${
                        isMine
                          ? 'border-cyan-400/45 bg-cyan-500/8'
                          : 'border-line bg-surface-subtle/40 dark:bg-[#0b1022]/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ReviewAvatar name={rev.authorName} photoUrl={rev.authorPhotoUrl} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[13px] font-bold text-ink truncate">
                                {rev.authorName}
                              </span>
                              {isMine && (
                                <span className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                  (আপনার রিভিউ)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <Star
                                    key={n}
                                    className={`w-3 h-3 ${
                                      n <= rev.rating
                                        ? 'text-amber-400 fill-amber-400'
                                        : 'text-slate-400/35 dark:text-slate-700'
                                    }`}
                                    aria-hidden="true"
                                  />
                                ))}
                              </div>
                              <span className="text-[10.5px] text-ink-muted">
                                {formatReviewDate(rev.updatedAt ?? rev.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {canDelete && (
                          <div className="shrink-0">
                            {confirmDeleteUid === rev.uid ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingUid === rev.uid}
                                  onClick={() => void handleDelete(rev.uid)}
                                  className="h-7 px-2 rounded-md bg-rose-600 text-white text-[10.5px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  মুছুন
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUid(null)}
                                  className="h-7 px-2 rounded-md border border-line text-[10.5px] text-ink-muted cursor-pointer"
                                >
                                  না
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(rev.uid)}
                                aria-label={`Delete review by ${rev.authorName}`}
                                title="রিভিউ মুছুন"
                                className="w-7 h-7 rounded-lg border border-transparent hover:border-rose-400/40 hover:bg-rose-500/12 flex items-center justify-center text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {rev.comment.trim() ? (
                        <p className="text-[12.5px] text-ink-secondary leading-relaxed whitespace-pre-line break-words pl-[46px]">
                          {rev.comment}
                        </p>
                      ) : (
                        <p className="text-[11px] italic text-ink-muted pl-[46px]">
                          {rev.rating} স্টার রেটিং দিয়েছেন
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
