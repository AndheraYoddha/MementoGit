/**
 * =================================================================================================
 * Memento — Authentication & Identity Management Modal (Login.tsx)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * Provides the secure user authentication portal for Memento V4:
 * 1. Account Chooser for Returning Users: Instant access with active session confirmation,
 *    password pre-fill, and Google OAuth account hint. Zero flicker on initial load.
 * 2. Pre-Auth 18+ Legal Consent Gate: Mandatory consent screen with ToS & Privacy Policy links
 *    strictly before any Sign-Up credentials or SSO buttons appear.
 * 3. Zero-Leak Google Sign-In Gate: Deletes unconsented user ID from Firebase Auth immediately
 *    if the user cancels or presses Escape.
 * 4. Stale Account Self-Healing: Purges disabled, deleted, or invalid accounts from localStorage
 *    automatically and falls back to standard sign-in if no accounts remain.
 * 5. Dynamic Responsive Scaling: Beautifully proportioned across devices from mobile to 4K displays.
 * =================================================================================================
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  X
} from 'lucide-react';
import { doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
import {
  auth,
  db,
  createGoogleProvider,
  getKnownAccounts,
  upsertKnownAccount,
  removeKnownAccount,
  detectAuthProvider,
  signInWithPopup,
  getAdditionalUserInfo,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  setStoredMockUser,
  type AppUser,
  type User,
  type KnownAccount
} from '../lib/firebaseConfig';
import { LegalDocs, type LegalDocTab } from './LegalDocs';

interface LoginProps {
  onLoginSuccess: (user: AppUser) => void;
  onContinueAsGuest?: () => void;
  knownAccounts?: KnownAccount[];
  activeFirebaseUser?: User | null;
  onConfirmExistingSession?: (user: AppUser) => void;
  onRemoveAccount?: (uid: string) => void;
  onNavigate?: (path: string) => void;
}

export const Login: React.FC<LoginProps> = ({
  onLoginSuccess,
  knownAccounts,
  activeFirebaseUser,
  onConfirmExistingSession,
  onRemoveAccount,
  onNavigate
}) => {
  const onLoginSuccessRef = useRef(onLoginSuccess);
  useEffect(() => {
    onLoginSuccessRef.current = onLoginSuccess;
  }, [onLoginSuccess]);

  const passwordInputRef = useRef<HTMLInputElement>(null);

  const handleNavigate = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else if (typeof window !== 'undefined') {
      window.history.pushState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const [accountsList, setAccountsList] = useState<KnownAccount[]>(() => {
    return knownAccounts && knownAccounts.length > 0 ? knownAccounts : getKnownAccounts();
  });

  useEffect(() => {
    if (knownAccounts) {
      setAccountsList(knownAccounts);
    }
  }, [knownAccounts]);

  const [isAddingNewAccount, setIsAddingNewAccount] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [signUpConsentApproved, setSignUpConsentApproved] = useState(false);
  const [hasConsented, setHasConsented] = useState(false);

  // Pre-SSO Google Consent Gate state (required before invoking signInWithPopup)
  const [isPreGoogleConsentOpen, setIsPreGoogleConsentOpen] = useState(false);
  const [preGoogleConsentChecked, setPreGoogleConsentChecked] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoadingGoogle, setIsLoadingGoogle] = useState(false);
  const [isLoadingEmail, setIsLoadingEmail] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const [legalDocModal, setLegalDocModal] = useState<LegalDocTab | null>(null);

  // Google SSO new user consent gate state (Sign-In tab safety net)
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState<{ user: User; appUser: AppUser } | null>(null);
  const [googleConsentChecked, setGoogleConsentChecked] = useState(false);
  const [isSavingGoogleConsent, setIsSavingGoogleConsent] = useState(false);

  // Forgot password modal state
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetStatus, setResetStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const clearMessages = () => {
    setErrorMessage(null);
    setSuccessNotice(null);
  };

  const handleRemoveAccount = (uid: string) => {
    if (onRemoveAccount) {
      onRemoveAccount(uid);
    } else {
      removeKnownAccount(uid);
    }
    const remaining = getKnownAccounts();
    setAccountsList(remaining);
    if (remaining.length === 0) {
      setIsAddingNewAccount(false);
    }
  };

  /**
   * Helper to verify if a user needs to accept the 18+ and ToS/Privacy consent.
   * Registered users with consentAcceptedAt or existing profiles in users/{uid}/profiles are treated as already registered.
   */
  const checkUserNeedsConsent = async (uid: string, isNewUserFromAuth?: boolean): Promise<boolean> => {
    if (!db) return false;
    try {
      const userDocRef = doc(db, 'users', uid);
      const userDocSnap = await getDoc(userDocRef);
      if (userDocSnap.exists()) {
        const data = userDocSnap.data();
        if (data?.consentAcceptedAt) {
          return false;
        }
      }

      // Check if user already has profiles (treat existing testers as already registered)
      const profilesSnap = await getDocs(collection(db, 'users', uid, 'profiles'));
      if (!profilesSnap.empty) {
        await setDoc(userDocRef, {
          consentAcceptedAt: new Date().toISOString(),
          termsVersion: '4.0.0'
        }, { merge: true }).catch(() => {});
        return false;
      }

      if (isNewUserFromAuth) {
        return true;
      }

      if (!userDocSnap.exists() || !userDocSnap.data()?.consentAcceptedAt) {
        return true;
      }

      return false;
    } catch (err) {
      console.warn('Error checking user consent in Firestore:', err);
      if (isNewUserFromAuth === false) {
        return false;
      }
      return Boolean(isNewUserFromAuth);
    }
  };

  // Google SSO Consent Decline Handler (Zero-Leak: permanently deletes unconsented Firebase Auth user)
  const handleDeclineGoogleConsent = async () => {
    setIsSavingGoogleConsent(false);
    setGoogleConsentChecked(false);
    if (pendingGoogleAuth) {
      try {
        await pendingGoogleAuth.user.delete();
      } catch (delErr) {
        console.warn('Failed to delete unconsented user from Firebase Auth:', delErr);
      }
    }
    if (auth) {
      try {
        await signOut(auth);
      } catch (err) {
        console.warn('Sign out on decline error:', err);
      }
    }
    setPendingGoogleAuth(null);
  };

  // Google SSO Consent Acceptance Handler
  const handleAcceptGoogleConsent = async () => {
    if (!pendingGoogleAuth || !googleConsentChecked) return;
    setIsSavingGoogleConsent(true);

    try {
      if (db) {
        await setDoc(doc(db, 'users', pendingGoogleAuth.user.uid), {
          consentAcceptedAt: new Date().toISOString(),
          termsVersion: '4.0.0'
        }, { merge: true });
      }
      upsertKnownAccount({
        uid: pendingGoogleAuth.user.uid,
        email: pendingGoogleAuth.user.email || '',
        displayName: pendingGoogleAuth.user.displayName,
        photoURL: pendingGoogleAuth.user.photoURL,
        provider: 'google',
        lastUsedAt: new Date().toISOString()
      });
      setStoredMockUser(pendingGoogleAuth.appUser);
      onLoginSuccessRef.current(pendingGoogleAuth.appUser);
      setPendingGoogleAuth(null);
    } catch (err) {
      console.error('Failed to save consent on users/{uid}:', err);
      setErrorMessage('Failed to save your agreement. Please try again.');
    } finally {
      setIsSavingGoogleConsent(false);
    }
  };

  // Escape key global listener for all modals and gates
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (legalDocModal) {
          setLegalDocModal(null);
        } else if (isPreGoogleConsentOpen) {
          setIsPreGoogleConsentOpen(false);
          setPreGoogleConsentChecked(false);
        } else if (isForgotPasswordOpen) {
          setIsForgotPasswordOpen(false);
        } else if (pendingGoogleAuth) {
          handleDeclineGoogleConsent();
        } else if (isSignUp) {
          setIsSignUp(false);
          setSignUpConsentApproved(false);
          setHasConsented(false);
          setPreGoogleConsentChecked(false);
          setIsPreGoogleConsentOpen(false);
          clearMessages();
        } else if (isAddingNewAccount && accountsList.length > 0) {
          setIsAddingNewAccount(false);
          setPreGoogleConsentChecked(false);
          setIsPreGoogleConsentOpen(false);
          clearMessages();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [legalDocModal, isPreGoogleConsentOpen, isForgotPasswordOpen, pendingGoogleAuth, isSignUp, isAddingNewAccount, accountsList.length]);

  // Account Chooser Card Selection Handler
  const handleSelectAccount = async (acc: KnownAccount) => {
    clearMessages();

    if (activeFirebaseUser?.uid === acc.uid) {
      const appUser: AppUser = {
        uid: acc.uid,
        email: acc.email,
        displayName: acc.displayName || acc.email.split('@')[0] || 'Memento User',
        photoURL: acc.photoURL,
        provider: acc.provider || detectAuthProvider(activeFirebaseUser),
        isMockUser: false
      };
      try {
        await activeFirebaseUser.getIdToken(true);
        upsertKnownAccount({
          ...acc,
          lastUsedAt: new Date().toISOString()
        });
        if (onConfirmExistingSession) {
          onConfirmExistingSession(appUser);
        } else {
          onLoginSuccessRef.current(appUser);
        }
        return;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
          handleRemoveAccount(acc.uid);
          setErrorMessage('Account was not found or has been disabled. It has been removed from saved accounts.');
          if (auth) {
            try { await signOut(auth); } catch {}
          }
          return;
        }
        // If token expired, network error, or anything else, DO NOT remove account.
        // Fall through to re-authentication below.
      }
    }

    if (acc.provider === 'google') {
      setIsLoadingGoogle(true);
      if (!auth) {
        setErrorMessage('Firebase Authentication service is initializing.');
        setIsLoadingGoogle(false);
        return;
      }
      try {
        const provider = createGoogleProvider(acc.email);
        const result = await signInWithPopup(auth, provider);
        const fbUser = result.user;
        const appUser: AppUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Memento User',
          photoURL: fbUser.photoURL,
          provider: 'google',
          isMockUser: false
        };
        const isNewUser = getAdditionalUserInfo(result)?.isNewUser;
        const needsConsent = await checkUserNeedsConsent(fbUser.uid, isNewUser);
        if (needsConsent) {
          setPendingGoogleAuth({ user: fbUser, appUser });
          return;
        }
        upsertKnownAccount({
          uid: fbUser.uid,
          email: fbUser.email || '',
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
          provider: 'google',
          lastUsedAt: new Date().toISOString()
        });
        setStoredMockUser(appUser);
        onLoginSuccessRef.current(appUser);
      } catch (err: unknown) {
        console.error('Account selector Google sign in error:', err);
        const code = (err as { code?: string })?.code;
        if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
          handleRemoveAccount(acc.uid);
          setErrorMessage('Account was not found or has been disabled. It has been removed from saved accounts.');
        } else if (code === 'auth/popup-closed-by-user') {
          setErrorMessage('Sign-in popup was closed.');
        } else if (code === 'auth/popup-blocked') {
          setErrorMessage('Popup was blocked by your browser. Please allow popups for this site.');
        } else {
          setErrorMessage((err as Error).message || 'Failed to sign in with selected account.');
        }
      } finally {
        setIsLoadingGoogle(false);
      }
      return;
    }

    // Password provider: pre-fill email, switch to Sign-In form, and focus password field
    setIsAddingNewAccount(true);
    setIsSignUp(false);
    setEmail(acc.email);
    setPassword('');
    setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 100);
  };

  // Pre-SSO Google Consent Handlers
  const handleGoogleButtonClick = () => {
    clearMessages();
    if (signUpConsentApproved) {
      executeGoogleSignIn(true);
    } else {
      setPreGoogleConsentChecked(false);
      setIsPreGoogleConsentOpen(true);
    }
  };

  const handleCancelPreGoogleConsent = () => {
    setIsPreGoogleConsentOpen(false);
    setPreGoogleConsentChecked(false);
  };

  const handleAcceptPreGoogleConsent = () => {
    setIsPreGoogleConsentOpen(false);
    // Synchronously execute Google Sign-In inside user-activated click event
    executeGoogleSignIn(true);
  };

  // Google Sign-In Executor (Popup)
  const executeGoogleSignIn = async (userHasPreConsented: boolean = false) => {
    clearMessages();
    setIsLoadingGoogle(true);

    if (!auth) {
      setErrorMessage('Firebase Authentication service is initializing. Please refresh and try again.');
      setIsLoadingGoogle(false);
      return;
    }

    try {
      const provider = createGoogleProvider();
      const result = await signInWithPopup(auth, provider);
      const fbUser = result.user;
      const appUser: AppUser = {
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Memento User',
        photoURL: fbUser.photoURL,
        provider: 'google',
        isMockUser: false
      };

      const hasConsentedFlag = userHasPreConsented || signUpConsentApproved || preGoogleConsentChecked;

      if (hasConsentedFlag) {
        if (db) {
          try {
            await setDoc(doc(db, 'users', fbUser.uid), {
              consentAcceptedAt: new Date().toISOString(),
              termsVersion: '4.0.0'
            }, { merge: true });
          } catch (consentErr) {
            console.warn('Failed to record consent in Firestore:', consentErr);
          }
        }
        upsertKnownAccount({
          uid: fbUser.uid,
          email: fbUser.email || '',
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
          provider: 'google',
          lastUsedAt: new Date().toISOString()
        });
        setStoredMockUser(appUser);
        onLoginSuccessRef.current(appUser);
        return;
      }

      // Safety net fallback
      const isNewUser = getAdditionalUserInfo(result)?.isNewUser;
      const needsConsent = await checkUserNeedsConsent(fbUser.uid, isNewUser);

      if (needsConsent) {
        setPendingGoogleAuth({ user: fbUser, appUser });
        return;
      }

      upsertKnownAccount({
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName,
        photoURL: fbUser.photoURL,
        provider: 'google',
        lastUsedAt: new Date().toISOString()
      });

      setStoredMockUser(appUser);
      onLoginSuccessRef.current(appUser);
    } catch (err: unknown) {
      console.error('Firebase Google Sign-In Error:', err);
      const code = (err as { code?: string })?.code;
      const currentHost = window.location.hostname;

      if (code === 'auth/popup-closed-by-user') {
        setErrorMessage('Sign-in popup was closed before completing, or was blocked by browser privacy/cookie settings.');
      } else if (code === 'auth/cancelled-popup-request') {
        setErrorMessage('Sign-in process was cancelled.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage('Pop-up window was blocked by your browser. Please allow popups for this site.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMessage(`Domain "${currentHost}" is not authorized in Firebase. Please add "${currentHost}" in Firebase Console > Authentication > Settings > Authorized domains.`);
      } else {
        setErrorMessage(`Firebase Auth error (${code || 'unknown'}): ${(err as Error).message || 'Sign in failed'}`);
      }
    } finally {
      setIsLoadingGoogle(false);
    }
  };

  // Email / Password Sign In or Sign Up
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    if (!auth) {
      setErrorMessage('Firebase service is not available.');
      return;
    }

    setIsLoadingEmail(true);

    try {
      if (isSignUp) {
        if (!signUpConsentApproved) {
          setErrorMessage('Please agree to terms and age verification before creating an account.');
          setIsLoadingEmail(false);
          return;
        }

        const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const fbUser = userCredential.user;

        if (db) {
          try {
            await setDoc(doc(db, 'users', fbUser.uid), {
              consentAcceptedAt: new Date().toISOString(),
              termsVersion: '4.0.0'
            }, { merge: true });
          } catch (consentErr) {
            console.warn('Failed to record consent in Firestore:', consentErr);
          }
        }

        const appUser: AppUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || email.split('@')[0] || 'Memento User',
          photoURL: fbUser.photoURL,
          provider: 'password',
          isMockUser: false
        };

        upsertKnownAccount({
          uid: fbUser.uid,
          email: fbUser.email || email.trim(),
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
          provider: 'password',
          lastUsedAt: new Date().toISOString()
        });

        setStoredMockUser(appUser);
        onLoginSuccessRef.current(appUser);
      } else {
        const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
        const fbUser = userCredential.user;
        const appUser: AppUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || email.split('@')[0] || 'Memento User',
          photoURL: fbUser.photoURL,
          provider: 'password',
          isMockUser: false
        };

        upsertKnownAccount({
          uid: fbUser.uid,
          email: fbUser.email || email.trim(),
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
          provider: 'password',
          lastUsedAt: new Date().toISOString()
        });

        setStoredMockUser(appUser);
        onLoginSuccessRef.current(appUser);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/user-disabled') {
        const existing = accountsList.find(a => a.email.toLowerCase() === email.trim().toLowerCase());
        if (existing) {
          handleRemoveAccount(existing.uid);
        }
        setErrorMessage('This account has been disabled.');
      } else if (code === 'auth/user-not-found') {
        setErrorMessage('No account found with this email. Check your credentials or sign up.');
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setErrorMessage('Invalid email or password. Check your credentials or create an account.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMessage('An account already exists with this email. Please sign in instead.');
      } else if (code === 'auth/invalid-email') {
        setErrorMessage('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMessage('Too many failed attempts. Please wait a few moments and try again.');
      } else {
        setErrorMessage((err as Error).message || 'Authentication failed. Please verify your credentials.');
      }
    } finally {
      setIsLoadingEmail(false);
    }
  };

  // Password reset handler
  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      setResetStatus({ type: 'error', message: 'Please enter your email address.' });
      return;
    }

    if (!auth) {
      setResetStatus({ type: 'error', message: 'Firebase service not initialized.' });
      return;
    }

    setIsSendingReset(true);
    setResetStatus(null);

    try {
      await sendPasswordResetEmail(auth, resetEmail.trim());
      setResetStatus({
        type: 'success',
        message: 'Password reset instructions have been sent to your email.'
      });
    } catch (err: unknown) {
      setResetStatus({
        type: 'error',
        message: (err as Error).message || 'Could not send reset email. Verify your email address.'
      });
    } finally {
      setIsSendingReset(false);
    }
  };

  // Account Chooser Screen: strictly for returning users with saved accounts
  const showAccountChooser = accountsList.length > 0 && !isAddingNewAccount && !isSignUp;

  return (
    <div className="min-h-screen bg-white text-gray-900 flex flex-col justify-between selection:bg-gray-200 selection:text-gray-900">
      {/* Top micro bar with fluid dynamic scaling */}
      <header className="w-full border-b border-gray-100 bg-white shrink-0">
        <div className="py-3.5 sm:py-4 px-4 sm:px-8 lg:px-12 max-w-[1920px] mx-auto w-full flex items-center justify-between text-xs sm:text-sm lg:text-base text-gray-500">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <img
              src="/logo.png"
              alt="Memento Logo"
              className="h-8 w-8 sm:h-9 sm:w-9 lg:h-10 lg:w-10 object-contain drop-shadow-sm shrink-0"
            />
            <span className="text-lg sm:text-xl lg:text-2xl font-bold tracking-tight bg-gradient-to-r from-[#F43F5E] via-[#D946EF] to-[#9333EA] bg-clip-text text-transparent">
              Memento
            </span>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            <nav className="hidden sm:flex items-center gap-2.5 text-xs text-gray-500">
              <button
                type="button"
                onClick={() => handleNavigate('/about')}
                className="hover:text-gray-900 transition cursor-pointer"
              >
                About
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => handleNavigate('/faq')}
                className="hover:text-gray-900 transition cursor-pointer"
              >
                FAQ
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => handleNavigate('/support')}
                className="hover:text-gray-900 transition cursor-pointer"
              >
                Support
              </button>
            </nav>
            <span className="hidden sm:inline text-gray-300">|</span>
            <span className="hidden sm:inline text-gray-400 text-xs sm:text-sm lg:text-base">
              PoC Tester Access
            </span>
            <span className="px-2.5 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-mono bg-gray-100 text-gray-700 border border-gray-200">
              PWA v1.0
            </span>
          </div>
        </div>
      </header>

      {/* Main Centered Auth Panel */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8 my-auto">
        <div className="w-full max-w-[420px] sm:max-w-[440px] lg:max-w-[480px] 2xl:max-w-[520px] rounded-2xl bg-[#ffffff] sm:bg-[#f7f7f8] sm:border sm:border-gray-200/90 p-6 sm:p-8 lg:p-10 sm:shadow-xs transition">
          {/* Back to accounts button if returning user clicked + Add another account */}
          {accountsList.length > 0 && (isAddingNewAccount || isSignUp) && (
            <div className="mb-4 text-left">
              <button
                type="button"
                onClick={() => {
                  setIsAddingNewAccount(false);
                  setIsSignUp(false);
                  setSignUpConsentApproved(false);
                  setHasConsented(false);
                  setPreGoogleConsentChecked(false);
                  setIsPreGoogleConsentOpen(false);
                  clearMessages();
                }}
                className="text-xs sm:text-sm text-gray-500 hover:text-gray-900 flex items-center gap-1.5 transition cursor-pointer"
              >
                <span>&larr; Back to accounts</span>
              </button>
            </div>
          )}

          {/* 1. Branding Hero Header */}
          <div className="text-center space-y-2 mb-7 lg:mb-8">
            <div className="inline-flex items-center justify-center mb-1">
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="w-14 h-14 sm:w-16 sm:h-16 lg:w-20 lg:h-20 object-contain drop-shadow-sm"
              />
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-gray-900">
              {showAccountChooser ? (
                'Choose an account'
              ) : (
                <>
                  Welcome to{' '}
                  <span className="bg-gradient-to-r from-[#F43F5E] via-[#D946EF] to-[#9333EA] bg-clip-text text-transparent">
                    Memento
                  </span>
                </>
              )}
            </h1>
            <p className="text-xs sm:text-sm lg:text-[15px] text-gray-500 max-w-xs sm:max-w-sm mx-auto leading-relaxed">
              {showAccountChooser
                ? 'to continue to Memento'
                : 'Re-live your memories through a different lens'}
            </p>
          </div>

          {/* Error Message Toast/Alert */}
          {errorMessage && (
            <div className="mb-5 p-3 rounded-xl bg-red-50 border border-red-200/80 text-xs sm:text-sm text-red-700 flex items-start gap-2.5 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-400 hover:text-red-700 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Success Message Alert */}
          {successNotice && (
            <div className="mb-5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800 flex items-start gap-2.5 animate-in fade-in duration-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{successNotice}</div>
            </div>
          )}

          {/* View A: Select Account View for Returning Users */}
          {showAccountChooser ? (
            <div className="space-y-3">
              <div className="space-y-2.5 mb-4">
                {accountsList.map((acc) => {
                  const isActive = activeFirebaseUser?.uid === acc.uid;
                  return (
                    <div
                      key={acc.uid}
                      onClick={() => handleSelectAccount(acc)}
                      className={`group flex items-center justify-between p-3.5 rounded-xl border transition cursor-pointer ${
                        isActive
                          ? 'bg-white border-emerald-400 shadow-xs ring-1 ring-emerald-200'
                          : 'bg-white hover:bg-gray-50 border-gray-200 text-gray-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {acc.photoURL ? (
                          <img
                            src={acc.photoURL}
                            alt={acc.displayName || acc.email}
                            className="w-10 h-10 rounded-full object-cover border border-gray-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 font-semibold flex items-center justify-center text-sm shrink-0 border border-purple-200">
                            {(acc.displayName || acc.email)[0].toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-gray-900 truncate">
                              {acc.displayName || acc.email.split('@')[0]}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200 capitalize">
                              {acc.provider === 'google' ? 'Google' : 'Email'}
                            </span>
                            {isActive && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] sm:text-xs text-gray-500 truncate mt-0.5">{acc.email}</p>
                        </div>
                      </div>

                      {/* Remove (X) button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveAccount(acc.uid);
                        }}
                        title="Remove account from device"
                        className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition ml-2 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Add another account button */}
              <button
                type="button"
                onClick={() => {
                  setIsAddingNewAccount(true);
                  setIsSignUp(false);
                  setSignUpConsentApproved(false);
                  setHasConsented(false);
                  setPreGoogleConsentChecked(false);
                  setIsPreGoogleConsentOpen(false);
                  clearMessages();
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl border border-dashed border-gray-300 hover:border-gray-400 hover:bg-white text-gray-700 text-xs sm:text-sm font-medium transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <span>+ Add another account</span>
              </button>
            </div>
          ) : isSignUp && !signUpConsentApproved ? (
            /* View B: Pre-Auth Step 1 Terms & Age Agreement Gate for Sign-Up */
            <div className="space-y-4 text-left">
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-200">
                <ShieldCheck className="w-5 h-5 text-gray-900 shrink-0" />
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-gray-900 tracking-tight">
                    Step 1: Terms & Age Agreement
                  </h2>
                  <p className="text-[11px] sm:text-xs text-gray-500">
                    Required prior to creating a Memento account
                  </p>
                </div>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl bg-white sm:bg-[#f7f7f8] border border-gray-200/90 text-left">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hasConsented}
                    onChange={(e) => {
                      setHasConsented(e.target.checked);
                      if (e.target.checked && errorMessage) clearMessages();
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#111827] focus:ring-[#111827] cursor-pointer shrink-0 accent-[#111827]"
                  />
                  <span className="text-xs sm:text-sm text-[#111827] leading-snug">
                    I confirm I am 18 or older and agree to Memento's{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setLegalDocModal('terms');
                      }}
                      className="font-semibold text-[#111827] underline underline-offset-2 hover:text-black cursor-pointer"
                    >
                      Terms of Service
                    </button>{' '}
                    and{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setLegalDocModal('privacy');
                      }}
                      className="font-semibold text-[#111827] underline underline-offset-2 hover:text-black cursor-pointer"
                    >
                      Privacy Policy
                    </button>
                    .
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(false);
                    setSignUpConsentApproved(false);
                    setHasConsented(false);
                    clearMessages();
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer min-h-[44px]"
                >
                  Cancel / Decline
                </button>
                <button
                  type="button"
                  disabled={!hasConsented}
                  onClick={() => {
                    setSignUpConsentApproved(true);
                    clearMessages();
                  }}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-medium bg-gray-900 hover:bg-black active:bg-gray-800 text-white shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer min-h-[44px]"
                >
                  Accept & Continue
                </button>
              </div>
            </div>
          ) : (
            /* View C: Standard Sign-In or Approved Sign-Up (Google SSO + Email/Password) */
            <div className="space-y-3.5">
              {/* Primary Action: Google Button */}
              <button
                type="button"
                onClick={handleGoogleButtonClick}
                disabled={isLoadingGoogle || isLoadingEmail}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-gray-50 border border-gray-300 active:bg-gray-100 text-gray-800 text-xs sm:text-sm font-medium transition duration-150 flex items-center justify-center gap-3 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-gray-300"
              >
                {isLoadingGoogle ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-gray-600" />
                    <span>Connecting with Google...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>{isSignUp ? 'Sign up with Google' : 'Continue with Google'}</span>
                  </>
                )}
              </button>

              {/* Divider */}
              <div className="relative my-4 flex items-center justify-center">
                <div className="w-full border-t border-gray-200" />
                <span className="absolute bg-[#ffffff] sm:bg-[#f7f7f8] px-3 text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider">
                  {isSignUp ? 'or sign up with email' : 'or sign in with email'}
                </span>
              </div>

              {/* Secondary Email / Password Form */}
              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1.5 text-left">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white rounded-xl border border-gray-300 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs sm:text-sm font-medium text-gray-700">
                      Password
                    </label>
                    {!isSignUp && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(email);
                          setResetStatus(null);
                          setIsForgotPasswordOpen(true);
                        }}
                        className="text-xs text-gray-500 hover:text-gray-900 transition"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      ref={passwordInputRef}
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSignUp ? 'At least 6 characters' : '••••••••'}
                      className="w-full pl-10 pr-10 py-2.5 bg-white rounded-xl border border-gray-300 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoadingEmail || isLoadingGoogle}
                  className="w-full min-h-[44px] mt-1 py-2.5 rounded-xl bg-gray-900 hover:bg-black active:bg-gray-800 text-white text-xs sm:text-sm font-medium transition duration-150 flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-gray-400"
                >
                  {isLoadingEmail ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>{isSignUp ? 'Creating account...' : 'Signing in...'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isSignUp ? 'Create Account' : 'Sign In'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* Toggle between Sign In and Sign Up (only on Sign-In / Sign-Up views, never in Account Chooser) */}
          {!showAccountChooser && (!isSignUp || signUpConsentApproved) && (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => {
                  if (!isSignUp) {
                    setIsSignUp(true);
                    setSignUpConsentApproved(false);
                    setHasConsented(false);
                  } else {
                    setIsSignUp(false);
                    setSignUpConsentApproved(false);
                    setHasConsented(false);
                  }
                  setPreGoogleConsentChecked(false);
                  setIsPreGoogleConsentOpen(false);
                  clearMessages();
                }}
                className="text-xs sm:text-sm text-gray-600 hover:text-gray-900 transition cursor-pointer"
              >
                {isSignUp ? (
                  <>Already have an account? <span className="font-semibold text-gray-900 underline underline-offset-2">Sign in</span></>
                ) : (
                  <>Don't have an account? <span className="font-semibold text-gray-900 underline underline-offset-2">Sign up</span></>
                )}
              </button>
            </div>
          )}

          {!showAccountChooser && (
            <p className="text-[11px] sm:text-xs text-gray-400 text-center leading-normal pt-6 border-t border-gray-200 mt-6">
              By signing in, you agree to Memento's{' '}
              <button
                type="button"
                onClick={() => setLegalDocModal('terms')}
                className="font-medium underline hover:text-gray-700 cursor-pointer"
              >
                Terms of Service
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => setLegalDocModal('privacy')}
                className="font-medium underline hover:text-gray-700 cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </p>
          )}
        </div>
      </main>

      {/* Footer / Notice */}
      <footer className="w-full py-4 px-4 text-center border-t border-gray-100 bg-white">
        <div className="max-w-[1920px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11px] sm:text-xs text-gray-400">
          <div className="flex items-center gap-1.5 sm:gap-4">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-gray-400" />
              Encrypted Identity & Memory Cloud
            </span>
            <span className="hidden sm:inline text-gray-300">·</span>
            <span className="hidden md:inline">Isolated Multi-Persona Memory Engine</span>
          </div>

          <nav className="flex items-center gap-2.5 sm:gap-3 text-gray-500">
            <button
              type="button"
              onClick={() => handleNavigate('/about')}
              className="hover:text-gray-900 transition cursor-pointer"
            >
              About Memento
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleNavigate('/faq')}
              className="hover:text-gray-900 transition cursor-pointer"
            >
              FAQ
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleNavigate('/support')}
              className="hover:text-gray-900 transition cursor-pointer"
            >
              Support
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalDocModal('terms')}
              className="hover:text-gray-900 transition cursor-pointer"
            >
              Terms
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalDocModal('privacy')}
              className="hover:text-gray-900 transition cursor-pointer"
            >
              Privacy
            </button>
          </nav>
        </div>
      </footer>

      {/* Legal Documents Modal */}
      {legalDocModal && (
        <LegalDocs
          initialTab={legalDocModal}
          mode="modal"
          onClose={() => setLegalDocModal(null)}
          onTabChange={(tab) => setLegalDocModal(tab)}
        />
      )}

      {/* Forgot Password Modal */}
      {isForgotPasswordOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsForgotPasswordOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-gray-200 p-6 shadow-xl text-gray-900 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-gray-900 font-semibold text-sm">
                <Lock className="w-4 h-4 text-gray-700" />
                <span>Reset Password</span>
              </div>
              <button
                type="button"
                onClick={() => setIsForgotPasswordOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-500 leading-relaxed">
              Enter your email address and we will send you a link to reset your password.
            </p>

            {resetStatus && (
              <div
                className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                  resetStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {resetStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                )}
                <span>{resetStatus.message}</span>
              </div>
            )}

            <form onSubmit={handlePasswordReset} className="space-y-3">
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsForgotPasswordOpen(false)}
                  className="px-3 py-2 rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-100 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingReset || !resetEmail.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-medium bg-gray-900 hover:bg-black text-white disabled:opacity-40 transition shadow-xs"
                >
                  {isSendingReset ? 'Sending...' : 'Send Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pre-SSO 18+ & Terms Consent Modal (opens before popup on Google SSO) */}
      {isPreGoogleConsentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCancelPreGoogleConsent();
          }}
        >
          <div className="w-full max-w-[420px] rounded-2xl bg-white border border-gray-200 p-6 sm:p-7 shadow-xl text-gray-900 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100">
              <ShieldCheck className="w-5 h-5 text-gray-900" />
              <h2 className="text-base font-bold text-gray-900 tracking-tight">
                Terms & Age Agreement
              </h2>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Please confirm before connecting your Google account to Memento.
            </p>

            <div className="p-3.5 rounded-xl bg-[#f7f7f8] border border-[#e5e5e5] text-left">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={preGoogleConsentChecked}
                  onChange={(e) => setPreGoogleConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#111827] focus:ring-[#111827] cursor-pointer shrink-0 accent-[#111827]"
                />
                <span className="text-xs text-[#111827] leading-snug">
                  I confirm I am 18 or older and agree to Memento's{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setLegalDocModal('terms');
                    }}
                    className="font-semibold text-[#111827] underline underline-offset-2 hover:text-black cursor-pointer"
                  >
                    Terms of Service
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setLegalDocModal('privacy');
                    }}
                    className="font-semibold text-[#111827] underline underline-offset-2 hover:text-black cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCancelPreGoogleConsent}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer"
              >
                Cancel / Decline
              </button>
              <button
                type="button"
                disabled={!preGoogleConsentChecked}
                onClick={handleAcceptPreGoogleConsent}
                className="px-5 py-2.5 rounded-xl text-xs font-medium bg-gray-900 hover:bg-black active:bg-gray-800 text-white shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                <span>Accept & Continue to Google</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* One-Time 18+ & Terms Consent Modal for Brand-New Google SSO Users (Sign-In tab safety net) */}
      {pendingGoogleAuth && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
        >
          <div className="w-full max-w-[420px] rounded-2xl bg-white border border-gray-200 p-6 sm:p-7 shadow-xl text-gray-900 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100">
              <ShieldCheck className="w-5 h-5 text-gray-900" />
              <h2 className="text-base font-bold text-gray-900 tracking-tight">
                One-Time Terms & Age Verification
              </h2>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Welcome to Memento! As a new user, please confirm you meet our age requirement and agree to our terms before proceeding.
            </p>

            <div className="p-3.5 rounded-xl bg-[#f7f7f8] border border-[#e5e5e5] text-left">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={googleConsentChecked}
                  onChange={(e) => setGoogleConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#111827] focus:ring-[#111827] cursor-pointer shrink-0 accent-[#111827]"
                />
                <span className="text-xs text-[#111827] leading-snug">
                  I confirm I am 18 or older and agree to Memento's{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setLegalDocModal('terms');
                    }}
                    className="font-semibold text-[#111827] underline underline-offset-2 hover:text-black cursor-pointer"
                  >
                    Terms of Service
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setLegalDocModal('privacy');
                    }}
                    className="font-semibold text-[#111827] underline underline-offset-2 hover:text-black cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleDeclineGoogleConsent}
                disabled={isSavingGoogleConsent}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer"
              >
                Cancel / Decline
              </button>
              <button
                type="button"
                onClick={handleAcceptGoogleConsent}
                disabled={!googleConsentChecked || isSavingGoogleConsent}
                className="px-5 py-2.5 rounded-xl text-xs font-medium bg-gray-900 hover:bg-black active:bg-gray-800 text-white shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                {isSavingGoogleConsent ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Accept & Continue</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
