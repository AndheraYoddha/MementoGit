/**
 * =================================================================================================
 * ARCHITECTURE MODULE: Public Info Pages Viewer (InfoPages.tsx)
 * =================================================================================================
 *
 * PURPOSE:
 * Renders the public About Memento, FAQ, and Support pages.
 * Styled in Memento's clean light-mode aesthetic (modeled directly after LegalDocs.tsx):
 * - Backgrounds: #ffffff / #f7f7f8
 * - Borders: #e5e5e5
 * - Text: #111827
 *
 * FEATURES:
 * 1. Tab Switcher (About Memento | FAQ | Support)
 * 2. Back to Workspace (if logged in) or Back to Sign In
 * 3. Copy email button with clipboard confirmation
 * 4. Full SPA-friendly navigation links in footer (/terms, /privacy, /about, /faq, /support)
 * =================================================================================================
 */

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  HelpCircle,
  LifeBuoy,
  ArrowLeft,
  Mail,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Layers,
  Cpu,
  CheckCircle2,
  Bug
} from 'lucide-react';

export type InfoTab = 'about' | 'faq' | 'support';

export interface InfoPagesProps {
  initialTab?: InfoTab;
  onClose?: () => void;
  onTabChange?: (tab: InfoTab) => void;
  isLoggedIn?: boolean;
  onNavigate?: (path: string) => void;
}

export const InfoPages: React.FC<InfoPagesProps> = ({
  initialTab = 'about',
  onClose,
  onTabChange,
  isLoggedIn = false,
  onNavigate
}) => {
  const [activeTab, setActiveTab] = useState<InfoTab>(initialTab);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleSelectTab = (tab: InfoTab) => {
    setActiveTab(tab);
    if (onTabChange) {
      onTabChange(tab);
    }
  };

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else if (onNavigate) {
      onNavigate('/');
    } else if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleNavigatePath = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else if (typeof window !== 'undefined') {
      window.history.pushState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleCopyEmail = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText('armanrajaratnam@gmail.com');
        setCopiedEmail(true);
        setTimeout(() => setCopiedEmail(false), 2000);
      }
    } catch {
      // Fallback if clipboard API is restricted
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    }
  };

  // Tab switcher component
  const tabBar = (
    <div className="bg-[#f7f7f8] p-1 rounded-xl border border-[#e5e5e5] inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => handleSelectTab('about')}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
          activeTab === 'about'
            ? 'bg-[#ffffff] text-[#111827] font-semibold shadow-2xs'
            : 'text-gray-500 hover:text-[#111827]'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>About Memento</span>
      </button>

      <button
        type="button"
        onClick={() => handleSelectTab('faq')}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
          activeTab === 'faq'
            ? 'bg-[#ffffff] text-[#111827] font-semibold shadow-2xs'
            : 'text-gray-500 hover:text-[#111827]'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
        <span>FAQ</span>
      </button>

      <button
        type="button"
        onClick={() => handleSelectTab('support')}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
          activeTab === 'support'
            ? 'bg-[#ffffff] text-[#111827] font-semibold shadow-2xs'
            : 'text-gray-500 hover:text-[#111827]'
        }`}
      >
        <LifeBuoy className="w-3.5 h-3.5" />
        <span>Support</span>
      </button>
    </div>
  );

  // Tab 1: About Memento
  const renderAboutTab = () => (
    <article className="space-y-6 text-[#111827] text-sm leading-relaxed">
      {/* Document Header Metadata */}
      <header className="p-4 sm:p-6 rounded-2xl bg-[#f7f7f8] border border-[#e5e5e5] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#F43F5E] via-[#D946EF] to-[#9333EA] flex items-center justify-center text-white shadow-2xs">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <h1 className="font-bold text-[#111827] text-lg sm:text-xl tracking-tight">
              About Memento
            </h1>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[#ffffff] text-[#111827] border border-[#e5e5e5] shadow-2xs">
            Early Access / Beta
          </span>
        </div>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed pt-1">
          Re-live your memories through a different lens — Memento is a personal, model-agnostic AI workspace built around a simple idea: your AI memory should belong to you, independent of any single AI provider.
        </p>
      </header>

      {/* Main Narrative */}
      <section className="space-y-3">
        <p>
          Most AI tools blend every part of your life into one crowded memory bucket, mixing work and coding rules with personal routines or creative writing. Memento organizes your AI experience into separate, Netflix-style profiles under a single account:
        </p>

        <div className="grid grid-cols-1 gap-3.5 pt-2">
          {/* Isolated Profiles */}
          <div className="p-4 rounded-xl bg-[#ffffff] border border-[#e5e5e5] space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
              <Layers className="w-4 h-4 text-[#D946EF]" />
              <span>Isolated Profiles</span>
            </div>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              Keep Work, Health, Personal, and Creative workspaces strictly separate with zero cross-talk.
            </p>
          </div>

          {/* Transparent & Portable Memory */}
          <div className="p-4 rounded-xl bg-[#ffffff] border border-[#e5e5e5] space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Transparent & Portable Memory</span>
            </div>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              Inspect what the AI remembers using collapsible recall trays, edit facts anytime, or export your memory bank as JSON.
            </p>
          </div>

          {/* Bring Your Own Model */}
          <div className="p-4 rounded-xl bg-[#ffffff] border border-[#e5e5e5] space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
              <Cpu className="w-4 h-4 text-purple-600" />
              <span>Bring Your Own Model</span>
            </div>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              Start with free demo messages, then plug in your own API keys (Gemini, Claude, GPT, Grok, Kimi, or OpenRouter) without losing your saved context.
            </p>
          </div>
        </div>
      </section>

      {/* Closing Note */}
      <section className="p-4 rounded-xl bg-[#f7f7f8] border border-[#e5e5e5] text-xs sm:text-sm text-gray-600 leading-relaxed">
        Memento is currently in early access as we continue expanding our memory engine and workspace features.
      </section>
    </article>
  );

  // Tab 2: Frequently Asked Questions (FAQ)
  const renderFaqTab = () => {
    const faqItems = [
      {
        question: 'What is Memento?',
        answer:
          'Memento is an AI chat workspace that lets you create separate profiles—each with its own isolated memory—and switch between multiple AI models under one account.'
      },
      {
        question: 'How do separate profiles work?',
        answer:
          'Every profile (such as Work, Personal, or Creative Writing) stores its own facts and conversation threads independently, ensuring context from one area of your life never bleeds into another.'
      },
      {
        question: 'Do I need my own API key to get started?',
        answer:
          'No—new accounts include 50 free demo messages out of the box, after which you can connect your own API key (BYOK) from providers like Google Gemini, Anthropic Claude, OpenAI, xAI Grok, Moonshot Kimi, or OpenRouter.'
      },
      {
        question: 'Can I see and control what Memento remembers?',
        answer:
          'Yes—you can expand the Used X memories tray beneath any AI reply to see the exact facts that shaped the answer, or open the Settings drawer to edit, delete, or export your memories as JSON anytime.'
      },
      {
        question: 'Is my data private?',
        answer:
          'Your profiles, chats, and memories are strictly isolated to your account, encrypted in transit and at rest, and never sold or used to train AI models.'
      },
      {
        question: 'How can I share feedback or request account deletion?',
        answer: (
          <span>
            Memento is currently in early access—reach out anytime at{' '}
            <a
              href="mailto:armanrajaratnam@gmail.com"
              className="font-medium text-[#111827] underline underline-offset-2 hover:text-black"
            >
              armanrajaratnam@gmail.com
            </a>{' '}
            for support, feedback, or complete deletion of your account and stored data.
          </span>
        )
      }
    ];

    return (
      <article className="space-y-6 text-[#111827] text-sm leading-relaxed">
        {/* Document Header Metadata */}
        <header className="p-4 sm:p-6 rounded-2xl bg-[#f7f7f8] border border-[#e5e5e5] space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-2xs">
              <HelpCircle className="w-4 h-4 text-white" />
            </div>
            <h1 className="font-bold text-[#111827] text-lg sm:text-xl tracking-tight">
              Frequently Asked Questions (FAQ)
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
            Common questions about Memento profiles, memory isolation, model billing, and privacy.
          </p>
        </header>

        {/* Q&A Cards */}
        <div className="space-y-3.5">
          {faqItems.map((item, idx) => (
            <div
              key={idx}
              className="p-4 sm:p-5 rounded-2xl bg-[#ffffff] border border-[#e5e5e5] space-y-2 shadow-2xs"
            >
              <h2 className="text-sm sm:text-base font-bold text-[#111827] flex items-start gap-2.5">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{item.question}</span>
              </h2>
              <div className="text-xs sm:text-sm text-gray-600 leading-relaxed pl-7.5">
                {item.answer}
              </div>
            </div>
          ))}
        </div>
      </article>
    );
  };

  // Tab 3: Support & Bug Reports
  const renderSupportTab = () => (
    <article className="space-y-6 text-[#111827] text-sm leading-relaxed">
      {/* Document Header Metadata */}
      <header className="p-4 sm:p-6 rounded-2xl bg-[#f7f7f8] border border-[#e5e5e5] space-y-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-2xs">
            <LifeBuoy className="w-4 h-4 text-white" />
          </div>
          <h1 className="font-bold text-[#111827] text-lg sm:text-xl tracking-tight">
            Support & Bug Reports
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          Memento is currently in early access. If you run into a bug, notice a visual issue, have feature feedback, or want to request account/data deletion, please email us directly.
        </p>
      </header>

      {/* Prominent Email Contact Card */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#ffffff] border border-[#e5e5e5] space-y-4 shadow-2xs text-center sm:text-left">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider font-semibold text-gray-500">
              Primary Support Channel
            </div>
            <div className="text-base sm:text-lg font-mono font-bold text-[#111827]">
              armanrajaratnam@gmail.com
            </div>
            <p className="text-xs text-gray-500">
              Direct inbox of the creator & developer. Typical response within 24-48 hours.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href="mailto:armanrajaratnam@gmail.com?subject=Memento%20Support%20%2F%20Bug%20Report"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium bg-[#111827] hover:bg-black text-white shadow-xs transition cursor-pointer min-h-[42px]"
            >
              <Mail className="w-4 h-4" />
              <span>Email Support</span>
            </a>

            <button
              type="button"
              onClick={handleCopyEmail}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium bg-[#f7f7f8] hover:bg-gray-200 border border-[#e5e5e5] text-[#111827] transition cursor-pointer min-h-[42px]"
            >
              {copiedEmail ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-gray-500" />
                  <span>Copy Email</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Helpful Details for Bug Reports Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#f7f7f8] border border-[#e5e5e5] space-y-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#111827]">
          <Bug className="w-4 h-4 text-amber-600" />
          <span>Helpful details for bug reports:</span>
        </div>
        <ul className="space-y-2 text-xs sm:text-sm text-gray-600 pl-1">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span><strong>Device & browser used:</strong> (e.g., iPhone 15 Safari, Chrome 128 on macOS/Windows, PWA standalone).</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span><strong>What happened vs. what you expected:</strong> Brief step-by-step reproduction notes.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span><strong>Screenshots or error messages:</strong> Attach any error dialog or console message if available.</span>
          </li>
        </ul>
      </div>

      {/* Account Deletion Notice */}
      <div className="p-4 rounded-xl bg-[#ffffff] border border-[#e5e5e5] text-xs text-gray-500 space-y-1">
        <div className="font-semibold text-gray-700">Account & Data Deletion Requests</div>
        <p>
          To permanently erase your account, all profiles, memories, and chat threads from Firebase and Cloud Firestore, email with the subject <em>"Memento Account Deletion"</em> from the registered email address.
        </p>
      </div>
    </article>
  );

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#111827] flex flex-col justify-between font-sans selection:bg-gray-200 selection:text-[#111827]">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 w-full bg-[#ffffff] border-b border-[#e5e5e5] shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="flex items-center gap-2 group cursor-pointer text-left"
              title="Return to Memento"
            >
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="h-7 w-7 sm:h-8 sm:w-8 object-contain drop-shadow-sm shrink-0"
              />
              <span className="font-semibold text-[#111827] text-base tracking-tight group-hover:text-black">
                Memento
              </span>
            </button>
            <div className="hidden sm:block">{tabBar}</div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#f7f7f8] hover:bg-gray-200 border border-[#e5e5e5] text-[#111827] transition cursor-pointer min-h-[36px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isLoggedIn ? 'Back to Workspace' : 'Back to Sign In'}</span>
            </button>
          </div>
        </div>

        {/* Mobile Tab Bar */}
        <div className="sm:hidden px-4 py-2 border-t border-[#e5e5e5] bg-[#ffffff] flex justify-center">
          {tabBar}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl mx-auto w-full p-4 sm:p-6 my-4 sm:my-8">
        <div className="bg-[#ffffff] rounded-2xl border border-[#e5e5e5] p-6 sm:p-10 shadow-xs">
          {activeTab === 'about' && renderAboutTab()}
          {activeTab === 'faq' && renderFaqTab()}
          {activeTab === 'support' && renderSupportTab()}
        </div>
      </main>

      {/* Public Footer */}
      <footer className="w-full py-6 px-4 text-center border-t border-[#e5e5e5] bg-[#ffffff]">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <div>
            &copy; {new Date().getFullYear()} Memento by Arman Rajaratnam. All rights reserved.
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleSelectTab('about')}
              className={`hover:text-[#111827] transition underline underline-offset-2 cursor-pointer ${
                activeTab === 'about' ? 'font-semibold text-[#111827]' : ''
              }`}
            >
              About Memento
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleSelectTab('faq')}
              className={`hover:text-[#111827] transition underline underline-offset-2 cursor-pointer ${
                activeTab === 'faq' ? 'font-semibold text-[#111827]' : ''
              }`}
            >
              FAQ
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleSelectTab('support')}
              className={`hover:text-[#111827] transition underline underline-offset-2 cursor-pointer ${
                activeTab === 'support' ? 'font-semibold text-[#111827]' : ''
              }`}
            >
              Support
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleNavigatePath('/terms')}
              className="hover:text-[#111827] transition underline underline-offset-2 cursor-pointer"
            >
              Terms of Service
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleNavigatePath('/privacy')}
              className="hover:text-[#111827] transition underline underline-offset-2 cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
