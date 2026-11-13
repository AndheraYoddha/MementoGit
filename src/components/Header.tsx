import React, { useState } from 'react';
import {
  Key,
  Download,
  Share2,
  CheckCircle,
  X,
  Smartphone,
  Settings,
  LogOut,
  User as UserIcon,
  ArrowLeft
} from 'lucide-react';
import { Profile } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppUser } from '../lib/firebaseConfig';

interface HeaderProps {
  activeProfile: Profile | null;
  onSwitchProfile?: () => void;
  onOpenContextDrawer: () => void;
  onOpenBYOKModal: () => void;
  hasApiKey: boolean;
  modelName: string;
  currentUser?: AppUser | null;
  onSignOut?: () => void;
  onOpenLogin?: () => void;
  userQuota?: {
    messageCount: number;
    maxMessages: number;
    remaining: number;
    limitReached: boolean;
  };
}

export const Header: React.FC<HeaderProps> = ({
  activeProfile,
  onSwitchProfile,
  onOpenContextDrawer,
  onOpenBYOKModal,
  hasApiKey,
  currentUser,
  onSignOut,
  onOpenLogin,
  userQuota
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [installSuccessToast, setInstallSuccessToast] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome) {
        setInstallSuccessToast(true);
        setTimeout(() => setInstallSuccessToast(false), 4000);
      }
    } else {
      setShowIOSModal(true);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Left: Brand / Switch Profile */}
          <div className="flex items-center gap-3">
            {/* If inside active profile chat, show Switch Profile back button */}
            {activeProfile && onSwitchProfile && (
              <button
                type="button"
                onClick={onSwitchProfile}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 transition cursor-pointer"
                title="Return to Profile Dashboard"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-gray-500" />
                <span className="hidden sm:inline">Switch Profile</span>
              </button>
            )}

            {/* Brand Lockup */}
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="h-8 w-8 object-contain drop-shadow-sm shrink-0"
              />

              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-[#F43F5E] via-[#D946EF] to-[#9333EA] bg-clip-text text-transparent">
                  Memento
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-gray-100 border border-gray-200 text-gray-600 font-medium">
                  PWA v1.0
                </span>
              </div>
            </div>

            {/* Tagline on Dashboard view */}
            {!activeProfile && (
              <span className="hidden lg:inline text-xs text-gray-400 border-l border-gray-200 pl-3 italic font-sans">
                Re-live your memories through a different lens
              </span>
            )}

            {/* Active profile badge when inside chat */}
            {activeProfile && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-50 border border-gray-200 text-xs text-gray-800 shadow-xs">
                <span className="text-xs select-none">{activeProfile.emoji}</span>
                <span className="font-medium text-gray-900">{activeProfile.name}</span>
              </div>
            )}
          </div>

          {/* Right: Demo Quota, BYOK, Install App, Settings Gear, and User Profile */}
          <div className="flex items-center gap-2">
            {/* Demo Message Quota Pill */}
            {userQuota && (
              <div
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono border transition ${
                  userQuota.limitReached
                    ? 'bg-red-50 border-red-200 text-red-700 font-semibold'
                    : userQuota.remaining <= 2
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-gray-50 border-gray-200 text-gray-600'
                }`}
                title={`Firestore Demo Limit: ${userQuota.messageCount} of ${userQuota.maxMessages} messages used.`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    userQuota.limitReached
                      ? 'bg-red-500 animate-pulse'
                      : userQuota.remaining <= 2
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <span>Demo: {userQuota.messageCount}/{userQuota.maxMessages}</span>
              </div>
            )}

            {/* BYOK Settings Modal Button */}
            <button
              type="button"
              onClick={onOpenBYOKModal}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 transition"
              title="BYOK: Bring Your Own Gemini API Key"
            >
              <Key className="w-3.5 h-3.5 text-gray-500" />
              <span className="hidden md:inline">BYOK Key:</span>
              {hasApiKey ? (
                <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle className="w-3 h-3 text-emerald-600" />
                  Active
                </span>
              ) : (
                <span className="text-[11px] text-gray-500 font-medium">
                  Sandbox
                </span>
              )}
            </button>

            {/* Install App Button */}
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-900 hover:bg-black text-white transition shadow-xs"
                title="Install Memento PWA to Home Screen"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            {/* Settings Gear Icon Button (Opens Threads & Context Drawer when in chat, or settings) */}
            <button
              type="button"
              onClick={onOpenContextDrawer}
              aria-label="Open Settings and Context Drawer"
              className="p-1.5 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 border border-gray-200 transition"
              title="Settings & Memory Context (⚙️)"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* User Session Profile / Sign In */}
            {currentUser ? (
              <div className="flex items-center gap-1.5 pl-1 border-l border-gray-200">
                <div
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-700"
                  title={`Signed in as ${currentUser.displayName || currentUser.email || 'User'}`}
                >
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName || 'Avatar'}
                      className="w-5 h-5 rounded-full object-cover border border-gray-200"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center text-[10px] font-semibold">
                      {(currentUser.displayName || currentUser.email || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="hidden lg:inline text-xs font-medium text-gray-800 max-w-[100px] truncate">
                    {currentUser.displayName || currentUser.email?.split('@')[0]}
                  </span>
                </div>

                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    aria-label="Sign out"
                    className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 border border-gray-200 transition"
                    title="Sign Out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              onOpenLogin && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-800 transition"
                >
                  <UserIcon className="w-3.5 h-3.5 text-gray-600" />
                  <span>Sign In</span>
                </button>
              )
            )}
          </div>
        </div>
      </header>

      {/* PWA / iOS Install Instructions Modal */}
      {showIOSModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIOSModal(false);
          }}
        >
          <div className="w-full max-w-sm rounded-xl bg-white border border-gray-200 p-6 shadow-xl text-gray-900 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-gray-900 font-semibold text-sm">
                <Smartphone className="w-4 h-4 text-gray-700" />
                <span>Install Memento (PWA)</span>
              </div>
              <button
                onClick={() => setShowIOSModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Install Memento to your desktop or mobile home screen for instantaneous loading and standalone offline workspace experience:
            </p>

            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200 text-xs space-y-2 text-gray-700 font-mono">
              <div className="font-sans font-medium text-gray-900">On iOS Safari:</div>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-gray-600">
                <li>Tap the <Share2 className="w-3 h-3 inline mx-1 text-gray-700" /> <strong>Share</strong> button.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              </ol>

              <div className="font-sans font-medium text-gray-900 pt-2">On Chrome / Android / Desktop:</div>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-gray-600">
                <li>Click the install icon in the address bar, or tap browser menu (⋮).</li>
                <li>Select <strong>Install Memento</strong>.</li>
              </ol>
            </div>

            <button
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2 rounded-lg bg-gray-900 hover:bg-black text-xs font-medium text-white transition"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Install success toast */}
      {installSuccessToast && (
        <div className="fixed bottom-5 right-5 z-50 p-3 rounded-xl bg-gray-900 text-white text-xs flex items-center gap-2 shadow-lg animate-in slide-in-from-bottom">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span>Memento successfully installed!</span>
        </div>
      )}
    </>
  );
};
