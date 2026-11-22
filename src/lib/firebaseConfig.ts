/**
 * ============================================================================
 * Memento — Client-Side Firebase Configuration & Identity Gateway
 * Tagline: "Re-live your memories through a different lens"
 * ============================================================================
 * 
 * Architecture Overview:
 * This module configures the client-side Firebase Web SDK (v13+ modular API):
 * 
 * 1. Client-Side Authentication:
 *    - Provides Google Sign-In via `signInWithPopup(auth, googleProvider)` and
 *      email/password authentication (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`).
 *    - Configures GoogleAuthProvider with `prompt: 'select_account'` so multi-account users can
 *      explicitly choose their account on login.
 *    - Automatically handles session persistence and triggers `onAuthStateChanged` callbacks.
 * 
 * 2. Secure Token Exchange (Zero Secret Exposure):
 *    - Exposes `getCurrentIdToken()`, which extracts the short-lived, cryptographically signed
 *      Firebase ID Token from the client auth session.
 *    - The frontend passes this token in `Authorization: Bearer <token>` on all requests to
 *      `server.ts`, where `firebase-admin` verifies it server-side.
 *    - Client code NEVER has access to the Firebase Admin service account key or raw database credentials.
 * 
 * 3. Quota Inspection:
 *    - Exposes `fetchUserQuota()`, communicating with `/api/status` to sync live remaining
 *      demo message credits against the server-side Cloud Firestore quota record.
 * ============================================================================
 */

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  getAdditionalUserInfo,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  type User,
  type Auth,
  type UserCredential
} from 'firebase/auth';

const isWebHosting = typeof window !== 'undefined' && window.location.hostname.endsWith('.web.app');

// Real Firebase Web SDK Configuration from environment variables
// Note: When running on Firebase Hosting (*.web.app), we use window.location.hostname as the authDomain
// to enable same-origin /__/auth/handler redirects, preventing Safari ITP and Chrome third-party cookie loss.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: isWebHosting
    ? window.location.hostname
    : (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'memento-7d7c1.firebaseapp.com'),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'memento-7d7c1',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'memento-7d7c1.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '549440688582',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:549440688582:web:02e9bdc14c63bcb7bfe2c7',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-PH26322477'
};

export const isFirebaseConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
  !import.meta.env.VITE_FIREBASE_API_KEY.includes('MockKey') &&
  !import.meta.env.VITE_FIREBASE_API_KEY.includes('MY_FIREBASE')
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;

try {
  if (getApps().length === 0) {
    app = initializeApp(firebaseConfig);
  } else {
    app = getApp();
  }
  auth = getAuth(app);
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({
    prompt: 'select_account'
  });
} catch (err) {
  console.error('Firebase Web App initialization error:', err);
}

export { app, auth, db, googleProvider };
export {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  getAdditionalUserInfo,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  type User
};

let cachedRedirectPromise: Promise<UserCredential | null> | null = null;
export function getRedirectResultOnce(): Promise<UserCredential | null> {
  if (!auth) return Promise.resolve(null);
  if (!cachedRedirectPromise) {
    cachedRedirectPromise = getRedirectResult(auth);
  }
  return cachedRedirectPromise;
}

export function createGoogleProvider(loginHint?: string): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  const customParams: Record<string, string> = { prompt: 'select_account' };
  if (loginHint) {
    customParams.login_hint = loginHint;
  }
  provider.setCustomParameters(customParams);
  return provider;
}

export interface KnownAccount {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
  provider: 'google' | 'password';
  lastUsedAt: string;
}

const KNOWN_ACCOUNTS_STORAGE_KEY = 'memento_known_accounts';

export function getKnownAccounts(): KnownAccount[] {
  try {
    const raw = localStorage.getItem(KNOWN_ACCOUNTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage parse error
  }
  return [];
}

export function upsertKnownAccount(account: KnownAccount): void {
  try {
    const accounts = getKnownAccounts();
    const normEmail = (account.email || '').trim().toLowerCase();
    const filtered = accounts.filter((a) => {
      if (a.uid === account.uid) return false;
      if (normEmail && (a.email || '').trim().toLowerCase() === normEmail) return false;
      return true;
    });
    filtered.unshift({
      ...account,
      lastUsedAt: account.lastUsedAt || new Date().toISOString()
    });
    localStorage.setItem(KNOWN_ACCOUNTS_STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore storage write error
  }
}

export function removeKnownAccount(uid: string): void {
  try {
    const accounts = getKnownAccounts().filter((a) => a.uid !== uid);
    localStorage.setItem(KNOWN_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage write error
  }
}

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  provider?: 'google' | 'password';
  isMockUser?: boolean;
}

export function detectAuthProvider(fbUser: User): 'google' | 'password' {
  if (fbUser.providerData?.some((p) => p.providerId === 'google.com')) {
    return 'google';
  }
  return 'password';
}

const USER_STORAGE_KEY = 'memento_authenticated_user';

export const getStoredMockUser = (): AppUser | null => {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // Ignore storage parse errors
  }
  return null;
};

export const setStoredMockUser = (user: AppUser | null) => {
  try {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
};

/**
 * Returns the current authenticated user's Firebase ID token for authenticating backend requests
 */
export async function getCurrentIdToken(): Promise<string | null> {
  if (!auth || !auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Fetches the user's demo message quota from the server/Firestore
 */
export async function fetchUserQuota(): Promise<{
  authenticated: boolean;
  messageCount: number;
  maxMessages: number;
  remaining: number;
  limitReached: boolean;
}> {
  const token = await getCurrentIdToken();
  try {
    const res = await fetch('/api/status', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (res.ok) {
      const data = await res.json();
      const messageCount = typeof data.messageCount === 'number' ? data.messageCount : 0;
      const maxMessages = typeof data.maxMessages === 'number' ? data.maxMessages : (data.maxDemoMessages ?? 50);
      const remaining = typeof data.remaining === 'number' ? data.remaining : Math.max(0, maxMessages - messageCount);
      return {
        authenticated: Boolean(token),
        messageCount,
        maxMessages,
        remaining,
        limitReached: messageCount >= maxMessages
      };
    }
  } catch (e) {
    console.warn('Failed to fetch user quota from server:', e);
  }
  return { authenticated: Boolean(token), messageCount: 0, maxMessages: 50, remaining: 50, limitReached: false };
}
