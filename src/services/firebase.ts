import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

function createResilientAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createResilientAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type AuthErrorHint = 'copy_link' | 'popup_blocked' | 'reset_auth' | null;

const REDIRECT_PENDING_KEY = 'roy-metadata-pro:auth-redirect-pending:v1';
const REDIRECT_PENDING_TTL_MS = 10 * 60 * 1000;

export function markAuthRedirectPending(): void {
  try {
    window.sessionStorage.setItem(REDIRECT_PENDING_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}

export function readAuthRedirectPendingTimestamp(): number | null {
  try {
    const raw = window.sessionStorage.getItem(REDIRECT_PENDING_KEY);
    if (!raw) return null;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || Date.now() - ts > REDIRECT_PENDING_TTL_MS) {
      window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      return null;
    }
    return ts;
  } catch {
    return null;
  }
}

export function clearAuthRedirectPending(): void {
  try {
    window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Detects embedded in-app browsers (Facebook, Messenger, WhatsApp, Instagram,
 * Telegram, TikTok, or generic Android WebView) where Google blocks or bounces OAuth.
 */
export function detectInAppBrowser(): string | null {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
  if (/Messenger|MESSENGER/i.test(ua)) return 'Messenger';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/WhatsApp/i.test(ua)) return 'WhatsApp';
  if (/Telegram/i.test(ua)) return 'Telegram';
  if (/BytedanceWebview|TikTok|musical_ly/i.test(ua)) return 'TikTok';
  if (/Line\//i.test(ua)) return 'LINE';
  if (/; wv\)/i.test(ua)) return 'in-app browser';
  return null;
}

export function isTopLevelWindow(): boolean {
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

export function extractFirebaseAuthCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return '';
}

export function formatFirebaseAuthError(
  err: unknown,
  hostname: string
): { message: string; hint: AuthErrorHint } {
  const code = extractFirebaseAuthCode(err);
  const raw = err instanceof Error ? err.message : '';

  if (code === 'auth/popup-closed-by-user' || raw.includes('popup-closed')) {
    return {
      message: 'লগইন উইন্ডো বন্ধ হয়ে গেছে বা বন্ধ করা হয়েছে। আবার চেষ্টা করুন।',
      hint: null,
    };
  }
  if (code === 'auth/cancelled-popup-request') {
    return {
      message: 'আগের লগইন চেষ্টা বাতিল হয়েছে। অনুগ্রহ করে আবার ক্লিক করুন।',
      hint: null,
    };
  }
  if (
    code === 'auth/popup-blocked' ||
    raw.includes('popup-blocked') ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return {
      message:
        'ব্রাউজার Google লগইন পপ-আপ ব্লক করেছে। পপ-আপ Allow করে আবার চেষ্টা করুন, অথবা নিচের Redirect অপশন ব্যবহার করুন।',
      hint: isTopLevelWindow() && !detectInAppBrowser() ? 'popup_blocked' : 'copy_link',
    };
  }
  if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
    return {
      message: `এই ডোমেইনটি (${hostname}) Firebase Auth Authorized Domains-এ যুক্ত নেই। Firebase Console থেকে ডোমেইনটি অনুমোদন করুন।`,
      hint: null,
    };
  }
  if (code === 'auth/missing-initial-state' || code === 'auth/web-storage-unsupported') {
    return {
      message:
        'ব্রাউজারের কুকি বা স্টোরেজ ব্লক থাকায় লগইন সম্পন্ন হয়নি। দয়া করে কুকি/স্টোরেজ Allow করুন অথবা সরাসরি Chrome ব্রাউজারে লিংকটি খুলুন।',
      hint: 'copy_link',
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      message: 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ চেক করে আবার চেষ্টা করুন।',
      hint: null,
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      message: 'অনেকবার চেষ্টা করা হয়েছে। কয়েক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।',
      hint: null,
    };
  }
  if (code === 'auth/user-disabled') {
    return {
      message: 'এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। অ্যাডমিনের সাথে যোগাযোগ করুন।',
      hint: null,
    };
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return {
      message: 'এই ইমেইলে অন্যভাবে অ্যাকাউন্ট খোলা আছে। একই Google অ্যাকাউন্ট দিয়ে চেষ্টা করুন।',
      hint: null,
    };
  }
  if (code === 'auth/internal-error') {
    return {
      message:
        'Google লগইনে সাময়িক সমস্যা হয়েছে। নিচের রিসেট বাটনে ক্লিক করে অথবা Chrome ব্রাউজারে খুলে আবার চেষ্টা করুন।',
      hint: 'reset_auth',
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/credential-already-in-use') {
    return {
      message: 'লগইন সেশনটি মেয়াদোত্তীর্ণ হয়েছে। রিসেট করে আবার Google দিয়ে লগইন করুন।',
      hint: 'reset_auth',
    };
  }
  return {
    message: raw
      ? `লগইন সম্পন্ন হয়নি (${raw})। আবার চেষ্টা করুন।`
      : 'লগইন সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
    hint: 'reset_auth',
  };
}

/**
 * Clears only Firebase auth state keys from local/session storage so user drafts
 * (roy-metadata-pro:*) remain untouched when recovering from a stuck login loop.
 */
export function clearStaleFirebaseAuthStorage(): void {
  try {
    const cleanStorage = (store: Storage) => {
      const toRemove: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key && (key.startsWith('firebase:') || key === REDIRECT_PENDING_KEY)) {
          toRemove.push(key);
        }
      }
      toRemove.forEach((key) => store.removeItem(key));
    };
    cleanStorage(window.sessionStorage);
    cleanStorage(window.localStorage);
  } catch {
    // Ignore storage access errors
  }
}

export const ADMIN_EMAIL = 'royutpol3@gmail.com';
export const FREE_DAILY_METADATA_LIMIT = 5;
export const FREE_DAILY_PROMPT_LIMIT = 5;
export const FREE_DAILY_TRACKER_LIMIT = 1;
export const FREE_DAILY_TRENDS_LIMIT = 1;
export const DAILY_FREE_LIMIT = FREE_DAILY_METADATA_LIMIT;
export const MONTHLY_FREE_VIDEO_LIMIT = 5;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
