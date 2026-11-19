/**
 * =================================================================================================
 * ARCHITECTURE MODULE: Legal Documents Viewer (LegalDocs.tsx)
 * =================================================================================================
 *
 * PURPOSE:
 * Renders the public Terms of Service and Privacy Policy for Memento.
 * Designed with a ChatGPT light-mode aesthetic (#ffffff / #f7f7f8, clean borders, crisp typography).
 *
 * MODES:
 * 1. Full Page Mode: Public standalone route (/terms and /privacy) accessible without login.
 * 2. In-Login Modal Mode: Overlay view triggered from the Login screen preserving typed inputs.
 * =================================================================================================
 */

import React, { useState, useEffect } from 'react';
import {
  Scale,
  ShieldCheck,
  ArrowLeft,
  X,
  ExternalLink,
  Calendar,
  Building,
  User,
  AlertTriangle,
  Lock,
  Cpu,
  FileCheck,
  Mail,
  CheckCircle2
} from 'lucide-react';

export type LegalDocTab = 'terms' | 'privacy';

export interface LegalDocsProps {
  initialTab?: LegalDocTab;
  mode?: 'page' | 'modal';
  onClose?: () => void;
  onTabChange?: (tab: LegalDocTab) => void;
}

export const LegalDocs: React.FC<LegalDocsProps> = ({
  initialTab = 'terms',
  mode = 'page',
  onClose,
  onTabChange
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

  const renderTermsOfService = () => (
    <div className="space-y-6 text-gray-800 text-sm leading-relaxed">
      {/* Document Header Metadata */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#f7f7f8] border border-gray-200/90 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-gray-900" />
            <span className="font-semibold text-gray-900 text-base">Memento — Terms of Service</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white text-gray-700 border border-gray-200 shadow-2xs">
            Version 2.0.1 (Pre-Release / Beta)
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-gray-200 text-xs text-gray-600">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Effective Date: <strong>20th November 2026</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>App: <a href="https://memento-7d7c1.web.app" target="_blank" rel="noopener noreferrer" className="text-gray-900 underline underline-offset-2">memento-7d7c1.web.app</a></span>
          </div>
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Operator: <strong>Arman Rajaratnam</strong></span>
          </div>
        </div>
      </div>

      {/* Section 1 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">1</span>
          Acceptance of Terms
        </h3>
        <p>
          By creating an account, signing in, or using Memento (<em>"Re-live your memories through a different lens"</em>), you agree to be bound by these Terms and our Privacy Policy, forming a binding agreement with <strong>Arman Rajaratnam</strong> ("Memento", "we", "us", "our"). If you do not agree to these Terms, you may not access or use the Service.
        </p>
      </section>

      {/* Section 2 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">2</span>
          Eligibility
        </h3>
        <p>
          You must be at least <strong>18 years of age</strong> and capable of forming a binding contract under applicable law to use Memento. By accessing or using the Service, you represent and warrant that you are 18 years of age or older. Memento does not knowingly allow individuals under 18 to create accounts.
        </p>
      </section>

      {/* Section 3 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">3</span>
          Single-User Account & Multi-Profile Rules
        </h3>
        <p>
          Memento grants you a personal, revocable, non-exclusive, non-transferable, single-user license under an <strong>"One Account, Many Personas"</strong> model. Each account is strictly for one individual (no credential sharing, reselling, or multi-tenant pooling).
        </p>
        <p>
          You are responsible for maintaining the security of your account credentials and for all prompts, facts, and JSON files stored within your isolated Profiles (such as Work, Personal, Health, Creative Writing, or custom personas).
        </p>
      </section>

      {/* Section 4 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">4</span>
          Service Tiers, Demo Quotas & Availability
        </h3>
        <p>
          Memento v2 is an early-access / beta release. Profile caps (currently up to 2 Profiles on the free demo tier) and message quotas (currently 50 server-sponsored demo messages per account) may change, expand, or reset without notice. Memento is provided on an as-available basis with no continuous uptime guarantee or service-level commitment.
        </p>
      </section>

      {/* Section 5 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">5</span>
          Bring-Your-Own-Key (BYOK) & Third-Party AI Models
        </h3>
        <p>
          Memento is an application interface and memory-management layer, not an AI model provider. When utilizing Bring-Your-Own-Key (BYOK) capabilities, you are solely responsible for all API usage fees, rate limits, and compliance with your chosen third-party AI provider's terms of service.
        </p>
        <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-700" />
            Local Key Storage Notice
          </div>
          <p>
            BYOK keys entered in Memento are saved locally in browser <code>localStorage</code> for session convenience and transmitted over HTTPS to Memento's server strictly in volatile memory to complete requests. Do not enter personal API keys on shared or public devices.
          </p>
        </div>
      </section>

      {/* Section 6 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">6</span>
          User Content & Intellectual Property
        </h3>
        <p>
          You retain full ownership of your prompts, conversations, and structured memory facts (including any JSON exports). You grant Memento a worldwide, limited, revocable license to store, process, and route your content solely to operate and deliver the Service.
        </p>
        <p>
          Memento's software, user interface design, logos, trademarks, and source code remain the exclusive intellectual property of <strong>Arman Rajaratnam</strong>.
        </p>
      </section>

      {/* Section 7 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">7</span>
          Acceptable Use
        </h3>
        <p>
          You agree not to use Memento to:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-gray-700">
          <li>Violate any applicable local, state, national, or international law or regulation.</li>
          <li>Bypass or attempt to circumvent demo message quotas, rate limits, or profile caps.</li>
          <li>Probe, scan, reverse engineer, or disrupt Memento's servers, APIs, or Cloud Firestore security rules.</li>
          <li>Generate, upload, or transmit unlawful, abusive, harassing, infringing, defamatory, or harmful material.</li>
        </ul>
      </section>

      {/* Section 8 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">8</span>
          AI Output Disclaimer (No Professional Advice)
        </h3>
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-1.5 text-gray-700">
          <div className="font-semibold text-gray-900 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            Informational and Productivity Use Only
          </div>
          <p>
            AI responses may be inaccurate, incomplete, or fabricated ("hallucinations"). Even when organized under Profiles such as "Health," "Finance," or "Work," outputs generated by Memento are for informational and productivity purposes only and <strong>do not</strong> constitute medical, legal, financial, psychological, or other licensed professional advice. Always verify critical information with licensed human professionals.
          </p>
        </div>
      </section>

      {/* Section 9 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">9</span>
          Disclaimer of Warranties & Limitation of Liability
        </h3>
        <p>
          Memento is provided strictly <strong>"AS IS"</strong> and <strong>"AS AVAILABLE"</strong> without warranties of any kind, whether express or implied.
        </p>
        <p>
          To the fullest extent permitted by applicable law, Memento and Arman Rajaratnam shall not be liable for any indirect, incidental, special, consequential, or punitive damages, loss of profits, data loss, or third-party API charges incurred through BYOK usage. In all cases, Memento's aggregate liability shall be capped at the total fees paid by you to Memento in the three (3) months preceding the claim (or INR 1,000 / USD 10 on the free demo tier).
        </p>
      </section>

      {/* Section 10 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">10</span>
          Suspension & Termination
        </h3>
        <p>
          You may stop using Memento at any time and request complete account and data deletion by emailing <a href="mailto:armanrajaratnam@gmail.com" className="text-gray-900 font-semibold underline underline-offset-2">armanrajaratnam@gmail.com</a>.
        </p>
        <p>
          We reserve the right to suspend or terminate your access to the Service at our discretion, without prior notice, in the event of Terms violations, quota abuse, security concerns, or fraudulent activity.
        </p>
      </section>

      {/* Section 11 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">11</span>
          Changes to Terms & Governing Law
        </h3>
        <p>
          These Terms are governed by and construed in accordance with the laws of <strong>India</strong>, without regard to its conflict of law principles. Any dispute arising out of or relating to these Terms shall be subject to the exclusive jurisdiction of the competent courts of <strong>Chennai, Tamil Nadu, India</strong>.
        </p>
        <div className="pt-2 text-xs text-gray-600">
          Contact for questions regarding these Terms: <strong>Arman Rajaratnam</strong> (<a href="mailto:armanrajaratnam@gmail.com" className="text-gray-900 underline">armanrajaratnam@gmail.com</a>).
        </div>
      </section>
    </div>
  );

  const renderPrivacyPolicy = () => (
    <div className="space-y-6 text-gray-800 text-sm leading-relaxed">
      {/* Document Header Metadata */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#f7f7f8] border border-gray-200/90 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-gray-900" />
            <span className="font-semibold text-gray-900 text-base">Memento — Privacy Policy</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white text-gray-700 border border-gray-200 shadow-2xs">
            Version 2.0.1 (Pre-Release / Beta)
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-gray-200 text-xs text-gray-600">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Effective Date: <strong>20th November 2026</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>App: <a href="https://memento-7d7c1.web.app" target="_blank" rel="noopener noreferrer" className="text-gray-900 underline underline-offset-2">memento-7d7c1.web.app</a></span>
          </div>
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>Fiduciary: <strong>Arman Rajaratnam, Chennai, India</strong></span>
          </div>
        </div>
      </div>

      {/* Section 1 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">1</span>
          Overview & Commitment
        </h3>
        <p>
          Memento is engineered around context isolation and data portability. We <strong>never sell</strong> your personal data, conversation history, or Profile memories to third parties, data brokers, or advertisers. Your memory records exist solely to serve your personalized AI experience across distinct life profiles.
        </p>
      </section>

      {/* Section 2 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">2</span>
          Data We Collect
        </h3>
        <p>We collect only the minimum data necessary to operate Memento:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-gray-700">
          <li>
            <strong>(a) Account & Identity Data:</strong> Managed securely via Firebase Authentication (email address, display name, profile photo URL, and unique Firebase <code>uid</code> for Google Sign-In; email and securely encrypted credentials for Email/Password authentication).
          </li>
          <li>
            <strong>(b) Workspace & Memory Data:</strong> Stored in Cloud Firestore (Profile names and settings, structured memory facts categorized across <code>preference</code>, <code>constraint</code>, <code>stack</code>, <code>project</code>, <code>fact</code>, and <code>instruction</code>, user JSON imports, and isolated conversation threads).
          </li>
          <li>
            <strong>(c) Usage & Quota Metadata:</strong> Free demo message counter (up to 50 server-sponsored demo messages), operation timestamps, and standard HTTP/rate-limiting diagnostic logs.
          </li>
          <li>
            <strong>(d) Local Browser Storage:</strong> Browser <code>localStorage</code> used for client-side UI preferences and locally saved Bring-Your-Own-Key (BYOK) API credentials.
          </li>
        </ul>
      </section>

      {/* Section 3 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">3</span>
          How Memento Processes Your Memories & Prompts
        </h3>
        <p>
          Your data is processed strictly to authenticate your identity, isolate and retrieve your active Profile memories, generate relevant AI replies, enforce tier quotas, and safeguard the service.
        </p>
        <div className="space-y-2 pl-3 border-l-2 border-gray-200 text-xs text-gray-700">
          <p>
            <strong>Strict Profile Isolation:</strong> Memories tagged to one <code>personaId</code> are cryptographically and logically isolated and are never injected into or cross-pollinated with another Profile.
          </p>
          <p>
            <strong>Pure Memento Mode:</strong> By default, Memento constructs prompts by sending only your active Profile's stored memory facts and your current message—not entire historical chat transcripts—minimizing token transmission and maximizing context relevance.
          </p>
          <p>
            <strong>Background AI Fact Extraction:</strong> As conversations proceed, background routines distill concise, structured facts for your active Profile. These facts are fully transparent, editable, and exportable at any time in the Memory Drawer.
          </p>
          <p>
            <strong>BYOK Key Isolation:</strong> BYOK keys travel over HTTPS, run strictly in server volatile memory to execute requested completions, are redacted from application logs, and are never written to disk or Cloud Firestore.
          </p>
        </div>
      </section>

      {/* Section 4 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">4</span>
          Third-Party Service Providers & Data Sharing
        </h3>
        <p>
          Memento relies on trusted cloud infrastructure providers to deliver its services:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-gray-700">
          <li>
            <strong>Hosting & Database:</strong> Google Firebase & Google Cloud Platform located in the <code>asia-south1</code> (Mumbai, India) region.
          </li>
          <li>
            <strong>AI Inference:</strong> Prompts and active Profile facts are routed to the <strong>Google Gemini API</strong> (under default server-sponsored demo mode) or your chosen BYOK model provider (e.g., Anthropic, OpenAI, or OpenRouter).
          </li>
          <li>
            <strong>No AI Training on Your Data:</strong> Memento does not use your prompts or memory facts to train foundation models, and commercial API terms with upstream providers prohibit customer API inputs from being used for foundation model training.
          </li>
        </ul>
      </section>

      {/* Section 5 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">5</span>
          Security Safeguards
        </h3>
        <p>
          We employ industry-standard security safeguards to protect your personal information:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-gray-700">
          <li>End-to-end encryption in transit via HTTPS / TLS 1.3.</li>
          <li>Cloud encryption at rest for all Firestore documents and user profiles.</li>
          <li>Owner-only Cloud Firestore Security Rules enforcing <code>request.auth.uid == userId</code> so no user can access another's memory facts.</li>
          <li>Cryptographic Firebase ID token verification on every authenticated API call.</li>
          <li>Strict sanitization routines on JSON memory imports to neutralize prototype pollution or XSS attacks.</li>
          <li>Per-user rate limiting to prevent denial-of-service abuse.</li>
        </ul>
        <p className="text-xs text-gray-500 pt-1">
          <em>Security Note:</em> Because BYOK keys are stored in client-side browser <code>localStorage</code> for session continuity in V2, anyone with physical access to your unlocked computer or browser profile could inspect local storage. Always sign out on shared devices.
        </p>
      </section>

      {/* Section 6 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">6</span>
          Data Retention & Your Privacy Rights (DPDP Act, 2023)
        </h3>
        <p>
          In accordance with applicable data privacy laws, including the Digital Personal Data Protection (DPDP) Act, 2023:
        </p>
        <div className="space-y-2 pl-3 border-l-2 border-gray-200 text-xs text-gray-700">
          <p>
            <strong>Right to Access & Portability:</strong> You can view all memory facts at any time in the Memory Drawer or "Used X memories" inspection trays and export your complete memory bank as clean JSON with one click.
          </p>
          <p>
            <strong>Right to Correction & Control:</strong> You can add, edit, or delete any individual memory fact or clear entire conversation threads directly in the application interface.
          </p>
          <p>
            <strong>Right to Erasure & Withdrawal of Consent:</strong> You may request complete account deletion and erasure of all associated profiles, threads, and memories by emailing <a href="mailto:armanrajaratnam@gmail.com" className="text-gray-900 font-semibold underline underline-offset-2">armanrajaratnam@gmail.com</a> from your registered account email. All personal data will be permanently wiped from Cloud Firestore within <strong>7 business days</strong>.
          </p>
          <p>
            <strong>Grievance Redressal:</strong> Inquiries or grievances can be addressed directly to our Privacy Contact detailed below.
          </p>
        </div>
      </section>

      {/* Section 7 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">7</span>
          Children's Privacy
        </h3>
        <p>
          Memento is strictly intended for individuals aged <strong>18 and older</strong>. We do not knowingly collect personal information from individuals under 18 years of age. If we become aware that an account belongs to a user under the age of 18, that account and all related data will be promptly deleted.
        </p>
      </section>

      {/* Section 8 */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold">8</span>
          Changes & Privacy / Grievance Contact
        </h3>
        <p>
          We may update this Privacy Policy from time to time. We encourage you to review this page periodically. Continued use of Memento following published modifications constitutes your acknowledgment of the updated policy.
        </p>
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700 space-y-1">
          <div className="font-semibold text-gray-900">Data Fiduciary & Grievance Officer:</div>
          <div><strong>Arman Rajaratnam</strong>, Founder & Privacy Contact</div>
          <div>Email: <a href="mailto:armanrajaratnam@gmail.com" className="text-gray-900 font-semibold underline underline-offset-2">armanrajaratnam@gmail.com</a></div>
          <div>Location: <strong>Chennai, Tamil Nadu, India</strong></div>
        </div>
      </section>
    </div>
  );

  // Common Tab Bar Component
  const tabBar = (
    <div className="inline-flex p-1 bg-gray-100/90 rounded-xl border border-gray-200/80">
      <button
        type="button"
        onClick={() => handleSelectTab('terms')}
        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
          activeTab === 'terms'
            ? 'bg-white text-gray-900 shadow-xs border border-gray-200/80 font-semibold'
            : 'text-gray-600 hover:text-gray-900'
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
            ? 'bg-white text-gray-900 shadow-xs border border-gray-200/80 font-semibold'
            : 'text-gray-600 hover:text-gray-900'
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
        <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden text-gray-900">
          {/* Modal Header */}
          <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3 bg-[#ffffff]">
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
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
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
          <div className="px-5 py-3.5 border-t border-gray-200 bg-[#f7f7f8] flex items-center justify-between text-xs text-gray-500">
            <span>Memento v2.0.1 (Beta)</span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-medium transition cursor-pointer shadow-2xs"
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
    <div className="min-h-screen bg-[#f7f7f8] text-gray-900 flex flex-col justify-between font-sans selection:bg-gray-200 selection:text-gray-900">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 w-full bg-white border-b border-gray-200 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a href="/" className="flex items-center gap-2 group">
              <img
                src="/logo.png"
                alt="Memento Logo"
                className="h-7 w-7 object-contain drop-shadow-sm shrink-0"
              />
              <span className="font-semibold text-gray-900 text-sm tracking-tight group-hover:text-black">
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
                  window.location.href = '/';
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-800 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          </div>
        </div>
        {/* Mobile Tab Bar */}
        <div className="sm:hidden px-4 py-2 border-t border-gray-100 bg-[#ffffff] flex justify-center">
          {tabBar}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl mx-auto w-full p-4 sm:p-6 my-4 sm:my-8">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-6 sm:p-10 shadow-xs">
          {activeTab === 'terms' ? renderTermsOfService() : renderPrivacyPolicy()}
        </div>
      </main>

      {/* Public Footer */}
      <footer className="w-full py-6 px-4 text-center border-t border-gray-200 bg-white">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <div>
            &copy; {new Date().getFullYear()} Memento by Arman Rajaratnam. All rights reserved.
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleSelectTab('terms')}
              className={`hover:text-gray-900 transition underline underline-offset-2 cursor-pointer ${
                activeTab === 'terms' ? 'font-semibold text-gray-900' : ''
              }`}
            >
              Terms of Service
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleSelectTab('privacy')}
              className={`hover:text-gray-900 transition underline underline-offset-2 cursor-pointer ${
                activeTab === 'privacy' ? 'font-semibold text-gray-900' : ''
              }`}
            >
              Privacy Policy
            </button>
            <span>·</span>
            <a
              href="mailto:armanrajaratnam@gmail.com"
              className="hover:text-gray-900 transition underline underline-offset-2"
            >
              Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
