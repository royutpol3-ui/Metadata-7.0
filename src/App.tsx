import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import JSZip from 'jszip';
import {
  AlertCircle,
  Archive,
  ArrowUp,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Download,
  FileImage,
  Film,
  Info,
  Lock,
  Maximize2,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  TrendingUp,
  Wand2,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdobeTrackerTab } from './components/AdobeTrackerTab';
import { BatchProgressBar } from './components/BatchProgressBar';
import { BulkApplyPanel } from './components/BulkApplyPanel';
import { BulkEditDrawer } from './components/BulkEditDrawer';
import { CompactAssetCard } from './components/CompactAssetCard';
import { CsvPreviewModal } from './components/CsvPreviewModal';
import { EventCalendarTab } from './components/EventCalendarTab';
import { GenerationCompleteModal } from './components/GenerationCompleteModal';
import { Header } from './components/Header';
import { InspectMetadataModal } from './components/InspectMetadataModal';
import { LiveNoticeBar } from './components/LiveNoticeBar';
import { LoginScreen } from './components/LoginScreen';
import { MetadataControlsPanel } from './components/MetadataControlsPanel';
import { MotionStudioTab } from './components/MotionStudioTab';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OwnerAdminModal } from './components/OwnerAdminModal';
import { PreviewModal } from './components/PreviewModal';
import { PricingLandingPage } from './components/PricingLandingPage';
import { ProModal } from './components/ProModal';
import { PromptTab } from './components/PromptTab';
const RejectionCheckerTab = lazy(() =>
  import('./components/RejectionCheckerTab').then((m) => ({ default: m.RejectionCheckerTab }))
);
import { ReviewsModal } from './components/ReviewsModal';
import { SeoEmbedTab } from './components/SeoEmbedTab';
import { TrendingNichesTab } from './components/TrendingNichesTab';
import { UploadZone } from './components/UploadZone';
import { UpscaleTab } from './components/UpscaleTab';
import { ApiKeyModal } from './components/ApiKeyModal';
import {
  computeReviewsSummary,
  subscribePublicReviews,
  type UserReview,
} from './services/reviewsService';
import { useTheme } from './hooks/useTheme';
import { mapCategoryBetweenPlatforms, PLATFORM_ORDER, PLATFORM_PRESETS } from './data/presets';
import {
  adminListUsers,
  type ActivityToolKey,
  DEFAULT_FREE_QUOTA_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_SITE_NOTICE,
  ensureUserProfile,
  fetchPaymentSettings,
  fetchUserProfile,
  FreeQuotaSettings,
  getEffectiveFeatureUsedToday,
  getRemainingFreeToday,
  getRemainingFreeVideosThisMonth,
  getRemainingProDays,
  getRemainingVideoProDays,
  getTodayDhaka,
  isAdminEmail,
  isProCurrentlyActive,
  isVideoProCurrentlyActive,
  PaymentSettings,
  recordToolActivity,
  redeemPassKeyForUser,
  SiteNotice,
  subscribeFreeQuotaSettings,
  subscribePaymentSettings,
  subscribePublicPricing,
  subscribeSiteNotice,
  subscribeAdminUsers,
  subscribeUserProfile,
  syncExpiredUserPlans,
  commitClientQuotaUsage,
  UserProfile,
} from './services/accountService';
import {
  mergeAdminUserSnapshots,
  sortAdminUsersList,
} from './utils/activityTracking';
import { removeMyPresence, upsertMyPresence } from './services/presenceService';
import { PRESENCE_HEARTBEAT_INTERVAL_MS, sanitizePresenceTab } from './utils/presence';
import {
  detectExpiredPlansToDowngrade,
  getNextProExpiryTimestampMs,
} from './utils/proExpiry';
import {
  checkClientDailyQuotaPreflight,
  computeTodayActivityTotal,
  evaluatePostJobProModalTrigger,
  type DailyQuotaScope,
  type QuotaKind,
} from './utils/quotaTracking';
import { buildWhatsAppHelpUrl } from './utils/paymentPricing';
import {
  checkAiServerStatus,
  generateAiMetadata,
  generateAiMetadataBatch,
  getAuthBearerToken,
  getUserGeminiApiKeys,
  getUserGeminiBackupApiKey,
  getUserPrimaryGeminiApiKey,
  QuotaExceededError,
  QuotaUpdate,
} from './services/aiService';
import { chunkArray, computeSafeConcurrency, runWithConcurrency } from './utils/batchUtils';
import {
  auth,
  clearLegacyAuthRedirectFlag,
  detectInAppBrowser,
  extractFirebaseAuthCode,
  formatFirebaseAuthError,
  googleProvider,
  isAuthRedirectPending,
  isInIframe,
  isStandalonePwa,
  markAuthRedirectPending,
  type AuthErrorHint,
} from './services/firebase';
import {
  BulkEditPayload,
  DraftRecord,
  ExportScope,
  FilterMode,
  MediaItem,
  PlatformId,
  SortMode,
} from './types/metadata';
import {
  autoFixCsvItems,
  checkPlatformCsvReadiness,
  copyTextToClipboard,
  downloadTextFile,
  generateCsvString,
  getCsvFilename,
} from './utils/csvExporter';
import {
  deduplicateKeywords,
  filenameToTitle,
  generateSampleBatch,
  getDraftStorageKey,
  isSupportedFile,
  parseKeywords,
  parseMediaFile,
  validateItem,
} from './utils/fileParser';
import { downloadBlob, inspectJpegFile } from './utils/jpegMetadata';
import {
  embedFullSeoIntoFile,
  isOfflineSeoFormat,
} from './utils/seoEmbedder';
import { downloadStandaloneHtml } from './utils/standaloneBuilder';

const DRAFTS_STORAGE_KEY = 'roy-metadata-pro:drafts:v1';
const PLATFORM_STORAGE_KEY = 'roy-metadata-pro:platform:v1';
const PRO_MILESTONE_10_STORAGE_PREFIX = 'roy-metadata-pro:pro-milestone-10:v1';

function hasShownProMilestoneToday(uid: string, todayDhaka: string): boolean {
  try {
    return window.localStorage.getItem(`${PRO_MILESTONE_10_STORAGE_PREFIX}:${uid}:${todayDhaka}`) === '1';
  } catch {
    return false;
  }
}

function markProMilestoneShownToday(uid: string, todayDhaka: string): void {
  try {
    window.localStorage.setItem(`${PRO_MILESTONE_10_STORAGE_PREFIX}:${uid}:${todayDhaka}`, '1');
  } catch {
    // Ignore storage unavailability
  }
}

type WorkstationTab = 'metadata' | 'prompt' | 'seo' | 'tracker' | 'motion' | 'upscale' | 'trends' | 'calendar' | 'checker';
type AssetMode = 'photo' | 'vector' | 'video';

function loadDrafts(): Record<string, DraftRecord> {
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveDrafts(drafts: Record<string, DraftRecord>): void {
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // Storage quota full or unavailable in private mode
  }
}

function loadInitialPlatform(): PlatformId {
  try {
    const saved = window.localStorage.getItem(PLATFORM_STORAGE_KEY);
    if (
      saved === 'adobe' ||
      saved === 'shutterstock' ||
      saved === 'freepik' ||
      saved === 'magnific' ||
      saved === 'vecteezy' ||
      saved === 'dreamstime'
    ) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'adobe';
}

interface ToastState {
  id: number;
  tone: 'info' | 'success' | 'error';
  message: string;
}

export default function App() {
  // Auth & Account State
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authHint, setAuthHint] = useState<AuthErrorHint>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const inAppBrowserName = useMemo(() => detectInAppBrowser(), []);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  profileRef.current = profile;
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminUsersLoaded, setAdminUsersLoaded] = useState(false);
  const [adminUsersLiveSynced, setAdminUsersLiveSynced] = useState(false);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(
    DEFAULT_PAYMENT_SETTINGS
  );
  const [siteNotice, setSiteNotice] = useState<SiteNotice>(DEFAULT_SITE_NOTICE);
  const [quotaSettings, setQuotaSettings] = useState<FreeQuotaSettings>(
    DEFAULT_FREE_QUOTA_SETTINGS
  );
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [proInitialPlan, setProInitialPlan] = useState<'1m' | '6m' | 'video'>('1m');
  const [proInitialDuration, setProInitialDuration] = useState<'1m' | '2m' | '6m'>('1m');
  const [proQuotaNotice, setProQuotaNotice] = useState<string | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [reviewsModalOpen, setReviewsModalOpen] = useState(false);
  const [reviews, setReviews] = useState<UserReview[]>([]);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [retryingProfile, setRetryingProfile] = useState(false);

  // Theme & Navigation
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<WorkstationTab>('metadata');
  const quotaSnapshotSigRef = useRef<string | null>(null);
  const signingInRef = useRef(false);

  // AI Generation Settings
  const [assetMode, setAssetMode] = useState<AssetMode>('photo');
  const [maxTitleLength, setMaxTitleLength] = useState(75);
  const [keywordCount, setKeywordCount] = useState(40);
  const [singleWordKeywords, setSingleWordKeywords] = useState(false);
  const [styleHint, setStyleHint] = useState('');
  const [bannedKeywords, setBannedKeywords] = useState('');
  const [autoGenerateOnDrop, setAutoGenerateOnDrop] = useState(false);
  const [metaCompleteModalOpen, setMetaCompleteModalOpen] = useState(false);
  const [userPrimaryApiKey, setUserPrimaryApiKey] = useState<string>(() =>
    getUserPrimaryGeminiApiKey()
  );
  const [userBackupApiKey, setUserBackupApiKey] = useState<string>(() =>
    getUserGeminiBackupApiKey()
  );
  const userApiKey = useMemo(() => {
    const p = userPrimaryApiKey.trim();
    const b = userBackupApiKey.trim();
    return p.length >= 20 ? p : b.length >= 20 ? b : '';
  }, [userPrimaryApiKey, userBackupApiKey]);
  const activeApiKeyCount = useMemo(() => {
    const p = userPrimaryApiKey.trim();
    const b = userBackupApiKey.trim();
    return (p.length >= 20 ? 1 : 0) + (b.length >= 20 && b !== p ? 1 : 0);
  }, [userPrimaryApiKey, userBackupApiKey]);
  const [isAiRunning, setIsAiRunning] = useState(false);
  const isAiRunningRef = useRef(false);
  isAiRunningRef.current = isAiRunning;
  const pendingPostBatchProRef = useRef<{
    scope: QuotaKind | ActivityToolKey;
    prevTotal: number;
    nextProfile: UserProfile;
    scopeUsedAfter?: number;
    monthlyVideoCountAfter?: number;
  } | null>(null);
  const aiAbortRef = useRef(false);
  const aiAbortControllerRef = useRef<AbortController | null>(null);

  const effectiveStyleHint = useMemo(() => {
    const trimmed = styleHint.trim();
    if (!singleWordKeywords) return trimmed;
    const rule = 'use single-word keywords only (no multi-word phrases)';
    return trimmed ? `${trimmed}, ${rule}` : rule;
  }, [styleHint, singleWordKeywords]);

  // Workspace State
  const [items, setItems] = useState<MediaItem[]>([]);
  const [platform, setPlatform] = useState<PlatformId>(loadInitialPlatform);
  const [extensionMode, setExtensionMode] = useState('keep');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('added');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportScope, setExportScope] = useState<ExportScope>('all');
  const [includeBom, setIncludeBom] = useState(false);
  const [includeAiColumn, setIncludeAiColumn] = useState(false);
  const [csvCopied, setCsvCopied] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [csvPreviewOpen, setCsvPreviewOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    label: string;
    current: number;
    total: number;
    currentFile?: string;
  } | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<MediaItem[] | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const draftsRef = useRef<Record<string, DraftRecord>>(loadDrafts());
  const draftSaveTimerRef = useRef<number | null>(null);
  const draftCountRef = useRef<number>(Object.keys(draftsRef.current).length);
  const [draftCount, setDraftCount] = useState<number>(draftCountRef.current);
  const toastTimerRef = useRef<number | null>(null);
  const itemsRef = useRef<MediaItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), tone, message });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, tone === 'error' ? 4800 : 3200);
    },
    []
  );

  // Check server AI status once on boot
  useEffect(() => {
    void checkAiServerStatus().then((s) => {
      if (s) setAiConfigured(s.aiConfigured);
    });
  }, []);

  // Subscribe to real-time live top notice bar from Firestore
  useEffect(() => {
    const unsub = subscribeSiteNotice(setSiteNotice);
    return () => unsub();
  }, []);

  // Subscribe to live admin-configurable free quota limits & module ON/OFF toggles from Firestore
  useEffect(() => {
    const unsub = subscribeFreeQuotaSettings((next) => {
      const sig = JSON.stringify({
        m: next.freeDailyMetadataLimit,
        p: next.freeDailyPromptLimit,
        tr: next.freeDailyTrackerLimit,
        tn: next.freeDailyTrendsLimit,
        ch: next.freeDailyCheckerLimit,
        v: next.freeMonthlyVideoLimit,
        fm: next.featureMetadataEnabled,
        ftr: next.featureTrackerEnabled,
        fmo: next.featureMotionEnabled,
        ftn: next.featureTrendsEnabled,
        fch: next.featureCheckerEnabled,
        byok: next.allowOwnKeyBypassLimits,
      });
      setQuotaSettings(next);
      if (quotaSnapshotSigRef.current !== null && quotaSnapshotSigRef.current !== sig) {
        showToast(
          'অ্যাডমিন নতুন লিমিট ও ফিচার সেটিংস আপডেট করেছেন — সাথে সাথেই কার্যকর হয়েছে!',
          'info'
        );
      }
      quotaSnapshotSigRef.current = sig;
    });
    return () => unsub();
  }, [showToast]);

  // Live single-doc listener on the signed-in user's profile so admin resets / Pro changes sync immediately
  useEffect(() => {
    if (!authUser?.uid) return;
    const unsub = subscribeUserProfile(authUser.uid, (latest) => {
      setProfile(latest);
    });
    return () => unsub();
  }, [authUser?.uid]);

  // Subscribe to public non-PII user reviews (visible on LoginScreen & Header ReviewsModal)
  useEffect(() => {
    const unsub = subscribePublicReviews(setReviews);
    return () => unsub();
  }, []);

  // Subscribe to public non-PII pricing rates so LoginScreen updates live when admin saves rates
  useEffect(() => {
    const unsub = subscribePublicPricing((pricing) => {
      setPaymentSettings((prev) => ({
        ...prev,
        ...pricing,
      }));
    });
    return () => unsub();
  }, []);

  const reviewSummary = useMemo(() => computeReviewsSummary(reviews), [reviews]);

  // Simple auth listener & silent redirect result check
  useEffect(() => {
    let active = true;
    const hadPendingRedirect = isAuthRedirectPending();
    if (hadPendingRedirect) {
      setSigningIn(true);
    }

    void getRedirectResult(auth)
      .then((res) => {
        if (!active || !res?.user) return;
        setAuthUser(res.user);
        setAuthError(null);
        setAuthHint(null);
        showToast(
          `সফলভাবে লগইন হয়েছে! প্রতিদিন প্রতিটি কাজ ${quotaSettings.freeDailyMetadataLimit}টি ও মাসে ${quotaSettings.freeMonthlyVideoLimit}টি ভিডিও ফ্রি।`,
          'success'
        );
      })
      .catch((err) => {
        if (!active) return;
        const code = extractFirebaseAuthCode(err);
        if (hadPendingRedirect || code === 'auth/unauthorized-domain') {
          const formatted = formatFirebaseAuthError(err, window.location.hostname);
          setAuthError(formatted.message);
          setAuthHint(formatted.hint);
        }
      })
      .finally(() => {
        clearLegacyAuthRedirectFlag();
        if (active && hadPendingRedirect) {
          setSigningIn(false);
        }
      });

    let unsubPayment: (() => void) | null = null;
    let profileRetryTimer: number | null = null;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (profileRetryTimer !== null) {
        window.clearTimeout(profileRetryTimer);
        profileRetryTimer = null;
      }
      if (unsubPayment) {
        unsubPayment();
        unsubPayment = null;
      }
      setAuthUser(user);
      if (user) {
        unsubPayment = subscribePaymentSettings((pay) => {
          if (active) setPaymentSettings(pay);
        });
        void fetchPaymentSettings()
          .then((pay) => {
            if (active) setPaymentSettings(pay);
          })
          .catch(() => {});
        // Enter the app immediately so login feels instant while profile syncs smoothly
        setAuthError(null);
        setAuthHint(null);
        setProfileError(null);
        setAuthReady(true);
        try {
          const prof = await ensureUserProfile(user);
          if (!active) return;
          setProfile(prof);
          setProfileError(null);
        } catch (err) {
          if (!active) return;
          console.warn('Initial profile ensure failed, retrying quietly:', err);
          profileRetryTimer = window.setTimeout(() => {
            profileRetryTimer = null;
            if (!active || !auth.currentUser || auth.currentUser.uid !== user.uid) return;
            void ensureUserProfile(auth.currentUser)
              .then((retryProf) => {
                if (!active) return;
                setProfile(retryProf);
                setProfileError(null);
              })
              .catch((retryErr) => {
                if (!active) return;
                console.error('Background profile ensure retry failed:', retryErr);
                const raw = retryErr instanceof Error ? retryErr.message : 'প্রোফাইল লোড করা যায়নি।';
                const friendly = raw.includes('Missing or insufficient permissions')
                  ? 'অ্যাকাউন্ট প্রোফাইলে অ্যাক্সেস পাওয়া যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।'
                  : raw.includes('offline') || raw.includes('network')
                    ? 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ চেক করে আবার চেষ্টা করুন।'
                    : 'অ্যাকাউন্ট প্রোফাইল লোড করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।';
                setProfileError(friendly);
              });
          }, 900);
        }
      } else {
        setProfile(null);
        setProfileError(null);
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      if (profileRetryTimer !== null) window.clearTimeout(profileRetryTimer);
      if (unsubPayment) unsubPayment();
      unsub();
    };
  }, [showToast]);

  const [dhakaDay, setDhakaDay] = useState<string>(() => getTodayDhaka());
  const [clockMs, setClockMs] = useState<number>(() => Date.now());
  const proExpiresMs = profile?.proExpiresAt?.toMillis() ?? null;
  const videoExpiresMs = profile?.videoExpiresAt?.toMillis() ?? null;

  useEffect(() => {
    const syncClock = () => {
      const now = Date.now();
      setClockMs(now);
      const nextDay = getTodayDhaka();
      setDhakaDay((prev) => (prev === nextDay ? prev : nextDay));
    };

    const intervalMs = proModalOpen ? 30_000 : 60_000;
    const intervalId = window.setInterval(syncClock, intervalMs);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const nextExpiryMs =
      profile && !isAdminEmail(authUser?.email, authUser?.emailVerified)
        ? getNextProExpiryTimestampMs({
            plan: profile.plan,
            proExpiresAtMs: proExpiresMs,
            videoPlan: profile.videoPlan,
            videoExpiresAtMs: videoExpiresMs,
            nowMs: Date.now(),
          })
        : null;

    let expiryTimeoutId: number | null = null;
    if (nextExpiryMs !== null) {
      const delayMs = Math.max(250, Math.min(2_147_483_647, nextExpiryMs - Date.now() + 250));
      expiryTimeoutId = window.setTimeout(syncClock, delayMs);
    }

    return () => {
      window.clearInterval(intervalId);
      if (expiryTimeoutId !== null) window.clearTimeout(expiryTimeoutId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [authUser?.email, authUser?.emailVerified, profile, proExpiresMs, videoExpiresMs, proModalOpen]);

  const isAdmin = isAdminEmail(authUser?.email, authUser?.emailVerified);
  const isProActive = isProCurrentlyActive(profile, isAdmin, clockMs);
  const isVideoProActive = isVideoProCurrentlyActive(profile, isAdmin, clockMs);
  const remainingProDays = getRemainingProDays(profile, clockMs);
  const remainingVideoProDays = getRemainingVideoProDays(profile, clockMs);

  const expiredSyncSigRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authUser?.uid || !profile || isAdmin) return;
    const check = detectExpiredPlansToDowngrade({
      plan: profile.plan,
      proExpiresAtMs: profile.proExpiresAt?.toMillis() ?? null,
      videoPlan: profile.videoPlan,
      videoExpiresAtMs: profile.videoExpiresAt?.toMillis() ?? null,
      nowMs: clockMs,
    });
    if (!check.anyExpired) {
      expiredSyncSigRef.current = null;
      return;
    }
    const sig = `${authUser.uid}:${check.downgradePro ? profile.proExpiresAt?.toMillis() ?? 0 : 0}:${
      check.downgradeVideo ? profile.videoExpiresAt?.toMillis() ?? 0 : 0
    }`;
    if (expiredSyncSigRef.current === sig) return;
    expiredSyncSigRef.current = sig;

    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...(check.downgradePro ? { plan: 'free' as const } : {}),
        ...(check.downgradeVideo ? { videoPlan: 'free' as const } : {}),
      };
    });

    void syncExpiredUserPlans(authUser.uid, profile, clockMs).then((res) => {
      if (res.downgradedPro && res.downgradedVideo) {
        showToast(
          'আপনার মেটাডেটা প্রো ও ভিডিও প্রো-এর মেয়াদ শেষ হয়েছে — কাজ স্বয়ংক্রিয়ভাবে ফ্রি প্ল্যানে ফিরে গেছে।',
          'info'
        );
      } else if (res.downgradedPro) {
        showToast(
          'আপনার প্রো প্ল্যানের মেয়াদ শেষ হয়েছে — প্রো কাজ স্বয়ংক্রিয়ভাবে বন্ধ হয়ে ফ্রি প্ল্যান চালু হয়েছে।',
          'info'
        );
      } else if (res.downgradedVideo) {
        showToast(
          'আপনার ভিডিও প্রো-এর মেয়াদ শেষ হয়েছে — আনলিমিটেড ভিডিও স্বয়ংক্রিয়ভাবে বন্ধ হয়েছে।',
          'info'
        );
      }
    });
  }, [authUser?.uid, profile, isAdmin, clockMs, showToast]);

  // Pre-warm live user list listener as soon as admin logs in with automatic retry & focus resync
  useEffect(() => {
    if (!isAdmin || !authUser?.uid) {
      setAdminUsers([]);
      setAdminUsersLoaded(false);
      setAdminUsersLiveSynced(false);
      return;
    }

    let cancelled = false;
    let unsub: (() => void) | null = null;
    let retryTimer: number | null = null;

    const mergeAndSet = (incoming: UserProfile[], authoritative = false) => {
      const today = getTodayDhaka();
      setAdminUsers((prev) =>
        sortAdminUsersList(
          authoritative ? incoming : mergeAdminUserSnapshots([prev, incoming], today),
          'recent',
          today
        )
      );
      setAdminUsersLoaded(true);
    };

    const pullFreshSnapshot = async () => {
      try {
        const fresh = await adminListUsers();
        if (!cancelled) {
          mergeAndSet(fresh, false);
        }
      } catch (err) {
        console.warn('Admin user list background refresh warning:', err);
      }
    };

    const attach = () => {
      if (cancelled) return;
      if (unsub) {
        unsub();
        unsub = null;
      }
      unsub = subscribeAdminUsers(
        (liveUsers) => {
          if (cancelled) return;
          mergeAndSet(liveUsers, true);
          setAdminUsersLiveSynced(true);
        },
        () => {
          if (cancelled) return;
          setAdminUsersLiveSynced(false);
          if (retryTimer === null) {
            retryTimer = window.setTimeout(() => {
              retryTimer = null;
              attach();
              void pullFreshSnapshot();
            }, 4000);
          }
        }
      );
    };

    attach();
    void pullFreshSnapshot();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void pullFreshSnapshot();
      }
    };
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (unsub) unsub();
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, [isAdmin, authUser?.uid]);

  // Lightweight live presence heartbeat so the Owner Admin Panel can see who is online & working now
  useEffect(() => {
    if (!authUser?.uid) return;
    const currentPresenceTab = sanitizePresenceTab(showPricing ? 'pricing' : activeTab);
    const currentStatus = isProcessing ? 'working' : 'online';
    let cancelled = false;
    let debounceTimer: number | null = null;

    const sendHeartbeat = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void upsertMyPresence(
        {
          uid: authUser.uid,
          email: authUser.email,
          displayName: authUser.displayName,
        },
        currentPresenceTab,
        currentStatus
      );
    };

    debounceTimer = window.setTimeout(sendHeartbeat, 400);
    const intervalId = window.setInterval(sendHeartbeat, PRESENCE_HEARTBEAT_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authUser?.uid, authUser?.email, authUser?.displayName, activeTab, showPricing, isProcessing]);
  const remainingFreeToday = useMemo(
    () => getRemainingFreeToday(profile, quotaSettings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, quotaSettings, dhakaDay]
  );
  const remainingFreeVideos = getRemainingFreeVideosThisMonth(profile, quotaSettings);
  const whatsappUrl = buildWhatsAppHelpUrl(
    paymentSettings,
    `হ্যালো! MetaLOOM নিয়ে আমার একটু সাহায্য দরকার। ইমেইল: ${authUser?.email || ''}`
  );

  const handleRedirectSignIn = useCallback(async () => {
    if (signingInRef.current) return;
    const webview = detectInAppBrowser();
    if (webview) {
      setAuthError(
        `${webview}-এর ভেতরের ব্রাউজারে Google লগইন কাজ করে না। লিংক কপি করে Chrome বা Safari-তে খুলুন।`
      );
      setAuthHint('copy_link');
      return;
    }
    if (isInIframe()) {
      setAuthError('প্রিভিউ উইন্ডোতে সরাসরি একই ট্যাবে লগইন চালু হবে না। লিংক কপি করে নতুন ট্যাবে খুলুন।');
      setAuthHint('copy_link');
      return;
    }

    signingInRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setAuthHint(null);
    markAuthRedirectPending();
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      clearLegacyAuthRedirectFlag();
      signingInRef.current = false;
      setSigningIn(false);
      const formatted = formatFirebaseAuthError(err, window.location.hostname);
      setAuthError(formatted.message);
      setAuthHint(formatted.hint);
    }
  }, []);

  const handleSignIn = useCallback(async () => {
    // Synchronous mutex prevents rapid double-taps from triggering auth/cancelled-popup-request
    if (signingInRef.current) return;

    const webview = detectInAppBrowser();
    if (webview) {
      setAuthError(
        `${webview}-এর ভেতরের ব্রাউজারে Google লগইন কাজ করে না। লিংক কপি করে Chrome বা Safari-তে খুলুন।`
      );
      setAuthHint('copy_link');
      return;
    }

    // In installed standalone PWA mode (outside iframe), redirect avoids broken popups entirely
    if (isStandalonePwa() && !isInIframe()) {
      await handleRedirectSignIn();
      return;
    }

    signingInRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setAuthHint(null);
    clearLegacyAuthRedirectFlag();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred?.user) {
        setAuthUser(cred.user);
      }
      showToast(
        `সফলভাবে লগইন হয়েছে! প্রতিদিন প্রতিটি কাজ ${quotaSettings.freeDailyMetadataLimit}টি ও মাসে ${quotaSettings.freeMonthlyVideoLimit}টি ভিডিও ফ্রি।`,
        'success'
      );
    } catch (err) {
      const code = extractFirebaseAuthCode(err);

      // Auto-fallback to same-tab redirect when popup is blocked on a normal top-level browser
      if (
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment') &&
        !isInIframe()
      ) {
        markAuthRedirectPending();
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          clearLegacyAuthRedirectFlag();
          const formattedRedir = formatFirebaseAuthError(redirErr, window.location.hostname);
          setAuthError(formattedRedir.message);
          setAuthHint(formattedRedir.hint);
          return;
        }
      }

      // Suppress false red flash when mobile Chrome finishes auth right after closing the popup
      if (code === 'auth/popup-closed-by-user') {
        await new Promise((r) => window.setTimeout(r, 450));
        if (auth.currentUser) {
          return;
        }
      }

      // Ignore silent cancelled-popup when another sign-in request won the race
      if (code === 'auth/cancelled-popup-request' && auth.currentUser) {
        return;
      }

      const formatted = formatFirebaseAuthError(err, window.location.hostname);
      setAuthError(formatted.message);
      setAuthHint(formatted.hint);
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  }, [
    handleRedirectSignIn,
    showToast,
    quotaSettings.freeDailyMetadataLimit,
    quotaSettings.freeMonthlyVideoLimit,
  ]);

  const handleSignOut = useCallback(async () => {
    const signingOutUid = auth.currentUser?.uid;
    if (signingOutUid) {
      await removeMyPresence(signingOutUid);
    }
    await signOut(auth);
    setProfile(null);
    setAuthError(null);
    setAuthHint(null);
    setProfileError(null);
    setAdminUsers([]);
    setAdminUsersLoaded(false);
    setAdminUsersLiveSynced(false);
    setAdminModalOpen(false);
    setProModalOpen(false);
    setShowPricing(false);
  }, []);

  const maybeOpenProModalAfterJob = useCallback(
    (params: {
      scope: QuotaKind | ActivityToolKey;
      prevTotal: number;
      nextProfile: UserProfile;
      scopeUsedAfter?: number;
      monthlyVideoCountAfter?: number;
    }) => {
      const uid = authUser?.uid;
      if (!uid) return;
      if (isAiRunningRef.current) {
        const existingPending = pendingPostBatchProRef.current;
        pendingPostBatchProRef.current = {
          scope: params.scope,
          prevTotal: existingPending ? existingPending.prevTotal : params.prevTotal,
          nextProfile: params.nextProfile,
          scopeUsedAfter: params.scopeUsedAfter,
          monthlyVideoCountAfter: params.monthlyVideoCountAfter,
        };
        return;
      }

      const todayDhaka = getTodayDhaka();
      const hasOwnKey =
        userApiKey.trim().length >= 20 || getUserGeminiApiKeys().activeKeys.length > 0;
      const nextTodayActivityTotal = computeTodayActivityTotal({
        activityDate: params.nextProfile.activityDate,
        todayDhaka,
        dailyUsageDate: params.nextProfile.dailyUsageDate,
        dailyUsageCount: params.nextProfile.dailyUsageCount,
        activities: {
          metadata: params.nextProfile.activityMetadataToday,
          prompt: params.nextProfile.activityPromptToday,
          seo: params.nextProfile.activitySeoToday,
          tracker: params.nextProfile.activityTrackerToday,
          motion: params.nextProfile.activityMotionToday,
          upscale: params.nextProfile.activityUpscaleToday,
          trends: params.nextProfile.activityTrendsToday,
          calendar: params.nextProfile.activityCalendarToday,
          checker: params.nextProfile.activityCheckerToday,
        },
      });

      const trigger = evaluatePostJobProModalTrigger({
        scope: params.scope,
        isAdmin,
        metadataProActive: isProActive,
        videoProActive: isVideoProActive,
        usingUserKey: hasOwnKey,
        limits: quotaSettings,
        prevTotalJobs: params.prevTotal,
        nextTotalJobs: params.nextProfile.totalJobsCompleted ?? params.prevTotal + 1,
        nextTodayActivityTotal,
        scopeUsedAfter: params.scopeUsedAfter,
        monthlyVideoCountAfter: params.monthlyVideoCountAfter,
        alreadyShownMilestoneToday: hasShownProMilestoneToday(uid, todayDhaka),
      });

      if (!trigger.shouldOpen) return;
      if (trigger.markMilestoneShownToday) {
        markProMilestoneShownToday(uid, todayDhaka);
      }
      if (trigger.notice) {
        setProQuotaNotice(trigger.notice);
      }
      setProInitialPlan(trigger.targetPlan);
      setProInitialDuration('1m');
      setProModalOpen(true);
    },
    [authUser?.uid, isAdmin, isProActive, isVideoProActive, userApiKey, quotaSettings]
  );

  const handleQuotaUpdate = useCallback(
    (q: QuotaUpdate) => {
      const current = profileRef.current;
      if (!current) return;
      const today = getTodayDhaka();
      const currentMonth = today.slice(0, 7);
      const prevTotal = current.totalJobsCompleted ?? 0;
      const actTool: ActivityToolKey =
        q.lastToolUsed &&
        (q.lastToolUsed === 'metadata' ||
          q.lastToolUsed === 'prompt' ||
          q.lastToolUsed === 'seo' ||
          q.lastToolUsed === 'tracker' ||
          q.lastToolUsed === 'motion' ||
          q.lastToolUsed === 'upscale' ||
          q.lastToolUsed === 'trends' ||
          q.lastToolUsed === 'calendar' ||
          q.lastToolUsed === 'checker')
          ? q.lastToolUsed
          : q.scope === 'video'
            ? 'motion'
            : (q.scope ?? 'metadata');
      const actFieldMap: Record<ActivityToolKey, keyof UserProfile> = {
        metadata: 'activityMetadataToday',
        prompt: 'activityPromptToday',
        seo: 'activitySeoToday',
        tracker: 'activityTrackerToday',
        motion: 'activityMotionToday',
        upscale: 'activityUpscaleToday',
        trends: 'activityTrendsToday',
        calendar: 'activityCalendarToday',
        checker: 'activityCheckerToday',
      };
      const actField = actFieldMap[actTool];
      const deltaJobs = Math.max(1, (q.totalJobsCompleted ?? prevTotal + 1) - prevTotal);
      const isSameActDay = current.activityDate === today;
      const prevToolAct = isSameActDay ? Number(current[actField] ?? 0) : 0;

      const nextProfile: UserProfile = {
        ...current,
        dailyUsageDate: q.dailyUsageDate,
        dailyUsageCount: q.dailyUsageCount,
        ...(q.dailyMetadataCount !== undefined ? { dailyMetadataCount: q.dailyMetadataCount } : {}),
        ...(q.dailyPromptCount !== undefined ? { dailyPromptCount: q.dailyPromptCount } : {}),
        ...(q.dailyTrackerCount !== undefined ? { dailyTrackerCount: q.dailyTrackerCount } : {}),
        ...(q.dailyTrendsCount !== undefined ? { dailyTrendsCount: q.dailyTrendsCount } : {}),
        ...(q.dailyCheckerCount !== undefined ? { dailyCheckerCount: q.dailyCheckerCount } : {}),
        ...(q.monthlyVideoMonth !== undefined ? { monthlyVideoMonth: q.monthlyVideoMonth } : {}),
        ...(q.monthlyVideoCount !== undefined ? { monthlyVideoCount: q.monthlyVideoCount } : {}),
        activityDate: q.activityDate ?? today,
        lastToolUsed: actTool,
        ...(isSameActDay
          ? { [actField]: prevToolAct + deltaJobs }
          : {
              activityMetadataToday: actTool === 'metadata' ? deltaJobs : 0,
              activityPromptToday: actTool === 'prompt' ? deltaJobs : 0,
              activitySeoToday: actTool === 'seo' ? deltaJobs : 0,
              activityTrackerToday: actTool === 'tracker' ? deltaJobs : 0,
              activityMotionToday: actTool === 'motion' ? deltaJobs : 0,
              activityUpscaleToday: actTool === 'upscale' ? deltaJobs : 0,
              activityTrendsToday: actTool === 'trends' ? deltaJobs : 0,
              activityCalendarToday: actTool === 'calendar' ? deltaJobs : 0,
              activityCheckerToday: actTool === 'checker' ? deltaJobs : 0,
            }),
        totalJobsCompleted: q.totalJobsCompleted,
      };
      profileRef.current = nextProfile;
      setProfile(nextProfile);

      const resolvedScope: QuotaKind = q.scope ?? (actTool === 'motion' ? 'video' : (actTool as QuotaKind));
      let scopeUsedAfter: number | undefined;
      if (resolvedScope === 'metadata' && nextProfile.dailyUsageDate === today) {
        scopeUsedAfter = nextProfile.dailyMetadataCount ?? nextProfile.dailyUsageCount;
      } else if (resolvedScope === 'prompt' && nextProfile.dailyUsageDate === today) {
        scopeUsedAfter = nextProfile.dailyPromptCount;
      } else if (resolvedScope === 'tracker' && nextProfile.dailyUsageDate === today) {
        scopeUsedAfter = nextProfile.dailyTrackerCount;
      } else if (resolvedScope === 'trends' && nextProfile.dailyUsageDate === today) {
        scopeUsedAfter = nextProfile.dailyTrendsCount;
      } else if (resolvedScope === 'checker' && nextProfile.dailyUsageDate === today) {
        scopeUsedAfter = nextProfile.dailyCheckerCount;
      }
      const monthlyVideoCountAfter =
        resolvedScope === 'video' && nextProfile.monthlyVideoMonth === currentMonth
          ? nextProfile.monthlyVideoCount
          : undefined;

      maybeOpenProModalAfterJob({
        scope: resolvedScope,
        prevTotal,
        nextProfile,
        scopeUsedAfter,
        monthlyVideoCountAfter,
      });
    },
    [maybeOpenProModalAfterJob]
  );

  const trackToolActivity = useCallback(
    (tool: ActivityToolKey, delta = 1) => {
      if (!authUser?.uid) return;
      const safeDelta = Math.max(1, Math.min(50, Math.round(delta)));
      const today = getTodayDhaka();
      const fieldMap: Record<ActivityToolKey, keyof UserProfile> = {
        metadata: 'activityMetadataToday',
        prompt: 'activityPromptToday',
        seo: 'activitySeoToday',
        tracker: 'activityTrackerToday',
        motion: 'activityMotionToday',
        upscale: 'activityUpscaleToday',
        trends: 'activityTrendsToday',
        calendar: 'activityCalendarToday',
        checker: 'activityCheckerToday',
      };
      const targetField = fieldMap[tool];
      const latestProfile = profileRef.current;
      if (latestProfile) {
        const prevTotal = latestProfile.totalJobsCompleted ?? 0;
        const isSameDay = latestProfile.activityDate === today;
        const prevCount = isSameDay ? Number(latestProfile[targetField] ?? 0) : 0;
        const nextProfile: UserProfile = {
          ...latestProfile,
          activityDate: today,
          lastToolUsed: tool,
          totalJobsCompleted: prevTotal + safeDelta,
          ...(isSameDay
            ? { [targetField]: prevCount + safeDelta }
            : {
                activityMetadataToday: tool === 'metadata' ? safeDelta : 0,
                activityPromptToday: tool === 'prompt' ? safeDelta : 0,
                activitySeoToday: tool === 'seo' ? safeDelta : 0,
                activityTrackerToday: tool === 'tracker' ? safeDelta : 0,
                activityMotionToday: tool === 'motion' ? safeDelta : 0,
                activityUpscaleToday: tool === 'upscale' ? safeDelta : 0,
                activityTrendsToday: tool === 'trends' ? safeDelta : 0,
                activityCalendarToday: tool === 'calendar' ? safeDelta : 0,
                activityCheckerToday: tool === 'checker' ? safeDelta : 0,
              }),
        };
        profileRef.current = nextProfile;
        setProfile(nextProfile);
        maybeOpenProModalAfterJob({
          scope: tool,
          prevTotal,
          nextProfile,
        });
      }
      void recordToolActivity(authUser.uid, latestProfile, tool, safeDelta);
    },
    [authUser?.uid, maybeOpenProModalAfterJob]
  );

  const handleConsumeLocalVideo = useCallback(async (): Promise<boolean> => {
    if (!authUser || !profile) return false;
    if (isAdmin || isVideoProActive) {
      trackToolActivity('motion', 1);
      return true;
    }
    const remaining = getRemainingFreeVideosThisMonth(profile, quotaSettings);
    if (remaining <= 0) return false;
    const prevTotal = profile.totalJobsCompleted ?? 0;
    const today = getTodayDhaka();
    const res = await commitClientQuotaUsage(authUser.uid, 'video', {
      todayDhaka: today,
      currentMonthDhaka: today.slice(0, 7),
      quotaLimits: quotaSettings,
    });
    if (!res.ok) {
      if (res.code === 'QUOTA_EXCEEDED') {
        return false;
      }
      const detailSuffix = res.detail && res.detail !== 'unknown' ? ` [${res.detail.toUpperCase()}]` : '';
      throw new Error(`${res.message}${detailSuffix}`);
    }
    const isSameActDay = profile.activityDate === today;
    const prevMotionAct = isSameActDay ? Number(profile.activityMotionToday ?? 0) : 0;
    const nextProfile: UserProfile = {
      ...profile,
      monthlyVideoMonth: res.monthlyVideoMonth,
      monthlyVideoCount: res.monthlyVideoCount,
      activityDate: today,
      lastToolUsed: 'motion',
      ...(isSameActDay
        ? { activityMotionToday: prevMotionAct + 1 }
        : {
            activityMetadataToday: 0,
            activityPromptToday: 0,
            activitySeoToday: 0,
            activityTrackerToday: 0,
            activityMotionToday: 1,
            activityUpscaleToday: 0,
            activityTrendsToday: 0,
            activityCalendarToday: 0,
            activityCheckerToday: 0,
          }),
      totalJobsCompleted: res.totalJobsCompleted,
    };
    profileRef.current = nextProfile;
    setProfile(nextProfile);
    maybeOpenProModalAfterJob({
      scope: 'video',
      prevTotal,
      nextProfile,
      monthlyVideoCountAfter: res.monthlyVideoCount,
    });
    return true;
  }, [authUser, profile, isAdmin, isVideoProActive, quotaSettings, trackToolActivity, maybeOpenProModalAfterJob]);

  const handleQuotaExceeded = useCallback(
    (msg: string, targetPlan: '1m' | 'video' = '1m') => {
      setProQuotaNotice(msg);
      showToast(msg, 'error');
      setProInitialPlan(targetPlan);
      setProInitialDuration('1m');
      setProModalOpen(true);
    },
    [showToast]
  );

  const ensureDailyQuotaAvailable = useCallback(
    (scope: DailyQuotaScope): boolean => {
      const currentProfile = profileRef.current;
      if (!currentProfile) return true;
      const hasOwnKey =
        userApiKey.trim().length >= 20 || getUserGeminiApiKeys().activeKeys.length > 0;
      const check = checkClientDailyQuotaPreflight({
        scope,
        isAdmin,
        metadataProActive: isProActive,
        videoProActive: isVideoProActive,
        usingUserKey: hasOwnKey,
        limits: quotaSettings,
        todayDhaka: getTodayDhaka(),
        dailyUsageDate: currentProfile.dailyUsageDate,
        currentScopeCount: getEffectiveFeatureUsedToday(currentProfile, scope),
      });
      if (!check.allowed && check.message) {
        handleQuotaExceeded(check.message, '1m');
        return false;
      }
      return true;
    },
    [userApiKey, isAdmin, isProActive, isVideoProActive, quotaSettings, handleQuotaExceeded]
  );

  const handleRedeemPassKey = useCallback(
    async (code: string) => {
      if (!authUser) return;
      const { profile: updated, daysAdded, passType } = await redeemPassKeyForUser(authUser, code);
      setProfile(updated);
      showToast(
        passType === 'video'
          ? `পাস-কি সফল! আপনার ${daysAdded} দিনের ভিডিও প্রো (আনলিমিটেড 4K ভিডিও) চালু হয়েছে।`
          : `পাস-কি সফল! আপনার ${daysAdded} দিনের মেটাডেটা প্রো চালু হয়েছে (ভিডিও মাসে ${quotaSettings.freeMonthlyVideoLimit}টি ফ্রি)।`,
        'success'
      );
    },
    [authUser, showToast, quotaSettings.freeMonthlyVideoLimit]
  );

  const refreshProfile = useCallback(async () => {
    if (!authUser) return;
    try {
      const latest = await fetchUserProfile(authUser.uid);
      if (latest) setProfile(latest);
    } catch {
      // Ignore silent refresh errors
    }
  }, [authUser]);

  // Prevent browser default navigation when dropping a file outside the uploader
  useEffect(() => {
    const preventDrop = (e: DragEvent) => {
      e.preventDefault();
    };
    window.addEventListener('dragover', preventDrop);
    window.addEventListener('drop', preventDrop);
    return () => {
      window.removeEventListener('dragover', preventDrop);
      window.removeEventListener('drop', preventDrop);
    };
  }, []);

  const flushDraftsNow = useCallback(() => {
    if (draftSaveTimerRef.current) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    saveDrafts(draftsRef.current);
  }, []);

  // Revoke object URLs and flush pending drafts on unmount and window unload
  useEffect(() => {
    const revokeAll = () => {
      flushDraftsNow();
      itemsRef.current.forEach((it) => {
        if (it.previewUrl) {
          try {
            URL.revokeObjectURL(it.previewUrl);
          } catch {
            // Ignore
          }
        }
      });
    };
    window.addEventListener('beforeunload', revokeAll);
    return () => {
      window.removeEventListener('beforeunload', revokeAll);
      revokeAll();
      aiAbortControllerRef.current?.abort();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [flushDraftsNow]);

  const persistDraftForItem = useCallback((item: MediaItem) => {
    const key = getDraftStorageKey(item.filename, item.fileSize);
    const isNew = !(key in draftsRef.current);
    draftsRef.current[key] = {
      title: item.title,
      description: item.description,
      keywords: item.keywords,
      category: item.category,
      secondaryCategory: item.secondaryCategory,
      editorial: item.editorial,
      illustration: item.illustration,
      generativeAi: item.generativeAi,
      matureContent: item.matureContent,
      releases: item.releases,
      prompt: item.prompt,
      aiModel: item.aiModel,
      updatedAt: Date.now(),
    };
    if (isNew) {
      draftCountRef.current += 1;
      setDraftCount(draftCountRef.current);
    }
    if (draftSaveTimerRef.current) {
      window.clearTimeout(draftSaveTimerRef.current);
    }
    draftSaveTimerRef.current = window.setTimeout(() => {
      draftSaveTimerRef.current = null;
      saveDrafts(draftsRef.current);
    }, 400);
  }, []);

  const handlePlatformChange = useCallback(
    (nextPlatform: PlatformId) => {
      if (nextPlatform === platform) return;
      const prevPlatform = platform;
      setPlatform(nextPlatform);
      try {
        window.localStorage.setItem(PLATFORM_STORAGE_KEY, nextPlatform);
      } catch {
        // Ignore
      }
      setItems((prev) =>
        prev.map((item) => ({
          ...item,
          category: mapCategoryBetweenPlatforms(item.category, prevPlatform, nextPlatform),
          secondaryCategory: nextPlatform === 'shutterstock' ? item.secondaryCategory : '',
        }))
      );
      showToast(`Switched preset to ${PLATFORM_PRESETS[nextPlatform].name}`, 'info');
    },
    [platform, showToast]
  );

  const requireUserApiKey = useCallback((): boolean => {
    if (userApiKey.trim().length >= 20 || getUserGeminiApiKeys().activeKeys.length > 0) return true;
    showToast('কাজ শুরু করতে প্রথমে আপনার ফ্রি Google API Key বসান!', 'info');
    setApiKeyModalOpen(true);
    return false;
  }, [userApiKey, showToast]);

  // Core AI Metadata Generator for a single item
  const runAiForSingleItem = useCallback(
    async (
      item: MediaItem,
      opts?: { idToken?: string; signal?: AbortSignal }
    ): Promise<'ok' | 'quota' | 'error' | 'aborted'> => {
      if (opts?.signal?.aborted) return 'aborted';
      if (!ensureDailyQuotaAvailable('metadata')) return 'quota';
      if (!requireUserApiKey()) return 'aborted';

      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, aiStatus: 'generating', aiError: undefined } : x
        )
      );

      const imageBlob = item.isVideo
        ? item.frameBlob
        : item.format === 'EPS' || item.format === 'AI'
          ? null
          : item.sourceFile ?? null;

      try {
        const res = await generateAiMetadata({
          imageBlob,
          filename: item.filename,
          assetType: item.isVideo ? 'video' : item.isVector ? 'vector' : assetMode,
          maxTitleLength,
          keywordCount,
          platform,
          styleHint: effectiveStyleHint,
          bannedKeywords,
          idToken: opts?.idToken,
          userApiKey,
          signal: opts?.signal,
        });

        if (res.quota) handleQuotaUpdate(res.quota);
        else trackToolActivity('metadata', 1);

        const m = res.metadata;
        const catForPlatform =
          platform === 'adobe'
            ? String(m.adobeCategoryId)
            : platform === 'shutterstock'
              ? m.shutterstockCategory
              : platform === 'freepik' || platform === 'magnific'
                ? m.freepikCategory
                : m.isIllustration
                  ? 'Vectors'
                  : 'Photos';

        const kwString = m.keywords.join(', ');
        setItems((prev) =>
          prev.map((x) => {
            if (x.id !== item.id) return x;
            const updated: MediaItem = {
              ...x,
              title: m.title,
              description: m.description,
              keywords: kwString,
              category: catForPlatform,
              secondaryCategory:
                platform === 'shutterstock' ? m.shutterstockSecondaryCategory : x.secondaryCategory,
              illustration: m.isIllustration,
              aiStatus: 'done',
              aiError: undefined,
            };
            persistDraftForItem(updated);
            return updated;
          })
        );
        return 'ok';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id && x.aiStatus === 'generating'
                ? { ...x, aiStatus: 'idle', aiError: undefined }
                : x
            )
          );
          return 'aborted';
        }
        if (err instanceof QuotaExceededError) {
          setItems((prev) =>
            prev.map((x) => (x.id === item.id ? { ...x, aiStatus: 'idle', aiError: undefined } : x))
          );
          handleQuotaExceeded(err.message);
          return 'quota';
        }
        const message = err instanceof Error ? err.message : 'AI মেটাডেটা তৈরি করা যায়নি।';
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id ? { ...x, aiStatus: 'error', aiError: message } : x
          )
        );
        return 'error';
      }
    },
    [
      assetMode,
      maxTitleLength,
      keywordCount,
      platform,
      effectiveStyleHint,
      bannedKeywords,
      userApiKey,
      ensureDailyQuotaAvailable,
      requireUserApiKey,
      handleQuotaUpdate,
      handleQuotaExceeded,
      persistDraftForItem,
      trackToolActivity,
      maybeOpenProModalAfterJob,
    ]
  );

  const handleGenerateAllAi = useCallback(
    async (explicitItems?: MediaItem[]) => {
      const source = explicitItems ?? itemsRef.current;
      const targets = source.filter((i) => i.aiStatus !== 'done');
      if (targets.length === 0) {
        showToast('সব ফাইলের AI মেটাডেটা ইতিমধ্যে তৈরি হয়ে আছে।', 'info');
        return;
      }

      if (!ensureDailyQuotaAvailable('metadata')) return;
      if (!requireUserApiKey()) return;

      let idToken: string | undefined;
      try {
        idToken = await getAuthBearerToken();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'অনুগ্রহ করে আবার লগইন করুন।', 'error');
        return;
      }

      const hasOwnKey =
        userApiKey.trim().length >= 20 || getUserGeminiApiKeys().activeKeys.length > 0;
      const ownKeyBypassesLimits = Boolean(quotaSettings.allowOwnKeyBypassLimits) && hasOwnKey;
      const canBatch = ownKeyBypassesLimits || isProActive || isAdmin;
      const controller = new AbortController();
      aiAbortControllerRef.current = controller;
      aiAbortRef.current = false;
      pendingPostBatchProRef.current = null;
      isAiRunningRef.current = true;
      setIsAiRunning(true);

      let totalSucceeded = 0;
      let totalFailed = 0;
      let totalCompleted = 0;
      let quotaStopped = false;

      const label = ownKeyBypassesLimits
        ? 'নিজের API Key দিয়ে আল্ট্রা-ফাস্ট ব্যাচ তৈরি হচ্ছে...'
        : canBatch
          ? 'ফাস্ট ব্যাচ মোডে SEO টাইটেল ও কিওয়ার্ড তৈরি হচ্ছে...'
          : 'AI ইমেজ দেখে SEO টাইটেল ও কিওয়ার্ড তৈরি করছে...';

      setBatchProgress({
        label,
        current: 0,
        total: targets.length,
        currentFile: targets[0]?.filename,
      });

      if (canBatch && targets.length > 1) {
        // Pack up to 5 tiny 512px images per single Gemini call, running 2 batches concurrently (~10 images in flight!)
        const batches = chunkArray(targets, 5);
        const retryQueue: MediaItem[] = [];
        let stopRetry = false;
        await runWithConcurrency({
          items: batches,
          concurrency: Math.min(2, batches.length),
          shouldStop: () => aiAbortRef.current || controller.signal.aborted,
          worker: async (batch) => {
            const batchIds = new Set(batch.map((b) => b.id));
            setItems((prev) =>
              prev.map((x) =>
                batchIds.has(x.id) ? { ...x, aiStatus: 'generating', aiError: undefined } : x
              )
            );
            try {
              const res = await generateAiMetadataBatch({
                items: batch.map((it) => ({
                  id: it.id,
                  imageBlob: it.isVideo
                    ? it.frameBlob
                    : it.format === 'EPS' || it.format === 'AI'
                      ? null
                      : it.sourceFile ?? null,
                  filename: it.filename,
                  assetType: it.isVideo ? 'video' : it.isVector ? 'vector' : assetMode,
                })),
                maxTitleLength,
                keywordCount,
                styleHint: effectiveStyleHint,
                bannedKeywords,
                idToken,
                userApiKey,
                signal: controller.signal,
              });

              const resultMap = new Map(res.results.map((r) => [r.id, r]));
              let batchOk = 0;
              let batchFail = 0;
              for (const bItem of batch) {
                const entry = resultMap.get(bItem.id);
                if (!entry || !entry.ok || !entry.metadata) {
                  batchFail += 1;
                  retryQueue.push(bItem);
                } else {
                  batchOk += 1;
                }
              }

              if (res.quota) handleQuotaUpdate(res.quota);
              else if (batchOk > 0) trackToolActivity('metadata', batchOk);

              setItems((prev) =>
                prev.map((x) => {
                  if (!batchIds.has(x.id)) return x;
                  const entry = resultMap.get(x.id);
                  if (!entry || !entry.ok || !entry.metadata) {
                    return {
                      ...x,
                      aiStatus: 'error',
                      aiError: entry?.message || 'এই ফাইলের উত্তর আসেনি। আবার চেষ্টা করুন।',
                    };
                  }
                  const m = entry.metadata;
                  const catForPlatform =
                    platform === 'adobe'
                      ? String(m.adobeCategoryId)
                      : platform === 'shutterstock'
                        ? m.shutterstockCategory
                        : platform === 'freepik' || platform === 'magnific'
                          ? m.freepikCategory
                          : m.isIllustration
                            ? 'Vectors'
                            : 'Photos';
                  const updated: MediaItem = {
                    ...x,
                    title: m.title,
                    description: m.description,
                    keywords: m.keywords.join(', '),
                    category: catForPlatform,
                    secondaryCategory:
                      platform === 'shutterstock'
                        ? m.shutterstockSecondaryCategory
                        : x.secondaryCategory,
                    illustration: m.isIllustration,
                    aiStatus: 'done',
                    aiError: undefined,
                  };
                  persistDraftForItem(updated);
                  return updated;
                })
              );

              totalSucceeded += batchOk;
              totalFailed += batchFail;
              totalCompleted += batch.length;
              setBatchProgress({
                label,
                current: Math.min(targets.length, totalCompleted),
                total: targets.length,
                currentFile: batch[batch.length - 1]?.filename,
              });
              return batchOk > 0 ? 'ok' : 'error';
            } catch (err) {
              if (err instanceof DOMException && err.name === 'AbortError') {
                setItems((prev) =>
                  prev.map((x) =>
                    batchIds.has(x.id) && x.aiStatus === 'generating'
                      ? { ...x, aiStatus: 'idle', aiError: undefined }
                      : x
                  )
                );
                return 'stop';
              }
              if (err instanceof QuotaExceededError) {
                setItems((prev) =>
                  prev.map((x) =>
                    batchIds.has(x.id) ? { ...x, aiStatus: 'idle', aiError: undefined } : x
                  )
                );
                quotaStopped = true;
                stopRetry = true;
                aiAbortRef.current = true;
                controller.abort();
                handleQuotaExceeded(err.message);
                return 'stop';
              }
              const message = err instanceof Error ? err.message : 'ব্যাচ প্রসেসিং ব্যর্থ হয়েছে।';
              setItems((prev) =>
                prev.map((x) =>
                  batchIds.has(x.id) ? { ...x, aiStatus: 'error', aiError: message } : x
                )
              );
              totalFailed += batch.length;
              totalCompleted += batch.length;
              setBatchProgress({
                label,
                current: Math.min(targets.length, totalCompleted),
                total: targets.length,
                currentFile: batch[batch.length - 1]?.filename,
              });
              // Stop immediately on daily quota or invalid key errors so we don't spam failures
              if (/ফ্রী লিমিট শেষ|আজকের ফ্রি AI লিমিট|আজকের ফ্রি লিমিট/i.test(message)) {
                quotaStopped = true;
                stopRetry = true;
                aiAbortRef.current = true;
                controller.abort();
                handleQuotaExceeded(message);
                return 'stop';
              }
              if (/API Key টি সঠিক নয়|কাজ করছে না|মেয়াদোত্তীর্ণ|GEMINI_API_KEY/i.test(message)) {
                stopRetry = true;
                aiAbortRef.current = true;
                controller.abort();
                showToast(message, 'error');
                setApiKeyModalOpen(true);
                return 'stop';
              }
              retryQueue.push(...batch);
              return 'error';
            }
          },
        });

        // Automatic 1-by-1 retry pass for any image that missed or failed inside a batch
        if (!stopRetry && !aiAbortRef.current && !controller.signal.aborted && retryQueue.length > 0) {
          const seenRetryIds = new Set<string>();
          const uniqueRetry = retryQueue.filter((item) => {
            if (seenRetryIds.has(item.id)) return false;
            seenRetryIds.add(item.id);
            return true;
          });
          setBatchProgress({
            label: `মিস হওয়া ${uniqueRetry.length}টি ফাইল আবার চেষ্টা করা হচ্ছে...`,
            current: 0,
            total: uniqueRetry.length,
            currentFile: uniqueRetry[0]?.filename,
          });
          await runWithConcurrency({
            items: uniqueRetry,
            concurrency: 1,
            shouldStop: () => aiAbortRef.current || controller.signal.aborted,
            onProgress: (completed, total, lastItem) => {
              setBatchProgress({
                label: `মিস হওয়া ${uniqueRetry.length}টি ফাইল আবার চেষ্টা করা হচ্ছে...`,
                current: completed,
                total,
                currentFile: lastItem.filename,
              });
            },
            worker: async (target) => {
              const outcome = await runAiForSingleItem(target, {
                idToken,
                signal: controller.signal,
              });
              if (outcome === 'ok') {
                totalSucceeded += 1;
                totalFailed = Math.max(0, totalFailed - 1);
                return 'ok';
              }
              if (outcome === 'quota') {
                quotaStopped = true;
                aiAbortRef.current = true;
                controller.abort();
                return 'stop';
              }
              if (outcome === 'aborted') {
                return 'stop';
              }
              return outcome;
            },
          });
        }
      } else {
        const concurrency = computeSafeConcurrency(canBatch, remainingFreeToday, 3);
        const summary = await runWithConcurrency({
          items: targets,
          concurrency,
          shouldStop: () => aiAbortRef.current || controller.signal.aborted,
          onProgress: (completed, total, lastItem) => {
            setBatchProgress({
              label,
              current: completed,
              total,
              currentFile: lastItem.filename,
            });
          },
          worker: async (target) => {
            const outcome = await runAiForSingleItem(target, {
              idToken,
              signal: controller.signal,
            });
            if (outcome === 'quota') {
              quotaStopped = true;
              aiAbortRef.current = true;
              controller.abort();
              return 'stop';
            }
            if (outcome === 'aborted') {
              return 'stop';
            }
            return outcome;
          },
        });
        totalSucceeded = summary.succeeded;
        totalFailed = summary.failed;
      }

      if (aiAbortControllerRef.current === controller) {
        aiAbortControllerRef.current = null;
      }
      flushDraftsNow();
      isAiRunningRef.current = false;
      setIsAiRunning(false);
      window.setTimeout(() => setBatchProgress(null), 400);

      const pendingPostBatch = pendingPostBatchProRef.current;
      pendingPostBatchProRef.current = null;

      if (quotaStopped) {
        return;
      }
      if (totalSucceeded > 0 && totalFailed === 0) {
        showToast(`${totalSucceeded}টি ফাইলের SEO টাইটেল ও কিওয়ার্ড তৈরি হয়েছে!`, 'success');
        setMetaCompleteModalOpen(true);
      } else if (totalSucceeded > 0 && totalFailed > 0) {
        showToast(
          `${totalSucceeded}টি সফল, ${totalFailed}টি ব্যর্থ হয়েছে। ব্যর্থ কার্ডে আবার Generate চাপুন।`,
          'info'
        );
        setMetaCompleteModalOpen(true);
      } else if (totalFailed > 0) {
        showToast(
          `${totalFailed}টি ফাইলে সমস্যা হয়েছে। নিজের Google API Key ব্যবহার করে দেখুন।`,
          'error'
        );
      }

      if (pendingPostBatch) {
        maybeOpenProModalAfterJob(pendingPostBatch);
      }
    },
    [
      runAiForSingleItem,
      ensureDailyQuotaAvailable,
      requireUserApiKey,
      showToast,
      isProActive,
      isAdmin,
      quotaSettings.allowOwnKeyBypassLimits,
      remainingFreeToday,
      flushDraftsNow,
      userApiKey,
      assetMode,
      maxTitleLength,
      keywordCount,
      effectiveStyleHint,
      bannedKeywords,
      platform,
      handleQuotaUpdate,
      handleQuotaExceeded,
      persistDraftForItem,
      trackToolActivity,
    ]
  );

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const allFiles = Array.from(fileList);
      const validFiles = allFiles.filter(isSupportedFile);
      const skipped = allFiles.length - validFiles.length;

      if (validFiles.length === 0) {
        showToast('সঠিক JPG, PNG, WebP, EPS, AI অথবা Video ফাইল দিন।', 'info');
        return;
      }

      setIsProcessing(true);
      const total = validFiles.length;
      const chunkSize = total >= 20 ? 6 : 4;
      const parsedAll: MediaItem[] = [];
      let failedCount = 0;

      setBatchProgress({
        label: total >= 20 ? 'Processing batch files...' : 'Reading files...',
        current: 0,
        total,
        currentFile: validFiles[0]?.name,
      });

      try {
        for (let i = 0; i < total; i += chunkSize) {
          const chunk = validFiles.slice(i, i + chunkSize);
          const settled = await Promise.allSettled(
            chunk.map((file) => parseMediaFile(file, draftsRef.current, ''))
          );
          const chunkResults: MediaItem[] = [];
          for (const res of settled) {
            if (res.status === 'fulfilled') {
              chunkResults.push(res.value);
            } else {
              failedCount += 1;
            }
          }
          if (chunkResults.length > 0) {
            parsedAll.push(...chunkResults);
            setItems((prev) => [...prev, ...chunkResults]);
          }
          setBatchProgress({
            label: total >= 20 ? 'Processing batch files...' : 'Reading files...',
            current: Math.min(total, i + chunk.length),
            total,
            currentFile: chunk[chunk.length - 1]?.name,
          });
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }

        const parts = [`Added ${parsedAll.length} ${parsedAll.length === 1 ? 'file' : 'files'}`];
        if (skipped > 0) parts.push(`${skipped} skipped`);
        if (failedCount > 0) parts.push(`${failedCount} unreadable`);
        showToast(parts.join(' · '), failedCount > 0 ? 'info' : 'success');

        if (autoGenerateOnDrop && parsedAll.length > 0 && !isAiRunning) {
          window.setTimeout(() => {
            void handleGenerateAllAi(parsedAll);
          }, 200);
        }
      } finally {
        setIsProcessing(false);
        window.setTimeout(() => setBatchProgress(null), 350);
      }
    },
    [showToast, autoGenerateOnDrop, isAiRunning, handleGenerateAllAi]
  );

  const handleLoadSampleBatch = useCallback(async () => {
    setIsProcessing(true);
    try {
      const samples = await generateSampleBatch(platform);
      setItems((prev) => [...prev, ...samples]);
      showToast('Loaded 3 sample images for testing', 'info');
    } finally {
      setIsProcessing(false);
    }
  }, [platform, showToast]);

  const handleUpdateItem = useCallback(
    (id: string, patch: Partial<MediaItem>) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const updated: MediaItem = { ...item, ...patch };
          const metadataChanged =
            'title' in patch ||
            'description' in patch ||
            'keywords' in patch ||
            'category' in patch ||
            'secondaryCategory' in patch ||
            'editorial' in patch ||
            'illustration' in patch ||
            'generativeAi' in patch ||
            'matureContent' in patch ||
            'releases' in patch ||
            'prompt' in patch;
          if (metadataChanged) {
            persistDraftForItem(updated);
          }
          return updated;
        })
      );
    },
    [persistDraftForItem]
  );

  const handleAttachEpsPreview = useCallback(
    (id: string, file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('Please select a JPG or PNG preview image.', 'error');
        return;
      }
      const existing = itemsRef.current.find((i) => i.id === id);
      if (existing?.previewUrl) {
        try {
          URL.revokeObjectURL(existing.previewUrl);
        } catch {
          // Ignore
        }
      }
      const url = URL.createObjectURL(file);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, previewUrl: url, frameBlob: file, previewIsEmbedded: false }
            : item
        )
      );
      showToast('Attached preview image to vector card', 'success');
    },
    [showToast]
  );

  const handleRemoveItem = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((i) => i.id === id);
      if (target?.previewUrl) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {
          // Ignore
        }
      }
      setItems((prev) => prev.filter((i) => i.id !== id));
      if (previewId === id) setPreviewId(null);
      if (inspectId === id) setInspectId(null);
    },
    [previewId, inspectId]
  );

  const handleClearDrafts = useCallback(() => {
    if (draftSaveTimerRef.current) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    draftsRef.current = {};
    draftCountRef.current = 0;
    setDraftCount(0);
    try {
      window.localStorage.removeItem(DRAFTS_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setItems((prev) =>
      prev.map((item) => (item.sampleDraftRestored ? { ...item, sampleDraftRestored: false } : item))
    );
    showToast('Cleared saved localStorage drafts', 'info');
  }, [showToast]);

  const handleClearAll = useCallback(() => {
    aiAbortRef.current = true;
    aiAbortControllerRef.current?.abort();
    aiAbortControllerRef.current = null;
    if (draftSaveTimerRef.current) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    itemsRef.current.forEach((item) => {
      if (item.previewUrl) {
        try {
          URL.revokeObjectURL(item.previewUrl);
        } catch {
          // Ignore
        }
      }
    });
    setItems([]);
    setUndoSnapshot(null);
    setPreviewId(null);
    setInspectId(null);
    setBatchProgress(null);
    setFilterMode('all');
    setSearchQuery('');
    setStyleHint('');
    setBannedKeywords('');
    draftsRef.current = {};
    draftCountRef.current = 0;
    setDraftCount(0);
    try {
      window.localStorage.removeItem(DRAFTS_STORAGE_KEY);
    } catch {
      // Ignore
    }
    showToast('Workspace and saved drafts cleared', 'info');
  }, [showToast]);

  const handleApplyBulkEdit = useCallback(
    (payload: BulkEditPayload) => {
      setUndoSnapshot(items.map((item) => ({ ...item })));
      let updatedCount = 0;

      const nextItems = items.map((item) => {
        const shouldApply = payload.scope === 'all' || item.selected;
        if (!shouldApply) return item;
        updatedCount += 1;

        let nextTitle = item.title;
        if (payload.titleMode === 'replace' && payload.titleValue.trim()) {
          nextTitle = payload.titleValue.trim();
        } else if (payload.titleMode === 'prefix' && payload.titleValue) {
          nextTitle = `${payload.titleValue}${item.title}`;
        } else if (payload.titleMode === 'suffix' && payload.titleValue) {
          nextTitle = `${item.title}${payload.titleValue}`;
        } else if (payload.titleMode === 'from-filename') {
          nextTitle = filenameToTitle(item.filename);
        }

        let nextDesc = item.description;
        if (payload.descriptionMode === 'replace' && payload.descriptionValue.trim()) {
          nextDesc = payload.descriptionValue.trim();
        } else if (payload.descriptionMode === 'append' && payload.descriptionValue.trim()) {
          nextDesc = [item.description.trim(), payload.descriptionValue.trim()]
            .filter(Boolean)
            .join(' ');
        } else if (payload.descriptionMode === 'copy-title') {
          nextDesc = nextTitle;
        }

        let nextKeywords = item.keywords;
        if (payload.keywordMode === 'append' && payload.keywordValue.trim()) {
          const merged = [item.keywords, payload.keywordValue].filter(Boolean).join(', ');
          nextKeywords = deduplicateKeywords(merged);
        } else if (payload.keywordMode === 'replace') {
          nextKeywords = deduplicateKeywords(payload.keywordValue);
        } else if (payload.keywordMode === 'remove' && payload.keywordValue.trim()) {
          const toRemove = new Set(
            parseKeywords(payload.keywordValue).list.map((k) => k.toLowerCase())
          );
          nextKeywords = parseKeywords(item.keywords)
            .uniqueList.filter((k) => !toRemove.has(k.toLowerCase()))
            .join(', ');
        } else if (payload.keywordMode === 'dedupe') {
          nextKeywords = deduplicateKeywords(item.keywords);
        }

        const updated: MediaItem = {
          ...item,
          title: nextTitle,
          description: nextDesc,
          keywords: nextKeywords,
          category: payload.categoryMode === 'set' ? payload.categoryValue : item.category,
          editorial:
            payload.editorialMode === 'keep' ? item.editorial : payload.editorialMode === 'true',
          illustration:
            payload.illustrationMode === 'keep'
              ? item.illustration
              : payload.illustrationMode === 'true',
          generativeAi:
            payload.generativeAiMode === 'keep'
              ? item.generativeAi
              : payload.generativeAiMode === 'true',
        };
        persistDraftForItem(updated);
        return updated;
      });

      setItems(nextItems);
      showToast(`Updated ${updatedCount} files via Bulk Apply`, 'success');
    },
    [items, persistDraftForItem, showToast]
  );

  const handleToggleAllAi = useCallback(
    (nextValue: boolean) => {
      if (items.length === 0) return;
      setUndoSnapshot(items.map((item) => ({ ...item })));
      const nextItems = items.map((item) => {
        const updated = { ...item, generativeAi: nextValue };
        persistDraftForItem(updated);
        return updated;
      });
      setItems(nextItems);
      showToast(
        nextValue
          ? `Marked all ${nextItems.length} items as Generative AI Assets`
          : `Cleared Generative AI flag on all ${nextItems.length} items`,
        'info'
      );
    },
    [items, persistDraftForItem, showToast]
  );

  const handleCleanKeywordsFeedback = useCallback(
    (_id: string, removedDuplicates: number, trimmedChanges: boolean) => {
      if (removedDuplicates > 0) {
        showToast(
          `Cleaned keywords — removed ${removedDuplicates} duplicate${removedDuplicates === 1 ? '' : 's'}`,
          'success'
        );
      } else if (trimmedChanges) {
        showToast('Cleaned keywords — trimmed extra whitespace and commas', 'success');
      } else {
        showToast('Keywords are already clean and deduplicated', 'info');
      }
    },
    [showToast]
  );

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) return;
    setItems(undoSnapshot);
    undoSnapshot.forEach((it) => persistDraftForItem(it));
    setUndoSnapshot(null);
    showToast('Restored previous metadata state', 'info');
  }, [undoSnapshot, persistDraftForItem, showToast]);

  const validations = useMemo(() => {
    const map = new Map<string, ReturnType<typeof validateItem>>();
    for (const item of items) {
      map.set(item.id, validateItem(item, platform));
    }
    return map;
  }, [items, platform]);

  const stats = useMemo(() => {
    let ready = 0;
    let incomplete = 0;
    let error = 0;
    let selected = 0;
    let aiCount = 0;
    for (const item of items) {
      const v = validations.get(item.id);
      if (v?.status === 'ready') ready += 1;
      else if (v?.status === 'error') error += 1;
      else incomplete += 1;
      if (item.selected) selected += 1;
      if (item.generativeAi) aiCount += 1;
    }
    return { total: items.length, ready, incomplete, error, selected, aiCount };
  }, [items, validations]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const v = validations.get(item.id);
      if (filterMode !== 'all' && v?.status !== filterMode) return false;
      if (!q) return true;
      return (
        item.filename.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered];
    if (sortMode === 'filename') {
      sorted.sort((a, b) => a.filename.localeCompare(b.filename));
    } else if (sortMode === 'status') {
      const order = { error: 0, incomplete: 1, ready: 2 };
      sorted.sort((a, b) => {
        const va = validations.get(a.id)?.status ?? 'incomplete';
        const vb = validations.get(b.id)?.status ?? 'incomplete';
        return order[va] - order[vb];
      });
    } else if (sortMode === 'keywords') {
      sorted.sort((a, b) => {
        const ka = validations.get(a.id)?.keywordCount ?? 0;
        const kb = validations.get(b.id)?.keywordCount ?? 0;
        return kb - ka;
      });
    } else {
      sorted.sort((a, b) => a.addedAt - b.addedAt);
    }
    return sorted;
  }, [items, validations, filterMode, searchQuery, sortMode]);

  const exportItems = useMemo(() => {
    if (exportScope === 'selected') return items.filter((i) => i.selected);
    if (exportScope === 'ready') {
      return items.filter((i) => validations.get(i.id)?.status === 'ready');
    }
    return items;
  }, [items, exportScope, validations]);

  const applyAutoFixToState = useCallback(
    (fixedSubset: MediaItem[]) => {
      const byId = new Map(fixedSubset.map((it) => [it.id, it]));
      setItems((prev) => prev.map((it) => byId.get(it.id) ?? it));
    },
    []
  );

  const handleAutoFixCsvIssues = useCallback(() => {
    if (exportItems.length === 0) return;
    const fixResult = autoFixCsvItems(exportItems, platform, extensionMode);
    if (fixResult.fixedCount === 0) {
      showToast('সব ফাইল ইতিমধ্যে পরিষ্কার ও CSV-এর জন্য প্রস্তুত আছে।', 'info');
      return;
    }
    applyAutoFixToState(fixResult.items);
    const remaining = checkPlatformCsvReadiness(fixResult.items, platform, extensionMode);
    if (remaining.rowIssues.length === 0) {
      showToast(
        `${fixResult.fixedCount}টি ফাইলের নাম ও CSV সমস্যা অটো-ঠিক হয়েছে! ইমেজ ও CSV হুবহু মিল রাখতে 'Download CSV + ZIP' ব্যবহার করুন।`,
        'success'
      );
    } else {
      showToast(
        `${fixResult.fixedCount}টি ফাইল অটো-ঠিক হয়েছে। বাকি ${remaining.rowIssues.length}টি ফাইলে ম্যানুয়ালি কিওয়ার্ড/ফরম্যাট চেক করুন।`,
        'info'
      );
    }
  }, [exportItems, platform, extensionMode, applyAutoFixToState, showToast]);

  const handleExportCsv = useCallback(() => {
    if (exportItems.length === 0) {
      showToast('No files match the current export scope.', 'info');
      return;
    }
    const fixResult = autoFixCsvItems(exportItems, platform, extensionMode);
    const finalItems = fixResult.fixedCount > 0 ? fixResult.items : exportItems;
    if (fixResult.fixedCount > 0) {
      applyAutoFixToState(finalItems);
    }
    const csv = generateCsvString(
      finalItems,
      platform,
      includeBom,
      includeAiColumn,
      extensionMode
    );
    const filename = getCsvFilename(platform);
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    if (finalItems.some((it) => it.aiStatus !== 'done')) {
      trackToolActivity('metadata', 1);
    }
    const readiness = checkPlatformCsvReadiness(finalItems, platform, extensionMode);
    if (readiness.rowIssues.length > 0) {
      const preview = readiness.rowIssues
        .slice(0, 2)
        .map((r) => `${r.filename} (${r.reasons[0]})`)
        .join(' · ');
      showToast(
        `${fixResult.fixedCount > 0 ? `${fixResult.fixedCount}টি ফাইল অটো-ঠিক করে ` : ''}${filename} ডাউনলোড হয়েছে, তবে ${readiness.rowIssues.length}টি ম্যানুয়াল সমস্যা বাকি: ${preview}`,
        'info'
      );
      return;
    }
    if (fixResult.filenameChangedCount > 0) {
      showToast(
        `${fixResult.filenameChangedCount}টি ফাইলের নাম অটো-ঠিক করে পরিষ্কার ${filename} তৈরি হয়েছে! ইমেজের সাথে নাম হুবহু মিল রাখতে 'Download CSV + ZIP' ব্যবহার করুন।`,
        'success'
      );
      return;
    }
    showToast(`Downloaded ${finalItems.length} rows to ${filename}`, 'success');
  }, [exportItems, platform, includeBom, includeAiColumn, extensionMode, applyAutoFixToState, showToast, trackToolActivity]);

  const handleExportZipBundle = useCallback(async () => {
    if (exportItems.length === 0) {
      showToast('বর্তমান এক্সপোর্ট স্কোপে কোনো ফাইল নেই।', 'info');
      return;
    }
    setZipBusy(true);
    try {
      const fixResult = autoFixCsvItems(exportItems, platform, extensionMode);
      const finalItems = fixResult.fixedCount > 0 ? fixResult.items : exportItems;
      if (fixResult.fixedCount > 0) {
        applyAutoFixToState(finalItems);
      }

      const zip = new JSZip();
      const csvFilename = getCsvFilename(platform);
      const usedNames = new Set<string>([csvFilename.toLowerCase()]);
      const getUniqueZipName = (rawName: string): string => {
        const clean = rawName.trim() || 'asset';
        if (!usedNames.has(clean.toLowerCase())) {
          usedNames.add(clean.toLowerCase());
          return clean;
        }
        const dot = clean.lastIndexOf('.');
        const base = dot > 0 ? clean.slice(0, dot) : clean;
        const ext = dot > 0 ? clean.slice(dot) : '';
        let n = 2;
        let candidate = `${base}_${n}${ext}`;
        while (usedNames.has(candidate.toLowerCase())) {
          n += 1;
          candidate = `${base}_${n}${ext}`;
        }
        usedNames.add(candidate.toLowerCase());
        return candidate;
      };

      // Pre-compute deduplicated ZIP filenames BEFORE building the CSV so both match 100% byte-for-byte
      const safeNames = finalItems.map((it) => getUniqueZipName(it.filename));
      const csvItems = finalItems.map((it, idx) => ({ ...it, filename: safeNames[idx] }));
      const csv = generateCsvString(
        csvItems,
        platform,
        includeBom,
        includeAiColumn,
        extensionMode
      );
      zip.file(csvFilename, csv);

      let embeddedCount = 0;
      let originalCount = 0;
      let missingSourceCount = 0;

      for (let idx = 0; idx < finalItems.length; idx += 1) {
        const item = finalItems[idx];
        const safeAssetName = safeNames[idx];
        if (!item.sourceFile) {
          missingSourceCount += 1;
          continue;
        }
        const kwList = parseKeywords(item.keywords).uniqueList;
        const seoOpts = {
          title: item.title,
          description: item.description,
          keywords: kwList,
          rating: 5,
          generativeAi: item.generativeAi,
        };

        if (isOfflineSeoFormat(item.format)) {
          try {
            const res = await embedFullSeoIntoFile(
              item.sourceFile,
              safeAssetName,
              seoOpts,
              item.format
            );
            const assetBytes = new Uint8Array(await res.blob.arrayBuffer());
            zip.file(safeAssetName, assetBytes, { compression: 'STORE' });
            embeddedCount += 1;
          } catch {
            // Fallback: keep original image if binary SEO embedding fails (no extra .xmp sidecar)
            const origBytes = new Uint8Array(await item.sourceFile.arrayBuffer());
            zip.file(safeAssetName, origBytes, { compression: 'STORE' });
            originalCount += 1;
          }
        } else {
          // PNG, WEBP, VIDEO, or other formats: pack original image cleanly (no .xmp sidecar)
          const origBytes = new Uint8Array(await item.sourceFile.arrayBuffer());
          zip.file(safeAssetName, origBytes, { compression: 'STORE' });
          originalCount += 1;
        }
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }

      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      downloadBlob(blob, `roy-metadata-bundle-${new Date().toISOString().slice(0, 10)}.zip`);
      if (finalItems.some((it) => it.aiStatus !== 'done')) {
        trackToolActivity('metadata', 1);
      }

      const totalFilesAdded = embeddedCount + originalCount;
      if (totalFilesAdded === 0) {
        showToast(
          'ZIP-এ শুধু CSV যুক্ত হয়েছে কারণ এই ফাইলগুলোর মূল ইমেজ ব্রাউজারে লোড নেই। ইমেজগুলো আবার আপলোড করে CSV + ZIP দিন।',
          'info'
        );
        return;
      }

      const parts: string[] = ['1টি CSV'];
      if (totalFilesAdded > 0) parts.push(`${totalFilesAdded}টি ইমেজ`);
      const autoFixedNote =
        fixResult.fixedCount > 0 ? ` (${fixResult.fixedCount}টি ফাইল অটো-ঠিক করা হয়েছে)` : '';
      const missingNote =
        missingSourceCount > 0 ? ` (${missingSourceCount}টি ফাইল আপলোড ছাড়া ছিল)` : '';
      showToast(`ZIP ডাউনলোড সম্পন্ন: ${parts.join(' + ')}${autoFixedNote}${missingNote}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ZIP তৈরি করা যায়নি।', 'error');
    } finally {
      setZipBusy(false);
    }
  }, [exportItems, platform, includeBom, includeAiColumn, extensionMode, applyAutoFixToState, showToast, trackToolActivity]);

  const handleCopyCsv = useCallback(async () => {
    if (exportItems.length === 0) {
      showToast('No files match the current export scope.', 'info');
      return;
    }
    const fixResult = autoFixCsvItems(exportItems, platform, extensionMode);
    const finalItems = fixResult.fixedCount > 0 ? fixResult.items : exportItems;
    if (fixResult.fixedCount > 0) {
      applyAutoFixToState(finalItems);
    }
    const csv = generateCsvString(
      finalItems,
      platform,
      includeBom,
      includeAiColumn,
      extensionMode
    );
    const ok = await copyTextToClipboard(csv);
    if (ok) {
      setCsvCopied(true);
      window.setTimeout(() => setCsvCopied(false), 1800);
      showToast(
        `${fixResult.fixedCount > 0 ? `${fixResult.fixedCount}টি ফাইল অটো-ঠিক করে ` : ''}Copied ${finalItems.length} rows (${PLATFORM_PRESETS[platform].shortName} CSV)`,
        'success'
      );
    } else {
      showToast('Clipboard blocked — use Download CSV instead.', 'info');
    }
  }, [exportItems, platform, includeBom, includeAiColumn, extensionMode, applyAutoFixToState, showToast]);

  const handleDownloadStandalone = useCallback(() => {
    downloadStandaloneHtml();
    showToast('Downloaded offline roy-metadata-pro.html', 'success');
  }, [showToast]);

  const handleApplyFromXmp = useCallback(
    (item: MediaItem) => {
      const xmp = item.jpegMeta?.xmp;
      if (!xmp) return;
      const patch: Partial<MediaItem> = {};
      if (xmp.title) patch.title = xmp.title;
      if (xmp.description) patch.description = xmp.description;
      if (xmp.keywords.length > 0) patch.keywords = xmp.keywords.join(', ');
      if (Object.keys(patch).length > 0) {
        handleUpdateItem(item.id, patch);
        showToast(`Loaded existing XMP tags into ${item.filename}`, 'success');
      }
    },
    [handleUpdateItem, showToast]
  );

  const handleEmbedAndDownloadJpeg = useCallback(
    async (item: MediaItem) => {
      if (!isOfflineSeoFormat(item.format) || !item.sourceFile) {
        showToast('Offline SEO embedding supports JPG, EPS, AI, and SVG source files.', 'info');
        return;
      }

      const keywords = parseKeywords(item.keywords).uniqueList;
      const res = await embedFullSeoIntoFile(
        item.sourceFile,
        item.filename,
        {
          title: item.title,
          description: item.description,
          keywords,
          rating: 5,
          generativeAi: item.generativeAi,
        },
        item.format
      );

      downloadBlob(res.blob, item.filename);
      if (res.sidecarRequired && res.sidecarBlob && res.sidecarFilename) {
        downloadBlob(res.sidecarBlob, res.sidecarFilename);
      }
      if (item.format === 'JPG') {
        const updatedMeta = await inspectJpegFile(res.blob);
        setItems((prev) =>
          prev.map((curr) => (curr.id === item.id ? { ...curr, jpegMeta: updatedMeta } : curr))
        );
      }
      trackToolActivity('seo', 1);
      showToast(`${item.filename}: ${res.message}`, 'success');
    },
    [showToast, trackToolActivity]
  );

  const handlePreviewItem = useCallback((it: MediaItem) => {
    setPreviewId(it.id);
  }, []);

  const handleInspectItem = useCallback((it: MediaItem) => {
    setInspectId(it.id);
  }, []);

  const handleGenerateSingleAiItem = useCallback(
    (it: MediaItem) => {
      void runAiForSingleItem(it);
    },
    [runAiForSingleItem]
  );

  const allVisibleSelected =
    visibleItems.length > 0 && visibleItems.every((i) => i.selected);

  const toggleSelectAllVisible = useCallback(() => {
    if (visibleItems.length === 0) return;
    const visibleIds = new Set(visibleItems.map((i) => i.id));
    setItems((prev) =>
      prev.map((item) =>
        visibleIds.has(item.id) ? { ...item, selected: !allVisibleSelected } : item
      )
    );
  }, [visibleItems, allVisibleSelected]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName ?? '';
        const isEditable =
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          Boolean(target?.isContentEditable);
        if (isEditable) return;
        if (
          activeTab !== 'metadata' ||
          bulkOpen ||
          csvPreviewOpen ||
          previewId ||
          inspectId ||
          proModalOpen ||
          adminModalOpen ||
          reviewsModalOpen ||
          showPricing
        ) {
          return;
        }
        if (visibleItems.length === 0) return;
        e.preventDefault();
        const visibleIds = new Set(visibleItems.map((i) => i.id));
        setItems((prev) =>
          prev.map((item) => (visibleIds.has(item.id) ? { ...item, selected: true } : item))
        );
        showToast(`Selected ${visibleItems.length} cards`, 'info');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    visibleItems,
    bulkOpen,
    csvPreviewOpen,
    previewId,
    inspectId,
    proModalOpen,
    adminModalOpen,
    reviewsModalOpen,
    showPricing,
    showToast,
  ]);

  const previewableItems = useMemo(
    () => visibleItems.filter((i) => Boolean(i.previewUrl)),
    [visibleItems]
  );
  const previewIndex = previewId
    ? previewableItems.findIndex((i) => i.id === previewId)
    : -1;
  const activePreviewItem = previewIndex >= 0 ? previewableItems[previewIndex] : null;
  const activeInspectItem = inspectId
    ? items.find((i) => i.id === inspectId) ?? null
    : null;

  // Loading auth gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-7 h-7 rounded-full border-2 border-line-strong border-t-[#1c1c1e] dark:border-t-[#f4f4f5] animate-spin mx-auto" />
          <p className="text-xs text-ink-muted">MetaLOOM লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  // Require real Google/email login before accessing workspace
  if (!authUser) {
    return (
      <LoginScreen
        onSignIn={handleSignIn}
        onSignInRedirect={handleRedirectSignIn}
        signingIn={signingIn}
        error={authError}
        errorHint={authHint}
        inAppBrowserName={inAppBrowserName}
        theme={theme}
        onToggleTheme={toggleTheme}
        paymentSettings={paymentSettings}
        siteNotice={siteNotice}
        reviews={reviews}
        quotaSettings={quotaSettings}
      />
    );
  }

  // Optional full-page Pricing view for authenticated users
  if (showPricing) {
    return (
      <PricingLandingPage
        isAuthenticated
        onStartFree={() => setShowPricing(false)}
        onBackToWorkspace={() => setShowPricing(false)}
        onSelectPaidPlan={(plan, cycle) => {
          setProInitialPlan(plan === 'super_pro' ? 'video' : '1m');
          setProInitialDuration(
            cycle === '6m' ? '6m' : cycle === '2m' ? '2m' : '1m'
          );
          setShowPricing(false);
          setProModalOpen(true);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
        paymentSettings={paymentSettings}
        quotaSettings={quotaSettings}
      />
    );
  }

  const pendingAiCount = items.filter((i) => i.aiStatus !== 'done').length;

  return (
    <div className="cosmic-shell min-h-screen flex flex-col text-ink">
      <LiveNoticeBar
        notice={siteNotice}
        isAdmin={isAdmin}
        adminUid={authUser.uid}
        onOpenOffer={() => {
          setProQuotaNotice(null);
          setProInitialPlan('1m');
          setProInitialDuration('1m');
          setProModalOpen(true);
        }}
        onToast={showToast}
      />
      <Header
        itemCount={items.length}
        userEmail={authUser.email || ''}
        userPhotoUrl={authUser.photoURL}
        isAdmin={isAdmin}
        isProActive={isProActive}
        remainingProDays={remainingProDays}
        isVideoProActive={isVideoProActive}
        remainingVideoProDays={remainingVideoProDays}
        remainingFreeToday={remainingFreeToday}
        dailyFreeLimit={quotaSettings.freeDailyMetadataLimit}
        remainingFreeVideos={remainingFreeVideos}
        monthlyFreeVideoLimit={quotaSettings.freeMonthlyVideoLimit}
        aiConfigured={aiConfigured}
        priceBdt={paymentSettings.priceBdt}
        whatsappUrl={whatsappUrl}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenProModal={() => {
          setProQuotaNotice(null);
          setProInitialPlan('1m');
          setProInitialDuration('1m');
          setProModalOpen(true);
        }}
        onOpenAdminModal={() => setAdminModalOpen(true)}
        onSignOut={handleSignOut}
        onClearAll={handleClearAll}
        hasOwnApiKey={activeApiKeyCount > 0}
        activeKeyCount={activeApiKeyCount}
        onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
        onOpenReviewsModal={() => setReviewsModalOpen(true)}
        reviewCount={reviewSummary.total}
        reviewAverage={reviewSummary.average}
      />
      <ApiKeyModal
        open={apiKeyModalOpen}
        activeKey={userPrimaryApiKey}
        backupKey={userBackupApiKey}
        onClose={() => setApiKeyModalOpen(false)}
        onKeyChange={setUserPrimaryApiKey}
        onBackupKeyChange={setUserBackupApiKey}
        onToast={showToast}
      />

      {/* Retryable banner if user profile failed to load after sign-in */}
      {profileError && !profile && (
        <div
          role="alert"
          className="bg-rose-50 dark:bg-rose-950/35 border-b border-rose-200 dark:border-rose-500/40 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{profileError}</span>
          </span>
          <button
            type="button"
            disabled={retryingProfile}
            onClick={async () => {
              if (!authUser || retryingProfile) return;
              setRetryingProfile(true);
              try {
                const [prof, pay] = await Promise.all([
                  ensureUserProfile(authUser),
                  fetchPaymentSettings(),
                ]);
                setProfile(prof);
                setPaymentSettings(pay);
                setProfileError(null);
                showToast('অ্যাকাউন্ট প্রোফাইল সফলভাবে লোড হয়েছে!', 'success');
              } catch (err) {
                const raw = err instanceof Error ? err.message : '';
                const friendly = raw.includes('Missing or insufficient permissions')
                  ? 'অ্যাকাউন্ট প্রোফাইলে অ্যাক্সেস পাওয়া যায়নি। পেজটি রিলোড করে আবার লগইন করুন।'
                  : 'প্রোফাইল লোড করা যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।';
                setProfileError(friendly);
                showToast(friendly, 'error');
              } finally {
                setRetryingProfile(false);
              }
            }}
            className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
          >
            {retryingProfile ? 'চেষ্টা হচ্ছে...' : 'আবার চেষ্টা করুন'}
          </button>
        </div>
      )}

      {/* Clean Lightweight Horizontal Numbered Navigation Tab Strip */}
      <nav
        aria-label="Workstation tabs"
        className="bg-surface border-b border-line px-2 sm:px-4 lg:px-6 overflow-x-auto lg:overflow-x-visible"
      >
        <div className="flex items-center gap-1 min-w-max lg:min-w-0 lg:justify-between">
          {[
            { id: 'metadata' as const, label: '01. Metadata & Prompt', shortLabel: '01. Metadata & Prompt', icon: Wand2, enabled: quotaSettings.featureMetadataEnabled },
            { id: 'seo' as const, label: '02. Offline SEO', shortLabel: '02. Offline SEO', icon: FileImage, enabled: true },
            { id: 'tracker' as const, label: '03. Stock Tracker', shortLabel: '03. Stock Tracker', icon: BarChart3, enabled: quotaSettings.featureTrackerEnabled },
            { id: 'motion' as const, label: '04. Motion LOOM 4K', shortLabel: '04. Motion LOOM 4K', icon: Film, enabled: quotaSettings.featureMotionEnabled },
            { id: 'upscale' as const, label: '05. AI Upscale', shortLabel: '05. Upscale', icon: Maximize2, enabled: true },
            { id: 'trends' as const, label: '06. Trending Niches', shortLabel: '06. Trends', icon: TrendingUp, enabled: quotaSettings.featureTrendsEnabled },
            { id: 'calendar' as const, label: '07. OccasionHub', shortLabel: '07. OccasionHub', icon: CalendarDays, enabled: true },
            { id: 'checker' as const, label: '08. Rejection Checker', shortLabel: '08. Checker', icon: ShieldCheck, enabled: quotaSettings.featureCheckerEnabled },
          ].map((t) => {
            const Icon = t.icon;
            const active = t.id === 'metadata' ? activeTab === 'metadata' || activeTab === 'prompt' : activeTab === t.id;
            const isLocked = !t.enabled;
            return (
              <button
                key={t.id}
                type="button"
                title={isLocked ? `${t.label} (বন্ধ আছে)` : t.label}
                onClick={() => setActiveTab(t.id)}
                className={`relative inline-flex items-center justify-center gap-1.5 px-2.5 xl:px-3 2xl:px-4 py-2.5 text-[11.5px] 2xl:text-[12.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-ink font-semibold'
                    : isLocked && !isAdmin
                      ? 'text-ink-muted/60 hover:text-ink-muted font-medium'
                      : 'text-ink-muted hover:text-ink font-medium'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-ink' : 'opacity-70'
                  }`}
                  aria-hidden="true"
                />
                <span className="xl:hidden">{t.shortLabel}</span>
                <span className="hidden xl:inline">{t.label}</span>
                {isLocked && (
                  <Lock
                    className="w-3 h-3 shrink-0 text-rose-500"
                    aria-label="বন্ধ"
                  />
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-[#1c1c1e] dark:bg-[#f4f4f5]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {!isAdmin &&
        ((activeTab === 'metadata' && !quotaSettings.featureMetadataEnabled) ||
          (activeTab === 'prompt' && !quotaSettings.featureMetadataEnabled) ||
          (activeTab === 'tracker' && !quotaSettings.featureTrackerEnabled) ||
          (activeTab === 'motion' && !quotaSettings.featureMotionEnabled) ||
          (activeTab === 'trends' && !quotaSettings.featureTrendsEnabled) ||
          (activeTab === 'checker' && !quotaSettings.featureCheckerEnabled)) && (() => {
          const firstOpenTab = (
            [
              { id: 'metadata' as const, ok: quotaSettings.featureMetadataEnabled },
              { id: 'seo' as const, ok: true },
              { id: 'tracker' as const, ok: quotaSettings.featureTrackerEnabled },
              { id: 'motion' as const, ok: quotaSettings.featureMotionEnabled },
              { id: 'upscale' as const, ok: true },
              { id: 'trends' as const, ok: quotaSettings.featureTrendsEnabled },
              { id: 'calendar' as const, ok: true },
              { id: 'checker' as const, ok: quotaSettings.featureCheckerEnabled },
            ] as const
          ).find((x) => x.ok)?.id;
          return (
            <main className="flex-1 max-w-xl w-full mx-auto px-4 py-16 flex items-center justify-center">
              <div className="surface-card rounded-2xl border border-rose-500/35 bg-rose-500/5 p-8 text-center space-y-3 w-full">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-500">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-bold text-ink">
                  এই ফিচারটি সাময়িকভাবে বন্ধ আছে
                </h2>
                <p className="text-xs text-ink-muted leading-relaxed">
                  অ্যাডমিন সাময়িকভাবে এই টুলটি বন্ধ রেখেছেন। চালু করার সাথে সাথেই আপনার স্ক্রিনে অটোমেটিক খুলে যাবে।
                </p>
                {firstOpenTab && (
                  <button
                    type="button"
                    onClick={() => setActiveTab(firstOpenTab)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface border border-line hover:bg-surface-hover text-xs font-semibold text-ink cursor-pointer"
                  >
                    চালু থাকা অন্য টুল ব্যবহার করুন
                  </button>
                )}
              </div>
            </main>
          );
        })()}

      {activeTab === 'metadata' && (isAdmin || quotaSettings.featureMetadataEnabled) && (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 pb-24">
          <div className="flex flex-col lg:flex-row gap-5 items-start">
            {/* Left Sticky Lightweight Controls Panel */}
            <MetadataControlsPanel
              platform={platform}
              onPlatformChange={handlePlatformChange}
              assetMode={assetMode}
              onAssetModeChange={setAssetMode}
              maxTitleLength={maxTitleLength}
              onMaxTitleLengthChange={setMaxTitleLength}
              keywordCount={keywordCount}
              onKeywordCountChange={setKeywordCount}
              singleWordKeywords={singleWordKeywords}
              onSingleWordKeywordsChange={setSingleWordKeywords}
              styleHint={styleHint}
              onStyleHintChange={setStyleHint}
              bannedKeywords={bannedKeywords}
              onBannedKeywordsChange={setBannedKeywords}
              autoGenerateOnDrop={autoGenerateOnDrop}
              onAutoGenerateOnDropChange={setAutoGenerateOnDrop}
              hasOwnApiKey={activeApiKeyCount > 0}
              activeKeyCount={activeApiKeyCount}
              onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
              onSwitchToPrompts={() => setActiveTab('prompt')}
              onResetControls={() => {
                setAssetMode('photo');
                setMaxTitleLength(75);
                setKeywordCount(40);
                setSingleWordKeywords(false);
                setStyleHint('');
                setBannedKeywords('');
                setAutoGenerateOnDrop(false);
                showToast('Controls রিসেট হয়েছে।', 'info');
              }}
              totalCount={stats.total}
              selectedCount={stats.selected}
              readyCount={stats.ready}
              aiCount={stats.aiCount}
              onToggleAllAi={handleToggleAllAi}
              exportScope={exportScope}
              onExportScopeChange={setExportScope}
              extensionMode={extensionMode}
              onExtensionModeChange={setExtensionMode}
              includeAiColumn={includeAiColumn}
              onIncludeAiColumnChange={setIncludeAiColumn}
              includeBom={includeBom}
              onIncludeBomChange={setIncludeBom}
              canUndo={undoSnapshot !== null}
              onUndo={handleUndo}
              onOpenBulkEdit={() => setBulkOpen(true)}
              onOpenCsvPreview={() => setCsvPreviewOpen(true)}
              onCopyCsv={handleCopyCsv}
              csvCopied={csvCopied}
              draftCount={draftCount}
              onClearDrafts={handleClearDrafts}
              onDownloadStandalone={handleDownloadStandalone}
            />

            {/* Right Main Upload + Action Bar + Lightweight List */}
            <div className="flex-1 min-w-0 w-full space-y-4">
              <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
                <div>
                  <h2 className="text-base font-bold text-ink">Upload Files</h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    JPG, PNG, WebP, EPS, AI, SVG বা MP4 ফাইল আপলোড করুন — SEO টাইটেল, কিওয়ার্ড ও স্টক CSV/ZIP রেডি।
                  </p>
                </div>
                <UploadZone
                  compact={items.length > 0}
                  isProcessing={isProcessing}
                  onFilesSelected={handleFilesSelected}
                  onLoadSampleBatch={handleLoadSampleBatch}
                />
              </section>

              {/* Single Compact Action Bar (matching reference video!) */}
              <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-ink-secondary">
                  {items.length === 0 ? 'No files uploaded yet.' : `${items.length} file(s) loaded.`}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-subtle/80 pl-3 pr-1.5 py-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted whitespace-nowrap">
                      CSV Export As:
                    </span>
                    <select
                      aria-label="CSV Export Platform"
                      value={platform}
                      onChange={(e) => handlePlatformChange(e.target.value as PlatformId)}
                      className="rounded-full bg-surface border border-line px-2 py-0.5 text-[11.5px] font-semibold text-ink focus:outline-none cursor-pointer"
                    >
                      {PLATFORM_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {PLATFORM_PRESETS[id].shortName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={items.length === 0 || isProcessing}
                    onClick={handleClearAll}
                    className="h-9 px-3.5 rounded-full border border-rose-400/40 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer transition-colors"
                  >
                    Clear All
                  </button>

                  {isAiRunning && (
                    <button
                      type="button"
                      onClick={() => {
                        aiAbortRef.current = true;
                        aiAbortControllerRef.current?.abort();
                      }}
                      className="inline-flex items-center gap-1 h-9 px-3.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Square className="w-3 h-3" aria-hidden="true" />
                      Stop
                    </button>
                  )}

                  {items.length > 0 && pendingAiCount === 0 ? (
                    <>
                      <button
                        type="button"
                        disabled={exportItems.length === 0}
                        onClick={handleExportCsv}
                        className="cosmic-cta inline-flex items-center gap-1.5 h-9 px-4 rounded-lg disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download CSV
                      </button>
                      <button
                        type="button"
                        disabled={exportItems.length === 0 || zipBusy}
                        onClick={() => void handleExportZipBundle()}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-line-strong bg-surface hover:bg-surface-hover disabled:opacity-45 text-xs font-semibold text-ink cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                        {zipBusy ? 'ZIP...' : 'CSV + ZIP'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isAiRunning || pendingAiCount === 0}
                      onClick={() => void handleGenerateAllAi()}
                      className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {isAiRunning ? 'Generating...' : 'Generate Metadata'}
                    </button>
                  )}
                </div>
              </div>

              {batchProgress && (
                <BatchProgressBar
                  label={batchProgress.label}
                  current={batchProgress.current}
                  total={batchProgress.total}
                  currentFile={batchProgress.currentFile}
                />
              )}

              {items.length > 0 && (
                <>
                  {/* Lightweight Summary + Search/Filter Strip */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                      <span className="font-semibold">Summary:</span>
                      <button
                        type="button"
                        onClick={() => setFilterMode(filterMode === 'ready' ? 'all' : 'ready')}
                        className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                          filterMode === 'ready'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {stats.ready} done
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterMode(filterMode === 'incomplete' ? 'all' : 'incomplete')}
                        className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                          filterMode === 'incomplete'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-amber-500/12 text-amber-800 dark:text-amber-200'
                        }`}
                      >
                        {stats.incomplete} pending
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterMode(filterMode === 'error' ? 'all' : 'error')}
                        className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                          filterMode === 'error'
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {stats.error} error
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search
                          className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search..."
                          className="w-40 sm:w-48 rounded-lg bg-surface border border-line pl-8 pr-7 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <select
                        aria-label="Sort files"
                        value={sortMode}
                        onChange={(e) => setSortMode(e.target.value as SortMode)}
                        className="rounded-lg bg-surface border border-line px-2 py-1.5 text-xs font-medium text-ink focus:outline-none cursor-pointer"
                      >
                        <option value="added">Added</option>
                        <option value="filename">Filename</option>
                        <option value="status">Status</option>
                        <option value="keywords">Keywords</option>
                      </select>

                      <button
                        type="button"
                        onClick={toggleSelectAllVisible}
                        className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs font-medium text-ink hover:border-accent whitespace-nowrap cursor-pointer"
                      >
                        {allVisibleSelected ? 'Deselect' : 'Select All'}
                      </button>
                    </div>
                  </div>

                  <BulkApplyPanel
                    platform={platform}
                    totalCount={stats.total}
                    selectedCount={stats.selected}
                    canUndo={undoSnapshot !== null}
                    onUndo={handleUndo}
                    onApply={handleApplyBulkEdit}
                  />

                  {visibleItems.length > 0 ? (
                    <div className="space-y-3">
                      {visibleItems.map((item) => (
                        <CompactAssetCard
                          key={item.id}
                          item={item}
                          platform={platform}
                          validation={validations.get(item.id)}
                          onUpdate={handleUpdateItem}
                          onRemove={handleRemoveItem}
                          onPreview={handlePreviewItem}
                          onAttachEpsPreview={handleAttachEpsPreview}
                          onCleanKeywords={handleCleanKeywordsFeedback}
                          onInspectMetadata={handleInspectItem}
                          onEmbedJpg={handleEmbedAndDownloadJpeg}
                          onGenerateAi={handleGenerateSingleAiItem}
                          onToast={showToast}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="surface-card rounded-2xl py-10 px-6 text-center">
                      <p className="text-sm font-medium text-ink">
                        No files match the current search or filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setFilterMode('all');
                        }}
                        className="mt-3 px-4 py-1.5 rounded-lg border border-line bg-surface-subtle text-xs font-medium text-accent-text hover:border-accent cursor-pointer"
                      >
                        Reset filters
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Floating Bottom-Center Export / Download Pill */}
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setMetaCompleteModalOpen(true)}
              className="cosmic-cta fixed bottom-5 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-xs font-semibold shadow-md cursor-pointer transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              Export / Download
            </button>
          )}

          <GenerationCompleteModal
            mode="metadata"
            open={metaCompleteModalOpen}
            doneCount={stats.ready}
            pendingCount={stats.incomplete}
            errorCount={stats.error}
            platform={platform}
            onPlatformChange={handlePlatformChange}
            exportableCount={exportItems.length}
            rowIssues={checkPlatformCsvReadiness(exportItems, platform, extensionMode).rowIssues}
            onAutoFixIssues={handleAutoFixCsvIssues}
            zipBusy={zipBusy}
            onDownloadCsv={handleExportCsv}
            onDownloadZip={() => void handleExportZipBundle()}
            onPreviewCsv={() => {
              setMetaCompleteModalOpen(false);
              setCsvPreviewOpen(true);
            }}
            onCopyCsv={handleCopyCsv}
            onOpenBulkEdit={() => setBulkOpen(true)}
            onClose={() => setMetaCompleteModalOpen(false)}
          />
        </main>
      )}

      {activeTab === 'prompt' && (isAdmin || quotaSettings.featureMetadataEnabled) && (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
          <PromptTab
            sourceItems={items}
            userApiKey={userApiKey}
            canBypassQuotaLimits={
              isAdmin ||
              isProActive ||
              (Boolean(quotaSettings.allowOwnKeyBypassLimits) &&
                (userApiKey.trim().length >= 20 || getUserGeminiApiKeys().activeKeys.length > 0))
            }
            onBeforeRun={() => ensureDailyQuotaAvailable('prompt')}
            onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
            onSwitchToMetadata={() => setActiveTab('metadata')}
            onQuotaUpdate={handleQuotaUpdate}
            onQuotaExceeded={handleQuotaExceeded}
            onRecordActivity={() => trackToolActivity('prompt', 1)}
            onToast={(m, t) => showToast(m, t ?? 'success')}
          />
        </main>
      )}

      {activeTab === 'seo' && (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          <SeoEmbedTab
            items={items}
            onAddJpgFiles={(files) => void handleFilesSelected(files)}
            onClearFiles={handleClearAll}
            onRecordActivity={(count) => trackToolActivity('seo', count ?? 1)}
            onToast={(m, t) => showToast(m, t ?? 'success')}
          />
        </main>
      )}

      {activeTab === 'tracker' && (isAdmin || quotaSettings.featureTrackerEnabled) && (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          <AdobeTrackerTab
            userId={authUser.uid}
            sourceItems={items}
            onBeforeRun={() => ensureDailyQuotaAvailable('tracker')}
            onQuotaUpdate={handleQuotaUpdate}
            onQuotaExceeded={handleQuotaExceeded}
            onRecordActivity={() => trackToolActivity('tracker', 1)}
            onToast={(m, t) => showToast(m, t ?? 'success')}
          />
        </main>
      )}

      {activeTab === 'motion' && (isAdmin || quotaSettings.featureMotionEnabled) && (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
          <MotionStudioTab
            userApiKey={userApiKey}
            onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
            remainingFreeVideos={remainingFreeVideos}
            monthlyFreeVideoLimit={quotaSettings.freeMonthlyVideoLimit}
            isUnlimited={isAdmin || isVideoProActive}
            onQuotaUpdate={handleQuotaUpdate}
            onConsumeLocalVideo={handleConsumeLocalVideo}
            onRecordActivity={(count) => trackToolActivity('motion', count ?? 1)}
            onQuotaExceeded={(msg) => handleQuotaExceeded(msg, 'video')}
            onToast={(m, t) => showToast(m, t ?? 'success')}
          />
        </main>
      )}

      {activeTab === 'upscale' && (
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
          <UpscaleTab onRecordActivity={() => trackToolActivity('upscale', 1)} />
        </main>
      )}

      {activeTab === 'trends' && (isAdmin || quotaSettings.featureTrendsEnabled) && (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          <TrendingNichesTab
            userId={authUser.uid}
            userApiKey={userApiKey}
            onBeforeRun={() => ensureDailyQuotaAvailable('trends')}
            onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
            onQuotaUpdate={handleQuotaUpdate}
            onQuotaExceeded={handleQuotaExceeded}
            onRecordActivity={() => trackToolActivity('trends', 1)}
            onToast={(m, t) => showToast(m, t ?? 'success')}
          />
        </main>
      )}

      {activeTab === 'calendar' && (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
          <EventCalendarTab
            onRecordActivity={() => trackToolActivity('calendar', 1)}
            onToast={(m, t) => showToast(m, t ?? 'success')}
          />
        </main>
      )}

      {activeTab === 'checker' && (isAdmin || quotaSettings.featureCheckerEnabled) && (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
          <Suspense
            fallback={
              <div className="surface-card rounded-2xl p-8 text-center text-xs text-ink-muted">
                Loading Rejection Checker...
              </div>
            }
          >
            <RejectionCheckerTab
              sourceItems={items}
              userApiKey={userApiKey}
              onBeforeRun={() => ensureDailyQuotaAvailable('checker')}
              onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
              onQuotaUpdate={handleQuotaUpdate}
              onQuotaExceeded={handleQuotaExceeded}
              onRecordActivity={() => trackToolActivity('checker', 1)}
              onToast={(m, t) => showToast(m, t ?? 'success')}
            />
          </Suspense>
        </main>
      )}

      {/* Pro Subscription & Pass-Key Modal */}
      <ProModal
        open={proModalOpen}
        onClose={() => {
          setProModalOpen(false);
          setProQuotaNotice(null);
        }}
        profile={profile}
        nowMs={clockMs}
        isAdmin={isAdmin}
        paymentSettings={paymentSettings}
        quotaSettings={quotaSettings}
        initialPlan={proInitialPlan}
        initialDuration={proInitialDuration}
        quotaNotice={proQuotaNotice}
        onRedeemKey={handleRedeemPassKey}
        onOpenAdmin={isAdmin ? () => setAdminModalOpen(true) : undefined}
        onOpenPricing={() => {
          setProModalOpen(false);
          setProQuotaNotice(null);
          setShowPricing(true);
        }}
        onCopyFeedback={(msg) => showToast(msg, 'success')}
      />

      {/* Owner Admin Panel (royutpol3@gmail.com only) */}
      {isAdmin && (
        <OwnerAdminModal
          open={adminModalOpen}
          onClose={() => {
            setAdminModalOpen(false);
            void refreshProfile();
          }}
          adminUid={authUser.uid}
          paymentSettings={paymentSettings}
          onPaymentSettingsUpdated={(next) => setPaymentSettings(next)}
          quotaSettings={quotaSettings}
          onQuotaSettingsUpdated={(next) => setQuotaSettings(next)}
          prefetchedUsers={adminUsers}
          prefetchedLoaded={adminUsersLoaded}
          prefetchedLiveSynced={adminUsersLiveSynced}
          theme={theme}
          onToggleTheme={toggleTheme}
          onToast={(msg, type) => showToast(msg, type ?? 'success')}
        />
      )}

      {/* Public User Reviews & 5-Star Rating Modal */}
      <ReviewsModal
        open={reviewsModalOpen}
        onClose={() => setReviewsModalOpen(false)}
        reviews={reviews}
        currentUserUid={authUser.uid}
        currentUserName={
          profile?.displayName ||
          authUser.displayName ||
          authUser.email?.split('@')[0] ||
          'Contributor'
        }
        currentUserPhotoUrl={authUser.photoURL}
        isAdmin={isAdmin}
        onToast={(msg, type) => showToast(msg, type ?? 'success')}
      />

      <BulkEditDrawer
        open={bulkOpen}
        platform={platform}
        totalCount={stats.total}
        selectedCount={stats.selected}
        onClose={() => setBulkOpen(false)}
        onApply={handleApplyBulkEdit}
      />

      <CsvPreviewModal
        open={csvPreviewOpen}
        items={exportItems}
        platform={platform}
        includeBom={includeBom}
        includeAiColumn={includeAiColumn}
        extensionMode={extensionMode}
        onClose={() => setCsvPreviewOpen(false)}
        onDownload={handleExportCsv}
        onAutoFixIssues={handleAutoFixCsvIssues}
      />

      <InspectMetadataModal
        item={activeInspectItem}
        onClose={() => setInspectId(null)}
        onApplyFromXmp={handleApplyFromXmp}
        onEmbedAndDownload={handleEmbedAndDownloadJpeg}
      />

      <PreviewModal
        item={activePreviewItem}
        hasPrev={previewIndex > 0}
        hasNext={previewIndex >= 0 && previewIndex < previewableItems.length - 1}
        onClose={() => setPreviewId(null)}
        onPrev={() => {
          if (previewIndex > 0) setPreviewId(previewableItems[previewIndex - 1].id);
        }}
        onNext={() => {
          if (previewIndex < previewableItems.length - 1) {
            setPreviewId(previewableItems[previewIndex + 1].id);
          }
        }}
      />

      <OfflineIndicator />

      {toast && (
        <div
          key={toast.id}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
          className={`fixed bottom-18 lg:bottom-5 left-4 lg:left-6 z-[70] inline-flex items-center gap-2 rounded-lg bg-surface border px-3.5 py-2.5 text-xs font-medium text-ink shadow-md animate-scale-in max-w-[calc(100vw-2rem)] ${
            toast.tone === 'error'
              ? 'border-rose-400/70'
              : toast.tone === 'success'
                ? 'border-emerald-500/60'
                : 'border-accent/55'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />
          ) : toast.tone === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
          ) : (
            <Info className="w-3.5 h-3.5 text-accent-text shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 text-ink-muted hover:text-ink cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
