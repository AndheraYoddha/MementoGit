/**
 * =================================================================================================
 * Memento — Authentication & Identity Management Modal (Login.tsx)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * Provides the secure user authentication portal for Memento:
 * 1. Google OAuth Popup: One-click sign-in via `signInWithPopup(auth, googleProvider)` with
 *    account selection prompt.
 * 2. Mandatory 18+ Legal Consent Gate: Enforces terms & privacy policy consent prior to account
 *    creation and OAuth signup.
 * 3. Email & Password: Secure account creation and login with Firebase Auth.
 * 4. Password Reset: Dispatches recovery emails via `sendPasswordResetEmail()`.
 * 5. Local Guest Fallback: Provides seamless offline fallback when Firebase keys are not provisioned.
 * 6. State Synchronization: Hands authenticated user credentials back to `usePersonaManager`.
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * Layout, Tailwind CSS classes, event handlers, and auth routines are strictly preserved.
 * =================================================================================================
 */

import React, { useState, useEffect } from 'react';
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
  X,
  ExternalLink
} from 'lucide-react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  setStoredMockUser,
  type AppUser
} from '../lib/firebaseConfig';
import { LegalDocs, type LegalDocTab } from './LegalDocs';

interface LoginProps {
  onLoginSuccess: (user: AppUser) => void;
  onContinueAsGuest?: () => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoadingGoogle, setIsLoadingGoogle] = useState(false);
  const [isLoadingEmail, setIsLoadingEmail] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Mandatory 18+ and Legal Documents Consent State (Unchecked by default)
  const [hasConsented, setHasConsented] = useState(false);
  const [legalDocModal, setLegalDocModal] = useState<LegalDocTab | null>(null);

  // Forgot password modal state
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetStatus, setResetStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const clearMessages = () => {
    setErrorMessage(null);
    setSuccessNotice(null);
  };

  // Check for returning redirect authentication on page load
  useEffect(() => {
    if (!auth) return;
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          const fbUser = result.user;
          const appUser: AppUser = {
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Memento User',
            photoURL: fbUser.photoURL,
            isMockUser: false
          };
          setStoredMockUser(appUser);
          onLoginSuccess(appUser);
        }
      })
      .catch((err: unknown) => {
        console.warn('Google Redirect Result check error:', err);
      });
  }, [onLoginSuccess]);

  // Google Sign-In Handler (Popup)
  const handleGoogleSignIn = async () => {
    clearMessages();

    if (!hasConsented) {
      setErrorMessage("Please confirm you are 18 or older and agree to Memento's Terms of Service and Privacy Policy to continue with Google.");
      return;
    }

    setIsLoadingGoogle(true);

    if (!auth || !googleProvider) {
      setErrorMessage('Firebase Authentication service is initializing. Please refresh and try again.');
      setIsLoadingGoogle(false);
      return;
    }

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;
      const appUser: AppUser = {
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Memento User',
        photoURL: fbUser.photoURL,
        isMockUser: false
      };
      setStoredMockUser(appUser);
      onLoginSuccess(appUser);
    } catch (err: unknown) {
      console.error('Firebase Google Sign-In Error:', err);
      const code = (err as { code?: string })?.code;
      const currentHost = window.location.hostname;

      if (code === 'auth/popup-closed-by-user') {
        setErrorMessage('Sign-in popup was closed before completing, or was blocked by browser privacy/cookie settings.');
      } else if (code === 'auth/cancelled-popup-request') {
        setErrorMessage('Sign-in process was cancelled.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage('Pop-up window was blocked by your browser. Please allow popups for this site or use redirect sign-in.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMessage(`Domain "${currentHost}" is not authorized in Firebase. Please add "${currentHost}" or "trycloudflare.com" in Firebase Console > Authentication > Settings > Authorized domains.`);
      } else {
        setErrorMessage(`Firebase Auth error (${code || 'unknown'}): ${(err as Error).message || 'Sign in failed'}`);
      }
    } finally {
      setIsLoadingGoogle(false);
    }
  };

  // Google Sign-In via Full-Page Redirect (Fallback when popups or third-party cookies are blocked)
  const handleGoogleRedirectSignIn = async () => {
    clearMessages();

    if (!hasConsented) {
      setErrorMessage("Please confirm you are 18 or older and agree to Memento's Terms of Service and Privacy Policy to continue with Google.");
      return;
    }

    setIsLoadingGoogle(true);

    if (!auth || !googleProvider) {
      setErrorMessage('Firebase Authentication service is initializing. Please refresh and try again.');
      setIsLoadingGoogle(false);
      return;
    }

    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      console.error('Firebase Google Redirect Error:', err);
      const code = (err as { code?: string })?.code;
      const currentHost = window.location.hostname;
      if (code === 'auth/unauthorized-domain') {
        setErrorMessage(`Domain "${currentHost}" is not authorized in Firebase. Please add "${currentHost}" or "trycloudflare.com" in Firebase Console > Authentication > Settings > Authorized domains.`);
      } else {
        setErrorMessage(`Redirect error (${code || 'unknown'}): ${(err as Error).message || 'Failed to start redirect'}`);
      }
      setIsLoadingGoogle(false);
    }
  };

  // Email / Password Sign In or Sign Up
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    if (isSignUp && !hasConsented) {
      setErrorMessage("Please confirm you are 18 or older and agree to Memento's Terms of Service and Privacy Policy to create an account.");
      return;
    }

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
        const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const fbUser = userCredential.user;
        const appUser: AppUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || email.split('@')[0] || 'Memento User',
          photoURL: fbUser.photoURL,
          isMockUser: false
        };
        setStoredMockUser(appUser);
        onLoginSuccess(appUser);
      } else {
        const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
        const fbUser = userCredential.user;
        const appUser: AppUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || email.split('@')[0] || 'Memento User',
          photoURL: fbUser.photoURL,
          isMockUser: false
        };
        setStoredMockUser(appUser);
        onLoginSuccess(appUser);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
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

  return (
    <div className="min-h-screen bg-white text-gray-900 flex flex-col justify-between selection:bg-gray-200 selection:text-gray-900">
      {/* Top micro bar */}
      <div className="w-full border-b border-gray-100 py-3 px-4 sm:px-8 flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center gap-2">
          <img
            src="/logo.png"
            alt="Memento Logo"
            className="h-6 w-6 object-contain drop-shadow-sm"
          />
          <span className="font-semibold text-gray-900 tracking-tight">Memento</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-gray-400">PoC Tester Access</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-gray-100 text-gray-700 border border-gray-200">
            PWA v1.0
          </span>
        </div>
      </div>

      {/* Main Centered Auth Panel */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-auto">
        <div className="w-full max-w-[420px] rounded-2xl bg-[#ffffff] sm:bg-[#f7f7f8] sm:border sm:border-gray-200/90 p-6 sm:p-8 sm:shadow-xs transition">
          {/* 1. Branding Header */}
          <div className="text-center space-y-2 mb-7">
            <div className="inline-flex items-center justify-center mb-1">
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="w-12 h-12 object-contain drop-shadow-sm"
              />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Welcome to{' '}
              <span className="bg-gradient-to-r from-[#F43F5E] via-[#D946EF] to-[#9333EA] bg-clip-text text-transparent">
                Memento
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 max-w-xs mx-auto leading-relaxed">
              Re-live your memories through a different lens
            </p>
          </div>

          {/* Error Message Toast/Alert */}
          {errorMessage && (
            <div className="mb-5 p-3 rounded-xl bg-red-50 border border-red-200/80 text-xs text-red-700 flex items-start gap-2.5 animate-in fade-in duration-200">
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
            <div className="mb-5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5 animate-in fade-in duration-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{successNotice}</div>
            </div>
          )}

          {/* Mandatory 18+ & Legal Terms Consent Gate */}
          <div className="mb-4 p-3 rounded-xl bg-[#f7f7f8] border border-[#e5e5e5] text-left">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasConsented}
                onChange={(e) => {
                  setHasConsented(e.target.checked);
                  if (e.target.checked && errorMessage?.includes('Terms of Service')) {
                    setErrorMessage(null);
                  }
                }}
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

          {/* 2. Primary Action: Google Sign-In Button */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoadingGoogle || isLoadingEmail}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-gray-50 border border-gray-300 active:bg-gray-100 text-gray-800 text-sm font-medium transition duration-150 flex items-center justify-center gap-3 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-gray-300"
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
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            {/* Pop-up trouble redirect fallback */}
            <div className="text-center">
              <button
                type="button"
                onClick={handleGoogleRedirectSignIn}
                disabled={isLoadingGoogle || isLoadingEmail}
                className="text-[11px] text-gray-500 hover:text-gray-800 underline transition cursor-pointer"
              >
                Popup blocked? Sign in via Redirect &rarr;
              </button>
            </div>

            {/* Divider */}
            <div className="relative my-4 flex items-center justify-center">
              <div className="w-full border-t border-gray-200" />
              <span className="absolute bg-[#ffffff] sm:bg-[#f7f7f8] px-3 text-[11px] font-medium text-gray-500 uppercase tracking-wider">
                or sign in with email
              </span>
            </div>

            {/* 3. Secondary Email / Password Form */}
            <form onSubmit={handleEmailAuth} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">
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
                  <label className="block text-xs font-medium text-gray-700">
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
                className="w-full min-h-[44px] mt-1 py-2.5 rounded-xl bg-gray-900 hover:bg-black active:bg-gray-800 text-white text-sm font-medium transition duration-150 flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-gray-400"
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

          {/* Toggle between Sign In and Sign Up */}
          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                clearMessages();
              }}
              className="text-xs text-gray-600 hover:text-gray-900 transition cursor-pointer"
            >
              {isSignUp ? (
                <>Already have an account? <span className="font-semibold text-gray-900 underline underline-offset-2">Sign in</span></>
              ) : (
                <>Don't have an account? <span className="font-semibold text-gray-900 underline underline-offset-2">Sign up</span></>
              )}
            </button>
          </div>

          <p className="text-[11px] text-gray-400 text-center leading-normal pt-6 border-t border-gray-200 mt-6">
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
        </div>
      </main>

      {/* 5. Footer / Notice */}
      <footer className="w-full py-4 px-4 text-center border-t border-gray-100 bg-white">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-4 text-[11px] text-gray-400">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-gray-400" />
            Encrypted Identity & Memory Cloud
          </span>
          <span className="hidden sm:inline text-gray-300">·</span>
          <span>Isolated Multi-Persona Memory Engine</span>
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
    </div>
  );
};
