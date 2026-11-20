/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { usePersonaManager } from './hooks/usePersonaManager';
import { Header } from './components/Header';
import { ProfileDashboard } from './components/ProfileDashboard';
import { ChatWorkspace } from './components/ChatWorkspace';
import { MemoryDrawer } from './components/MemoryDrawer';
import { BYOKModal } from './components/BYOKModal';
import { Login } from './components/Login';
import { LegalDocs } from './components/LegalDocs';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  auth,
  signOut,
  onAuthStateChanged,
  getStoredMockUser,
  setStoredMockUser,
  type AppUser
} from './lib/firebaseConfig';
import { WifiOff } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => getStoredMockUser());
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname;
    }
    return '/';
  });

  useEffect(() => {
    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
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
  } = usePersonaManager(currentUser);

  const isOnline = useOnlineStatus();
  const isUserBYOK = Boolean(
    (settings.apiKey && settings.apiKey.trim()) ||
    (settings.geminiApiKey && settings.geminiApiKey.trim())
  );
  const isApiKeyActive = hasServerKey || isUserBYOK;

  // Listen for real Firebase auth state changes
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        const appUser: AppUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Memento User',
          photoURL: fbUser.photoURL,
          isMockUser: false
        };
        setCurrentUser(appUser);
        setStoredMockUser(appUser);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleLoginSuccess = (user: AppUser) => {
    setCurrentUser(user);
    setStoredMockUser(user);
    setShowLoginModal(false);
  };

  const handleSignOut = async () => {
    if (auth) {
      try {
        await signOut(auth);
      } catch {
        // Safe ignore
      }
    }
    setStoredMockUser(null);
    setCurrentUser(null);
  };

  // Public standalone legal document routes (/terms & /privacy) without requiring login
  const normalizedPath = currentPath.replace(/\/+$/, '') || '/';
  if (normalizedPath === '/terms' || normalizedPath === '/privacy') {
    return (
      <LegalDocs
        initialTab={normalizedPath === '/privacy' ? 'privacy' : 'terms'}
        mode="page"
        onClose={() => {
          if (typeof window !== 'undefined') {
            window.history.pushState(null, '', '/');
            setCurrentPath('/');
          }
        }}
        onTabChange={(tab) => {
          const nextPath = tab === 'privacy' ? '/privacy' : '/terms';
          if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
            window.history.pushState(null, '', nextPath);
            setCurrentPath(nextPath);
          }
        }}
      />
    );
  }

  // If user is not authenticated, show the Login page
  if (!currentUser) {
    return (
      <Login
        onLoginSuccess={handleLoginSuccess}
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

  return (
    <div className="min-h-screen bg-white text-gray-900 flex flex-col font-sans selection:bg-gray-200 selection:text-gray-900">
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
        <div className="flex-1 flex overflow-hidden">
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
            <Login onLoginSuccess={handleLoginSuccess} />
          </div>
        </div>
      )}
    </div>
  );
}
