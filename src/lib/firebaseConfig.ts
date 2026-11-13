/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  type User,
  type Auth
} from 'firebase/auth';

// Real Firebase Web SDK Configuration from environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'memento-7d7c1.firebaseapp.com',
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
let googleProvider: GoogleAuthProvider | null = null;

try {
  if (getApps().length === 0) {
    app = initializeApp(firebaseConfig);
  } else {
    app = getApp();
  }
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({
    prompt: 'select_account'
  });
} catch (err) {
  console.error('Firebase Web App initialization error:', err);
}

export { app, auth, googleProvider };
export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  type User
};

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isMockUser?: boolean;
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
    const res = await fetch('/api/user-quota', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.warn('Failed to fetch user quota from server:', e);
  }
  return { authenticated: Boolean(token), messageCount: 0, maxMessages: 10, remaining: 10, limitReached: false };
}
