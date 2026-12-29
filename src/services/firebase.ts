import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type AuthErrorHint = 'copy_link' | null;

const LEGACY_REDIRECT_PENDING_KEY = 'roy-metadata-pro:auth-redirect-pending:v1';

export function clearLegacyAuthRedirectFlag(): void {
  try {
    window.sessionStorage.removeItem(LEGACY_REDIRECT_PENDING_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Detects embedded in-app browsers (Facebook, Messenger, WhatsApp, Instagram,
 * Telegram, TikTok, or generic Android WebView) where Google blocks OAuth.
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
      message: 'লগইন উইন্ডো বন্ধ হয়ে গেছে। আবার বাটনে ক্লিক করে Google অ্যাকাউন্ট সিলেক্ট করুন।',
      hint: null,
    };
  }
  if (code === 'auth/cancelled-popup-request') {
    return {
      message: 'লগইনটি বাতিল হয়েছে। অনুগ্রহ করে আবার ক্লিক করুন।',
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
        'ব্রাউজার পপ-আপ ব্লক করেছে। অ্যাড্রেস বারের ডান পাশ থেকে Pop-up Allow করে আবার ক্লিক করুন।',
      hint: detectInAppBrowser() ? 'copy_link' : null,
    };
  }
  if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
    return {
      message: `এই ডোমেইনটি (${hostname}) Firebase Auth Authorized Domains-এ যুক্ত নেই।`,
      hint: null,
    };
  }
  if (code === 'auth/missing-initial-state' || code === 'auth/web-storage-unsupported') {
    return {
      message: 'ব্রাউজারের কুকি/স্টোরেজ Allow করে অথবা Chrome ব্রাউজারে খুলে আবার চেষ্টা করুন।',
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
      message: 'অনেকবার চেষ্টা করা হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।',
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
      message: 'একই Google অ্যাকাউন্ট দিয়ে আবার চেষ্টা করুন।',
      hint: null,
    };
  }
  return {
    message: 'লগইন সম্পন্ন হয়নি। দয়া করে আবার চেষ্টা করুন।',
    hint: null,
  };
}

export const ADMIN_EMAIL = 'royutpol3@gmail.com';
export const FREE_DAILY_METADATA_LIMIT = 5;
export const FREE_DAILY_PROMPT_LIMIT = 5;
export const FREE_DAILY_TRACKER_LIMIT = 5;
export const FREE_DAILY_TRENDS_LIMIT = 5;
export const FREE_DAILY_CHECKER_LIMIT = 5;
export const DAILY_FREE_LIMIT = FREE_DAILY_METADATA_LIMIT;
export const MONTHLY_FREE_VIDEO_LIMIT = 3;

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
