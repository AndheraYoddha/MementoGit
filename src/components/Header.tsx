/**
 * =================================================================================================
 * Memento — Main Header & Navigation Bar (Header.tsx)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * Top navigation bar and command header for Memento:
 * 1. Active Profile Display & Switching: Surfaces the current workspace emoji and title with
 *    one-click switching back to the workspace dashboard.
 * 2. Memory Bank Drawer Trigger (Brain icon): Opens `MemoryDrawer` to inspect, add, or export facts.
 * 3. Quota Status & BYOK Badge: Displays real-time demo quota credits (e.g. "Demo: 32/50") or
 *    an active "BYOK Active" badge when user-provided API keys are configured.
 * 4. BYOK Configuration Trigger (Key icon): Launches `BYOKModal` for provider and model configuration.
 * 5. PWA Install & Share: Integrates `usePWAInstall` hook for one-click installation on mobile & desktop.
 * 6. User Identity & Session: Houses user avatar, sign-in/sign-out controls, and help modals.
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * Layout, Tailwind styling, event handlers, and data structures are strictly preserved.
 * =================================================================================================
 */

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
  ArrowLeft,
  HelpCircle,
  Brain,
  Sparkles,
  Layers,
  ShieldCheck,
  Menu,
  ExternalLink,
  AlertTriangle,
  Code
} from 'lucide-react';
import { Profile } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppUser } from '../lib/firebaseConfig';

const API_KEY_TUTORIAL_VIDEO_URL = 'https://www.youtube.com/embed/VRKnUF5EZuM';
const API_KEY_TUTORIAL_SOURCE_URL = 'https://www.youtube.com/watch?v=VRKnUF5EZuM';

interface HeaderProps {
  activeProfile: Profile | null;
  onSwitchProfile?: () => void;
  onOpenContextDrawer: () => void;
  onOpenBYOKModal: () => void;
  hasApiKey: boolean;
  isUserBYOK?: boolean;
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
  onNavigate?: (path: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeProfile,
  onSwitchProfile,
  onOpenContextDrawer,
  onOpenBYOKModal,
  hasApiKey,
  isUserBYOK = false,
  currentUser,
  onSignOut,
  onOpenLogin,
  userQuota,
  onNavigate
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [hasSeenHelpNotification, setHasSeenHelpNotification] = useState(false);
  const [installSuccessToast, setInstallSuccessToast] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleNavigate = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else if (typeof window !== 'undefined') {
      window.history.pushState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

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
        <div className="w-full max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 h-16 lg:h-[4.5rem] 2xl:h-20 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Brand / Switch Profile */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* If inside active profile chat on desktop, show Switch Profile back button */}
            {activeProfile && onSwitchProfile && (
              <button
                type="button"
                onClick={onSwitchProfile}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 transition cursor-pointer min-h-[44px]"
                title="Return to Profile Dashboard"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-gray-500" />
                <span>Switch Profile</span>
              </button>
            )}

            {/* Brand Lockup */}
            <div className="flex items-center gap-2 lg:gap-3 shrink-0">
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="h-8 w-8 sm:h-9 sm:w-9 lg:h-10 lg:w-10 2xl:h-11 2xl:w-11 object-contain drop-shadow-sm shrink-0"
              />

              <div className="flex items-baseline gap-1.5 sm:gap-2">
                <span className="text-xl sm:text-2xl lg:text-[26px] 2xl:text-3xl font-bold tracking-tight bg-gradient-to-r from-[#F43F5E] via-[#D946EF] to-[#9333EA] bg-clip-text text-transparent">
                  Memento
                </span>
                <span className="hidden sm:inline-block text-[11px] sm:text-xs lg:text-[13px] px-2.5 py-0.5 rounded font-mono bg-gray-100 border border-gray-200 text-gray-600 font-medium">
                  PWA v1.0
                </span>
              </div>
            </div>

            {/* Tagline on Dashboard view */}
            {!activeProfile && (
              <span className="hidden lg:inline text-xs lg:text-sm text-gray-400 border-l border-gray-200 pl-3 italic font-sans">
                Re-live your memories through a different lens
              </span>
            )}

            {/* Active profile badge when inside chat */}
            {activeProfile && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-gray-50 border border-gray-200 text-xs lg:text-sm text-gray-800 shadow-xs max-w-[110px] sm:max-w-none truncate shrink">
                <span className="text-xs sm:text-sm select-none shrink-0">{activeProfile.emoji}</span>
                <span className="font-medium text-gray-900 truncate">{activeProfile.name}</span>
              </div>
            )}

            {/* Direct Public Info Links on wide screens */}
            <nav className="hidden xl:flex items-center gap-3 text-xs text-gray-500 border-l border-gray-200 pl-3">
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
          </div>

          {/* Right: Demo Quota, BYOK, Install App, Settings Gear, and User Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Demo Message Quota Pill — Always visible on both mobile and desktop */}
            {userQuota && (
              <div
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs lg:text-sm font-mono border transition shrink-0 ${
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

            {/* Desktop Actions */}
            <div className="hidden md:flex items-center gap-2 lg:gap-2.5">
              {/* BYOK Settings Modal Button */}
              <button
                type="button"
                onClick={onOpenBYOKModal}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium border transition cursor-pointer min-h-[44px] ${
                  isUserBYOK
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 font-semibold'
                    : 'bg-gray-100/80 text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
                title={isUserBYOK ? 'BYOK: Custom API Key Active' : 'API: Default Server Demo Key'}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isUserBYOK ? 'bg-emerald-500' : 'bg-gray-400'}`}
                />
                {isUserBYOK ? (
                  <span className="flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                    BYOK: Active
                  </span>
                ) : (
                  <span>API: Default (Demo)</span>
                )}
              </button>

              {/* Install App Button */}
              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium bg-gray-900 hover:bg-black text-white transition shadow-xs min-h-[44px]"
                  title="Install Memento PWA to Home Screen"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install App</span>
                </button>
              )}

              {/* Help & Feature Guide Button (?) */}
              <button
                type="button"
                onClick={() => {
                  setShowHelpModal(true);
                  setHasSeenHelpNotification(true);
                }}
                aria-label="How to use Memento (Help & Features)"
                className="relative p-2.5 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 border border-gray-200 transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                title="Help: Features & How to use Memento (?)"
              >
                <HelpCircle className="w-4 h-4 text-gray-700" />
                {!hasSeenHelpNotification && (
                  <span className="absolute top-1 right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                )}
              </button>

              {/* Settings Gear Icon Button */}
              <button
                type="button"
                onClick={onOpenContextDrawer}
                aria-label="Open Settings and Context Drawer"
                className="p-2.5 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 border border-gray-200 transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                title="Settings & Memory Context (⚙️)"
              >
                <Settings className="w-4 h-4" />
              </button>

              {/* User Session Profile / Sign In */}
              {currentUser ? (
                <div className="flex items-center gap-1.5 pl-1.5 border-l border-gray-200">
                  <div
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-xs lg:text-sm text-gray-700 min-h-[44px]"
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
                    <span className="hidden lg:inline text-xs lg:text-sm font-medium text-gray-800 max-w-[120px] truncate">
                      {currentUser.displayName || currentUser.email?.split('@')[0]}
                    </span>
                  </div>

                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      aria-label="Sign out"
                      className="p-2.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 border border-gray-200 transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                      title="Sign Out"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                onOpenLogin && (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-800 transition min-h-[44px]"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-gray-600" />
                    <span>Sign In</span>
                  </button>
                )
              )}
            </div>

            {/* Mobile Menu Trigger Button (☰) */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden flex items-center justify-center p-2 rounded-lg border border-gray-200 text-gray-700 bg-white hover:bg-gray-50 transition min-h-[44px] min-w-[44px] cursor-pointer"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Responsive Mobile Menu Dropdown / Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-gray-200 bg-white shadow-xl animate-in slide-in-from-top-2 duration-150 px-4 py-3 space-y-2">
            {/* Switch Profile (if in active profile) */}
            {activeProfile && onSwitchProfile && (
              <button
                type="button"
                onClick={() => {
                  onSwitchProfile();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg text-gray-800 hover:bg-gray-50 border border-gray-200 transition min-h-[44px] text-left"
              >
                <ArrowLeft className="w-4 h-4 text-gray-500" />
                <span>Switch Profile (Back to Dashboard)</span>
              </button>
            )}

            {/* BYOK Status in Mobile Menu */}
            <button
              type="button"
              onClick={() => {
                onOpenBYOKModal();
                setIsMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-lg text-gray-800 hover:bg-gray-50 border border-gray-200 transition min-h-[44px] text-left"
            >
              <div className="flex items-center gap-2.5">
                <Key className="w-4 h-4 text-gray-500" />
                <span>AI Key & Provider Settings</span>
              </div>
              <span
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  isUserBYOK
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-gray-100 text-gray-600 border border-gray-200'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isUserBYOK ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                {isUserBYOK ? 'BYOK: Active' : 'API: Default (Demo)'}
              </span>
            </button>

            {/* Settings & Memory Context */}
            <button
              type="button"
              onClick={() => {
                onOpenContextDrawer();
                setIsMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg text-gray-800 hover:bg-gray-50 border border-gray-200 transition min-h-[44px] text-left"
            >
              <Settings className="w-4 h-4 text-gray-500" />
              <span>Settings & Context Bank (⚙️)</span>
            </button>

            {/* Help & Features Guide */}
            <button
              type="button"
              onClick={() => {
                setShowHelpModal(true);
                setHasSeenHelpNotification(true);
                setIsMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg text-gray-800 hover:bg-gray-50 border border-gray-200 transition min-h-[44px] text-left"
            >
              <HelpCircle className="w-4 h-4 text-gray-500" />
              <span>Help & Feature Guide (?)</span>
            </button>

            {/* Public Info Pages in Mobile Drawer */}
            <div className="grid grid-cols-3 gap-2 py-1">
              <button
                type="button"
                onClick={() => {
                  handleNavigate('/about');
                  setIsMobileMenuOpen(false);
                }}
                className="px-2.5 py-2 text-center text-xs font-medium rounded-lg text-gray-700 hover:bg-gray-100 border border-gray-200 transition"
              >
                About
              </button>
              <button
                type="button"
                onClick={() => {
                  handleNavigate('/faq');
                  setIsMobileMenuOpen(false);
                }}
                className="px-2.5 py-2 text-center text-xs font-medium rounded-lg text-gray-700 hover:bg-gray-100 border border-gray-200 transition"
              >
                FAQ
              </button>
              <button
                type="button"
                onClick={() => {
                  handleNavigate('/support');
                  setIsMobileMenuOpen(false);
                }}
                className="px-2.5 py-2 text-center text-xs font-medium rounded-lg text-gray-700 hover:bg-gray-100 border border-gray-200 transition"
              >
                Support
              </button>
            </div>

            {/* Install App button if available */}
            {!isInstalled && (
              <button
                type="button"
                onClick={() => {
                  handleInstallClick();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg bg-gray-900 text-white hover:bg-black transition min-h-[44px] text-left"
              >
                <Download className="w-4 h-4" />
                <span>Install Memento App (PWA)</span>
              </button>
            )}

            {/* User Account / Sign Out */}
            {currentUser ? (
              <div className="pt-2 border-t border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-2 min-h-[44px]">
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName || 'Avatar'}
                      className="w-6 h-6 rounded-full object-cover border border-gray-200"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center text-xs font-semibold">
                      {(currentUser.displayName || currentUser.email || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="text-xs font-medium text-gray-800 truncate max-w-[160px]">
                    {currentUser.displayName || currentUser.email}
                  </span>
                </div>

                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      setIsMobileMenuOpen(false);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-red-600 hover:bg-red-50 border border-red-200 transition min-h-[44px]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            ) : (
              onOpenLogin && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenLogin();
                    setIsMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg bg-gray-900 text-white hover:bg-black transition min-h-[44px]"
                >
                  <UserIcon className="w-4 h-4" />
                  <span>Sign In</span>
                </button>
              )
            )}
          </div>
        )}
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

      {/* Help & Features Guide Modal */}
      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowHelpModal(false);
          }}
        >
          <div className="w-full max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-gray-200 shadow-2xl text-gray-900 overflow-hidden animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-gray-900 to-gray-700 flex items-center justify-center text-white shadow-xs">
                  <Brain className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Welcome to Memento</h3>
                  <p className="text-[11px] text-gray-500">Your multi-profile AI workspace with isolated memory</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
                aria-label="Close Help Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs text-gray-700">
              {/* Feature 1: Isolated Profiles (Workspaces) */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>1. Isolated Profiles (Workspaces)</span>
                </div>
                <p className="text-gray-600 text-[11.5px] leading-relaxed">
                  Memento lets you maintain independent workspaces (up to 2 in beta, such as <strong>Personal</strong> vs. <strong>Work / Coding</strong>).
                </p>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-gray-600 pl-1">
                  <li>Click <strong>&larr; Switch Profile</strong> in the top header to return to the workspace dashboard.</li>
                  <li>Click the <strong>pencil (✎)</strong> icon on any profile card to rename it inline anytime.</li>
                  <li>Selecting a profile automatically starts a <strong>fresh new chat</strong> ready for your next question, while all previous discussions remain saved in the <strong>Chats</strong> drawer.</li>
                  <li>Click <strong>+ Add Profile</strong> on the dashboard to spin up your second isolated workspace.</li>
                </ul>
              </div>

              {/* Feature 2: Strict Isolated & Auto-Learned Memory */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>2. Strict Isolated & Auto-Learned Memory</span>
                </div>
                <p className="text-gray-600 text-[11.5px] leading-relaxed">
                  Facts shared in one profile <em>never leak</em> to another. Tell your Personal profile your private preferences or schedule, and your Work profile will never know them.
                </p>
                <p className="text-[11.5px] text-gray-600 leading-relaxed">
                  Memento continuously extracts and learns key facts in the background as you talk. Click the <strong>Settings & Memory Context (⚙️)</strong> button in the header to inspect, manually edit, delete, or export your saved facts as JSON anytime.
                </p>
              </div>

              {/* Feature 3: Transparent Recall & Developer Inspector */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <span>3. Transparent Recall & Developer Inspector</span>
                </div>
                <p className="text-gray-600 text-[11.5px] leading-relaxed">
                  Every AI response is completely auditable. Look for the collapsible <strong>▸ Used X memories</strong> accordion tray directly under the assistant's reply to inspect the exact profile facts injected into that specific turn's prompt context.
                </p>
                <p className="text-[11.5px] text-gray-600 leading-relaxed">
                  Curious how the AI was prompted? Click <strong>View Generation Code</strong> on any assistant bubble to review the exact system prompt, temperature, model parameters, and raw JSON payload via the developer modal.
                </p>
              </div>

              {/* Feature 4: Demo Quota & Multi-Provider BYOK */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                  <Brain className="w-4 h-4 text-amber-600" />
                  <span>4. Demo Quota & Multi-Provider BYOK</span>
                </div>
                <p className="text-gray-600 text-[11.5px] leading-relaxed">
                  New users receive <strong>50 free demo messages</strong> powered by Gemini 2.5 Flash (tracked in the top header as <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-gray-200 text-gray-800">Demo: X/50</span>).
                </p>
                <p className="text-[11.5px] text-gray-600 leading-relaxed">
                  Want unlimited chats with your own keys? Memento supports Bring-Your-Own-Key (BYOK) across <strong>Google Gemini, Anthropic Claude, OpenAI GPT, xAI Grok, Moonshot Kimi, and OpenRouter / Custom</strong>.
                </p>
                <div className="p-2.5 rounded-lg bg-white border border-gray-200 text-[11px] text-gray-600">
                  <strong className="text-gray-800">Single-Call Billing:</strong> Every response is generated in a single direct LLM call—no hidden multi-agent loops, recursive retries, or runaway token burn.
                </div>
              </div>

              {/* Feature 5: NEW — How to Get an API Key */}
              <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <Key className="w-4 h-4 text-amber-600" />
                  <span>5. How to Get an API Key (3-Step Guide)</span>
                </div>

                <ol className="list-decimal list-inside space-y-1.5 text-[11.5px] text-gray-700 pl-1 leading-relaxed">
                  <li>
                    <strong>Sign in to your provider portal:</strong> Choose from one of the official developer consoles below:
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 font-sans">
                      <a
                        href="https://aistudio.google.com/app/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-gray-800 transition shadow-2xs group"
                      >
                        <span className="font-medium">Google AI Studio</span>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-600" />
                      </a>
                      <a
                        href="https://platform.openai.com/api-keys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-gray-800 transition shadow-2xs group"
                      >
                        <span className="font-medium">OpenAI Platform</span>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-600" />
                      </a>
                      <a
                        href="https://console.anthropic.com/settings/keys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-gray-800 transition shadow-2xs group"
                      >
                        <span className="font-medium">Anthropic Console</span>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-600" />
                      </a>
                      <a
                        href="https://openrouter.ai/keys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-gray-800 transition shadow-2xs group"
                      >
                        <span className="font-medium">OpenRouter</span>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-600" />
                      </a>
                      <a
                        href="https://console.x.ai/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-gray-800 transition shadow-2xs group"
                      >
                        <span className="font-medium">xAI Console</span>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-600" />
                      </a>
                      <a
                        href="https://platform.moonshot.cn/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-gray-800 transition shadow-2xs group"
                      >
                        <span className="font-medium">Moonshot Platform</span>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-600" />
                      </a>
                    </div>
                  </li>
                  <li>
                    <strong>Generate your secret key:</strong> Click <em>"Create new secret key"</em> (or <em>"Get API Key"</em>) and copy the generated key string to your clipboard.
                  </li>
                  <li>
                    <strong>Configure Memento:</strong> Click the <strong>BYOK</strong> button in the top navigation bar, select your provider, paste your key, and select your preferred model. Your key is stored securely in your browser's local storage and sent only to the provider.
                  </li>
                </ol>

                {/* Amber Callout Box: Consumer Plans vs. Developer API */}
                <div className="p-3 rounded-lg bg-amber-100/70 border border-amber-300 text-amber-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>Important: Consumer Plans vs. Developer API Keys</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-800">
                    Free consumer accounts and consumer subscriptions (such as <strong>ChatGPT Plus</strong>, <strong>Claude Pro</strong>, or <strong>SuperGrok</strong>) do <strong>NOT</strong> include free API credits. Developer APIs operate independently: most providers (OpenAI, Anthropic, xAI, Moonshot) require prepaid developer billing credits ($5+) before a key works, while free API tiers (Google AI Studio / select OpenRouter models) enforce strict rate limits.
                  </p>
                </div>

                {/* Embedded 16:9 Video Tutorial */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-gray-700">Video Walkthrough:</div>
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-gray-200 shadow-xs bg-black">
                    <iframe
                      src={API_KEY_TUTORIAL_VIDEO_URL}
                      title="How to get an API key tutorial"
                      className="absolute inset-0 w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Video tutorial provided by{' '}
                    <a
                      href={API_KEY_TUTORIAL_SOURCE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-purple-600 underline font-medium hover:text-purple-700"
                    >
                      KnowledgeBase on YouTube
                    </a>.
                  </p>
                </div>
              </div>

              {/* Feature 6: Install PWA */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                  <Smartphone className="w-4 h-4 text-indigo-600" />
                  <span>6. Mobile & Desktop App (PWA)</span>
                </div>
                <p className="text-gray-600 text-[11.5px] leading-relaxed">
                  Memento is a fully installable Progressive Web App (PWA). Click <strong>Install App</strong> in the header or browser menu to add Memento to your phone or PC home screen for a fullscreen native experience with instant loading and offline capability.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-gray-50/60 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-gray-500">
                <button
                  type="button"
                  onClick={() => {
                    setShowHelpModal(false);
                    handleNavigate('/about');
                  }}
                  className="hover:text-gray-900 transition underline underline-offset-2 cursor-pointer"
                >
                  About Memento
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowHelpModal(false);
                    handleNavigate('/faq');
                  }}
                  className="hover:text-gray-900 transition underline underline-offset-2 cursor-pointer"
                >
                  FAQ
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowHelpModal(false);
                    handleNavigate('/support');
                  }}
                  className="hover:text-gray-900 transition underline underline-offset-2 cursor-pointer"
                >
                  Support
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="w-full sm:w-auto px-5 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-medium transition cursor-pointer shadow-xs"
              >
                Got it, let's explore!
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
