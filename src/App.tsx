/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { usePersonaManager } from './hooks/usePersonaManager';
import { Header } from './components/Header';
import { ProfileDashboard } from './components/ProfileDashboard';
import { ChatWorkspace } from './components/ChatWorkspace';
import { MemoryDrawer } from './components/MemoryDrawer';
import { BYOKModal } from './components/BYOKModal';
import { Login } from './components/Login';
import { LegalDocs } from './components/LegalDocs';
import { InfoPages } from './components/InfoPages';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import {
  auth,
  db,
  signOut,
  onAuthStateChanged,
  setStoredMockUser,
  getKnownAccounts,
  upsertKnownAccount,
  removeKnownAccount,
  detectAuthProvider,
  type AppUser,
  type User,
  type KnownAccount
} from './lib/firebaseConfig';
import { WifiOff } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [hasConfirmedAccount, setHasConfirmedAccount] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [knownAccounts, setKnownAccounts] = useState<KnownAccount[]>(() => getKnownAccounts());
  const [isVerifyingAccounts, setIsVerifyingAccounts] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return getKnownAccounts().length > 0;
    }
    return false;
  });
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname;
    }
    return '/';
  });

  const handleRemoveKnownAccount = useCallback((uid: string) => {
    removeKnownAccount(uid);
    try {
      localStorage.removeItem(`memento_settings_${uid}`);
    } catch {
      // Ignore storage cleanup error
    }
    setKnownAccounts(getKnownAccounts());
  }, []);

  // Prune deleted/disabled accounts on startup via backend verification endpoint
  useEffect(() => {
    const stored = getKnownAccounts();
    if (stored.length === 0) {
      setIsVerifyingAccounts(false);
      return;
    }

    const verifyStoredAccounts = async () => {
      try {
        const uids = stored.map((a) => a.uid).slice(0, 10);
        const res = await fetch('/api/accounts/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uids })
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.verified && Array.isArray(data.validUids)) {
            const validSet = new Set(data.validUids);
            let modified = false;
            for (const acc of stored) {
              if (!validSet.has(acc.uid)) {
                removeKnownAccount(acc.uid);
                modified = true;
              }
            }
            if (modified) {
              setKnownAccounts(getKnownAccounts());
            }

            if (auth && auth.currentUser && !validSet.has(auth.currentUser.uid)) {
              try {
                await signOut(auth);
              } catch {}
              setStoredMockUser(null);
              setFirebaseUser(null);
              setCurrentUser(null);
              setHasConfirmedAccount(false);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to verify accounts on load (possibly offline):', err);
      } finally {
        setIsVerifyingAccounts(false);
      }
    };

    verifyStoredAccounts();
  }, []);

  useEffect(() => {
    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  const navigateToPath = useCallback((path: string) => {
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', path);
      setCurrentPath(path);
    }
  }, []);

  const {
    profiles,
    activeProfile,
    activeProfileId,
    activePersona,
    selectProfile,
    createProfile,
    renameProfile,
    deleteProfile,
    getProfileMemoryCount,
    memories,
    activePersonaMemories,
    addMemory,
    deleteMemory,
    togglePinMemory,
    exportMemoriesJson,
    importMemoriesJson,
    resetMemoriesToDefault,
    settings,
    updateSettings,
    messages,
    threads,
    activeThreadId,
    selectThread,
    createThread,
    deleteThread,
    sendMessage,
    clearCurrentChat,
    isSending,
    streamingText,
    isMemoryDrawerOpen,
    setIsMemoryDrawerOpen,
    isContextDrawerOpen,
    setIsContextDrawerOpen,
    isBYOKModalOpen,
    setIsBYOKModalOpen,
    hasServerKey,
    userQuota,
    autoLearnedNotice,
    clearAutoLearnedNotice,
    isSyncingData,
    refreshMemoriesFromCloud,
    availableModels
  } = usePersonaManager(hasConfirmedAccount ? currentUser : null);

  const isOnline = useOnlineStatus();
  const isUserBYOK = Boolean(
    (settings.apiKey && settings.apiKey.trim()) ||
    (settings.geminiApiKey && settings.geminiApiKey.trim())
  );
  const isApiKeyActive = hasServerKey || isUserBYOK;

  // Listen for real Firebase auth state changes
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          await fbUser.getIdToken(true);
        } catch (tokenErr: unknown) {
          const code = (tokenErr as { code?: string })?.code;
          if (
            code === 'auth/user-not-found' ||
            code === 'auth/user-disabled' ||
            code === 'auth/user-token-expired'
          ) {
            removeKnownAccount(fbUser.uid);
            setKnownAccounts(getKnownAccounts());
            if (auth) {
              try {
                await signOut(auth);
              } catch {}
            }
            setFirebaseUser(null);
            setStoredMockUser(null);
            setCurrentUser(null);
            setHasConfirmedAccount(false);
            return;
          }
        }
      }

      setFirebaseUser(fbUser);
      if (fbUser && !hasConfirmedAccount) {
        if (db) {
          try {
            const userDocSnap = await getDoc(doc(db, 'users', fbUser.uid));
            let isRegistered = false;
            if (userDocSnap.exists() && userDocSnap.data()?.consentAcceptedAt) {
              isRegistered = true;
            } else {
              const profilesSnap = await getDocs(collection(db, 'users', fbUser.uid, 'profiles'));
              if (!profilesSnap.empty) {
                isRegistered = true;
              }
            }
            if (isRegistered) {
              upsertKnownAccount({
                uid: fbUser.uid,
                email: fbUser.email || '',
                displayName: fbUser.displayName,
                photoURL: fbUser.photoURL,
                provider: detectAuthProvider(fbUser),
                lastUsedAt: new Date().toISOString()
              });
              setKnownAccounts(getKnownAccounts());
            }
          } catch (err) {
            console.warn('Error checking registered status on auth state recovery:', err);
          }
        }
      }
      if (!fbUser) {
        setStoredMockUser(null);
        setCurrentUser(null);
        setHasConfirmedAccount(false);
      }
    });

    return () => unsubscribe();
  }, [hasConfirmedAccount]);

  const handleLoginSuccess = useCallback((user: AppUser) => {
    const resolvedProvider = user.provider || (auth?.currentUser ? detectAuthProvider(auth.currentUser) : (user.photoURL ? 'google' : 'password'));
    upsertKnownAccount({
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName,
      photoURL: user.photoURL,
      provider: resolvedProvider,
      lastUsedAt: new Date().toISOString()
    });
    setKnownAccounts(getKnownAccounts());
    setHasConfirmedAccount(true);
    setCurrentUser(user);
    setStoredMockUser(user);
    selectProfile(null);
    setShowLoginModal(false);
  }, [selectProfile]);

  const handleConfirmExistingSession = useCallback((user: AppUser) => {
    const resolvedProvider = user.provider || (auth?.currentUser ? detectAuthProvider(auth.currentUser) : (user.photoURL ? 'google' : 'password'));
    upsertKnownAccount({
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName,
      photoURL: user.photoURL,
      provider: resolvedProvider,
      lastUsedAt: new Date().toISOString()
    });
    setKnownAccounts(getKnownAccounts());
    setHasConfirmedAccount(true);
    setCurrentUser(user);
    setStoredMockUser(user);
    selectProfile(null);
    setShowLoginModal(false);
  }, [selectProfile]);

  const handleSignOut = async () => {
    if (auth) {
      try {
        await signOut(auth);
      } catch {
        // Safe ignore
      }
    }
    setHasConfirmedAccount(false);
    setStoredMockUser(null);
    setCurrentUser(null);
    selectProfile(null);
  };

  // Public standalone legal document routes (/terms & /privacy) without requiring login
  const normalizedPath = currentPath.replace(/\/+$/, '') || '/';
  if (normalizedPath === '/terms' || normalizedPath === '/privacy') {
    return (
      <LegalDocs
        initialTab={normalizedPath === '/privacy' ? 'privacy' : 'terms'}
        mode="page"
        isLoggedIn={Boolean(currentUser && hasConfirmedAccount)}
        onClose={() => navigateToPath('/')}
        onTabChange={(tab) => navigateToPath(tab === 'privacy' ? '/privacy' : '/terms')}
        onNavigate={navigateToPath}
      />
    );
  }

  // Public standalone info routes (/about, /faq, /support) without requiring login
  if (normalizedPath === '/about' || normalizedPath === '/faq' || normalizedPath === '/support') {
    const tabMap: Record<string, 'about' | 'faq' | 'support'> = {
      '/about': 'about',
      '/faq': 'faq',
      '/support': 'support'
    };
    return (
      <InfoPages
        initialTab={tabMap[normalizedPath] || 'about'}
        isLoggedIn={Boolean(currentUser && hasConfirmedAccount)}
        onClose={() => navigateToPath('/')}
        onTabChange={(tab) => navigateToPath(`/${tab}`)}
        onNavigate={navigateToPath}
      />
    );
  }

  // Loading spinner while verifying accounts so deleted account cards never flash
  if (isVerifyingAccounts && !currentUser) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm text-gray-500 font-medium">Loading Memento...</p>
      </div>
    );
  }

  // If user is not authenticated or has not confirmed account, show Login page / Account Chooser
  if (!currentUser || !hasConfirmedAccount) {
    return (
      <Login
        onLoginSuccess={handleLoginSuccess}
        knownAccounts={knownAccounts}
        activeFirebaseUser={firebaseUser}
        onConfirmExistingSession={handleConfirmExistingSession}
        onRemoveAccount={handleRemoveKnownAccount}
        onNavigate={navigateToPath}
      />
    );
  }

  // Loading gate during Firestore hydration to prevent empty-fact flash
  if (isSyncingData) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm text-gray-500 font-medium">Syncing Memento workspace...</p>
      </div>
    );
  }

  const isInsideActiveProfile = Boolean(activeProfileId && activeProfile);

  return (
    <div className={`${isInsideActiveProfile ? 'h-screen overflow-hidden' : 'min-h-screen'} bg-white text-gray-900 flex flex-col font-sans selection:bg-gray-200 selection:text-gray-900`}>
      {/* Offline Toast Banner */}
      {!isOnline && (
        <div className="bg-amber-100 border-b border-amber-200 text-amber-900 px-4 py-1 text-xs font-medium flex items-center justify-center gap-2 sticky top-0 z-50">
          <WifiOff className="w-3.5 h-3.5 animate-pulse text-amber-700" />
          <span>Offline Mode — Cached data is being used.</span>
        </div>
      )}

      {/* Global Header */}
      <Header
        activeProfile={activeProfile}
        onSwitchProfile={() => selectProfile(null)}
        onOpenContextDrawer={() => setIsContextDrawerOpen(true)}
        onOpenBYOKModal={() => setIsBYOKModalOpen(true)}
        hasApiKey={isApiKeyActive}
        isUserBYOK={isUserBYOK}
        modelName={settings.model}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        onOpenLogin={() => setShowLoginModal(true)}
        userQuota={userQuota}
        onNavigate={navigateToPath}
      />

      {/* Gated View: Dashboard (when activeProfileId === null) vs Chat Workspace */}
      {!activeProfileId || !activeProfile ? (
        <ProfileDashboard
          profiles={profiles}
          onSelectProfile={selectProfile}
          onCreateProfile={createProfile}
          onRenameProfile={renameProfile}
          onDeleteProfile={deleteProfile}
          getProfileMemoryCount={getProfileMemoryCount}
        />
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <ChatWorkspace
            activePersona={activePersona}
            activeProfile={activeProfile}
            messages={messages}
            threads={threads}
            activeThreadId={activeThreadId}
            onSelectThread={selectThread}
            onCreateThread={createThread}
            onDeleteThread={deleteThread}
            onSendMessage={sendMessage}
            onClearChat={clearCurrentChat}
            isSending={isSending}
            streamingText={streamingText}
            activeMemories={activePersonaMemories}
            modelName={settings.model}
            hasApiKey={isApiKeyActive}
            onOpenBYOKModal={() => setIsBYOKModalOpen(true)}
            onOpenMemoryDrawer={() => setIsMemoryDrawerOpen(true)}
            isContextDrawerOpen={isContextDrawerOpen}
            onCloseContextDrawer={() => setIsContextDrawerOpen(false)}
            autoLearnedNotice={autoLearnedNotice}
            onClearAutoLearnedNotice={clearAutoLearnedNotice}
            userQuota={userQuota}
            isUserBYOK={isUserBYOK}
          />
        </div>
      )}

      {/* Slide-Out Memory Drawer for Full Memory Bank Management */}
      <MemoryDrawer
        isOpen={isMemoryDrawerOpen}
        onClose={() => setIsMemoryDrawerOpen(false)}
        activePersona={activePersona}
        memories={activePersonaMemories}
        onAddMemory={addMemory}
        onDeleteMemory={deleteMemory}
        onTogglePin={togglePinMemory}
        onExportMemories={exportMemoriesJson}
        onImportMemories={importMemoriesJson}
        onResetDefaultMemories={resetMemoriesToDefault}
        onRefreshCloud={refreshMemoriesFromCloud}
      />

      {/* BYOK Settings Modal */}
      <BYOKModal
        isOpen={isBYOKModalOpen}
        onClose={() => setIsBYOKModalOpen(false)}
        settings={settings}
        onSaveSettings={updateSettings}
        availableModels={availableModels}
      />

      {/* Optional switch account / login modal */}
      {showLoginModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
        >
          <div className="w-full max-w-md relative">
            <button
              onClick={() => setShowLoginModal(false)}
              className="absolute top-4 right-4 z-10 p-2 text-gray-400 hover:text-gray-700 bg-white/80 rounded-full"
              aria-label="Close"
            >
              ✕
            </button>
            <Login
              onLoginSuccess={handleLoginSuccess}
              knownAccounts={knownAccounts}
              activeFirebaseUser={firebaseUser}
              onConfirmExistingSession={handleConfirmExistingSession}
              onRemoveAccount={handleRemoveKnownAccount}
              onNavigate={navigateToPath}
            />
          </div>
        </div>
      )}
    </div>
  );
}
