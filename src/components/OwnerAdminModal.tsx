import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  Eraser,
  Film,
  KeyRound,
  Lock,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  ACTIVITY_TOOL_LABELS,
  adminClearInactivePassKeys,
  adminClearUserHistory,
  adminCreatePassKey,
  adminDeletePassKey,
  adminDeleteUserAccount,
  adminDisablePassKey,
  adminGrantUserPro,
  adminGrantUserVideoPro,
  adminListPassKeys,
  adminListUsers,
  adminResetUserDailyQuota,
  adminRestoreUsedPassKey,
  adminRevokeUserPro,
  adminRevokeUserVideoPro,
  adminUpdatePassKeyStatus,
  DEFAULT_FREE_QUOTA_SETTINGS,
  FreeQuotaSettings,
  FreeQuotaSettingsShape,
  getEffectiveFeatureUsedToday,
  getEffectiveToolActivityToday,
  getEffectiveUsedVideosThisMonth,
  getProCountdownInfo,
  getRemainingProDays,
  getRemainingVideoProDays,
  isUserActiveToday,
  PassKeyRecord,
  PaymentSettings,
  PRO_ONE_MONTH_DAYS,
  PRO_SIX_MONTH_DAYS,
  PRO_SIX_MONTH_PRICE_BDT,
  PRO_VIDEO_DEFAULT_DAYS,
  PRO_VIDEO_DEFAULT_PRICE_BDT,
  saveFreeQuotaSettings,
  savePaymentSettings,
  subscribeAdminUsers,
  UserProfile,
} from '../services/accountService';
import { ADMIN_EMAIL } from '../services/firebase';
import { clampQuotaLimit, FREE_QUOTA_MAX, FREE_QUOTA_MIN } from '../utils/quotaSettings';
import {
  clampDurationDays,
  clampPriceBdt,
  isLikelyVideoPassKey,
  resolvePassKeyType,
  resolveVideoDurationDays,
  resolveVideoPriceBdt,
} from '../utils/paymentPricing';
import { copyTextToClipboard } from '../utils/csvExporter';

interface OwnerAdminModalProps {
  open: boolean;
  onClose: () => void;
  adminUid: string;
  paymentSettings: PaymentSettings;
  onPaymentSettingsUpdated: (next: PaymentSettings) => void;
  quotaSettings?: FreeQuotaSettings;
  onQuotaSettingsUpdated?: (next: FreeQuotaSettings) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type AdminTab = 'control' | 'keys' | 'users' | 'payment';
type UserFilter = 'all' | 'active' | 'pro' | 'video' | 'free';
type UserSort = 'recent' | 'jobs' | 'name';

function formatSerial(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function formatLiveAgo(ms: number | null, nowMs: number): { label: string; isJustNow: boolean } {
  if (!ms || !Number.isFinite(ms)) return { label: 'এখনো কাজ করেনি', isJustNow: false };
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  const timeStr = new Date(ms).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Dhaka',
  });
  if (diffSec < 60) return { label: `এইমাত্র (${timeStr})`, isJustNow: true };
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return { label: `${diffMin} মি. আগে (${timeStr})`, isJustNow: diffMin <= 5 };
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return { label: `${diffHr} ঘণ্টা আগে (${timeStr})`, isJustNow: false };
  const dateStr = new Date(ms).toLocaleDateString('bn-BD', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Dhaka',
  });
  return { label: `${dateStr}, ${timeStr}`, isJustNow: false };
}

export function OwnerAdminModal({
  open,
  onClose,
  adminUid,
  paymentSettings,
  onPaymentSettingsUpdated,
  quotaSettings = DEFAULT_FREE_QUOTA_SETTINGS,
  onQuotaSettingsUpdated,
  onToast,
}: OwnerAdminModalProps) {
  const [tab, setTab] = useState<AdminTab>('control');
  const [keys, setKeys] = useState<PassKeyRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [liveSynced, setLiveSynced] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);

  // New pass-key form
  const [keyPlan, setKeyPlan] = useState<'1m' | '6m' | 'video'>('1m');
  const [noteInput, setNoteInput] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [keyFilter, setKeyFilter] = useState<'all' | 'active' | 'used' | 'revoked'>('all');
  const [keySearch, setKeySearch] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  // Users tab controls
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [userSort, setUserSort] = useState<UserSort>('recent');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | null
    | { type: 'delete-user'; user: UserProfile }
    | { type: 'clear-history'; user: UserProfile }
    | { type: 'clear-passkeys' }
  >(null);

  // Payment settings form
  const [bkash, setBkash] = useState(paymentSettings.bkashNumber);
  const [nagad, setNagad] = useState(paymentSettings.nagadNumber);
  const [rocket, setRocket] = useState(paymentSettings.rocketNumber);
  const [priceBdt, setPriceBdt] = useState(String(paymentSettings.priceBdt));
  const [durationDays, setDurationDays] = useState(String(paymentSettings.durationDays));
  const [videoPriceBdt, setVideoPriceBdt] = useState(
    String(resolveVideoPriceBdt(paymentSettings))
  );
  const [videoDurationDays, setVideoDurationDays] = useState(
    String(resolveVideoDurationDays(paymentSettings))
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
    setVideoPriceBdt(String(resolveVideoPriceBdt(paymentSettings)));
    setVideoDurationDays(String(resolveVideoDurationDays(paymentSettings)));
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

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [keyList, userList] = await Promise.all([
        adminListPassKeys(),
        adminListUsers(),
      ]);
      setKeys(keyList);
      setUsers(userList);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'অ্যাডমিন ডাটা লোড করা যায়নি।',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (!open) {
      setLiveSynced(false);
      return;
    }
    void loadData();
    const unsubUsers = subscribeAdminUsers(
      (liveUsers) => {
        setUsers(liveUsers);
        setLiveSynced(true);
      },
      () => {
        setLiveSynced(false);
      }
    );
    const tickTimer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsubUsers();
      window.clearInterval(tickTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, loadData]);

  if (!open) return null;

  const regularPriceNum = clampPriceBdt(priceBdt, 99);
  const regularDaysNum = clampDurationDays(durationDays, PRO_ONE_MONTH_DAYS);
  const videoPriceNum = clampPriceBdt(videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT);
  const videoDaysNum = clampDurationDays(videoDurationDays, PRO_VIDEO_DEFAULT_DAYS);

  const selectedKeyDays =
    keyPlan === '6m'
      ? PRO_SIX_MONTH_DAYS
      : keyPlan === 'video'
        ? videoDaysNum
        : regularDaysNum;
  const selectedKeyPrice =
    keyPlan === '6m'
      ? PRO_SIX_MONTH_PRICE_BDT
      : keyPlan === 'video'
        ? videoPriceNum
        : regularPriceNum;

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const passType = keyPlan === 'video' ? 'video' : 'metadata';
      const created = await adminCreatePassKey(
        adminUid,
        noteInput,
        selectedKeyPrice,
        customCode.trim() || undefined,
        selectedKeyDays,
        passType
      );
      setKeys((prev) => [created, ...prev]);
      setNoteInput('');
      setCustomCode('');
      await copyTextToClipboard(created.code);
      setCopiedCode(created.code);
      window.setTimeout(() => setCopiedCode(null), 2000);
      const planLabel =
        keyPlan === 'video'
          ? 'ভিডিও প্রো'
          : keyPlan === '6m'
            ? '৬ মাস প্রো'
            : 'মেটাডেটা প্রো';
      onToast(
        `নতুন ${planLabel} — ${created.durationDays} দিনের (${created.priceBdt}৳) পাস-কি তৈরি ও কপি হয়েছে: ${created.code}`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'পাস-কি তৈরি হয়নি।', 'error');
    }
  };

  const handleCopyMessage = async (k: PassKeyRecord) => {
    const isVideoKey =
      k.passType === 'video' ||
      (!k.passType && isLikelyVideoPassKey(k.priceBdt, k.durationDays, regularPriceNum));
    const liveVideoLimit = quotaSettings.freeMonthlyVideoLimit;
    const planText = isVideoKey
      ? 'শুধু ভিডিও প্রো (আনলিমিটেড 4K ভিডিও)'
      : `মেটাডেটা প্রো (মাসে ${liveVideoLimit}টি ভিডিও ফ্রি)`;
    const durationText =
      k.durationDays >= 180 ? `৬ মাস (${k.durationDays} দিন)` : `${k.durationDays} দিন`;
    const msg = `ধন্যবাদ! Roy Metadata Pro-এর ${durationText} ${planText} অ্যাক্টিভেশন পাস-কি (${k.priceBdt}৳):\n\nPass-Key: ${k.code}\n\nব্যবহারের নিয়ম:\n১) সাইটে আপনার Google/ইমেইল দিয়ে লগইন করুন।\n২) উপরে "প্রো মোড" বাটনে ক্লিক করুন।\n৩) এই পাস-কি বসিয়ে "আনলক করুন" চাপুন।\n\n(এই কি টি একবারই ব্যবহারযোগ্য এবং ${durationText} চলবে।)`;
    const ok = await copyTextToClipboard(msg);
    if (ok) onToast('কাস্টমারকে পাঠানোর মেসেজ কপি হয়েছে!', 'success');
  };

  const handleCopyCode = async (code: string) => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopiedCode(code);
      onToast(`পাস-কি কপি হয়েছে: ${code}`, 'success');
      window.setTimeout(() => setCopiedCode(null), 1500);
    }
  };

  const handleDisableKey = async (k: PassKeyRecord) => {
    setBusyCode(k.code);
    try {
      const result = await adminDisablePassKey(k);
      setKeys((prev) => prev.map((x) => (x.code === k.code ? { ...x, status: 'revoked' } : x)));
      if (result.downgradedUser) {
        setUsers((prev) =>
          prev.map((u) =>
            u.uid === k.usedByUid
              ? { ...u, plan: 'free', proExpiresAt: null, proStartedAt: null }
              : u
          )
        );
        onToast(
          `পাস-কি ${k.code} ডিজেবল করা হয়েছে এবং ${result.targetEmail || 'ইউজারের'} প্রো অ্যাক্সেস সাথে সাথে বন্ধ হয়েছে!`,
          'info'
        );
      } else if (result.activeNewerKey) {
        onToast(
          `পাস-কি ${k.code} ডিজেবল হয়েছে (ইউজার ${result.targetEmail || ''} নতুন অন্য একটি কোডে প্রো চালাচ্ছেন)।`,
          'info'
        );
      } else {
        onToast(`পাস-কি ${k.code} ডিজেবল করা হয়েছে — আর ব্যবহার করা যাবে না।`, 'info');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ডিজেবল করা যায়নি।', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  const handleEnableKey = async (k: PassKeyRecord) => {
    setBusyCode(k.code);
    try {
      if (!k.usedByUid) {
        await adminUpdatePassKeyStatus(k.code, 'active');
        setKeys((prev) => prev.map((x) => (x.code === k.code ? { ...x, status: 'active' } : x)));
        onToast(`পাস-কি ${k.code} আবার চালু করা হয়েছে!`, 'success');
      } else {
        const restoreDays = Math.max(1, Number(k.durationDays) || PRO_ONE_MONTH_DAYS);
        await adminRestoreUsedPassKey(k, restoreDays);
        onToast(
          `পাস-কি ${k.code} পুনরায় চালু হয়েছে এবং ${k.usedByEmail || 'ইউজারকে'} ${restoreDays} দিনের প্রো দেওয়া হয়েছে।`,
          'success'
        );
        void loadData();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'চালু করা যায়নি।', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  const handleDeleteKey = async (code: string) => {
    setBusyCode(code);
    try {
      await adminDeletePassKey(code);
      setKeys((prev) => prev.filter((x) => x.code !== code));
      onToast(`পাস-কি ${code} মুছে ফেলা হয়েছে।`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'মুছতে সমস্যা হয়েছে।', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  const handleSaveControlCenter = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingControl(true);
    try {
      const nextQuotas: FreeQuotaSettingsShape = {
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
      onQuotaSettingsUpdated?.(nextQuotas);
      onToast(
        `কন্ট্রোল সেন্টার সেভ হয়েছে! সব ইউজারের স্ক্রিনে সাথে সাথে কার্যকর হয়েছে (${allowOwnKeyBypassLimits ? 'নিজের Key-তে লিমিট ছাড় চালু' : 'কঠোর লিমিট চালু'})।`,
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
        priceBdt: clampPriceBdt(priceBdt, 99),
        durationDays: clampDurationDays(durationDays, PRO_ONE_MONTH_DAYS),
        videoPriceBdt: clampPriceBdt(videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT),
        videoDurationDays: clampDurationDays(videoDurationDays, PRO_VIDEO_DEFAULT_DAYS),
        contactNote: contactNote.trim(),
        whatsappNumber: whatsappNumber.trim(),
      };
      await savePaymentSettings(next);
      onPaymentSettingsUpdated(next);
      onToast('পেমেন্ট তথ্য ও রেট সেটিংস সেভ হয়েছে!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'সেভ করা যায়নি।', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const activeKeyCount = keys.filter((k) => k.status === 'active').length;
  const usedKeyCount = keys.filter((k) => k.status === 'used').length;
  const revokedKeyCount = keys.filter((k) => k.status === 'revoked').length;
  const inactiveKeyCodes = keys
    .filter((k) => k.status === 'used' || k.status === 'revoked')
    .map((k) => k.code);

  const normalizedKeySearch = keySearch.trim().toLowerCase();
  const filteredKeys = keys.filter((k) => {
    if (keyFilter !== 'all' && k.status !== keyFilter) return false;
    if (!normalizedKeySearch) return true;
    return (
      k.code.toLowerCase().includes(normalizedKeySearch) ||
      (k.note || '').toLowerCase().includes(normalizedKeySearch) ||
      (k.usedByEmail || '').toLowerCase().includes(normalizedKeySearch)
    );
  });

  const normalizedUserSearch = userSearch.trim().toLowerCase();
  const filteredUsers = users
    .filter((u) => {
      const isPro = u.plan === 'pro' && getRemainingProDays(u) > 0;
      const isVideoPro = u.videoPlan === 'pro' && getRemainingVideoProDays(u) > 0;
      if (userFilter === 'active' && !isUserActiveToday(u)) return false;
      if (userFilter === 'pro' && !isPro) return false;
      if (userFilter === 'video' && !isVideoPro) return false;
      if (userFilter === 'free' && (isPro || isVideoPro)) return false;
      if (!normalizedUserSearch) return true;
      return (
        u.displayName.toLowerCase().includes(normalizedUserSearch) ||
        u.email.toLowerCase().includes(normalizedUserSearch)
      );
    })
    .sort((a, b) => {
      if (userSort === 'jobs') return (b.totalJobsCompleted || 0) - (a.totalJobsCompleted || 0);
      if (userSort === 'name') return a.displayName.localeCompare(b.displayName);
      const aMs = Math.max(a.lastToolUsedAt?.toMillis() ?? 0, a.updatedAt?.toMillis() ?? 0);
      const bMs = Math.max(b.lastToolUsedAt?.toMillis() ?? 0, b.updatedAt?.toMillis() ?? 0);
      return bMs - aMs;
    });

  const activeTodayUserCount = users.filter((u) => isUserActiveToday(u)).length;
  const totalJobsAcrossUsers = users.reduce((sum, u) => sum + (u.totalJobsCompleted || 0), 0);
  const activeProUserCount = users.filter(
    (u) => u.plan === 'pro' && getRemainingProDays(u) > 0
  ).length;
  const activeVideoProUserCount = users.filter(
    (u) => u.videoPlan === 'pro' && getRemainingVideoProDays(u) > 0
  ).length;

  const isOwnerRow = (u: UserProfile) =>
    u.uid === adminUid || u.email.toLowerCase() === ADMIN_EMAIL;

  const runUserMutation = async (uid: string, action: () => Promise<void>) => {
    setBusyUid(uid);
    try {
      await action();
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
                  monthlyVideoCount: 0,
                  totalJobsCompleted: 0,
                  lastPassKeyCode: null,
                  lastVideoPassKeyCode: null,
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
        setUsers((prev) => prev.filter((u) => u.uid !== target.uid));
        onToast(
          `${target.email}-এর অ্যাকাউন্ট প্রোফাইল ও হিস্টরি${deletedTrackerCount > 0 ? ` (${deletedTrackerCount}টি ট্র্যাকার এন্ট্রি সহ)` : ''} ডিলিট হয়েছে।`,
          'info'
        );
      } else if (confirmAction.type === 'clear-passkeys') {
        const count = await adminClearInactivePassKeys(inactiveKeyCodes);
        setKeys((prev) => prev.filter((k) => k.status === 'active'));
        onToast(`${count}টি ব্যবহৃত/ডিজেবল পাস-কি হিস্টরি মুছে ফেলা হয়েছে।`, 'info');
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-admin-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-violet-400/30 bg-[#f6f8ff]/96 dark:bg-[#0f1428]/96 backdrop-blur-2xl shadow-[0_24px_80px_rgba(3,6,20,0.65)] overflow-hidden animate-scale-in">
        {/* Top Luminous Accent Strip */}
        <div
          aria-hidden="true"
          className="h-[2.5px] w-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500 shrink-0"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-line bg-surface/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400/20 via-indigo-500/25 to-fuchsia-500/25 border border-cyan-400/40 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(99,102,241,0.3)]">
              <ShieldCheck className="w-5 h-5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="owner-admin-title"
                className="text-base sm:text-lg font-extrabold tracking-tight text-ink truncate"
              >
                ওনার অ্যাডমিন প্যানেল
              </h2>
              <p className="text-[11.5px] text-ink-muted truncate">
                ০১. কন্ট্রোল সেন্টার • ০২. পাস-কি • ০৩. ইউজার • ০৪. পেমেন্ট সেটিংস
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-surface-subtle border border-line hover:border-cyan-400/50 text-xs font-semibold text-ink transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              রিফ্রেশ
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-line bg-surface-subtle text-ink-muted hover:text-ink hover:border-rose-400/50 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Numbered Tab Strip */}
        <div className="flex items-center gap-1.5 px-5 sm:px-6 pt-2.5 border-b border-line bg-canvas-deep/35 dark:bg-[#0b1022]/70 overflow-x-auto shrink-0">
          {[
            { id: 'control' as const, num: '01', label: 'কন্ট্রোল সেন্টার', count: null, icon: SlidersHorizontal },
            { id: 'keys' as const, num: '02', label: 'পাস-কি ম্যানেজমেন্ট', count: keys.length, icon: KeyRound },
            { id: 'users' as const, num: '03', label: 'ইউজার তালিকা', count: users.length, icon: Users },
            { id: 'payment' as const, num: '04', label: 'পেমেন্ট ও রেট সেটিংস', count: null, icon: Settings2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative inline-flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-t-xl text-xs sm:text-[13px] whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'text-ink font-semibold bg-gradient-to-b from-cyan-500/14 via-indigo-500/12 to-violet-500/14'
                    : 'text-ink-muted hover:text-ink font-medium hover:bg-surface-subtle/40'
                }`}
              >
                <span
                  className={`font-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded-md ${
                    active
                      ? 'bg-cyan-400/20 text-cyan-700 dark:text-cyan-300'
                      : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  {item.num}
                </span>
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-cyan-600 dark:text-cyan-300' : 'opacity-75'}`} aria-hidden="true" />
                <span>{item.label}</span>
                {item.count !== null && (
                  <span className="font-mono text-[10.5px] tabular-nums px-1.5 py-0.5 rounded-full bg-surface-subtle border border-line text-ink-secondary">
                    {item.count}
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-400 shadow-[0_0_10px_rgba(56,189,248,0.65)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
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
                    : confirmAction.type === 'clear-history'
                      ? `ইউজার হিস্টরি মুছবেন? (${confirmAction.user.email})`
                      : `${inactiveKeyCodes.length}টি ব্যবহৃত/ডিজেবল পাস-কি হিস্টরি মুছবেন?`}
                </p>
                <p className="text-[11.5px] text-ink-secondary leading-relaxed">
                  {confirmAction.type === 'delete-user'
                    ? 'ইউজারের ডাটাবেজ প্রোফাইল, সক্রিয় সাবস্ক্রিপশন ও সব Adobe Tracker হিস্টরি মুছে যাবে। পরে আবার লগইন করলে নতুন Free অ্যাকাউন্ট হিসেবে শুরু হবে।'
                    : confirmAction.type === 'clear-history'
                      ? 'মোট কাজ, আজকের/মাসিক কাউন্টার, পাস-কি রেফারেন্স ও সব Adobe Tracker হিস্টরি শূন্য করা হবে (অ্যাকাউন্ট ও প্রো মেয়াদ অক্ষত থাকবে)।'
                      : 'শুধু ব্যবহৃত ও ডিজেবল কোডগুলো মুছে যাবে; সক্রিয় (READY) পাস-কি অক্ষত থাকবে।'}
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
              { id: 'cc-toggle-tracker', code: '03', label: 'Adobe Tracker', desc: 'Contributor Analytics', enabled: featureTrackerEnabled, onToggle: () => setFeatureTrackerEnabled((v) => !v) },
              { id: 'cc-toggle-motion', code: '04', label: 'মোশন ভিডিও', desc: '4K Motion Studio', enabled: featureMotionEnabled, onToggle: () => setFeatureMotionEnabled((v) => !v) },
              { id: 'cc-toggle-trends', code: '06', label: 'ট্রেন্ডিং নিস', desc: '৩০–৬০ দিনের ট্রেন্ড', enabled: featureTrendsEnabled, onToggle: () => setFeatureTrendsEnabled((v) => !v) },
              { id: 'cc-toggle-checker', code: '08', label: 'রিজেকশন চেকার', desc: 'EPS / Image Risk Scan', enabled: featureCheckerEnabled, onToggle: () => setFeatureCheckerEnabled((v) => !v) },
            ];
            const activeToolsCount = moduleFlags.filter((m) => m.enabled).length;
            const liveVideoNum = clampQuotaLimit(freeVideoLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit);
            const liveMetaNum = clampQuotaLimit(freeMetaLimit, DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit);

            return (
              <form onSubmit={handleSaveControlCenter} className="space-y-4">
                {/* Live Control Status Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/80 px-4 py-3">
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${
                        allowOwnKeyBypassLimits ? 'from-amber-400 to-rose-500' : 'from-emerald-400 to-cyan-500'
                      }`}
                    />
                    <p className="text-[11px] font-medium text-ink-muted">নিয়ন্ত্রণ মোড</p>
                    <p className={`mt-0.5 text-sm sm:text-base font-extrabold ${allowOwnKeyBypassLimits ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
                      {allowOwnKeyBypassLimits ? 'ঢিলেঢালা (Key ছাড়)' : 'কঠোর লক (Strict)'}
                    </p>
                  </div>
                  <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/80 px-4 py-3">
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-cyan-400 to-indigo-500" />
                    <p className="text-[11px] font-medium text-ink-muted">চালু নিয়ন্ত্রিত টুলস</p>
                    <p className="mt-0.5 text-xl font-extrabold font-mono tabular-nums text-ink">
                      {activeToolsCount} / 5
                    </p>
                  </div>
                  <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/80 px-4 py-3">
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 to-orange-500" />
                    <p className="text-[11px] font-medium text-ink-muted">ফ্রি ভিডিও (মাসিক)</p>
                    <p className="mt-0.5 text-xl font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-300">
                      {liveVideoNum} টি
                    </p>
                  </div>
                  <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/80 px-4 py-3">
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-indigo-400 to-fuchsia-500" />
                    <p className="text-[11px] font-medium text-ink-muted">ফ্রি মেটাডেটা (দৈনিক)</p>
                    <p className="mt-0.5 text-xl font-extrabold font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                      {liveMetaNum} টি
                    </p>
                  </div>
                </div>

                {/* Master Strict Anti-Bypass Switch */}
                <section
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    allowOwnKeyBypassLimits
                      ? 'border-amber-500/45 bg-amber-500/10'
                      : 'border-emerald-500/45 bg-emerald-500/10'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        allowOwnKeyBypassLimits
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {allowOwnKeyBypassLimits ? (
                        <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <Lock className="w-5 h-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-extrabold text-ink">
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
                    className={`shrink-0 h-10 px-4 rounded-xl text-xs font-extrabold cursor-pointer transition-colors border ${
                      allowOwnKeyBypassLimits
                        ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600/40'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700/40'
                    }`}
                  >
                    {allowOwnKeyBypassLimits ? 'কঠোর লক চালু করুন' : 'কঠোর লক চালু আছে'}
                  </button>
                </section>

                {/* Quick Presets */}
                <section className="rounded-2xl border border-line bg-surface/75 p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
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
                      className="h-8 px-3 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-[11.5px] font-semibold text-cyan-800 dark:text-cyan-200 cursor-pointer"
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
                      className="h-8 px-3 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-[11.5px] font-semibold text-ink cursor-pointer"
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
                      className="h-8 px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-[11.5px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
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
                      className="h-8 px-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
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
                      className="h-8 px-3 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-[11.5px] font-semibold text-amber-800 dark:text-amber-200 cursor-pointer"
                    >
                      সব টুল বন্ধ (মেইনটেন্যান্স)
                    </button>
                  </div>
                </section>

                {/* Controlled Tools ON/OFF Grid */}
                <section className="rounded-2xl border border-line bg-surface/75 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-ink">টুল চালু / বন্ধ কন্ট্রোল (৫টি নিয়ন্ত্রিত)</h3>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Offline SEO, AI Upscale ও Event Calendar সবার জন্য আনলিমিটেড ফ্রি চালু থাকবে।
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
                            ? 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15'
                            : 'border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/15'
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
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {mod.enabled ? 'চালু' : 'বন্ধ'}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Video Monthly + All 5 Daily Free Limits */}
                <section className="rounded-2xl border border-line bg-surface/75 p-4 sm:p-5 space-y-3">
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
                        accent: 'text-amber-700 dark:text-amber-300',
                        cardCls: 'border-amber-500/40 bg-amber-500/5',
                      },
                      {
                        id: 'cc-free-meta-limit',
                        label: 'মেটাডেটা ও CSV (দৈনিক)',
                        hint: '০১ নং টুলে প্রতিদিন সর্বোচ্চ ফাইল সংখ্যা',
                        value: freeMetaLimit,
                        setValue: setFreeMetaLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-canvas-deep/35 dark:bg-[#0b1022]/65',
                      },
                      {
                        id: 'cc-free-prompt-limit',
                        label: 'ইমেজ টু প্রম্পট (দৈনিক)',
                        hint: 'প্রতিদিন সর্বোচ্চ AI প্রম্পট জেনারেশন',
                        value: freePromptLimit,
                        setValue: setFreePromptLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-canvas-deep/35 dark:bg-[#0b1022]/65',
                      },
                      {
                        id: 'cc-free-tracker-limit',
                        label: 'Adobe Tracker (দৈনিক)',
                        hint: '০৩ নং টুলে প্রতিদিন সর্বোচ্চ ট্র্যাক',
                        value: freeTrackerLimit,
                        setValue: setFreeTrackerLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-canvas-deep/35 dark:bg-[#0b1022]/65',
                      },
                      {
                        id: 'cc-free-trends-limit',
                        label: 'ট্রেন্ডিং নিস (দৈনিক)',
                        hint: '০৬ নং টুলে প্রতিদিন AI প্রম্পট আইডিয়া',
                        value: freeTrendsLimit,
                        setValue: setFreeTrendsLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-canvas-deep/35 dark:bg-[#0b1022]/65',
                      },
                      {
                        id: 'cc-free-checker-limit',
                        label: 'রিজেকশন চেকার (দৈনিক)',
                        hint: '০৮ নং টুলে প্রতিদিন সর্বোচ্চ চেক',
                        value: freeCheckerLimit,
                        setValue: setFreeCheckerLimit,
                        fallback: DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit,
                        accent: 'text-ink',
                        cardCls: 'border-line bg-canvas-deep/35 dark:bg-[#0b1022]/65',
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
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-hover cursor-pointer shrink-0"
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
                              className="w-full min-w-0 h-9 rounded-lg border border-line bg-surface px-2 text-center text-sm font-mono font-extrabold text-ink tabular-nums focus:border-cyan-400/60 focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label={`${item.label} বাড়ান`}
                              onClick={() =>
                                item.setValue(String(Math.min(FREE_QUOTA_MAX, currentNum + 1)))
                              }
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-hover cursor-pointer shrink-0"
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
                <div className="sticky bottom-0 z-10 rounded-2xl border border-cyan-500/35 bg-surface/95 backdrop-blur-md px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                  <p className="text-[11.5px] text-ink-secondary font-medium">
                    সেভ করলে সাথে সাথেই সার্ভার ও সকল ইউজারের ব্রাউজারে রিয়েল-টাইমে নিয়ন্ত্রণ কার্যকর হবে।
                  </p>
                  <button
                    type="submit"
                    disabled={savingControl}
                    className="cosmic-cta inline-flex items-center gap-2 px-6 py-2.5 rounded-xl disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Save className="w-4 h-4" aria-hidden="true" />
                    {savingControl ? 'সেভ হচ্ছে...' : 'কন্ট্রোল সেটিংস সেভ করুন'}
                  </button>
                </div>
              </form>
            );
          })()}

          {/* ================= TAB 02: PASS-KEYS ================= */}
          {tab === 'keys' && (
            <div className="space-y-5">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'মোট পাস-কি', value: keys.length, bar: 'from-cyan-400 to-indigo-500', txt: 'text-ink' },
                  { label: 'সক্রিয় (Ready)', value: activeKeyCount, bar: 'from-emerald-400 to-teal-500', txt: 'text-emerald-700 dark:text-emerald-300' },
                  { label: 'ব্যবহৃত (Used)', value: usedKeyCount, bar: 'from-indigo-400 to-violet-500', txt: 'text-indigo-700 dark:text-indigo-300' },
                  { label: 'ডিজেবল (Disabled)', value: revokedKeyCount, bar: 'from-rose-400 to-pink-500', txt: 'text-rose-700 dark:text-rose-300' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="relative overflow-hidden rounded-2xl border border-line bg-surface/80 px-4 py-3"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${stat.bar}`}
                    />
                    <p className="text-[11px] font-medium text-ink-muted">{stat.label}</p>
                    <p className={`mt-0.5 text-xl font-extrabold font-mono tabular-nums ${stat.txt}`}>
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Section 01: Create Pass-Key */}
              <form
                onSubmit={handleGenerateKey}
                className="rounded-2xl border border-line bg-surface/75 p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-400/30">
                      01
                    </span>
                    <h3 className="text-sm font-bold text-ink">নতুন পাস-কি তৈরি করুন</h3>
                  </div>
                  <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                    {selectedKeyDays} দিন • {selectedKeyPrice}৳
                  </span>
                </div>

                {/* Plan Segmented Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setKeyPlan('1m')}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      keyPlan === '1m'
                        ? 'bg-gradient-to-r from-indigo-500/22 to-cyan-500/16 border-cyan-400/60 text-ink shadow-[0_0_16px_rgba(56,189,248,0.16)]'
                        : 'bg-surface-subtle/60 border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <span className="text-xs font-bold">১ মাস মেটাডেটা প্রো</span>
                    <span className="font-mono text-[11px] text-ink-muted">{regularPriceNum}৳</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setKeyPlan('6m')}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      keyPlan === '6m'
                        ? 'bg-gradient-to-r from-violet-500/24 to-fuchsia-500/16 border-violet-400/60 text-ink shadow-[0_0_16px_rgba(139,92,246,0.2)]'
                        : 'bg-surface-subtle/60 border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <span className="text-xs font-bold">৬ মাস মেটাডেটা প্রো</span>
                    <span className="font-mono text-[11px] text-ink-muted">{PRO_SIX_MONTH_PRICE_BDT}৳</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setKeyPlan('video')}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      keyPlan === 'video'
                        ? 'bg-gradient-to-r from-amber-500/25 to-orange-500/16 border-amber-400/65 text-ink shadow-[0_0_16px_rgba(245,158,11,0.2)]'
                        : 'bg-surface-subtle/60 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
                    }`}
                  >
                    <span className="text-xs font-bold">ভিডিও প্রো (Super)</span>
                    <span className="font-mono text-[11px]">{videoPriceNum}৳</span>
                  </button>
                </div>

                {/* Form Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-ink-muted mb-1.5">
                      কাস্টমারের নাম / TrxID নোট
                    </label>
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="যেমন: Rahim - bKash TRX123"
                      className="w-full rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/80 px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted/75 focus:border-cyan-400/60 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-ink-muted mb-1.5">
                      কাস্টম কোড (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={customCode}
                      onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                      placeholder="ফাঁকা রাখলে অটো তৈরি হবে"
                      className="w-full rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/80 px-3.5 py-2.5 text-xs font-mono uppercase text-ink placeholder:text-ink-muted/75 focus:border-cyan-400/60 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="cosmic-cta w-full inline-flex items-center justify-center gap-1.5 h-[40px] px-4 rounded-xl text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      পাস-কি তৈরি
                    </button>
                  </div>
                </div>
              </form>

              {/* Section 02: Serial Pass-Key List */}
              <div className="rounded-2xl border border-line bg-surface/75 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-line">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-400/30">
                      02
                    </span>
                    <h3 className="text-sm font-bold text-ink">
                      পাস-কি তালিকা ({filteredKeys.length})
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={keySearch}
                        onChange={(e) => setKeySearch(e.target.value)}
                        placeholder="কোড বা ইমেইল খুঁজুন..."
                        className="w-44 sm:w-52 rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/75 pl-8 pr-3 py-1.5 text-xs text-ink placeholder:text-ink-muted/75 focus:border-cyan-400/60 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-xl bg-canvas-deep/45 dark:bg-[#0b1022]/75 border border-line">
                      {(['all', 'active', 'used', 'revoked'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setKeyFilter(f)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                            keyFilter === f
                              ? 'bg-accent text-accent-ink'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {f === 'all' ? 'সব' : f === 'active' ? 'সক্রিয়' : f === 'used' ? 'ব্যবহৃত' : 'ডিজেবল'}
                        </button>
                      ))}
                    </div>

                    {inactiveKeyCodes.length > 0 && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => setConfirmAction({ type: 'clear-passkeys' })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                      >
                        <Eraser className="w-3 h-3" aria-hidden="true" />
                        হিস্টরি মুছুন ({inactiveKeyCodes.length})
                      </button>
                    )}
                  </div>
                </div>

                {filteredKeys.length === 0 ? (
                  <p className="text-center text-xs text-ink-muted py-12">
                    কোনো পাস-কি পাওয়া যায়নি। উপরে থেকে নতুন পাস-কি তৈরি করুন।
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {filteredKeys.map((k, idx) => {
                      const isVideoKey =
                        resolvePassKeyType(k) === 'video' ||
                        (!k.passType && isLikelyVideoPassKey(k.priceBdt, k.durationDays, regularPriceNum));
                      return (
                        <div
                          key={k.code}
                          className="flex flex-col lg:flex-row lg:items-center gap-3 px-4 sm:px-5 py-3.5 hover:bg-surface-subtle/40 transition-colors"
                        >
                          {/* Serial Number */}
                          <span className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg bg-canvas-deep/55 dark:bg-[#0b1022]/85 border border-line font-mono text-[11.5px] font-bold text-ink-muted shrink-0 tabular-nums">
                            {formatSerial(idx)}
                          </span>

                          {/* Key Info */}
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="sm:hidden font-mono text-[10.5px] font-bold text-ink-muted">
                                #{formatSerial(idx)}
                              </span>
                              <span className="font-mono font-bold text-[13.5px] text-ink tracking-wide">
                                {k.code}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  k.status === 'active'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                    : k.status === 'used'
                                      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-400/40'
                                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40'
                                }`}
                              >
                                {k.status === 'active' ? 'READY' : k.status === 'used' ? 'USED' : 'DISABLED'}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  isVideoKey
                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                                    : 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-400/35'
                                }`}
                              >
                                {isVideoKey ? 'VIDEO PRO' : 'META PRO'}
                              </span>
                              <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                                {k.durationDays} দিন • {k.priceBdt}৳
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-ink-muted">
                              {k.note && <span className="truncate max-w-xs">নোট: {k.note}</span>}
                              {k.usedByEmail && (
                                <span
                                  className={
                                    k.status === 'revoked'
                                      ? 'text-rose-700 dark:text-rose-300'
                                      : 'text-emerald-700 dark:text-emerald-300'
                                  }
                                >
                                  ব্যবহারকারী: {k.usedByEmail}
                                  {k.usedAt ? ` (${k.usedAt.toDate().toLocaleDateString('bn-BD')})` : ''}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Aligned Actions */}
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleCopyCode(k.code)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-surface border border-line hover:border-cyan-400/50 text-[11px] font-medium text-ink cursor-pointer"
                            >
                              {copiedCode === k.code ? (
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3 h-3" aria-hidden="true" />
                              )}
                              কোড
                            </button>
                            {k.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(k)}
                                className="h-8 px-2.5 rounded-lg bg-accent-soft border border-accent/35 hover:bg-accent-soft-hover text-[11px] text-ink font-semibold cursor-pointer"
                              >
                                মেসেজ কপি
                              </button>
                            )}
                            {k.status !== 'revoked' ? (
                              <button
                                type="button"
                                disabled={busyCode === k.code}
                                onClick={() => void handleDisableKey(k)}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white disabled:opacity-50 text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                <Ban className="w-3 h-3" aria-hidden="true" />
                                {busyCode === k.code
                                  ? 'বন্ধ হচ্ছে...'
                                  : k.status === 'used'
                                    ? 'প্রো বন্ধ'
                                    : 'ডিজেবল'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busyCode === k.code}
                                onClick={() => void handleEnableKey(k)}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white disabled:opacity-50 text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                {busyCode === k.code
                                  ? 'চালু হচ্ছে...'
                                  : k.usedByUid
                                    ? 'পুনরায় চালু'
                                    : 'চালু করুন'}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyCode === k.code}
                              onClick={() => void handleDeleteKey(k.code)}
                              title="মুছুন"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface border border-line text-ink-muted hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400/50 disabled:opacity-50 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 02: USERS ================= */}
          {tab === 'users' && (
            <div className="space-y-5">
              {/* Summary KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'মোট ইউজার', value: String(users.length), bar: 'from-cyan-400 to-indigo-500', txt: 'text-ink' },
                  { label: 'আজ সক্রিয় ইউজার', value: String(activeTodayUserCount), bar: 'from-emerald-400 to-teal-500', txt: 'text-emerald-700 dark:text-emerald-300' },
                  { label: 'মোট কাজ সম্পন্ন', value: String(totalJobsAcrossUsers), bar: 'from-sky-400 to-cyan-500', txt: 'text-cyan-700 dark:text-cyan-300' },
                  { label: 'প্রো / ভিডিও প্রো', value: `${activeProUserCount} / ${activeVideoProUserCount}`, bar: 'from-amber-400 to-orange-500', txt: 'text-amber-700 dark:text-amber-300' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="relative overflow-hidden rounded-2xl border border-line bg-surface/80 px-4 py-3"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${stat.bar}`}
                    />
                    <p className="text-[11px] font-medium text-ink-muted">{stat.label}</p>
                    <p className={`mt-0.5 text-xl font-extrabold font-mono tabular-nums ${stat.txt}`}>
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Search, Filter & Sort Toolbar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-0 max-w-md">
                  <Search
                    className="w-3.5 h-3.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="নাম বা ইমেইল দিয়ে ইউজার খুঁজুন..."
                    className="w-full rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/80 pl-9 pr-9 py-2 text-xs text-ink placeholder:text-ink-muted/75 focus:border-cyan-400/60 focus:outline-none"
                  />
                  {userSearch && (
                    <button
                      type="button"
                      onClick={() => setUserSearch('')}
                      aria-label="Clear search"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-canvas-deep/45 dark:bg-[#0b1022]/75 border border-line">
                    {(
                      [
                        { id: 'all', label: 'সব' },
                        { id: 'active', label: 'আজ সক্রিয়' },
                        { id: 'pro', label: 'প্রো' },
                        { id: 'video', label: 'ভিডিও প্রো' },
                        { id: 'free', label: 'ফ্রি' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setUserFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                          userFilter === f.id
                            ? 'bg-accent text-accent-ink'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Sort users"
                    value={userSort}
                    onChange={(e) => setUserSort(e.target.value as UserSort)}
                    className="rounded-xl border border-line bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none cursor-pointer"
                  >
                    <option value="recent">ক্রম: সর্বশেষ সক্রিয় (লাইভ)</option>
                    <option value="jobs">ক্রম: মোট কাজ বেশি</option>
                    <option value="name">ক্রম: নাম (A–Z)</option>
                  </select>
                </div>
              </div>

              {/* Serial User List */}
              <div className="rounded-2xl border border-line bg-surface/75 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-line bg-canvas-deep/30 dark:bg-[#0b1022]/55">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    <span className="w-8 text-center">ক্র.</span>
                    <span>ইউজার ও টুলগুলোর লাইভ ব্যবহার</span>
                    {liveSynced && (
                      <span className="inline-flex items-center gap-1 normal-case tracking-normal px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                        লাইভ সিঙ্ক চালু
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                    দেখানো হচ্ছে {filteredUsers.length} / {users.length}
                  </span>
                </div>

                {filteredUsers.length === 0 ? (
                  <p className="text-center text-xs text-ink-muted py-12">
                    {users.length === 0
                      ? 'এখনো কোনো ইউজার লগইন করেনি।'
                      : 'এই ফিল্টারে কোনো ইউজার পাওয়া যায়নি।'}
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {filteredUsers.map((u, idx) => {
                      const days = getRemainingProDays(u);
                      const videoDays = getRemainingVideoProDays(u);
                      const isPro = u.plan === 'pro' && days > 0;
                      const isVideoPro = u.videoPlan === 'pro' && videoDays > 0;
                      const proCountdown = isPro
                        ? getProCountdownInfo(u.proStartedAt, u.proExpiresAt)
                        : null;
                      const videoCountdown = isVideoPro
                        ? getProCountdownInfo(u.videoStartedAt, u.videoExpiresAt)
                        : null;
                      const metaQuota = getEffectiveFeatureUsedToday(u, 'metadata');
                      const promptQuota = getEffectiveFeatureUsedToday(u, 'prompt');
                      const trackerQuota = getEffectiveFeatureUsedToday(u, 'tracker');
                      const trendsQuota = getEffectiveFeatureUsedToday(u, 'trends');
                      const checkerQuota = getEffectiveFeatureUsedToday(u, 'checker');
                      const videoUsed = getEffectiveUsedVideosThisMonth(u);
                      const actMeta = getEffectiveToolActivityToday(u, 'metadata');
                      const actPrompt = getEffectiveToolActivityToday(u, 'prompt');
                      const actTracker = getEffectiveToolActivityToday(u, 'tracker');
                      const actMotionToday = getEffectiveToolActivityToday(u, 'motion');
                      const actTrends = getEffectiveToolActivityToday(u, 'trends');
                      const actChecker = getEffectiveToolActivityToday(u, 'checker');
                      const lastToolMs = u.lastToolUsedAt?.toMillis() ?? null;
                      const ago = formatLiveAgo(lastToolMs, nowTick);
                      const isTrackedLastTool =
                        u.lastToolUsed &&
                        u.lastToolUsed !== 'seo' &&
                        u.lastToolUsed !== 'upscale' &&
                        u.lastToolUsed !== 'calendar';
                      const lastToolLabel = isTrackedLastTool && u.lastToolUsed
                        ? ACTIVITY_TOOL_LABELS[u.lastToolUsed]
                        : null;
                      const isSelf = isOwnerRow(u);
                      const isRowBusy = busyUid === u.uid || actionBusy;
                      const avatarInitial = (u.displayName?.trim()[0] || u.email?.trim()[0] || 'U').toUpperCase();
                      const toolChips = [
                        {
                          label: 'মেটা',
                          text: isPro ? `${actMeta}` : `${Math.max(actMeta, metaQuota)}/${quotaSettings.freeDailyMetadataLimit}`,
                          hit: !isPro && quotaSettings.freeDailyMetadataLimit > 0 && metaQuota >= quotaSettings.freeDailyMetadataLimit,
                          active: actMeta > 0 || metaQuota > 0,
                        },
                        {
                          label: 'প্রম্পট',
                          text: isPro ? `${actPrompt}` : `${Math.max(actPrompt, promptQuota)}/${quotaSettings.freeDailyPromptLimit}`,
                          hit: !isPro && quotaSettings.freeDailyPromptLimit > 0 && promptQuota >= quotaSettings.freeDailyPromptLimit,
                          active: actPrompt > 0 || promptQuota > 0,
                        },
                        {
                          label: 'ট্র্যাকার',
                          text: isPro ? `${actTracker}` : `${Math.max(actTracker, trackerQuota)}/${quotaSettings.freeDailyTrackerLimit}`,
                          hit: !isPro && quotaSettings.freeDailyTrackerLimit > 0 && trackerQuota >= quotaSettings.freeDailyTrackerLimit,
                          active: actTracker > 0 || trackerQuota > 0,
                        },
                        {
                          label: 'ভিডিও',
                          text: isVideoPro ? `${actMotionToday} আজ` : `${videoUsed}/${quotaSettings.freeMonthlyVideoLimit}`,
                          hit: !isVideoPro && (quotaSettings.freeMonthlyVideoLimit === 0 || videoUsed >= quotaSettings.freeMonthlyVideoLimit),
                          active: actMotionToday > 0 || videoUsed > 0,
                          amber: true,
                        },
                        {
                          label: 'নিস',
                          text: isPro ? `${actTrends}` : `${Math.max(actTrends, trendsQuota)}/${quotaSettings.freeDailyTrendsLimit}`,
                          hit: !isPro && quotaSettings.freeDailyTrendsLimit > 0 && trendsQuota >= quotaSettings.freeDailyTrendsLimit,
                          active: actTrends > 0 || trendsQuota > 0,
                        },
                        {
                          label: 'চেকার',
                          text: isPro ? `${actChecker}` : `${Math.max(actChecker, checkerQuota)}/${quotaSettings.freeDailyCheckerLimit}`,
                          hit: !isPro && quotaSettings.freeDailyCheckerLimit > 0 && checkerQuota >= quotaSettings.freeDailyCheckerLimit,
                          active: actChecker > 0 || checkerQuota > 0,
                        },
                      ];

                      return (
                        <div
                          key={u.uid}
                          className="p-4 sm:px-5 hover:bg-surface-subtle/35 transition-colors space-y-3"
                        >
                          {/* Top Row: Serial + Avatar + Identity + Mini Metrics */}
                          <div className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-start sm:items-center justify-between gap-2">
                              <div className="flex items-start sm:items-center gap-3 min-w-0">
                                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-canvas-deep/60 dark:bg-[#0b1022]/85 border border-line font-mono text-[11.5px] font-bold text-ink-muted shrink-0 tabular-nums">
                                  {formatSerial(idx)}
                                </span>

                                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-500/85 via-indigo-500/85 to-fuchsia-500/85 flex items-center justify-center text-xs font-extrabold text-white shrink-0">
                                  {avatarInitial}
                                </div>

                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[13px] font-bold text-ink truncate">
                                      {u.displayName}
                                    </span>
                                    {isSelf && (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-violet-500/18 text-violet-700 dark:text-violet-300 border-violet-400/45">
                                        OWNER
                                      </span>
                                    )}
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                        isPro
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                          : 'bg-surface-subtle border-line text-ink-muted'
                                      }`}
                                    >
                                      {isPro ? `PRO · ${days} দিন বাকি` : 'META FREE'}
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                        isVideoPro
                                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                                          : 'bg-surface-subtle border-line text-ink-muted'
                                      }`}
                                    >
                                      {isVideoPro ? `VIDEO · ${videoDays} দিন বাকি` : 'VIDEO FREE'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] font-mono text-ink-muted truncate">
                                    {u.email}
                                    {u.lastPassKeyCode ? ` • প্রো কি: ${u.lastPassKeyCode}` : ''}
                                    {u.lastVideoPassKeyCode ? ` • ভিডিও কি: ${u.lastVideoPassKeyCode}` : ''}
                                  </p>
                                  <p className="text-[11px] flex items-center gap-1.5 text-ink-secondary">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        ago.isJustNow
                                          ? 'bg-emerald-500 animate-pulse'
                                          : lastToolLabel
                                            ? 'bg-cyan-500'
                                            : 'bg-ink-muted/40'
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {lastToolLabel
                                        ? `সর্বশেষ কাজ: ${lastToolLabel} · ${ago.label}`
                                        : 'সর্বশেষ কাজ: এখনো কোনো টুলে কাজ রেকর্ড হয়নি'}
                                    </span>
                                  </p>
                                </div>
                              </div>

                              <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-center shrink-0">
                                <p className="text-[9.5px] font-semibold text-cyan-700 dark:text-cyan-300">মোট কাজ</p>
                                <p className="text-sm font-extrabold font-mono tabular-nums text-cyan-800 dark:text-cyan-200">
                                  {u.totalJobsCompleted}
                                </p>
                              </div>
                            </div>

                            {/* Tracked Tools Live Activity & Free Quota Chips */}
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pl-0 sm:pl-11">
                              {toolChips.map((chip) => (
                                <div
                                  key={chip.label}
                                  className={`rounded-lg border px-2 py-1 text-center transition-colors ${
                                    chip.hit
                                      ? 'border-rose-500/50 bg-rose-500/12'
                                      : chip.active
                                        ? chip.amber
                                          ? 'border-amber-500/45 bg-amber-500/10'
                                          : 'border-emerald-500/40 bg-emerald-500/8'
                                        : 'border-line bg-canvas-deep/40 dark:bg-[#0b1022]/65'
                                  }`}
                                >
                                  <p className="text-[9.5px] text-ink-muted truncate">{chip.label}</p>
                                  <p
                                    className={`text-[11px] font-bold font-mono tabular-nums ${
                                      chip.hit
                                        ? 'text-rose-700 dark:text-rose-300'
                                        : chip.amber
                                          ? 'text-amber-700 dark:text-amber-300'
                                          : chip.active
                                            ? 'text-emerald-700 dark:text-emerald-300'
                                            : 'text-ink'
                                    }`}
                                  >
                                    {chip.text}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Active Pro / Video Pro Day Countdown Strip */}
                          {(proCountdown || videoCountdown) && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-0 sm:pl-11">
                              {proCountdown && (
                                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/8 px-3 py-2 space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <span className="font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                                      <Crown className="w-3 h-3" aria-hidden="true" />
                                      মেটাডেটা প্রো কাউনডাউন
                                    </span>
                                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-200 tabular-nums">
                                      {proCountdown.hasStartDate
                                        ? `দিন ${proCountdown.elapsedDays}/${proCountdown.totalDays} · ${proCountdown.remainingDays} দিন বাকি`
                                        : `${proCountdown.remainingDays} দিন বাকি`}
                                    </span>
                                  </div>
                                  {proCountdown.progressPercent !== null && (
                                    <div className="h-1.5 rounded-full bg-emerald-500/15 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all"
                                        style={{ width: `${proCountdown.progressPercent}%` }}
                                      />
                                    </div>
                                  )}
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-ink-muted">
                                    <span>
                                      {proCountdown.startDateLabel
                                        ? `শুরু: ${proCountdown.startDateLabel}`
                                        : 'শুরু: পুরোনো এন্ট্রি'}
                                    </span>
                                    <span>মেয়াদ শেষ: {proCountdown.expiryDateLabel}</span>
                                  </div>
                                </div>
                              )}
                              {videoCountdown && (
                                <div className="rounded-xl border border-amber-500/35 bg-amber-500/8 px-3 py-2 space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <span className="font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                                      <Film className="w-3 h-3" aria-hidden="true" />
                                      ভিডিও প্রো কাউনডাউন
                                    </span>
                                    <span className="font-mono font-bold text-amber-800 dark:text-amber-200 tabular-nums">
                                      {videoCountdown.hasStartDate
                                        ? `দিন ${videoCountdown.elapsedDays}/${videoCountdown.totalDays} · ${videoCountdown.remainingDays} দিন বাকি`
                                        : `${videoCountdown.remainingDays} দিন বাকি`}
                                    </span>
                                  </div>
                                  {videoCountdown.progressPercent !== null && (
                                    <div className="h-1.5 rounded-full bg-amber-500/15 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400 transition-all"
                                        style={{ width: `${videoCountdown.progressPercent}%` }}
                                      />
                                    </div>
                                  )}
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-ink-muted">
                                    <span>
                                      {videoCountdown.startDateLabel
                                        ? `শুরু: ${videoCountdown.startDateLabel}`
                                        : 'শুরু: পুরোনো এন্ট্রি'}
                                    </span>
                                    <span>মেয়াদ শেষ: {videoCountdown.expiryDateLabel}</span>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Bottom Row: Cleanly Grouped Serial Action Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pl-0 sm:pl-11 pt-2 border-t border-line/60">
                            {/* Group 1: Grant Plans */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10.5px] font-semibold text-ink-muted mr-0.5">
                                প্ল্যান দিন:
                              </span>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() =>
                                  void runUserMutation(u.uid, async () => {
                                    try {
                                      await adminGrantUserPro(u.uid, 30, u);
                                      onToast(`${u.email}-কে ৩০ দিনের মেটাডেটা প্রো দেওয়া হয়েছে (আজ থেকে কাউনডাউন শুরু)।`, 'success');
                                      void loadData();
                                    } catch (err) {
                                      onToast(err instanceof Error ? err.message : 'প্রো চালু করা যায়নি।', 'error');
                                    }
                                  })
                                }
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <Crown className="w-3 h-3" aria-hidden="true" />
                                +৩০ দিন প্রো
                              </button>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() =>
                                  void runUserMutation(u.uid, async () => {
                                    try {
                                      await adminGrantUserPro(u.uid, PRO_SIX_MONTH_DAYS, u);
                                      onToast(`${u.email}-কে ৬ মাসের মেটাডেটা প্রো দেওয়া হয়েছে (আজ থেকে কাউনডাউন শুরু)।`, 'success');
                                      void loadData();
                                    } catch (err) {
                                      onToast(err instanceof Error ? err.message : 'প্রো চালু করা যায়নি।', 'error');
                                    }
                                  })
                                }
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-violet-500/15 border border-violet-500/40 text-violet-700 dark:text-violet-300 hover:bg-violet-600 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <Crown className="w-3 h-3" aria-hidden="true" />
                                +৬ মাস প্রো
                              </button>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() =>
                                  void runUserMutation(u.uid, async () => {
                                    try {
                                      await adminGrantUserVideoPro(u.uid, videoDaysNum, u);
                                      onToast(`${u.email}-কে ${videoDaysNum} দিনের ভিডিও প্রো দেওয়া হয়েছে (আজ থেকে কাউনডাউন শুরু)।`, 'success');
                                      void loadData();
                                    } catch (err) {
                                      onToast(err instanceof Error ? err.message : 'ভিডিও প্রো চালু করা যায়নি।', 'error');
                                    }
                                  })
                                }
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500 hover:text-slate-950 text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <Film className="w-3 h-3" aria-hidden="true" />
                                +ভিডিও প্রো
                              </button>
                            </div>

                            {/* Group 2: Manage & Danger Actions */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() =>
                                  void runUserMutation(u.uid, async () => {
                                    try {
                                      await adminResetUserDailyQuota(u.uid);
                                      onToast(`${u.email}-এর আজকের ও মাসিক ভিডিও লিমিট রিসেট হয়েছে।`, 'info');
                                      void loadData();
                                    } catch (err) {
                                      onToast(err instanceof Error ? err.message : 'লিমিট রিসেট করা যায়নি।', 'error');
                                    }
                                  })
                                }
                                className="h-7 px-2.5 rounded-lg bg-surface border border-line text-ink-secondary hover:text-ink hover:border-cyan-400/50 text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-50"
                              >
                                লিমিট রিসেট
                              </button>
                              {isPro && (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() =>
                                    void runUserMutation(u.uid, async () => {
                                      try {
                                        await adminRevokeUserPro(u.uid);
                                        onToast(`${u.email}-এর মেটাডেটা প্রো বন্ধ হয়েছে।`, 'info');
                                        void loadData();
                                      } catch (err) {
                                        onToast(err instanceof Error ? err.message : 'বন্ধ করা যায়নি।', 'error');
                                      }
                                    })
                                  }
                                  className="h-7 px-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                                >
                                  প্রো বন্ধ
                                </button>
                              )}
                              {isVideoPro && (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() =>
                                    void runUserMutation(u.uid, async () => {
                                      try {
                                        await adminRevokeUserVideoPro(u.uid);
                                        onToast(`${u.email}-এর ভিডিও প্রো বন্ধ হয়েছে।`, 'info');
                                        void loadData();
                                      } catch (err) {
                                        onToast(err instanceof Error ? err.message : 'ভিডিও বন্ধ করা যায়নি।', 'error');
                                      }
                                    })
                                  }
                                  className="h-7 px-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                                >
                                  ভিডিও বন্ধ
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => setConfirmAction({ type: 'clear-history', user: u })}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-amber-500/10 border border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-slate-950 text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <Eraser className="w-3 h-3" aria-hidden="true" />
                                হিস্টরি মুছুন
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => setConfirmAction({ type: 'delete-user', user: u })}
                                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-rose-500/15 border border-rose-500/45 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  ডিলিট
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 03: PAYMENT SETTINGS ================= */}
          {tab === 'payment' && (
            <form onSubmit={handleSavePayment} className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Step 01: Mobile Banking Numbers */}
                <section className="rounded-2xl border border-line bg-surface/75 p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-pink-500/15 text-pink-700 dark:text-pink-300 border border-pink-400/35">
                      01
                    </span>
                    <Wallet className="w-4 h-4 text-pink-500 dark:text-pink-400" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-ink">পেমেন্ট নম্বরসমূহ</h3>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-pink-600 dark:text-pink-400 mb-1">
                        বিকাশ নম্বর (bKash)
                      </label>
                      <input
                        type="text"
                        value={bkash}
                        onChange={(e) => setBkash(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/80 px-3.5 py-2.5 text-xs font-mono text-ink focus:border-pink-400/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-orange-600 dark:text-orange-400 mb-1">
                        নগদ নম্বর (Nagad)
                      </label>
                      <input
                        type="text"
                        value={nagad}
                        onChange={(e) => setNagad(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/80 px-3.5 py-2.5 text-xs font-mono text-ink focus:border-orange-400/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-violet-600 dark:text-violet-400 mb-1">
                        রকেট নম্বর (Rocket)
                      </label>
                      <input
                        type="text"
                        value={rocket}
                        onChange={(e) => setRocket(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/80 px-3.5 py-2.5 text-xs font-mono text-ink focus:border-violet-400/60 focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                {/* Step 02 & 03: Pricing Cards Stacked Cleanly */}
                <div className="space-y-4">
                  <section className="rounded-2xl border border-indigo-400/30 bg-indigo-500/8 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-400/35">
                          02
                        </span>
                        <Crown className="w-4 h-4 text-indigo-500 dark:text-indigo-300" aria-hidden="true" />
                        <h3 className="text-sm font-bold text-ink">মেটাডেটা প্রো রেট</h3>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                        {regularPriceNum}৳ / {regularDaysNum} দিন
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      এই প্যাকেজে মেটাডেটা আনলিমিটেড থাকবে এবং মাসে সর্বোচ্চ {quotaSettings.freeMonthlyVideoLimit}টি ভিডিও ফ্রি বানানো যাবে।
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                          প্রো মূল্য (৳)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100000"
                          value={priceBdt}
                          onChange={(e) => setPriceBdt(e.target.value)}
                          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-mono text-ink focus:border-indigo-400/60 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                          মেয়াদ (দিন)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={durationDays}
                          onChange={(e) => setDurationDays(e.target.value)}
                          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-mono text-ink focus:border-indigo-400/60 focus:outline-none"
                        />
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                          03
                        </span>
                        <Film className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <h3 className="text-sm font-bold text-ink">ভিডিও প্রো রেট (Super Pro)</h3>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-amber-800 dark:text-amber-300">
                        {videoPriceNum}৳ / {videoDaysNum} দিন
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      আনলিমিটেড 4K ভিডিও বানানোর আলাদা সাবস্ক্রিপশন মূল্য এখানে নির্ধারণ করুন।
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300 mb-1">
                          ভিডিও মূল্য (৳)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100000"
                          value={videoPriceBdt}
                          onChange={(e) => setVideoPriceBdt(e.target.value)}
                          placeholder={String(PRO_VIDEO_DEFAULT_PRICE_BDT)}
                          className="w-full rounded-xl border border-amber-500/40 bg-surface px-3.5 py-2 text-xs font-mono text-ink focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300 mb-1">
                          মেয়াদ (দিন)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={videoDurationDays}
                          onChange={(e) => setVideoDurationDays(e.target.value)}
                          placeholder={String(PRO_VIDEO_DEFAULT_DAYS)}
                          className="w-full rounded-xl border border-amber-500/40 bg-surface px-3.5 py-2 text-xs font-mono text-ink focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  </section>
                </div>
              </div>

              {/* Step 04: WhatsApp Help & Instructions */}
              <section className="rounded-2xl border border-line bg-surface/75 p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                    04
                  </span>
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-ink">হোয়াটসঅ্যাপ সাপোর্ট ও নির্দেশনা</h3>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                      হোয়াটসঅ্যাপ হেল্প নম্বর (WhatsApp Help)
                    </label>
                    <input
                      type="text"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="যেমন: 017XXXXXXXX অথবা +88017XXXXXXXX"
                      className="w-full rounded-xl border border-emerald-500/40 bg-canvas-deep/45 dark:bg-[#0b1022]/80 px-3.5 py-2.5 text-xs font-mono text-ink focus:border-emerald-400 focus:outline-none"
                    />
                    <p className="text-[11px] text-ink-muted mt-1.5">
                      প্রো ইনফো-এর পাশে থাকা Help বাটন থেকে ইউজাররা সরাসরি এই নম্বরে WhatsApp করতে পারবে।
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink-secondary mb-1">
                      কাস্টমারদের জন্য পেমেন্ট নির্দেশনা / নোট
                    </label>
                    <textarea
                      rows={3}
                      value={contactNote}
                      onChange={(e) => setContactNote(e.target.value)}
                      className="w-full rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0b1022]/80 px-3.5 py-2.5 text-xs text-ink focus:border-cyan-400/60 focus:outline-none"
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
