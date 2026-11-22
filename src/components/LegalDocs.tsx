/**
 * =================================================================================================
 * ARCHITECTURE MODULE: Legal Documents Viewer (LegalDocs.tsx)
 * =================================================================================================
 *
 * PURPOSE:
 * Renders the verbatim Terms of Service and Privacy Policy for Memento (v4.0.0).
 * Styled in Memento's clean light-mode aesthetic:
 * - Backgrounds: #ffffff / #f7f7f8
 * - Borders: #e5e5e5
 * - Text: #111827
 *
 * FEATURES:
 * 1. Tab Switcher (Terms of Service | Privacy Policy)
 * 2. Back to Sign In / Back to Workspace action
 * 3. Exact verbatim documents with clean semantic headings, bolding, and bullet lists
 * 4. Dual presentation: Full Page (/terms, /privacy) and In-Login Modal
 * =================================================================================================
 */

import React, { useState, useEffect } from 'react';
import {
  Scale,
  ShieldCheck,
  ArrowLeft,
  X,
  Calendar,
  Building,
  User,
  Mail
} from 'lucide-react';

export type LegalDocTab = 'terms' | 'privacy';

export interface LegalDocsProps {
  initialTab?: LegalDocTab;
  mode?: 'page' | 'modal';
  onClose?: () => void;
  onTabChange?: (tab: LegalDocTab) => void;
  onNavigate?: (path: string) => void;
  isLoggedIn?: boolean;
}

export const LegalDocs: React.FC<LegalDocsProps> = ({
  initialTab = 'terms',
  mode = 'page',
  onClose,
  onTabChange,
  onNavigate,
  isLoggedIn = false
}) => {
  const [activeTab, setActiveTab] = useState<LegalDocTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleSelectTab = (tab: LegalDocTab) => {
    setActiveTab(tab);
    if (onTabChange) {
      onTabChange(tab);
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

  const renderTermsOfService = () => (
    <article className="space-y-6 text-[#111827] text-sm leading-relaxed">
      {/* Document Header Metadata */}
      <header className="p-4 sm:p-5 rounded-2xl bg-[#f7f7f8] border border-[#e5e5e5] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#111827]" />
            <h1 className="font-bold text-[#111827] text-lg sm:text-xl tracking-tight">
              Memento — Terms of Service
            </h1>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[#ffffff] text-[#111827] border border-[#e5e5e5] shadow-2xs">
            Version: 4.0.0 (Early Access / Beta)
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#e5e5e5] text-xs text-gray-600">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Effective Date: <strong>22nd November 2026</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Application: <strong>Memento</strong> (<a href="https://memento-7d7c1.web.app" target="_blank" rel="noopener noreferrer" className="text-[#111827] underline underline-offset-2">https://memento-7d7c1.web.app</a>)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Operator: <strong>Arman Rajaratnam, Chennai, Tamil Nadu, India</strong></span>
          </div>
        </div>
        <div className="pt-1 text-xs text-gray-600 flex items-center gap-1.5 border-t border-[#e5e5e5]">
          <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <span>Contact: <a href="mailto:armanrajaratnam@gmail.com" className="text-[#111827] underline underline-offset-2 font-medium">armanrajaratnam@gmail.com</a></span>
        </div>
      </header>

      {/* 1. Acceptance of Terms */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">1</span>
          Acceptance of Terms
        </h2>
        <p>
          Welcome to Memento ("Re-live your memories through a different lens"). By creating an account, signing in, accepting our pre-authentication consent prompt, or using the Memento web application and related services (collectively, the "Service"), you agree to be bound by these Terms of Service ("Terms") and our Privacy Policy. If you do not agree to these Terms, do not sign up for or use the Service.
        </p>
        <p>
          These Terms constitute a binding agreement between you and Arman Rajaratnam ("Memento", "we", "us", or "our").
        </p>
      </section>

      {/* 2. Eligibility & Pre-Authentication Consent */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">2</span>
          Eligibility & Pre-Authentication Consent
        </h2>
        <p>
          You must be at least 18 years of age and capable of forming a binding contract under applicable law to use Memento. Before registering an Email/Password account or connecting a new Google Sign-In account, you must actively confirm your age and accept these Terms and our Privacy Policy. By registering an account, you represent and warrant that you meet this age requirement.
        </p>
      </section>

      {/* 3. Single-User Account & Multi-Profile Rules */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">3</span>
          Single-User Account & Multi-Profile Rules
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Personal, Single-User License:</strong> Memento is designed as a personal workspace under a "One Account, Many Personas" model. Each account is strictly for one individual user. You may not share login credentials, pool subscriptions across multiple people, or resell access to your account.
          </li>
          <li>
            <strong>Account Security & Device Account Chooser:</strong> You are responsible for maintaining the confidentiality of your login credentials (Google Sign-In or Email/Password) and for all activity that occurs under your account. For returning-user convenience, Memento may display a local "Choose an account" screen using non-sensitive account labels stored in your browser. You should remove saved accounts on shared or public devices.
          </li>
          <li>
            <strong>Profiles & Strict Context Separation:</strong> You may create isolated workspaces ("Profiles") to separate different contexts (such as Work, Personal, Health, or Creative Writing). Each Profile maintains its own strictly isolated memory bank and conversation threads, and you are solely responsible for the prompts, facts, and JSON memory files you store or import into each Profile.
          </li>
        </ul>
      </section>

      {/* 4. Service Tiers, Demo Quotas & Availability */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">4</span>
          Service Tiers, Demo Quotas & Availability
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Early Access / Beta Release:</strong> Memento v4.0.0 is currently offered as an early-access release. Features, profile caps (currently up to 2 Profiles on the free beta tier), and message quotas (currently 50 server-sponsored demo messages per account) may change, reset, or be discontinued at any time without prior notice.
          </li>
          <li>
            <strong>No Uptime Guarantee:</strong> While Memento runs on cloud infrastructure, we do not guarantee uninterrupted, error-free, or continuous availability during this early-access phase.
          </li>
        </ul>
      </section>

      {/* 5. Bring-Your-Own-Key (BYOK) & Multi-Provider AI Models */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">5</span>
          Bring-Your-Own-Key (BYOK) & Multi-Provider AI Models
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Model-Agnostic Interface:</strong> Memento acts as an application and memory-management layer, not an AI model provider. Beyond the built-in server demo quota, you may connect your own third-party API keys across supported providers — including Google Gemini, Anthropic Claude, OpenAI GPT, xAI Grok, Moonshot Kimi, and Custom OpenAI-compatible endpoints (such as OpenRouter, DeepSeek, Groq, Together, or compatible /v1 APIs).
          </li>
          <li>
            <strong>Your Responsibility for API Keys & Billing:</strong> You represent that any API key or custom endpoint you connect is legitimately obtained and authorized for your use. Consumer chat subscriptions (such as ChatGPT Plus, Claude Pro, or Gemini Advanced) are separate from developer APIs. You are solely responsible for all third-party usage fees, prepaid developer credits, rate limits, billing charges, and compliance with the Terms of Service and Acceptable Use Policies of your chosen AI provider(s).
          </li>
          <li>
            <strong>Single-Call BYOK Architecture:</strong> When you chat using a BYOK key, Memento uses your key strictly for your primary chat responses and live model discovery. Background automatic fact extraction runs on Memento's own server-side Gemini API key so your external BYOK key is not billed a second time for background memory extraction.
          </li>
          <li>
            <strong>Key Handling & Custom Endpoint Restrictions:</strong> When you enter a BYOK key in Memento, it is saved locally in your browser storage (localStorage) for session convenience and transmitted over encrypted HTTPS to Memento's authenticated backend proxy strictly in memory to complete your request. Do not enter personal API keys on shared or public devices. Custom API Base URLs must use HTTPS in production and may not target private networks, loopback addresses, or internal cloud metadata endpoints.
          </li>
        </ul>
      </section>

      {/* 6. User Content & Intellectual Property */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">6</span>
          User Content & Intellectual Property
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Your Ownership:</strong> You retain full ownership of all prompts you submit, conversations you hold, and memory facts you create, edit, or export (including JSON memory exports) within Memento.
          </li>
          <li>
            <strong>License to Operate the Service:</strong> You grant Memento a limited, non-exclusive, revocable license to store, process, index, and transmit your content solely as necessary to operate, secure, and deliver the Service to you (including routing prompts and active Profile memories to your selected AI model).
          </li>
          <li>
            <strong>Memento Property:</strong> All software, interface designs, logos, branding, and underlying code (excluding your User Content and open-source components) remain the exclusive property of Arman Rajaratnam / Memento.
          </li>
        </ul>
      </section>

      {/* 7. Acceptable Use */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">7</span>
          Acceptable Use
        </h2>
        <p>You agree not to use Memento to:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#111827]">
          <li>Violate any applicable local, national, or international law or regulation;</li>
          <li>Bypass or attempt to circumvent demo message quotas, rate limits, profile limits, SSRF protections, or authentication controls;</li>
          <li>Use Memento's backend proxy to probe private networks, cloud metadata endpoints, or unauthorized third-party hosts;</li>
          <li>Reverse-engineer, scrape, probe, or disrupt Memento's servers, APIs, WebSocket endpoints, or database security rules;</li>
          <li>Generate or distribute unlawful, abusive, defamatory, infringing, or harmful material, or use the Service in violation of underlying AI model safety policies.</li>
        </ul>
      </section>

      {/* 8. AI Output Disclaimer (No Professional Advice) */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">8</span>
          AI Output Disclaimer (No Professional Advice)
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Experimental Nature of AI:</strong> Responses generated through Memento are produced by third-party artificial intelligence models. AI outputs may be inaccurate, incomplete, outdated, or fabricated ("hallucinations").
          </li>
          <li>
            <strong>Not Professional Advice:</strong> Even if you organize conversations under Profiles such as "Health," "Finance," or "Work," outputs generated through Memento are for informational and personal productivity purposes only. They do not constitute medical, legal, financial, psychological, or other licensed professional advice. Always consult a qualified human professional before making decisions affecting your health, finances, or legal rights.
          </li>
        </ul>
      </section>

      {/* 9. Disclaimer of Warranties & Limitation of Liability */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">9</span>
          Disclaimer of Warranties & Limitation of Liability
        </h2>
        <p>
          To the maximum extent permitted by applicable law, Memento is provided on an "AS IS" and "AS AVAILABLE" basis without warranties of any kind, whether express or implied.
        </p>
        <p>
          To the fullest extent permitted by law, Memento and Arman Rajaratnam shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of data, profits, or third-party API credits arising out of your use of or inability to use the Service. Our total aggregate liability for any claim arising out of these Terms shall not exceed the amount you paid to Memento in the three (3) months preceding the claim (or INR 1,000 / USD 10 if you are on a free tier).
        </p>
      </section>

      {/* 10. Suspension & Termination */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">10</span>
          Suspension & Termination
        </h2>
        <p>
          You may stop using Memento at any time and request complete deletion of your account and stored data by emailing <a href="mailto:armanrajaratnam@gmail.com" className="text-[#111827] font-semibold underline underline-offset-2">armanrajaratnam@gmail.com</a>. We reserve the right to suspend or terminate your access immediately if you violate these Terms, abuse demo quotas, or compromise platform security.
        </p>
      </section>

      {/* 11. Changes to Terms & Governing Law */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">11</span>
          Changes to Terms & Governing Law
        </h2>
        <p>
          We may update these Terms as Memento evolves. If we make material changes, we will update the "Effective Date" and version above and notify you within the application. Continued use of Memento after an update constitutes acceptance of the revised Terms.
        </p>
        <p>
          These Terms shall be governed by and construed in accordance with the laws of India, with exclusive jurisdiction vested in the courts of Chennai, Tamil Nadu, India.
        </p>
        <p className="pt-1 text-xs text-gray-600">
          <strong>Contact:</strong> For legal or account questions, contact Arman Rajaratnam at <a href="mailto:armanrajaratnam@gmail.com" className="text-[#111827] underline underline-offset-2">armanrajaratnam@gmail.com</a>.
        </p>
      </section>
    </article>
  );

  const renderPrivacyPolicy = () => (
    <article className="space-y-6 text-[#111827] text-sm leading-relaxed">
      {/* Document Header Metadata */}
      <header className="p-4 sm:p-5 rounded-2xl bg-[#f7f7f8] border border-[#e5e5e5] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#111827]" />
            <h1 className="font-bold text-[#111827] text-lg sm:text-xl tracking-tight">
              Memento — Privacy Policy
            </h1>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[#ffffff] text-[#111827] border border-[#e5e5e5] shadow-2xs">
            Version: 4.0.0 (Early Access / Beta)
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#e5e5e5] text-xs text-gray-600">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Effective Date: <strong>22nd November 2026</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Application: <strong>Memento</strong> (<a href="https://memento-7d7c1.web.app" target="_blank" rel="noopener noreferrer" className="text-[#111827] underline underline-offset-2">https://memento-7d7c1.web.app</a>)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Data Fiduciary / Operator: <strong>Arman Rajaratnam, Chennai, Tamil Nadu, India</strong></span>
          </div>
        </div>
        <div className="pt-1 text-xs text-gray-600 flex items-center gap-1.5 border-t border-[#e5e5e5]">
          <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <span>Privacy & Grievance Email: <a href="mailto:armanrajaratnam@gmail.com" className="text-[#111827] underline underline-offset-2 font-medium">armanrajaratnam@gmail.com</a></span>
        </div>
      </header>

      {/* 1. Overview & Commitment */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">1</span>
          Overview & Commitment
        </h2>
        <p>
          Memento ("Re-live your memories through a different lens") respects your privacy and is engineered around strict context isolation and user data portability. This Privacy Policy explains what personal data we collect when you sign up for and use Memento (<a href="https://memento-7d7c1.web.app" target="_blank" rel="noopener noreferrer" className="text-[#111827] underline underline-offset-2">https://memento-7d7c1.web.app</a>), how your Profile memories and AI requests are processed, who receives data to make the Service work, and how you can export or delete your data.
        </p>
        <p className="font-semibold text-[#111827]">
          We never sell your personal data, conversation history, or Profile memories to third parties or advertisers.
        </p>
      </section>

      {/* 2. Data We Collect */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">2</span>
          Data We Collect
        </h2>
        <p>When you create an account and use Memento, we collect only the data required to provide the Service:</p>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Account & Identity Data (via Firebase Authentication):</strong> If you sign in with Google, we receive your email address, display name, profile picture URL, and unique Firebase User ID (<code>uid</code>). If you sign up with Email/Password, we store your email address and encrypted authentication credentials managed by Firebase Authentication. New users must accept our Terms and Privacy Policy before Google Sign-In or account creation proceeds.
          </li>
          <li>
            <strong>Workspace & Memory Data (stored in Cloud Firestore):</strong> Your isolated workspace records, including:
            <ul className="list-disc pl-5 mt-1.5 space-y-1 text-gray-700">
              <li>Profile names, emojis, and settings you create (such as "Personal," "Work," or "Health");</li>
              <li>Structured memory facts (<code>preference</code>, <code>constraint</code>, <code>stack</code>, <code>project</code>, <code>fact</code>, <code>instruction</code>) added manually by you, imported via JSON, or automatically extracted from your chats;</li>
              <li>Conversation threads and messages within each isolated Profile.</li>
            </ul>
          </li>
          <li>
            <strong>Usage, Consent & Quota Metadata:</strong> Message counters (tracking your demo message usage up to the 50-message limit), consent acceptance timestamps (<code>consentAcceptedAt</code> and <code>termsVersion</code>), last-active timestamps, and basic technical logs (such as HTTP status codes and rate-limit events) needed to prevent abuse and maintain stability.
          </li>
          <li>
            <strong>Local Browser Storage (localStorage):</strong> We use browser localStorage on your device to store: (a) UI preferences and active model settings; (b) if you use Bring-Your-Own-Key (BYOK), your locally saved third-party API key and custom endpoint URL so you do not have to re-enter them on every visit; and (c) non-sensitive saved account metadata (<code>uid</code>, <code>email</code>, <code>displayName</code>, <code>photoURL</code>, and sign-in provider — never passwords or auth tokens) to power the returning-user "Choose an account" screen. You may remove any saved account card at any time.
          </li>
        </ul>
      </section>

      {/* 3. How Memento Processes Your Memories & Prompts */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">3</span>
          How Memento Processes Your Memories & Prompts
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Purpose of Processing:</strong> We process your data solely to authenticate your account, verify active account status, isolate and retrieve your Profile memories, generate AI responses, enforce fair-use quotas, and secure the platform.
          </li>
          <li>
            <strong>Strict Profile Isolation:</strong> Each memory record is tagged to your unique User ID (<code>uid</code>) and active Profile ID (<code>personaId</code>). Memories from one Profile are strictly isolated and are never shared with or injected into another Profile.
          </li>
          <li>
            <strong>Pure Memento Mode & Transparency:</strong> By default, Memento sends only your active Profile's stored memory facts and your current prompt to the AI model — rather than re-transmitting your entire past chat transcript — giving you transparent control over what context the AI uses. You can inspect injected memories on any reply via the collapsible "Used X memories" tray and "View Generation Code" inspector.
          </li>
          <li>
            <strong>Automatic Fact Extraction (Single-Call BYOK Rule):</strong> After an AI reply completes, a background AI pass analyzes your recent exchange to extract or update concise factual preferences for your active Profile. This background extraction runs exclusively using Memento's server-side Google Gemini API key (never your external BYOK key) and does not count against your 50-message demo quota. You can view, edit, delete, or export extracted facts anytime inside the Memory Drawer.
          </li>
          <li>
            <strong>BYOK Key Transmission:</strong> When you send a message or discover models using your own API key, the key is transmitted over encrypted HTTPS to Memento's authenticated backend proxy, used strictly in memory to call your chosen AI provider, redacted from server logs and error messages, and never written to our database or disk.
          </li>
        </ul>
      </section>

      {/* 4. Third-Party Service Providers & Data Sharing */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">4</span>
          Third-Party Service Providers & Data Sharing
        </h2>
        <p>Memento relies on trusted infrastructure and AI providers to operate. Data is shared strictly as needed to perform their functions:</p>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Google Firebase & Google Cloud Platform (Hosting, Auth, Database, API Server):</strong> User authentication, Cloud Firestore database storage, and our backend proxy (<code>memento-api</code>) are hosted on Google Cloud infrastructure (configured in <code>asia-south1</code>, Mumbai, India).
          </li>
          <li>
            <strong>AI Model Providers:</strong> When you submit a prompt, your prompt text and active Profile facts are sent via Memento's backend proxy to the active AI model provider:
            <ul className="list-disc pl-5 mt-1.5 space-y-1 text-gray-700">
              <li><strong>Default Demo Mode & Background Fact Extraction:</strong> Processed via the Google Gemini API.</li>
              <li><strong>BYOK Mode:</strong> Processed via the provider whose API key you supply — Google Gemini, Anthropic Claude, OpenAI GPT, xAI Grok, Moonshot Kimi, or your configured Custom OpenAI-compatible provider (such as OpenRouter, DeepSeek, Groq, or Together).</li>
            </ul>
          </li>
          <li>
            <strong>No Training on Your Data:</strong> Memento does not use your chats or memories to train AI models. Under standard commercial API terms (including Google Gemini, Anthropic, OpenAI, and xAI APIs), commercial API prompts and responses are not used by the provider to train foundation models. If you configure a custom third-party endpoint, that provider's own data handling terms apply.
          </li>
        </ul>
      </section>

      {/* 5. Security Safeguards */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">5</span>
          Security Safeguards
        </h2>
        <p>We apply technical and organizational safeguards to protect your data:</p>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Encryption:</strong> All network traffic between your browser, Memento's server, Firebase, and AI providers is encrypted in transit via HTTPS/TLS. Data stored in Google Cloud Firestore is encrypted at rest.
          </li>
          <li>
            <strong>Database & Endpoint Access Isolation:</strong> Cloud Firestore Security Rules enforce strict owner-only access (<code>request.auth.uid == userId</code>) and block client-side tampering with quota or system fields. Backend HTTP and WebSocket (<code>/api/live</code>) routes verify cryptographic Firebase ID tokens on every protected request, including BYOK requests.
          </li>
          <li>
            <strong>SSRF, Secret Redaction & Input Sanitization:</strong> Custom BYOK endpoints are validated against private network ranges, loopback/metadata addresses, and HTTP redirects. API keys and bearer tokens are automatically redacted from server error logs. Imported JSON memory files and text inputs are sanitized against XSS script injection and prototype pollution, and API routes are protected by per-user rate limits and a strict CORS allowlist.
          </li>
          <li>
            <strong>Limitations:</strong> No system is 100% immune to risk. Because BYOK keys and saved account chooser labels are stored in browser localStorage in v4.0.0, anyone with physical or malicious script access to your unlocked browser profile could access that local storage.
          </li>
        </ul>
      </section>

      {/* 6. Data Retention & Your Privacy Rights */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">6</span>
          Data Retention & Your Privacy Rights
        </h2>
        <p>In alignment with India's Digital Personal Data Protection (DPDP) Act, 2023 and global privacy standards, you have the right to:</p>
        <ul className="list-disc pl-5 space-y-2 text-[#111827]">
          <li>
            <strong>Access & Portability:</strong> View all facts the AI knows about you via the Memory Drawer and "Used X memories" indicators, and download a full copy of your Profile memories as a JSON file at any time.
          </li>
          <li>
            <strong>Correction & Control:</strong> Edit or delete individual memory facts, delete Profiles, or delete conversation threads directly inside the app.
          </li>
          <li>
            <strong>Withdrawal of Consent & Erasure (Account Deletion):</strong> You may withdraw your consent and request complete deletion of your Memento account, Profiles, chat threads, and stored memories by emailing <a href="mailto:armanrajaratnam@gmail.com" className="text-[#111827] font-semibold underline underline-offset-2">armanrajaratnam@gmail.com</a> from your registered email address. Verified deletion requests are processed within 7 business days (subject to minimal system/security log retention required by law).
          </li>
          <li>
            <strong>Grievance Redressal:</strong> If you have any privacy concerns, questions, or complaints, contact our designated Grievance Officer / Privacy Contact below. We will acknowledge and respond within applicable statutory timelines.
          </li>
        </ul>
      </section>

      {/* 7. Children's Privacy */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">7</span>
          Children's Privacy
        </h2>
        <p>
          Memento is strictly intended for users aged 18 and older. We do not knowingly collect or process personal data from individuals under 18. If we learn that an account belongs to someone under 18, we will promptly delete the account and associated data.
        </p>
      </section>

      {/* 8. Changes to This Policy & Contact Information */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7f7f8] border border-[#e5e5e5] text-[#111827] text-xs font-semibold">8</span>
          Changes to This Policy & Contact Information
        </h2>
        <p>
          We may revise this Privacy Policy as we add new features (such as self-serve account deletion tools, per-profile extraction toggles, or new regional controls). Material updates will be posted with a revised Effective Date and version inside the app.
        </p>
        <div className="p-4 rounded-xl bg-[#f7f7f8] border border-[#e5e5e5] space-y-1.5 text-xs text-[#111827]">
          <div className="font-bold text-sm">Privacy & Grievance Contact:</div>
          <div><strong>Name / Role:</strong> Arman Rajaratnam, Founder & Privacy Contact</div>
          <div><strong>Email:</strong> <a href="mailto:armanrajaratnam@gmail.com" className="text-[#111827] underline underline-offset-2">armanrajaratnam@gmail.com</a></div>
          <div><strong>Location:</strong> Chennai, Tamil Nadu, India</div>
        </div>
      </section>
    </article>
  );

  // Common Tab Bar Component
  const tabBar = (
    <div className="inline-flex p-1 bg-[#f7f7f8] rounded-xl border border-[#e5e5e5]">
      <button
        type="button"
        onClick={() => handleSelectTab('terms')}
        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
          activeTab === 'terms'
            ? 'bg-[#ffffff] text-[#111827] shadow-xs border border-[#e5e5e5] font-semibold'
            : 'text-gray-500 hover:text-[#111827]'
        }`}
      >
        <Scale className="w-3.5 h-3.5" />
        <span>Terms of Service</span>
      </button>
      <button
        type="button"
        onClick={() => handleSelectTab('privacy')}
        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
          activeTab === 'privacy'
            ? 'bg-[#ffffff] text-[#111827] shadow-xs border border-[#e5e5e5] font-semibold'
            : 'text-gray-500 hover:text-[#111827]'
        }`}
      >
        <ShieldCheck className="w-3.5 h-3.5" />
        <span>Privacy Policy</span>
      </button>
    </div>
  );

  // Modal Presentation Mode
  if (mode === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200"
        onClick={(e) => {
          if (e.target === e.currentTarget && onClose) onClose();
        }}
      >
        <div className="w-full max-w-3xl max-h-[90vh] bg-[#ffffff] rounded-2xl border border-[#e5e5e5] shadow-2xl flex flex-col overflow-hidden text-[#111827]">
          {/* Modal Header */}
          <div className="px-5 py-4 border-b border-[#e5e5e5] flex items-center justify-between gap-3 bg-[#ffffff]">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="h-6 w-6 object-contain drop-shadow-sm shrink-0"
              />
              {tabBar}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-1.5 rounded-xl text-gray-400 hover:text-[#111827] hover:bg-[#f7f7f8] transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Modal Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-6">
            {activeTab === 'terms' ? renderTermsOfService() : renderPrivacyPolicy()}
          </div>

          {/* Modal Footer */}
          <div className="px-5 py-3.5 border-t border-[#e5e5e5] bg-[#f7f7f8] flex items-center justify-between text-xs text-gray-500">
            <span>Memento v4.0.0 (Beta)</span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-black text-white text-xs font-medium transition cursor-pointer shadow-2xs"
              >
                Close & Return
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Full Page Presentation Mode (Public Route: /terms, /privacy)
  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#111827] flex flex-col justify-between font-sans selection:bg-gray-200 selection:text-[#111827]">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 w-full bg-[#ffffff] border-b border-[#e5e5e5] shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a href="/" className="flex items-center gap-2 group">
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="h-7 w-7 object-contain drop-shadow-sm shrink-0"
              />
              <span className="font-semibold text-[#111827] text-sm tracking-tight group-hover:text-black">
                Memento
              </span>
            </a>
            <div className="hidden sm:block">{tabBar}</div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onClose) {
                  onClose();
                } else {
                  handleNavigatePath('/');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#f7f7f8] hover:bg-gray-200 border border-[#e5e5e5] text-[#111827] transition cursor-pointer"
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
          {activeTab === 'terms' ? renderTermsOfService() : renderPrivacyPolicy()}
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
              onClick={() => handleNavigatePath('/about')}
              className="hover:text-[#111827] transition underline underline-offset-2 cursor-pointer"
            >
              About Memento
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleNavigatePath('/faq')}
              className="hover:text-[#111827] transition underline underline-offset-2 cursor-pointer"
            >
              FAQ
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleNavigatePath('/support')}
              className="hover:text-[#111827] transition underline underline-offset-2 cursor-pointer"
            >
              Support
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleSelectTab('terms')}
              className={`hover:text-[#111827] transition underline underline-offset-2 cursor-pointer ${
                activeTab === 'terms' ? 'font-semibold text-[#111827]' : ''
              }`}
            >
              Terms of Service
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleSelectTab('privacy')}
              className={`hover:text-[#111827] transition underline underline-offset-2 cursor-pointer ${
                activeTab === 'privacy' ? 'font-semibold text-[#111827]' : ''
              }`}
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
