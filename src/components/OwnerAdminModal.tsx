import { useCallback, useEffect, useRef, useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import {
  Bell,
  Check,
  Crown,
  Filter,
  Film,
  Lock,
  MessageCircle,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { ADMIN_EMAIL } from '../services/firebase';
import {
  adminClearUserHistory,
  adminDeleteUserAccount,
  adminEnsureUserProfileRecord,
  adminGrantUserPro,
  adminGrantUserVideoPro,
  adminListUsers,
  adminResetUserDailyQuota,
  adminRevokeUserPro,
  adminRevokeUserVideoPro,
  DEFAULT_FREE_QUOTA_SETTINGS,
  FreeQuotaSettings,
  FreeQuotaSettingsShape,
  getRemainingProDays,
  getRemainingVideoProDays,
  getTodayDhaka,
  PaymentSettings,
  PRO_ONE_MONTH_DAYS,
  PRO_SIX_MONTH_DAYS,
  PRO_TWO_MONTH_DAYS,
  PRO_VIDEO_DEFAULT_DAYS,
  PRO_VIDEO_DEFAULT_PRICE_BDT,
  saveFreeQuotaSettings,
  savePaymentSettings,
  subscribeAdminUsers,
  UserProfile,
} from '../services/accountService';
import { subscribeOnlinePresence } from '../services/presenceService';
import {
  computeEffectiveUserActivitySummary,
  mergeAdminUserSnapshots,
  sortAdminUsersList,
  toEpochMillisSafe,
} from '../utils/activityTracking';
import {
  buildPresenceMap,
  getActiveOnlineUsers,
  isPresenceOnline,
  type UserPresenceRecord,
} from '../utils/presence';
import {
  AdminUserFilter,
  AdminUserSort,
  AdminUsersWorkspace,
} from './admin/AdminUsersWorkspace';
import { clampQuotaLimit, FREE_QUOTA_MAX, FREE_QUOTA_MIN } from '../utils/quotaSettings';
import {
  calcMultiMonthSavings,
  calcTwoMonthSavings,
  clampDurationDays,
  clampPriceBdt,
  resolveSixMonthDurationDays,
  resolveSixMonthPriceBdt,
  resolveTwoMonthDurationDays,
  resolveTwoMonthPriceBdt,
  resolveVideoDurationDays,
  resolveVideoPriceBdt,
  resolveVideoSixMonthDurationDays,
  resolveVideoSixMonthPriceBdt,
  resolveVideoTwoMonthDurationDays,
  resolveVideoTwoMonthPriceBdt,
} from '../utils/paymentPricing';

interface OwnerAdminModalProps {
  open: boolean;
  onClose: () => void;
  adminUid: string;
  paymentSettings: PaymentSettings;
  onPaymentSettingsUpdated: (next: PaymentSettings) => void;
  quotaSettings?: FreeQuotaSettings;
  onQuotaSettingsUpdated?: (next: FreeQuotaSettings) => void;
  prefetchedUsers?: UserProfile[];
  prefetchedLoaded?: boolean;
  prefetchedLiveSynced?: boolean;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type AdminTab = 'control' | 'users' | 'payment';

export function OwnerAdminModal({
  open,
  onClose,
  adminUid,
  paymentSettings,
  onPaymentSettingsUpdated,
  quotaSettings = DEFAULT_FREE_QUOTA_SETTINGS,
  onQuotaSettingsUpdated,
  prefetchedUsers,
  prefetchedLoaded,
  prefetchedLiveSynced,
  theme,
  onToggleTheme,
  onToast,
}: OwnerAdminModalProps) {
  const isDarkActive =
    theme !== undefined
      ? theme === 'dark'
      : typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const handleToggleTheme = () => {
    if (onToggleTheme) {
      onToggleTheme();
    } else if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark');
    }
  };
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<UserProfile[]>(() => prefetchedUsers ?? []);
  const [presenceEntries, setPresenceEntries] = useState<UserPresenceRecord[]>([]);
  const [liveSynced, setLiveSynced] = useState<boolean>(() => Boolean(prefetchedLiveSynced));
  const [syncLatencySec, setSyncLatencySec] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);

  // Users tab controls
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<AdminUserFilter>('all');
  const [userSort, setUserSort] = useState<AdminUserSort>('recent');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const autoEnrolledUidsRef = useRef<Set<string>>(new Set());
  const recentlyDeletedUidsRef = useRef<Map<string, number>>(new Map());
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | null
    | { type: 'delete-user'; user: UserProfile }
    | { type: 'clear-history'; user: UserProfile }
  >(null);

  // Payment settings form
  const [bkash, setBkash] = useState(paymentSettings.bkashNumber);
  const [nagad, setNagad] = useState(paymentSettings.nagadNumber);
  const [rocket, setRocket] = useState(paymentSettings.rocketNumber);
  const [priceBdt, setPriceBdt] = useState(String(paymentSettings.priceBdt));
  const [durationDays, setDurationDays] = useState(String(paymentSettings.durationDays));
  const [twoMonthPriceBdt, setTwoMonthPriceBdt] = useState(
    String(resolveTwoMonthPriceBdt(paymentSettings))
  );
  const [twoMonthDurationDays, setTwoMonthDurationDays] = useState(
    String(resolveTwoMonthDurationDays(paymentSettings))
  );
  const [sixMonthPriceBdt, setSixMonthPriceBdt] = useState(
    String(resolveSixMonthPriceBdt(paymentSettings))
  );
  const [sixMonthDurationDays, setSixMonthDurationDays] = useState(
    String(resolveSixMonthDurationDays(paymentSettings))
  );
  const [videoPriceBdt, setVideoPriceBdt] = useState(
    String(resolveVideoPriceBdt(paymentSettings))
  );
  const [videoDurationDays, setVideoDurationDays] = useState(
    String(resolveVideoDurationDays(paymentSettings))
  );
  const [videoTwoMonthPriceBdt, setVideoTwoMonthPriceBdt] = useState(
    String(resolveVideoTwoMonthPriceBdt(paymentSettings))
  );
  const [videoTwoMonthDurationDays, setVideoTwoMonthDurationDays] = useState(
    String(resolveVideoTwoMonthDurationDays(paymentSettings))
  );
  const [videoSixMonthPriceBdt, setVideoSixMonthPriceBdt] = useState(
    String(resolveVideoSixMonthPriceBdt(paymentSettings))
  );
  const [videoSixMonthDurationDays, setVideoSixMonthDurationDays] = useState(
    String(resolveVideoSixMonthDurationDays(paymentSettings))
  );
  const [contactNote, setContactNote] = useState(paymentSettings.contactNote);
  const [whatsappNumber, setWhatsappNumber] = useState(paymentSettings.whatsappNumber ?? '');
  const [freeVideoLimit, setFreeVideoLimit] = useState(
    String(quotaSettings.freeMonthlyVideoLimit)
  );
  const [freeMetaLimit, setFreeMetaLimit] = useState(
    String(quotaSettings.freeDailyMetadataLimit)
  );
  const [freePromptLimit, setFreePromptLimit] = useState(
    String(quotaSettings.freeDailyPromptLimit)
  );
  const [freeTrackerLimit, setFreeTrackerLimit] = useState(
    String(quotaSettings.freeDailyTrackerLimit)
  );
  const [freeTrendsLimit, setFreeTrendsLimit] = useState(
    String(quotaSettings.freeDailyTrendsLimit)
  );
  const [freeCheckerLimit, setFreeCheckerLimit] = useState(
    String(quotaSettings.freeDailyCheckerLimit)
  );
  const [featureMetadataEnabled, setFeatureMetadataEnabled] = useState(
    quotaSettings.featureMetadataEnabled
  );
  const [featureTrackerEnabled, setFeatureTrackerEnabled] = useState(
    quotaSettings.featureTrackerEnabled
  );
  const [featureMotionEnabled, setFeatureMotionEnabled] = useState(
    quotaSettings.featureMotionEnabled
  );
  const [featureTrendsEnabled, setFeatureTrendsEnabled] = useState(
    quotaSettings.featureTrendsEnabled
  );
  const [featureCheckerEnabled, setFeatureCheckerEnabled] = useState(
    quotaSettings.featureCheckerEnabled
  );
  const [allowOwnKeyBypassLimits, setAllowOwnKeyBypassLimits] = useState(
    quotaSettings.allowOwnKeyBypassLimits
  );
  const [savingControl, setSavingControl] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setBkash(paymentSettings.bkashNumber);
    setNagad(paymentSettings.nagadNumber);
    setRocket(paymentSettings.rocketNumber);
    setPriceBdt(String(paymentSettings.priceBdt));
    setDurationDays(String(paymentSettings.durationDays));
    setTwoMonthPriceBdt(String(resolveTwoMonthPriceBdt(paymentSettings)));
    setTwoMonthDurationDays(String(resolveTwoMonthDurationDays(paymentSettings)));
    setSixMonthPriceBdt(String(resolveSixMonthPriceBdt(paymentSettings)));
    setSixMonthDurationDays(String(resolveSixMonthDurationDays(paymentSettings)));
    setVideoPriceBdt(String(resolveVideoPriceBdt(paymentSettings)));
    setVideoDurationDays(String(resolveVideoDurationDays(paymentSettings)));
    setVideoTwoMonthPriceBdt(String(resolveVideoTwoMonthPriceBdt(paymentSettings)));
    setVideoTwoMonthDurationDays(String(resolveVideoTwoMonthDurationDays(paymentSettings)));
    setVideoSixMonthPriceBdt(String(resolveVideoSixMonthPriceBdt(paymentSettings)));
    setVideoSixMonthDurationDays(String(resolveVideoSixMonthDurationDays(paymentSettings)));
    setContactNote(paymentSettings.contactNote);
    setWhatsappNumber(paymentSettings.whatsappNumber ?? '');
  }, [paymentSettings]);

  useEffect(() => {
    setFreeVideoLimit(String(quotaSettings.freeMonthlyVideoLimit));
    setFreeMetaLimit(String(quotaSettings.freeDailyMetadataLimit));
    setFreePromptLimit(String(quotaSettings.freeDailyPromptLimit));
    setFreeTrackerLimit(String(quotaSettings.freeDailyTrackerLimit));
    setFreeTrendsLimit(String(quotaSettings.freeDailyTrendsLimit));
    setFreeCheckerLimit(String(quotaSettings.freeDailyCheckerLimit));
    setFeatureMetadataEnabled(quotaSettings.featureMetadataEnabled);
    setFeatureTrackerEnabled(quotaSettings.featureTrackerEnabled);
    setFeatureMotionEnabled(quotaSettings.featureMotionEnabled);
    setFeatureTrendsEnabled(quotaSettings.featureTrendsEnabled);
    setFeatureCheckerEnabled(quotaSettings.featureCheckerEnabled);
    setAllowOwnKeyBypassLimits(quotaSettings.allowOwnKeyBypassLimits);
  }, [quotaSettings]);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setSyncError(null);
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      try {
        const userList = await adminListUsers();
        const elapsedSec = Math.max(
          0.01,
          ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) / 1000
        );
        setSyncLatencySec(elapsedSec);
        const today = getTodayDhaka();
        setUsers((prev) =>
          sortAdminUsersList(
            silent && prev.length > 0 ? mergeAdminUserSnapshots([prev, userList], today) : userList,
            'recent',
            today
          )
        );
        setLiveSynced(true);
      } catch (err) {
        const raw = err instanceof Error ? err.message : '';
        const msg = raw.includes('Missing or insufficient permissions')
          ? 'ইউজার তালিকা লোড করতে পারমিশন পাওয়া যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।'
          : raw && !raw.startsWith('{')
            ? raw
            : 'অ্যাডমিন ডাটা লোড করা যায়নি।';
        setSyncError(msg);
        if (!silent) onToast(msg, 'error');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onToast]
  );

  const onCloseRef = useRef(onClose);
  const filterMenuOpenRef = useRef(filterMenuOpen);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    filterMenuOpenRef.current = filterMenuOpen;
  }, [filterMenuOpen]);

  useEffect(() => {
    if (!open || prefetchedUsers === undefined) return;
    const today = getTodayDhaka();
    setUsers((prev) =>
      sortAdminUsersList(
        prev.length > 0 ? mergeAdminUserSnapshots([prev, prefetchedUsers], today) : prefetchedUsers,
        'recent',
        today
      )
    );
    if (prefetchedLoaded) {
      setLoading(false);
      setSyncError(null);
    }
    if (prefetchedLiveSynced !== undefined) {
      setLiveSynced(prefetchedLiveSynced);
    }
  }, [open, prefetchedUsers, prefetchedLoaded, prefetchedLiveSynced]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setNowTick(Date.now());
    const tickTimer = window.setInterval(() => setNowTick(Date.now()), 1_000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (filterMenuOpenRef.current) {
          setFilterMenuOpen(false);
        } else {
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(tickTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const hasPrefetchedUsers = prefetchedUsers !== undefined;
  useEffect(() => {
    if (!open) return;

    // Immediate non-blocking refresh + 10s safety refresh so modal never shows stale backgrounded snapshot
    void loadData(true);
    const safetyInterval = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void loadData(true);
      }
    }, 10_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadData(true);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    let unsubUsers: (() => void) | null = null;
    if (!hasPrefetchedUsers || !prefetchedLiveSynced) {
      if (!prefetchedLoaded) setLoading(true);
      const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      unsubUsers = subscribeAdminUsers(
        (liveUsers) => {
          const elapsedSec = Math.max(
            0.01,
            ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart) / 1000
          );
          setSyncLatencySec((prev) => prev ?? elapsedSec);
          setUsers(liveUsers);
          setLiveSynced(true);
          setSyncError(null);
          setLoading(false);
        },
        (err) => {
          setLiveSynced(false);
          const raw = err instanceof Error ? err.message : '';
          setSyncError(
            raw.includes('Missing or insufficient permissions')
              ? 'ইউজার তালিকা সিঙ্ক করতে পারমিশন পাওয়া যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।'
              : 'লাইভ সিঙ্ক সংযোগ বিচ্ছিন্ন হয়েছে। পুনরায় চেষ্টা করুন।'
          );
          void loadData(true);
        }
      );
    }

    const unsubPresence = subscribeOnlinePresence(
      (livePresence) => {
        setPresenceEntries(livePresence);
      },
      () => {
        // Non-fatal: keep existing presence list until next reconnect
      }
    );

    return () => {
      window.clearInterval(safetyInterval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (unsubUsers) unsubUsers();
      unsubPresence();
    };
  }, [open, loadData, prefetchedLoaded, prefetchedLiveSynced, hasPrefetchedUsers]);

  // Silently auto-add any signed-in online user missing a profile doc — no manual approval required
  useEffect(() => {
    if (!open || presenceEntries.length === 0) return;
    const now = Date.now();
    // Expire recently deleted cooldowns after 5 minutes so returning users sync normally
    for (const [uid, deletedAt] of recentlyDeletedUidsRef.current.entries()) {
      if (now - deletedAt > 5 * 60 * 1000) {
        recentlyDeletedUidsRef.current.delete(uid);
      }
    }
    const knownUids = new Set(users.map((u) => u.uid));
    const missing = presenceEntries.filter(
      (p) =>
        p.uid &&
        !knownUids.has(p.uid) &&
        !autoEnrolledUidsRef.current.has(p.uid) &&
        !recentlyDeletedUidsRef.current.has(p.uid)
    );
    if (missing.length === 0) return;
    missing.forEach((entry) => {
      autoEnrolledUidsRef.current.add(entry.uid);
      void adminEnsureUserProfileRecord(entry.uid, entry.email, entry.displayName).catch(() => {
        autoEnrolledUidsRef.current.delete(entry.uid);
      });
    });
  }, [open, presenceEntries, users]);

  useEffect(() => {
    if (!filterMenuOpen && !notifOpen && !profileOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (filterMenuOpen && filterMenuRef.current && !filterMenuRef.current.contains(target)) {
        setFilterMenuOpen(false);
      }
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileOpen && profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [filterMenuOpen, notifOpen, profileOpen]);

  if (!open) return null;

  const regularPriceNum = clampPriceBdt(priceBdt, 99);
  const regularDaysNum = clampDurationDays(durationDays, PRO_ONE_MONTH_DAYS);
  const twoMonthPriceNum = clampPriceBdt(twoMonthPriceBdt, Math.min(100000, regularPriceNum * 2));
  const twoMonthDaysNum = clampDurationDays(twoMonthDurationDays, PRO_TWO_MONTH_DAYS);
  const sixMonthPriceNum = clampPriceBdt(sixMonthPriceBdt, Math.min(100000, regularPriceNum * 6));
  const sixMonthDaysNum = clampDurationDays(sixMonthDurationDays, PRO_SIX_MONTH_DAYS);
  const videoPriceNum = clampPriceBdt(videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT);
  const videoDaysNum = clampDurationDays(videoDurationDays, PRO_VIDEO_DEFAULT_DAYS);
  const videoTwoMonthPriceNum = clampPriceBdt(
    videoTwoMonthPriceBdt,
    Math.min(100000, videoPriceNum * 2)
  );
  const videoTwoMonthDaysNum = clampDurationDays(videoTwoMonthDurationDays, PRO_TWO_MONTH_DAYS);
  const videoSixMonthPriceNum = clampPriceBdt(
    videoSixMonthPriceBdt,
    Math.min(100000, videoPriceNum * 6)
  );
  const videoSixMonthDaysNum = clampDurationDays(videoSixMonthDurationDays, PRO_SIX_MONTH_DAYS);
  const proTwoMonthSavings = calcTwoMonthSavings(regularPriceNum, twoMonthPriceNum);
  const proSixMonthSavings = calcMultiMonthSavings(regularPriceNum, sixMonthPriceNum, 6);
  const videoTwoMonthSavings = calcTwoMonthSavings(videoPriceNum, videoTwoMonthPriceNum);
  const videoSixMonthSavings = calcMultiMonthSavings(videoPriceNum, videoSixMonthPriceNum, 6);

  const handleSaveControlCenter = async (
    e?: React.FormEvent,
    overrideQuotas?: FreeQuotaSettingsShape
  ) => {
    if (e) e.preventDefault();
    setSavingControl(true);
    try {
      const nextQuotas: FreeQuotaSettingsShape = overrideQuotas ?? {
        freeMonthlyVideoLimit: clampQuotaLimit(
          freeVideoLimit,
          DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit
        ),
        freeDailyMetadataLimit: clampQuotaLimit(
          freeMetaLimit,
          DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit
        ),
        freeDailyPromptLimit: clampQuotaLimit(
          freePromptLimit,
          DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit
        ),
        freeDailyTrackerLimit: clampQuotaLimit(
          freeTrackerLimit,
          DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit
        ),
        freeDailyTrendsLimit: clampQuotaLimit(
          freeTrendsLimit,
          DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit
        ),
        freeDailyCheckerLimit: clampQuotaLimit(
          freeCheckerLimit,
          DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit
        ),
        featureMetadataEnabled,
        featureSeoEnabled: true,
        featureTrackerEnabled,
        featureMotionEnabled,
        featureUpscaleEnabled: true,
        featureTrendsEnabled,
        featureCalendarEnabled: true,
        featureCheckerEnabled,
        allowOwnKeyBypassLimits,
      };
      await saveFreeQuotaSettings(nextQuotas, adminUid);
      setFreeVideoLimit(String(nextQuotas.freeMonthlyVideoLimit));
      setFreeMetaLimit(String(nextQuotas.freeDailyMetadataLimit));
      setFreePromptLimit(String(nextQuotas.freeDailyPromptLimit));
      setFreeTrackerLimit(String(nextQuotas.freeDailyTrackerLimit));
      setFreeTrendsLimit(String(nextQuotas.freeDailyTrendsLimit));
      setFreeCheckerLimit(String(nextQuotas.freeDailyCheckerLimit));
      setFeatureMetadataEnabled(nextQuotas.featureMetadataEnabled);
      setFeatureTrackerEnabled(nextQuotas.featureTrackerEnabled);
      setFeatureMotionEnabled(nextQuotas.featureMotionEnabled);
      setFeatureTrendsEnabled(nextQuotas.featureTrendsEnabled);
      setFeatureCheckerEnabled(nextQuotas.featureCheckerEnabled);
      setAllowOwnKeyBypassLimits(nextQuotas.allowOwnKeyBypassLimits);
      onQuotaSettingsUpdated?.(nextQuotas);
      onToast(
        `কন্ট্রোল সেন্টার সেভ হয়েছে! সব ফ্রি ইউজারের স্ক্রিনে সাথে সাথে কার্যকর হয়েছে।`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'কন্ট্রোল সেটিংস সেভ করা যায়নি।', 'error');
    } finally {
      setSavingControl(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const next: PaymentSettings = {
        bkashNumber: bkash.trim(),
        nagadNumber: nagad.trim(),
        rocketNumber: rocket.trim(),
        priceBdt: regularPriceNum,
        durationDays: regularDaysNum,
        twoMonthPriceBdt: twoMonthPriceNum,
        twoMonthDurationDays: twoMonthDaysNum,
        sixMonthPriceBdt: sixMonthPriceNum,
        sixMonthDurationDays: sixMonthDaysNum,
        videoPriceBdt: videoPriceNum,
        videoDurationDays: videoDaysNum,
        videoTwoMonthPriceBdt: videoTwoMonthPriceNum,
        videoTwoMonthDurationDays: videoTwoMonthDaysNum,
        videoSixMonthPriceBdt: videoSixMonthPriceNum,
        videoSixMonthDurationDays: videoSixMonthDaysNum,
        contactNote: contactNote.trim(),
        whatsappNumber: whatsappNumber.trim(),
      };
      await savePaymentSettings(next);
      onPaymentSettingsUpdated(next);
      onToast('১ মাস, ২ মাস ও ৬ মাসের পেমেন্ট রেট লাইভ সেভ হয়েছে!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'সেভ করা যায়নি।', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const todayDhaka = getTodayDhaka();
  const normalizedUserSearch = userSearch.trim().toLowerCase();
  const presenceByUid = buildPresenceMap(presenceEntries);
  const activeOnlineUsers = getActiveOnlineUsers(presenceEntries, nowTick);
  const onlineUidSet = new Set(activeOnlineUsers.map((entry) => entry.uid));
  const joinedTodayCount = users.filter((u) => {
    const ms = toEpochMillisSafe(u.createdAt);
    if (!ms) return false;
    try {
      return (
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Dhaka',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(ms)) === todayDhaka
      );
    } catch {
      return false;
    }
  }).length;
  const matchingUsers = users.filter((u) => {
    const isPro = u.plan === 'pro' && getRemainingProDays(u, nowTick) > 0;
    const isVideoPro = u.videoPlan === 'pro' && getRemainingVideoProDays(u, nowTick) > 0;
    const summary = computeEffectiveUserActivitySummary(u, todayDhaka);
    const createdMs = toEpochMillisSafe(u.createdAt);
    const isOnlineNow =
      onlineUidSet.has(u.uid) || isPresenceOnline(presenceByUid.get(u.uid), nowTick);
    let isJoinedToday = false;
    if (createdMs) {
      try {
        isJoinedToday =
          new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Dhaka',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date(createdMs)) === todayDhaka;
      } catch {
        isJoinedToday = false;
      }
    }
    if (userFilter === 'online' && !isOnlineNow) return false;
    if (userFilter === 'joinedToday' && !isJoinedToday) return false;
    if (userFilter === 'active' && !summary.isActiveToday) return false;
    if (userFilter === 'pro' && !isPro) return false;
    if (userFilter === 'video' && !isVideoPro) return false;
    if (userFilter === 'free' && (isPro || isVideoPro)) return false;
    if (!normalizedUserSearch) return true;
    return (
      (u.displayName || '').toLowerCase().includes(normalizedUserSearch) ||
      (u.email || '').toLowerCase().includes(normalizedUserSearch) ||
      (u.uid || '').toLowerCase().includes(normalizedUserSearch)
    );
  });
  const filteredUsers = sortAdminUsersList(matchingUsers, userSort, todayDhaka);
  const activeTodayUserCount = users.filter(
    (u) => computeEffectiveUserActivitySummary(u, todayDhaka).isActiveToday
  ).length;

  const toggleUserPro = async (u: UserProfile) => {
    const isCurrentlyPro = u.plan === 'pro' && getRemainingProDays(u, Date.now()) > 0;
    const nowMs = Date.now();
    const expiresMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    const previousUsers = users;

    // 0ms Optimistic UI update - flips Green/Red immediately:
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              plan: (isCurrentlyPro ? 'free' : 'pro') as 'free' | 'pro',
              proStartedAt: isCurrentlyPro ? item.proStartedAt : Timestamp.fromMillis(nowMs),
              proExpiresAt: isCurrentlyPro ? null : Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );

    setBusyUid(u.uid);
    try {
      if (isCurrentlyPro) {
        await adminRevokeUserPro(u.uid);
        onToast(`${u.displayName || u.email}-এর মেটাডেটা প্রো বন্ধ করা হয়েছে (লাল কালার)।`, 'info');
      } else {
        await adminGrantUserPro(u.uid, 30, u);
        onToast(`${u.displayName || u.email}-কে ৩০ দিনের প্রো দেওয়া হয়েছে (সবুজ কালার)।`, 'success');
      }
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : 'প্রো স্ট্যাটাস পরিবর্তন করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const toggleUserVideoPro = async (u: UserProfile) => {
    const isCurrentlyVideoPro = u.videoPlan === 'pro' && getRemainingVideoProDays(u, Date.now()) > 0;
    const nowMs = Date.now();
    const expiresMs = nowMs + videoDaysNum * 24 * 60 * 60 * 1000;
    const previousUsers = users;

    // 0ms Optimistic UI update:
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              videoPlan: (isCurrentlyVideoPro ? 'free' : 'pro') as 'free' | 'pro',
              videoStartedAt: isCurrentlyVideoPro ? item.videoStartedAt : Timestamp.fromMillis(nowMs),
              videoExpiresAt: isCurrentlyVideoPro ? null : Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );

    setBusyUid(u.uid);
    try {
      if (isCurrentlyVideoPro) {
        await adminRevokeUserVideoPro(u.uid);
        onToast(`${u.displayName || u.email}-এর ভিডিও প্রো বন্ধ করা হয়েছে (লাল কালার)।`, 'info');
      } else {
        await adminGrantUserVideoPro(u.uid, videoDaysNum, u);
        onToast(`${u.displayName || u.email}-কে ${videoDaysNum} দিনের ভিডিও প্রো দেওয়া হয়েছে (সবুজ কালার)।`, 'success');
      }
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : 'ভিডিও প্রো স্ট্যাটাস পরিবর্তন করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const grantOneMonthPro = async (u: UserProfile) => {
    const nowMs = Date.now();
    const expiresMs = nowMs + regularDaysNum * 24 * 60 * 60 * 1000;
    const previousUsers = users;
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              plan: 'pro' as const,
              proStartedAt: Timestamp.fromMillis(nowMs),
              proExpiresAt: Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );
    setBusyUid(u.uid);
    try {
      await adminGrantUserPro(u.uid, regularDaysNum, u);
      onToast(`${u.displayName || u.email}-কে ১ মাসের (${regularDaysNum} দিন) প্রো দেওয়া হয়েছে।`, 'success');
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : '১ মাসের প্রো চালু করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const grantOneMonthVideoPro = async (u: UserProfile) => {
    const nowMs = Date.now();
    const expiresMs = nowMs + videoDaysNum * 24 * 60 * 60 * 1000;
    const previousUsers = users;
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              videoPlan: 'pro' as const,
              videoStartedAt: Timestamp.fromMillis(nowMs),
              videoExpiresAt: Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );
    setBusyUid(u.uid);
    try {
      await adminGrantUserVideoPro(u.uid, videoDaysNum, u);
      onToast(`${u.displayName || u.email}-কে ১ মাসের (${videoDaysNum} দিন) ভিডিও প্রো দেওয়া হয়েছে।`, 'success');
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : '১ মাসের ভিডিও প্রো চালু করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const grantTwoMonthsPro = async (u: UserProfile) => {
    const nowMs = Date.now();
    const expiresMs = nowMs + PRO_TWO_MONTH_DAYS * 24 * 60 * 60 * 1000;
    const previousUsers = users;
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              plan: 'pro' as const,
              proStartedAt: Timestamp.fromMillis(nowMs),
              proExpiresAt: Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );
    setBusyUid(u.uid);
    try {
      await adminGrantUserPro(u.uid, PRO_TWO_MONTH_DAYS, u);
      onToast(`${u.displayName || u.email}-কে ২ মাসের (${PRO_TWO_MONTH_DAYS} দিন) প্রো দেওয়া হয়েছে (সবুজ কালার)।`, 'success');
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : '২ মাসের প্রো চালু করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const grantSixMonthsPro = async (u: UserProfile) => {
    const grantDays = PRO_SIX_MONTH_DAYS;
    const nowMs = Date.now();
    const expiresMs = nowMs + grantDays * 24 * 60 * 60 * 1000;
    const previousUsers = users;
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              plan: 'pro' as const,
              proStartedAt: Timestamp.fromMillis(nowMs),
              proExpiresAt: Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );
    setBusyUid(u.uid);
    try {
      await adminGrantUserPro(u.uid, grantDays, u);
      onToast(`${u.displayName || u.email}-কে ৬ মাসের (${grantDays} দিন) প্রো দেওয়া হয়েছে (সবুজ কালার)।`, 'success');
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : '৬ মাসের প্রো চালু করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const grantTwoMonthsVideoPro = async (u: UserProfile) => {
    const nowMs = Date.now();
    const expiresMs = nowMs + PRO_TWO_MONTH_DAYS * 24 * 60 * 60 * 1000;
    const previousUsers = users;
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              videoPlan: 'pro' as const,
              videoStartedAt: Timestamp.fromMillis(nowMs),
              videoExpiresAt: Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );
    setBusyUid(u.uid);
    try {
      await adminGrantUserVideoPro(u.uid, PRO_TWO_MONTH_DAYS, u);
      onToast(`${u.displayName || u.email}-কে ২ মাসের (${PRO_TWO_MONTH_DAYS} দিন) ভিডিও প্রো দেওয়া হয়েছে (সবুজ কালার)।`, 'success');
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : '২ মাসের ভিডিও প্রো চালু করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const grantSixMonthsVideoPro = async (u: UserProfile) => {
    const grantDays = PRO_SIX_MONTH_DAYS;
    const nowMs = Date.now();
    const expiresMs = nowMs + grantDays * 24 * 60 * 60 * 1000;
    const previousUsers = users;
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              videoPlan: 'pro' as const,
              videoStartedAt: Timestamp.fromMillis(nowMs),
              videoExpiresAt: Timestamp.fromMillis(expiresMs),
            }
          : item
      )
    );
    setBusyUid(u.uid);
    try {
      await adminGrantUserVideoPro(u.uid, grantDays, u);
      onToast(`${u.displayName || u.email}-কে ৬ মাসের (${grantDays} দিন) ভিডিও প্রো দেওয়া হয়েছে (সবুজ কালার)।`, 'success');
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : '৬ মাসের ভিডিও প্রো চালু করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const resetUserQuotaInstant = async (u: UserProfile) => {
    const previousUsers = users;
    setUsers((prev) =>
      prev.map((item) =>
        item.uid === u.uid
          ? {
              ...item,
              dailyUsageCount: 0,
              dailyMetadataCount: 0,
              dailyPromptCount: 0,
              dailyTrackerCount: 0,
              dailyTrendsCount: 0,
              dailyCheckerCount: 0,
              monthlyVideoCount: 0,
              activityDate: todayDhaka,
            }
          : item
      )
    );
    setBusyUid(u.uid);
    try {
      await adminResetUserDailyQuota(u.uid);
      onToast(`${u.displayName || u.email}-এর দৈনিক ও মাসিক লিমিট রিসেট হয়েছে।`, 'info');
    } catch (err) {
      setUsers(previousUsers);
      onToast(err instanceof Error ? err.message : 'লিমিট রিসেট করা যায়নি।', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction || actionBusy) return;
    setActionBusy(true);
    try {
      if (confirmAction.type === 'clear-history') {
        const target = confirmAction.user;
        const { deletedTrackerCount } = await adminClearUserHistory(target.uid);
        setUsers((prev) =>
          prev.map((u) =>
            u.uid === target.uid
              ? {
                  ...u,
                  dailyUsageCount: 0,
                  dailyMetadataCount: 0,
                  dailyPromptCount: 0,
                  dailyTrackerCount: 0,
                  dailyTrendsCount: 0,
                  dailyCheckerCount: 0,
                  monthlyVideoCount: 0,
                  totalJobsCompleted: 0,
                  lastPassKeyCode: null,
                  lastVideoPassKeyCode: null,
                  activityDate: todayDhaka,
                  lastToolUsed: undefined,
                  lastToolUsedAt: null,
                  activityMetadataToday: 0,
                  activityPromptToday: 0,
                  activitySeoToday: 0,
                  activityTrackerToday: 0,
                  activityMotionToday: 0,
                  activityUpscaleToday: 0,
                  activityTrendsToday: 0,
                  activityCalendarToday: 0,
                  activityCheckerToday: 0,
                }
              : u
          )
        );
        onToast(
          `${target.email}-এর সব কাজের হিস্টরি মুছে ফেলা হয়েছে${deletedTrackerCount > 0 ? ` (${deletedTrackerCount}টি ট্র্যাকার এন্ট্রি সহ)` : ''}।`,
          'success'
        );
      } else if (confirmAction.type === 'delete-user') {
        const target = confirmAction.user;
        const { deletedTrackerCount } = await adminDeleteUserAccount(target.uid, adminUid);
        recentlyDeletedUidsRef.current.set(target.uid, Date.now());
        autoEnrolledUidsRef.current.delete(target.uid);
        setUsers((prev) => prev.filter((u) => u.uid !== target.uid));
        setPresenceEntries((prev) => prev.filter((p) => p.uid !== target.uid));
        onToast(
          `${target.email}-এর অ্যাকাউন্ট ডিলিট হয়েছে${deletedTrackerCount > 0 ? ` (${deletedTrackerCount}টি ট্র্যাকার এন্ট্রি সহ)` : ''}। চাইলে এই Gmail দিয়ে আবার নতুন করে লগইন করা যাবে।`,
          'info'
        );
      }
      setConfirmAction(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'কাজটি সম্পন্ন করা যায়নি।', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 dark:bg-black/75 backdrop-blur-sm p-2 sm:p-3.5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-admin-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[1440px] h-[94vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#090D14] text-slate-900 dark:text-slate-100 shadow-[0_24px_80px_-16px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_80px_-16px_rgba(0,0,0,0.8)] overflow-hidden animate-scale-in transition-colors">
        {/* Top Pro-Console Header */}
        <header className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131F] flex flex-wrap xl:flex-nowrap items-center justify-between gap-3 shrink-0 transition-colors">
          {/* Left: MetaLOOM Logo + Owner Hub + Live Sync Badge */}
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/brand-icon.png"
              alt="MetaLOOM"
              className="w-9 h-9 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700/80 shadow-xs"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-black tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  MetaLOOM
                </span>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                  |
                </span>
                <h2
                  id="owner-admin-title"
                  className="text-xs sm:text-[13px] font-semibold text-slate-600 dark:text-slate-300 truncate"
                >
                  ওনার ড্যাশবোর্ড • অ্যাডমিন হাব
                </h2>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                {liveSynced ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.75)]"
                      aria-hidden="true"
                    />
                    লাইভ সিঙ্ক সক্রিয় (১ সে.)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse"
                      aria-hidden="true"
                    />
                    লাইভ সিঙ্ক সংযুক্ত হচ্ছে...
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Center: 01 / 02 / 03 Tab Bar */}
          <nav
            aria-label="অ্যাডমিন ট্যাবসমূহ"
            className="order-3 xl:order-2 w-full xl:w-auto flex items-center gap-1.5 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#090D14] overflow-x-auto shrink-0 transition-colors"
          >
            {[
              { id: 'control' as const, num: '01', label: 'কন্ট্রোল সেন্টার', count: null },
              { id: 'users' as const, num: '02', label: 'ইউজার তালিকা', count: users.length },
              { id: 'payment' as const, num: '03', label: 'পেমেন্ট ও রেট সেটিংস', count: null },
            ].map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                    active
                      ? 'bg-cyan-50 text-cyan-900 border-cyan-300 shadow-xs dark:bg-cyan-500/15 dark:text-cyan-200 dark:border-cyan-400/45 font-bold dark:shadow-[0_0_12px_-4px_rgba(6,182,212,0.55)]'
                      : 'bg-transparent text-slate-600 dark:text-slate-400 border-transparent hover:bg-white/80 hover:text-slate-900 dark:hover:bg-slate-800/80 dark:hover:text-slate-100 font-medium'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      active
                        ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {item.num}
                  </span>
                  <span>
                    {item.label}
                    {item.count !== null ? ` (${item.count})` : ''}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right: Search, Filter, Live Refresh, Theme Toggle, Notifications, Profile, Close */}
          <div className="order-2 xl:order-3 flex items-center gap-2 shrink-0">
            <div className="relative w-32 sm:w-44">
              <Search
                className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="ইউজার খুঁজুন"
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  if (tab !== 'users') setTab('users');
                }}
                placeholder="ইউজার খুঁজুন..."
                className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D14] pl-8 pr-7 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500 dark:focus:border-cyan-400/70 focus:outline-none transition-colors"
              />
              {userSearch && (
                <button
                  type="button"
                  onClick={() => setUserSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Filter Popover */}
            <div className="relative" ref={filterMenuRef}>
              <button
                type="button"
                aria-expanded={filterMenuOpen}
                aria-label="ফিল্টার"
                onClick={() => {
                  setFilterMenuOpen((prev) => !prev);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  userFilter !== 'all' || userSort !== 'recent'
                    ? 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-400/50 dark:bg-cyan-500/15 dark:text-cyan-200'
                    : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Filter className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">ফিল্টার</span>
              </button>

              {filterMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1622] shadow-xl dark:shadow-2xl z-40 p-2 space-y-2">
                  <div>
                    <p className="px-2 py-1 text-[10.5px] font-bold text-slate-400 dark:text-slate-500">ফিল্টার</p>
                    {(
                      [
                        { id: 'all', label: 'সব ইউজার' },
                        { id: 'online', label: `অনলাইনে এখন (${activeOnlineUsers.length})` },
                        { id: 'joinedToday', label: `আজ নতুন (${joinedTodayCount})` },
                        { id: 'active', label: `আজ সক্রিয় (${activeTodayUserCount})` },
                        { id: 'pro', label: 'PRO মেম্বার' },
                        { id: 'video', label: 'ভিডিও PRO' },
                        { id: 'free', label: 'ফ্রি ইউজার' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setUserFilter(item.id);
                          setTab('users');
                          setFilterMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                          userFilter === item.id
                            ? 'bg-cyan-50 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-200 font-bold'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{item.label}</span>
                        {userFilter === item.id && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-1.5">
                    <p className="px-2 py-1 text-[10.5px] font-bold text-slate-400 dark:text-slate-500">ক্রম (Sort)</p>
                    {(
                      [
                        { id: 'recent', label: 'সর্বশেষ সক্রিয় (লাইভ)' },
                        { id: 'newest', label: 'নতুন জয়েন আগে' },
                        { id: 'name', label: 'নাম (A–Z)' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setUserSort(item.id);
                          setTab('users');
                          setFilterMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                          userSort === item.id
                            ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white font-bold'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{item.label}</span>
                        {userSort === item.id && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-xs font-bold dark:text-emerald-300 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">লাইভ রিফ্রেশ</span>
            </button>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDarkActive ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}
              title={isDarkActive ? 'লাইট মোড' : 'ডার্ক মোড'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-amber-300 transition-colors cursor-pointer shrink-0"
            >
              {isDarkActive ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {/* Notifications Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                aria-label="লাইভ অ্যাক্টিভিটি নোটিফিকেশন"
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setFilterMenuOpen(false);
                  setProfileOpen(false);
                }}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {activeTodayUserCount > 0 && (
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 absolute top-1.5 right-1.5"
                    aria-hidden="true"
                  />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1622] shadow-xl dark:shadow-2xl z-40 p-3 space-y-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">লাইভ সিস্টেম স্ট্যাটাস</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    আজ সক্রিয় ইউজার: <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{activeTodayUserCount} জন</span>
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    মোট নিবন্ধিত: <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{users.length} জন</span>
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {liveSynced ? 'Firestore রিয়েল-টাইম সিঙ্ক সচল আছে।' : 'সংযোগ পুনঃস্থাপন করা হচ্ছে...'}
                  </p>
                </div>
              )}
            </div>

            {/* Admin Profile Popover */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                aria-label="অ্যাডমিন প্রোফাইল"
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setFilterMenuOpen(false);
                  setNotifOpen(false);
                }}
                className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 font-black text-xs flex items-center justify-center cursor-pointer shrink-0 hover:brightness-110 transition-all"
              >
                M
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1622] shadow-xl dark:shadow-2xl z-40 p-3 space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">MetaLOOM Admin</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">{ADMIN_EMAIL}</p>
                  <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 pt-1">
                    ওনার অ্যাক্সেস সক্রিয়
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-4">
          {/* Inline Confirmation Banner */}
          {confirmAction && (
            <div
              role="alertdialog"
              aria-live="assertive"
              className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs sm:text-[13px] font-bold text-rose-700 dark:text-rose-300">
                  {confirmAction.type === 'delete-user'
                    ? `অ্যাকাউন্ট ডিলিট করবেন? (${confirmAction.user.email})`
                    : `ইউজার হিস্টরি মুছবেন? (${confirmAction.user.email})`}
                </p>
                <p className="text-[11.5px] text-ink-secondary leading-relaxed">
                  {confirmAction.type === 'delete-user'
                    ? 'ইউজারের ডাটাবেজ প্রোফাইল, সক্রিয় সাবস্ক্রিপশন ও সব Stock Tracker হিস্টরি মুছে যাবে। পরে আবার লগইন করলে নতুন Free অ্যাকাউন্ট হিসেবে শুরু হবে।'
                    : 'মোট কাজ, আজকের/মাসিক কাউন্টার, পাস-কি রেফারেন্স ও সব Stock Tracker হিস্টরি শূন্য করা হবে (অ্যাকাউন্ট ও প্রো মেয়াদ অক্ষত থাকবে)।'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setConfirmAction(null)}
                  className="px-3.5 py-2 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-surface-hover cursor-pointer disabled:opacity-50"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void executeConfirmedAction()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {actionBusy ? 'মুছছে...' : 'নিশ্চিত মুছুন'}
                </button>
              </div>
            </div>
          )}

          {/* ================= TAB 01: UNIFIED CONTROL CENTER ================= */}
          {tab === 'control' && (() => {
            const moduleFlags = [
              { id: 'cc-toggle-metadata', code: '01', label: 'মেটাডেটা ও প্রম্পট', desc: 'AI Title, Keywords & Prompt', enabled: featureMetadataEnabled, onToggle: () => setFeatureMetadataEnabled((v) => !v) },
              { id: 'cc-toggle-tracker', code: '03', label: 'Stock Tracker', desc: 'Contributor Analytics', enabled: featureTrackerEnabled, onToggle: () => setFeatureTrackerEnabled((v) => !v) },
              { id: 'cc-toggle-motion', code: '04', label: 'মোশন ভিডিও', desc: '4K Motion Studio', enabled: featureMotionEnabled, onToggle: () => setFeatureMotionEnabled((v) => !v) },
              { id: 'cc-toggle-trends', code: '06', label: 'ট্রেন্ডিং নিস', desc: '৩০–৬০ দিনের ট্রেন্ড', enabled: featureTrendsEnabled, onToggle: () => setFeatureTrendsEnabled((v) => !v) },
              { id: 'cc-toggle-checker', code: '08', label: 'রিজেকশন চেকার', desc: 'EPS / Image Risk Scan', enabled: featureCheckerEnabled, onToggle: () => setFeatureCheckerEnabled((v) => !v) },
            ];
            const activeToolsCount = moduleFlags.filter((m) => m.enabled).length;
            const liveVideoNum = clampQuotaLimit(freeVideoLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit);
            const liveMetaNum = clampQuotaLimit(freeMetaLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit);

            const livePromptNum = clampQuotaLimit(freePromptLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit);
            const liveTrackerNum = clampQuotaLimit(freeTrackerLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit);
            const liveTrendsNum = clampQuotaLimit(freeTrendsLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit);
            const liveCheckerNum = clampQuotaLimit(freeCheckerLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit);
            const blockedReasons: string[] = [];
            if (!featureMetadataEnabled) blockedReasons.push('মেটাডেটা ও প্রম্পট বন্ধ');
            if (!featureTrackerEnabled) blockedReasons.push('Stock Tracker বন্ধ');
            if (!featureMotionEnabled) blockedReasons.push('মোশন ভিডিও বন্ধ');
            if (!featureTrendsEnabled) blockedReasons.push('ট্রেন্ডিং নিস বন্ধ');
            if (!featureCheckerEnabled) blockedReasons.push('রিজেকশন চেকার বন্ধ');
            if (liveMetaNum === 0) blockedReasons.push('ফ্রি মেটাডেটা লিমিট ০');
            if (livePromptNum === 0) blockedReasons.push('ফ্রি প্রম্পট লিমিট ০');
            if (liveTrackerNum === 0) blockedReasons.push('ফ্রি ট্র্যাকার লিমিট ০');
            if (liveTrendsNum === 0) blockedReasons.push('ফ্রি ট্রেন্ডিং লিমিট ০');
            if (liveCheckerNum === 0) blockedReasons.push('ফ্রি চেকার লিমিট ০');
            if (liveVideoNum === 0) blockedReasons.push('ফ্রি ভিডিও লিমিট ০');
            const freeAccessHealthy = blockedReasons.length === 0;

            return (
              <form onSubmit={handleSaveControlCenter} className="space-y-4">
                {/* 1-Glance Free Access Health Banner */}
                <section
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    freeAccessHealthy
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-amber-500/50 bg-amber-500/10'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <p
                      className={`text-xs sm:text-sm font-extrabold ${
                        freeAccessHealthy
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {freeAccessHealthy
                        ? 'সব ফ্রি ইউজার নির্ধারিত লিমিট অনুযায়ী স্বাভাবিকভাবে কাজ করতে পারবে'
                        : 'সতর্কতা: কিছু ফ্রি টুল বা লিমিট এখন বন্ধ/০ করা আছে'}
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      {freeAccessHealthy
                        ? `ভিডিও: মাসে ${liveVideoNum}টি • মেটাডেটা: দিনে ${liveMetaNum}টি • প্রম্পট: দিনে ${livePromptNum}টি`
                        : blockedReasons.join(' • ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingControl}
                    onClick={() => {
                      const easySettings: FreeQuotaSettingsShape = {
                        freeMonthlyVideoLimit:
                          liveVideoNum > 0
                            ? liveVideoNum
                            : DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit,
                        freeDailyMetadataLimit:
                          liveMetaNum > 0
                            ? liveMetaNum
                            : DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit,
                        freeDailyPromptLimit:
                          livePromptNum > 0
                            ? livePromptNum
                            : DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit,
                        freeDailyTrackerLimit:
                          liveTrackerNum > 0
                            ? liveTrackerNum
                            : DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit,
                        freeDailyTrendsLimit:
                          liveTrendsNum > 0
                            ? liveTrendsNum
                            : DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit,
                        freeDailyCheckerLimit:
                          liveCheckerNum > 0
                            ? liveCheckerNum
                            : DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit,
                        featureMetadataEnabled: true,
                        featureSeoEnabled: true,
                        featureTrackerEnabled: true,
                        featureMotionEnabled: true,
                        featureUpscaleEnabled: true,
                        featureTrendsEnabled: true,
                        featureCalendarEnabled: true,
                        featureCheckerEnabled: true,
                        allowOwnKeyBypassLimits: false,
                      };
                      void handleSaveControlCenter(undefined, easySettings);
                    }}
                    className="shrink-0 h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {savingControl ? 'সেভ হচ্ছে...' : 'ফ্রি সবার জন্য চালু ও সেভ করুন'}
                  </button>
                </section>

                {/* Live Control Status Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-line bg-surface px-4 py-3 space-y-1">
                    <p className="text-[11px] font-medium text-ink-muted">নিয়ন্ত্রণ মোড</p>
                    <p className={`text-sm sm:text-base font-extrabold ${allowOwnKeyBypassLimits ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
                      {allowOwnKeyBypassLimits ? 'ঢিলেঢালা (Key ছাড়)' : 'কঠোর লক (Strict)'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface px-4 py-3 space-y-1">
                    <p className="text-[11px] font-medium text-ink-muted">চালু নিয়ন্ত্রিত টুলস</p>
                    <p className="text-xl font-extrabold font-mono tabular-nums text-ink">
                      {activeToolsCount} / 5
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface px-4 py-3 space-y-1">
                    <p className="text-[11px] font-medium text-ink-muted">ফ্রি ভিডিও (মাসিক)</p>
                    <p className="text-xl font-extrabold font-mono tabular-nums text-ink">
                      {liveVideoNum} টি
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface px-4 py-3 space-y-1">
                    <p className="text-[11px] font-medium text-ink-muted">ফ্রি মেটাডেটা (দৈনিক)</p>
                    <p className="text-xl font-extrabold font-mono tabular-nums text-ink">
                      {liveMetaNum} টি
                    </p>
                  </div>
                </div>

                {/* Master Strict Anti-Bypass Switch */}
                <section
                  className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    allowOwnKeyBypassLimits
                      ? 'border-amber-500/35 bg-amber-500/8'
                      : 'border-emerald-500/35 bg-emerald-500/8'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        allowOwnKeyBypassLimits
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {allowOwnKeyBypassLimits ? (
                        <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <Lock className="w-5 h-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-bold text-ink">
                        নিজের Gemini API Key দিলেও লিমিট কঠোরভাবে মানতে হবে
                      </h3>
                      <p className="text-[11.5px] text-ink-secondary leading-relaxed">
                        {allowOwnKeyBypassLimits
                          ? 'সতর্কতা: এখন অন্য টুলে "ছাড়" চালু আছে — তবে ভিডিও লিমিট সবসময় কঠোর থাকবে (প্রো ছাড়া কেউ ফ্রি কোটার বেশি ভিডিও বানাতে পারবে না)।'
                          : 'সুরক্ষিত: ফ্রি ইউজার নিজের API Key বসালেও আপনার নির্ধারিত ভিডিও ও দৈনিক লিমিটের বেশি একটি কাজও করতে পারবে না।'}
                      </p>
                    </div>
                  </div>
                  <button
                    id="cc-toggle-byok-bypass"
                    type="button"
                    role="switch"
                    aria-checked={!allowOwnKeyBypassLimits}
                    onClick={() => setAllowOwnKeyBypassLimits((v) => !v)}
                    className={`shrink-0 h-9 px-4 rounded-xl text-xs font-bold cursor-pointer transition-colors border ${
                      allowOwnKeyBypassLimits
                        ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600/40'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700/40'
                    }`}
                  >
                    {allowOwnKeyBypassLimits ? 'কঠোর লক চালু করুন' : 'কঠোর লক চালু আছে'}
                  </button>
                </section>

                {/* Quick Presets */}
                <section className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                    <h3 className="text-xs font-bold text-ink">এক-ক্লিকে কুইক প্রিসেট</h3>
                    <span className="text-[11px] text-ink-muted">(সেট করে নিচে সেভ বাটন চাপুন)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAllowOwnKeyBypassLimits(false);
                        setFreeVideoLimit('0');
                        setFreeMetaLimit('3');
                        setFreePromptLimit('3');
                        setFreeTrackerLimit('3');
                        setFreeTrendsLimit('3');
                        setFreeCheckerLimit('3');
                        onToast('কঠোর প্রিসেট বসানো হয়েছে — কার্যকর করতে "কন্ট্রোল সেটিংস সেভ করুন" চাপুন।', 'info');
                      }}
                      className="h-8 px-3 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-[11.5px] font-semibold text-ink cursor-pointer transition-colors"
                    >
                      কঠোর (ভিডিও ০ / অন্য ৩)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAllowOwnKeyBypassLimits(false);
                        setFreeVideoLimit(String(DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit));
                        setFreeMetaLimit(String(DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit));
                        setFreePromptLimit(String(DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit));
                        setFreeTrackerLimit(String(DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit));
                        setFreeTrendsLimit(String(DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit));
                        setFreeCheckerLimit(String(DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit));
                        setFeatureMetadataEnabled(true);
                        setFeatureTrackerEnabled(true);
                        setFeatureMotionEnabled(true);
                        setFeatureTrendsEnabled(true);
                        setFeatureCheckerEnabled(true);
                        onToast('স্ট্যান্ডার্ড প্রিসেট বসানো হয়েছে — কার্যকর করতে সেভ চাপুন।', 'info');
                      }}
                      className="h-8 px-3 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-[11.5px] font-semibold text-ink cursor-pointer transition-colors"
                    >
                      স্ট্যান্ডার্ড (ভিডিও ৩ / অন্য ৫)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAllowOwnKeyBypassLimits(false);
                        setFreeVideoLimit('0');
                        setFreeMetaLimit('0');
                        setFreePromptLimit('0');
                        setFreeTrackerLimit('0');
                        setFreeTrendsLimit('0');
                        setFreeCheckerLimit('0');
                        onToast('সব ফ্রি লিমিট ০ বসানো হয়েছে — কার্যকর করতে সেভ চাপুন।', 'info');
                      }}
                      className="h-8 px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-[11.5px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer transition-colors"
                    >
                      ফ্রি বন্ধ (সব ০)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeatureMetadataEnabled(true);
                        setFeatureTrackerEnabled(true);
                        setFeatureMotionEnabled(true);
                        setFeatureTrendsEnabled(true);
                        setFeatureCheckerEnabled(true);
                      }}
                      className="h-8 px-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors"
                    >
                      সব টুল চালু
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeatureMetadataEnabled(false);
                        setFeatureTrackerEnabled(false);
                        setFeatureMotionEnabled(false);
                        setFeatureTrendsEnabled(false);
                        setFeatureCheckerEnabled(false);
                      }}
                      className="h-8 px-3 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-[11.5px] font-semibold text-ink-muted cursor-pointer transition-colors"
                    >
                      সব টুল বন্ধ (মেইনটেন্যান্স)
                    </button>
                  </div>
                </section>

                {/* Controlled Tools ON/OFF Grid */}
                <section className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-ink">টুল চালু / বন্ধ কন্ট্রোল (৫টি নিয়ন্ত্রিত)</h3>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Offline SEO, AI Upscale ও OccasionHub সবার জন্য আনলিমিটেড ফ্রি চালু থাকবে।
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-ink-muted">অ্যাডমিন ছাড়া সবাই ব্লক হবে</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {moduleFlags.map((mod) => (
                      <button
                        key={mod.id}
                        id={mod.id}
                        type="button"
                        role="switch"
                        aria-checked={mod.enabled}
                        onClick={mod.onToggle}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                          mod.enabled
                            ? 'border-emerald-500/40 bg-emerald-500/8 hover:bg-emerald-500/12'
                            : 'border-line bg-surface-subtle hover:bg-surface-hover/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-[10px] font-mono text-ink-muted leading-none mb-1">
                            {mod.code} • {mod.desc}
                          </p>
                          <p className="text-xs font-bold text-ink truncate">
                            {mod.label}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-md text-[10.5px] font-extrabold ${
                            mod.enabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-surface border border-line text-ink-muted'
                          }`}
                        >
                          {mod.enabled ? 'চালু' : 'বন্ধ'}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Video Monthly + All 5 Daily Free Limits */}
                <section id="admin-resource-limits" className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">ফ্রি ইউজার লিমিট (ভিডিও মাসিক ও অন্যান্য দৈনিক)</h3>
                    <span className="text-[11px] font-mono text-ink-muted">সীমা: {FREE_QUOTA_MIN}–{FREE_QUOTA_MAX}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[
                      {
                        id: 'cc-free-video-limit',
                        label: 'ভিডিও (মাসিক ফ্রি)',
                        hint: '০ দিলে ফ্রি ইউজার ১টিও ভিডিও বানাতে পারবে না',
                        value: freeVideoLimit,
                        setValue: setFreeVideoLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit,
                        accent: 'text-ink font-bold',
                        cardCls: 'border-line bg-surface-subtle',
                      },
                      {
                        id: 'cc-free-meta-limit',
                        label: 'মেটাডেটা ও CSV (দৈনিক)',
                        hint: '০১ নং টুলে প্রতিদিন সর্বোচ্চ ফাইল সংখ্যা',
                        value: freeMetaLimit,
                        setValue: setFreeMetaLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-surface-subtle',
                      },
                      {
                        id: 'cc-free-prompt-limit',
                        label: 'ইমেজ টু প্রম্পট (দৈনিক)',
                        hint: 'প্রতিদিন সর্বোচ্চ AI প্রম্পট জেনারেশন',
                        value: freePromptLimit,
                        setValue: setFreePromptLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-surface-subtle',
                      },
                      {
                        id: 'cc-free-tracker-limit',
                        label: 'Stock Tracker (দৈনিক)',
                        hint: '০৩ নং টুলে প্রতিদিন সর্বোচ্চ ট্র্যাক',
                        value: freeTrackerLimit,
                        setValue: setFreeTrackerLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-surface-subtle',
                      },
                      {
                        id: 'cc-free-trends-limit',
                        label: 'ট্রেন্ডিং নিস (দৈনিক)',
                        hint: '০৬ নং টুলে প্রতিদিন AI প্রম্পট আইডিয়া',
                        value: freeTrendsLimit,
                        setValue: setFreeTrendsLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-surface-subtle',
                      },
                      {
                        id: 'cc-free-checker-limit',
                        label: 'রিজেকশন চেকার (দৈনিক)',
                        hint: '০৮ নং টুলে প্রতিদিন সর্বোচ্চ চেক',
                        value: freeCheckerLimit,
                        setValue: setFreeCheckerLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-surface-subtle',
                      },
                    ].map((item) => {
                      const currentNum = clampQuotaLimit(item.value, item.fallback);
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-3.5 space-y-2 ${item.cardCls}`}
                        >
                          <div>
                            <label
                              htmlFor={item.id}
                              className={`block text-xs font-bold leading-tight ${item.accent}`}
                            >
                              {item.label}
                            </label>
                            <p className="text-[10.5px] text-ink-muted mt-0.5">{item.hint}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label={`${item.label} কমান`}
                              onClick={() =>
                                item.setValue(String(Math.max(FREE_QUOTA_MIN, currentNum - 1)))
                              }
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-hover cursor-pointer shrink-0 transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <input
                              id={item.id}
                              type="number"
                              min={FREE_QUOTA_MIN}
                              max={FREE_QUOTA_MAX}
                              value={item.value}
                              onChange={(e) => item.setValue(e.target.value)}
                              className="w-full min-w-0 h-9 rounded-lg border border-line bg-surface px-2 text-center text-sm font-mono font-extrabold text-ink tabular-nums focus:border-accent focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label={`${item.label} বাড়ান`}
                              onClick={() =>
                                item.setValue(String(Math.min(FREE_QUOTA_MAX, currentNum + 1)))
                              }
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-hover cursor-pointer shrink-0 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Save Footer Bar */}
                <div className="sticky bottom-0 z-10 rounded-xl border border-line bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
                  <p className="text-[11.5px] text-ink-secondary font-medium">
                    সেভ করলে সাথে সাথেই সার্ভার ও সকল ইউজারের ব্রাউজারে রিয়েল-টাইমে নিয়ন্ত্রণ কার্যকর হবে।
                  </p>
                  <button
                    type="submit"
                    disabled={savingControl}
                    className="cosmic-cta inline-flex items-center gap-2 px-6 py-2.5 rounded-xl disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Save className="w-4 h-4" aria-hidden="true" />
                    {savingControl ? 'সেভ হচ্ছে...' : 'কন্ট্রোল সেটিংস সেভ করুন'}
                  </button>
                </div>
              </form>
            );
          })()}

          {/* ================= TAB 02: USERS ================= */}
          {tab === 'users' && (
            <AdminUsersWorkspace
              users={users}
              filteredUsers={filteredUsers}
              presenceEntries={presenceEntries}
              userSearch={userSearch}
              onUserSearchChange={setUserSearch}
              userFilter={userFilter}
              onUserFilterChange={setUserFilter}
              userSort={userSort}
              onUserSortChange={setUserSort}
              todayDhaka={todayDhaka}
              nowTick={nowTick}
              liveSynced={liveSynced}
              syncLatencySec={syncLatencySec}
              syncError={syncError}
              loading={loading}
              adminUid={adminUid}
              quotaSettings={quotaSettings}
              busyUid={busyUid}
              actionBusy={actionBusy}
              onRetrySync={() => void loadData()}
              onTogglePro={(u) => void toggleUserPro(u)}
              onToggleVideoPro={(u) => void toggleUserVideoPro(u)}
              onGrantOneMonthPro={(u) => void grantOneMonthPro(u)}
              onGrantOneMonthVideoPro={(u) => void grantOneMonthVideoPro(u)}
              onGrantTwoMonthsPro={(u) => void grantTwoMonthsPro(u)}
              onGrantSixMonthsPro={(u) => void grantSixMonthsPro(u)}
              onGrantTwoMonthsVideoPro={(u) => void grantTwoMonthsVideoPro(u)}
              onGrantSixMonthsVideoPro={(u) => void grantSixMonthsVideoPro(u)}
              onResetQuota={(u) => void resetUserQuotaInstant(u)}
              onRequestClearHistory={(u) => setConfirmAction({ type: 'clear-history', user: u })}
              onRequestDeleteUser={(u) => setConfirmAction({ type: 'delete-user', user: u })}
            />
          )}

          {/* ================= TAB 03: PAYMENT SETTINGS ================= */}
          {tab === 'payment' && (
            <form onSubmit={handleSavePayment} className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Step 01: Mobile Banking Numbers */}
                <section className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted border border-line">
                      01
                    </span>
                    <Wallet className="w-4 h-4 text-ink" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-ink">পেমেন্ট নম্বরসমূহ</h3>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1">
                        বিকাশ নম্বর (bKash)
                      </label>
                      <input
                        type="text"
                        value={bkash}
                        onChange={(e) => setBkash(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-mono text-ink placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1">
                        নগদ নম্বর (Nagad)
                      </label>
                      <input
                        type="text"
                        value={nagad}
                        onChange={(e) => setNagad(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-mono text-ink placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1">
                        রকেট নম্বর (Rocket)
                      </label>
                      <input
                        type="text"
                        value={rocket}
                        onChange={(e) => setRocket(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-mono text-ink placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                {/* Step 02 & 03: Pricing Cards Stacked Cleanly */}
                <div className="space-y-4">
                  <section className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted border border-line">
                          02
                        </span>
                        <Crown className="w-4 h-4 text-ink" aria-hidden="true" />
                        <h3 className="text-sm font-bold text-ink">মেটাডেটা প্রো রেট</h3>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-ink-secondary">
                        {regularPriceNum}৳ ({regularDaysNum} দিন) • {twoMonthPriceNum}৳ ({twoMonthDaysNum} দিন) • {sixMonthPriceNum}৳ ({sixMonthDaysNum} দিন)
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      ১ মাস, ২ মাস ও ৬ মাসের রেট আলাদাভাবে বসান — এখানে সেভ করা মাত্র ইউজারদের প্রো অপশনে আপডেট হয়ে যাবে।
                    </p>

                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-surface-subtle border border-line p-3 space-y-2">
                        <p className="text-[11px] font-bold text-ink">১ মাস প্যাকেজ</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              ১ মাস মূল্য (৳)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100000"
                              value={priceBdt}
                              onChange={(e) => setPriceBdt(e.target.value)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              মেয়াদ (দিন)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={durationDays}
                              onChange={(e) => setDurationDays(e.target.value)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-surface-subtle border border-line p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-bold text-ink">২ মাস প্যাকেজ</p>
                          {proTwoMonthSavings.isCheaper ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              সাশ্রয়ী: {proTwoMonthSavings.amount}৳ সাশ্রয় ({proTwoMonthSavings.percent}%)
                            </span>
                          ) : proTwoMonthSavings.isMoreExpensive ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                              ১ মাসের তুলনায় {proTwoMonthSavings.extra}৳ বেশি
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-ink-muted">
                              সাধারণ রেট (২×১ মাস)
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              ২ মাস মূল্য (৳)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100000"
                              value={twoMonthPriceBdt}
                              onChange={(e) => setTwoMonthPriceBdt(e.target.value)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              মেয়াদ (দিন)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={twoMonthDurationDays}
                              onChange={(e) => setTwoMonthDurationDays(e.target.value)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-surface-subtle border border-line p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-bold text-ink">৬ মাস প্যাকেজ</p>
                          {proSixMonthSavings.isCheaper ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              সাশ্রয়ী: {proSixMonthSavings.amount}৳ সাশ্রয় ({proSixMonthSavings.percent}%)
                            </span>
                          ) : proSixMonthSavings.isMoreExpensive ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                              ১ মাসের তুলনায় {proSixMonthSavings.extra}৳ বেশি
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-ink-muted">
                              সাধারণ রেট (৬×১ মাস)
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              ৬ মাস মূল্য (৳)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100000"
                              value={sixMonthPriceBdt}
                              onChange={(e) => setSixMonthPriceBdt(e.target.value)}
                              placeholder={String(regularPriceNum * 6)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              মেয়াদ (দিন)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={sixMonthDurationDays}
                              onChange={(e) => setSixMonthDurationDays(e.target.value)}
                              placeholder={String(PRO_SIX_MONTH_DAYS)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted border border-line">
                          03
                        </span>
                        <Film className="w-4 h-4 text-ink" aria-hidden="true" />
                        <h3 className="text-sm font-bold text-ink">ভিডিও প্রো রেট (Super Pro)</h3>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-ink-secondary">
                        {videoPriceNum}৳ ({videoDaysNum} দিন) • {videoTwoMonthPriceNum}৳ ({videoTwoMonthDaysNum} দিন) • {videoSixMonthPriceNum}৳ ({videoSixMonthDaysNum} দিন)
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      সব ফিচার + আনলিমিটেড 4K ভিডিও বানানোর Video Pro-এর ১ মাস, ২ মাস ও ৬ মাসের রেট নির্ধারণ করুন।
                    </p>

                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-surface-subtle border border-line p-3 space-y-2">
                        <p className="text-[11px] font-bold text-ink">১ মাস প্যাকেজ</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              ১ মাস মূল্য (৳)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100000"
                              value={videoPriceBdt}
                              onChange={(e) => setVideoPriceBdt(e.target.value)}
                              placeholder={String(PRO_VIDEO_DEFAULT_PRICE_BDT)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              মেয়াদ (দিন)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={videoDurationDays}
                              onChange={(e) => setVideoDurationDays(e.target.value)}
                              placeholder={String(PRO_VIDEO_DEFAULT_DAYS)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-surface-subtle border border-line p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-bold text-ink">২ মাস প্যাকেজ</p>
                          {videoTwoMonthSavings.isCheaper ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              সাশ্রয়ী: {videoTwoMonthSavings.amount}৳ সাশ্রয় ({videoTwoMonthSavings.percent}%)
                            </span>
                          ) : videoTwoMonthSavings.isMoreExpensive ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                              ১ মাসের তুলনায় {videoTwoMonthSavings.extra}৳ বেশি
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-ink-muted">
                              সাধারণ রেট (২×১ মাস)
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              ২ মাস মূল্য (৳)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100000"
                              value={videoTwoMonthPriceBdt}
                              onChange={(e) => setVideoTwoMonthPriceBdt(e.target.value)}
                              placeholder={String(PRO_VIDEO_DEFAULT_PRICE_BDT * 2)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              মেয়াদ (দিন)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={videoTwoMonthDurationDays}
                              onChange={(e) => setVideoTwoMonthDurationDays(e.target.value)}
                              placeholder={String(PRO_TWO_MONTH_DAYS)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-surface-subtle border border-line p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-bold text-ink">৬ মাস প্যাকেজ</p>
                          {videoSixMonthSavings.isCheaper ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              সাশ্রয়ী: {videoSixMonthSavings.amount}৳ সাশ্রয় ({videoSixMonthSavings.percent}%)
                            </span>
                          ) : videoSixMonthSavings.isMoreExpensive ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                              ১ মাসের তুলনায় {videoSixMonthSavings.extra}৳ বেশি
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-ink-muted">
                              সাধারণ রেট (৬×১ মাস)
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              ৬ মাস মূল্য (৳)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100000"
                              value={videoSixMonthPriceBdt}
                              onChange={(e) => setVideoSixMonthPriceBdt(e.target.value)}
                              placeholder={String(PRO_VIDEO_DEFAULT_PRICE_BDT * 6)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-ink-muted mb-1">
                              মেয়াদ (দিন)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={videoSixMonthDurationDays}
                              onChange={(e) => setVideoSixMonthDurationDays(e.target.value)}
                              placeholder={String(PRO_SIX_MONTH_DAYS)}
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              </div>

              {/* Step 04: WhatsApp Help & Instructions */}
              <section className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted border border-line">
                    04
                  </span>
                  <MessageCircle className="w-4 h-4 text-ink" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-ink">হোয়াটসঅ্যাপ সাপোর্ট ও নির্দেশনা</h3>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      হোয়াটসঅ্যাপ হেল্প নম্বর (WhatsApp Help)
                    </label>
                    <input
                      type="text"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="যেমন: 017XXXXXXXX অথবা +88017XXXXXXXX"
                      className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-mono text-ink placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
                    />
                    <p className="text-[11px] text-ink-muted mt-1.5">
                      প্রো ইনফো-এর পাশে থাকা Help বাটন থেকে ইউজাররা সরাসরি এই নম্বরে WhatsApp করতে পারবে।
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      কাস্টমারদের জন্য পেমেন্ট নির্দেশনা / নোট
                    </label>
                    <textarea
                      rows={3}
                      value={contactNote}
                      onChange={(e) => setContactNote(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted/50 focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* Save Footer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11.5px] text-ink-muted">
                  সেভ করার সাথে সাথেই সকল ইউজারের প্রো মডাল, রেট ও Help বাটনে অটো আপডেট হবে। ফ্রি লিমিট ও টুল লক করতে <span className="font-semibold text-ink">01. কন্ট্রোল সেন্টার</span> ট্যাব ব্যবহার করুন।
                </p>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="cosmic-cta inline-flex items-center gap-2 px-6 py-2.5 rounded-xl disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  {savingSettings ? 'সেভ হচ্ছে...' : 'পেমেন্ট সেটিংস সেভ করুন'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
