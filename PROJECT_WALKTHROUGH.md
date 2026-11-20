# Memento — Complete Project Walkthrough & Architecture Reference

> *"Re-live your memories through a different lens."*

This document provides a comprehensive end-to-end breakdown of everything designed, developed, and deployed for **Memento**: a multi-profile conversational AI workspace featuring mathematical memory isolation, transparent context recall, multi-provider BYOK streaming, automatic AI fact extraction, Firebase authentication, server-enforced quota tracking, and Progressive Web App (PWA) capabilities.

---

## 1. High-Level System Architecture

```text
┌────────────────────────────────────────────────────────────────────────┐
│ Client Tier: React 19 + TypeScript + Tailwind CSS v4 PWA               │
│  • Modern Light-Mode UI (#ffffff, #f7f7f8, rounded-2xl geometry)       │
│  • Multi-Profile Workspace Manager (Personal, Work & Code, etc.)       │
│  • Pure Memento Mode (useConversationHistory defaults to false)        │
│  • Memory Engine Drawer (⚙️) (Inspect, Add, Import/Export JSON)         │
│  • Transparent Recall Trays ("▸ Used X memories" under each AI bubble) │
│  • Developer Generation Inspector (DevInspectorModal)                  │
│  • Multi-Provider BYOK Settings Modal (Gemini, Claude, GPT, etc.)      │
│  • Firebase Auth Modal (Google OAuth & Email/Password, 18+ Gate)       │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP / SSE Stream (with Bearer Token)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Server Tier: Node.js Express + TypeScript (port 3000 / 3001)           │
│  • Firebase Admin SDK (verifyAuthToken)                                │
│  • Quota Guard: Cloud Firestore (users/{uid}.messageCount, 50 cap)     │
│  • Multi-Provider Gateway (server/providerGateway.ts)                  │
│  • SSRF Defense, Anti-Pivoting, Secret Redaction, & SSE Decoders       │
│  • Context Injection Engine (buildContextPrompt)                       │
│  • Gemini SDK Client (@google/genai) with Candidate Model Fallback     │
└──────────────────┬──────────────────────────────────┬──────────────────┘
                   │                                  │
                   ▼                                  ▼
┌──────────────────────────────────────┐   ┌─────────────────────────────┐
│ Cloud Firestore (memento-7d7c1)      │   │ Upstream AI Providers       │
│ Stores isolated profiles, memories,  │   │  • Google Gemini            │
│ threads, and atomic message counters │   │  • Anthropic Claude         │
└──────────────────────────────────────┘   │  • OpenAI GPT               │
                                           │  • xAI Grok                 │
                                           │  • Moonshot Kimi            │
                                           │  • Custom OpenAI-compatible │
                                           └─────────────────────────────┘
```

---

## 2. Core Functional Pillars

### A. Isolated Profile Workspaces
- **Automatic Provisioning:** On first login, if no profiles exist, the app automatically provisions the default `"Personal"` workspace (👤).
- **Custom Workspaces:** Users can create customized workspaces (e.g. *"Work & Code"*, *"Research"*, *"Creative"*).
- **Workspace Management:**
  - Easy switching via the top navigation button: `← Switch Profile`.
  - Inline profile renaming via the pencil icon (✎) on the Profile Dashboard.
  - Safe cascading deletion: deleting a profile automatically removes its scoped chat conversations and isolated memories in Firestore via `writeBatch`.

### B. Strict Fact & Memory Isolation
- **No Cross-Contamination:** What you share in Profile A stays in Profile A. Profile B has zero access to Profile A's facts, eliminating context pollution.
- **System Prompt Injection:** In `src/lib/personaLogic.ts`, `buildContextPrompt()` compiles only the active profile's memories into structured categories:
  ```text
  === ISOLATED CONTEXT MEMORIES FOR PROFILE: [WORK & CODE] ===
  1. [STACK] React 19, TypeScript, and Tailwind CSS v4.
  2. [CONSTRAINT] Never suggest legacy var syntax. Always use functional React.
  3. [PREFERENCE] Keep answers concise and bullet-pointed.
  === END CONTEXT MEMORIES ===
  ```
- **Transparent Recall Tray:** Under every assistant response, a collapsible `▸ Used X memories` accordion tray lets the user inspect the exact facts referenced.
- **Full User Control:** Facts can be viewed, edited, pinned, deleted, exported to JSON, or bulk-imported via the Memory Engine Drawer (⚙️).

### C. Live Firebase Authentication & Firestore Quota Enforcement
- **Authentication:** Live Firebase Web SDK (`signInWithPopup` for Google with `select_account` and Email/Password auth).
- **18+ Legal Consent Gate:** Explicit acceptance of Terms of Service and Privacy Policy is required before account creation or OAuth login.
- **ID Token Verification:** Every request to protected API routes passes an `Authorization: Bearer <idToken>` header, verified server-side via `firebase-admin`.
- **50-Message Demo Limit:**
  - Tracked centrally in Cloud Firestore under `users/{uid}.messageCount`.
  - Resistant to local storage clearing, cookie wiping, or incognito switching.
  - Atomic reservation and increment using Firestore transactions.
  - If `messageCount >= 50`, the server blocks generation with HTTP `429 Too Many Requests`.
  - Live quota tracker displayed in the header: `Demo: X/50`.
- **BYOK (Bring Your Own Key):** Users can enter their personal API keys in the header to bypass the 50-message limit for unlimited chatting.

### D. Multi-Provider BYOK Gateway & Single-Call Billing
- Supports 6 provider options:
  - **Google Gemini** (`gemini-2.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`)
  - **Anthropic Claude** (`claude-sonnet-4-5`, `claude-haiku-4-5`)
  - **OpenAI GPT** (`gpt-4o`, `gpt-4o-mini`)
  - **xAI Grok** (`grok-2-latest`)
  - **Moonshot Kimi** (`moonshot-v1-8k`, `kimi-latest`)
  - **Custom Base URLs** (OpenRouter, DeepSeek, Groq, Together, Ollama/vLLM)
- **Single-Call Billing:** Memento covers background fact extraction via its server Gemini key. BYOK users are never billed twice for a single message.
- **Authenticated Proxy Gate:** `/api/chat` requires verified Firebase Authentication even for BYOK calls, preventing Cloud Run from being abused as an unauthenticated proxy.
- **SSRF Hardening:** Strict blocklist against cloud metadata (`169.254.169.254`), RFC-1918 private subnets, IPv6-mapped IPv4 (`::ffff:*`), trailing-dot loopbacks (`localhost.`), and numeric/hex IP literals, coupled with `redirect: 'error'` anti-pivoting.

---

## 3. How Facts & JSON Import Work

Memento's Memory Engine accepts JSON files containing either a bare array `[...]` or an object `{ "memories": [...] }`.

### Fact Data Model (`MemoryItem`)
```typescript
export interface MemoryItem {
  id: string;               // Unique identifier (auto-generated if omitted)
  personaId: string;        // Profile ID (automatically re-scoped to active profile on import)
  category: MemoryCategory; // 'preference' | 'constraint' | 'stack' | 'project' | 'fact' | 'instruction'
  content: string;          // The actual rule, memory, or factual detail
  isPinned?: boolean;       // Pinned to the top of the Memory Drawer
  tags?: string[];          // Categorization tags
  createdAt: string;        // ISO 8601 timestamp
  updatedAt?: string;       // ISO 8601 timestamp
}
```

### Fact Categories
| Category | Purpose | Example |
| :--- | :--- | :--- |
| **`preference`** | Tone, formatting, or communication style | `"Prefers bullet-point summaries and strict TypeScript."` |
| **`constraint`** | Hard negative rules and limits | `"Never recommend Python 2. No seafood recipes."` |
| **`stack`** | Tools, libraries, languages, hardware | `"Primary stack: React 19, Vite, and Google Cloud Run."` |
| **`project`** | Current goals, milestones, and deadlines | `"Current goal: Launching the Memento V3 Production Release."` |
| **`fact`** | Factual background or biographical info | `"Company standup is at 10:00 AM IST daily."` |
| **`instruction`**| Standing operational procedures | `"Always write unit tests before writing component code."` |

---

## 4. Automatic AI Fact Extraction Pipeline

To eliminate the need for manual fact entry, Memento implements an **asynchronous background fact extraction pipeline**:

1. **Trigger:** After every assistant response finishes streaming in an active profile, the client dispatches a request to `POST /api/extract-facts`.
2. **Analysis:** The backend analyzes the user's latest statement against known profile facts using Gemini with low temperature (`0.1`) and strict JSON output, with an instant regex heuristic fallback.
3. **Filtering & Deduplication:** Casual banter ("hello", "thanks") is discarded. Only permanent facts, preferences, constraints, or tech stack declarations are extracted.
4. **Single-Call Billing:** Fact extraction is powered exclusively by Memento's server key—user BYOK keys are never billed for background memory synthesis.
5. **Isolated Persistence:** Extracted memories are scoped strictly to `activeProfileId` and committed to Cloud Firestore (`users/{uid}/profiles/{profileId}/memories/{memId}`).
6. **Future Turns:** On the very next prompt, `buildContextPrompt()` automatically includes the newly learned memories.
7. **User Transparency:** A subtle floating toast alerts the user (`"🧠 Auto-Learned Memory (+1)"`) with a direct link to inspect, edit, or delete the fact in the Memory Bank drawer.

---

## 5. Developer Code & Generation Inspector (`DevInspectorModal`)

Every assistant response bubble features a **`View Generation Code`** button next to the memory accordion tray. Clicking it opens the interactive Developer Inspector with 4 dedicated tabs:

1. **🛠️ Generation Call (TypeScript):** The exact server-side code executed to call the LLM (`server.ts` or `providerGateway.ts`).
2. **🧠 Injected System Prompt & Isolated Memories:** The exact raw text passed to the LLM's system instructions, highlighting the active profile boundaries and all active memory facts.
3. **⚡ Fact Extractor Logic:** The background extraction prompt, JSON schema, and deduplication logic used to learn facts from the user.
4. **📦 Raw Payload (JSON):** The complete JSON request and response metadata with 1-click copy for testing in Google AI Studio or Postman.

---

## 6. Verification & Test Matrix

| Component | Test / Inspection | Result |
| :--- | :--- | :--- |
| **TypeScript Typecheck** | `npm run lint` (`tsc --noEmit`) | ✅ **0 Errors** |
| **Production Build** | `npm run build` (`vite build`) | ✅ **1694 modules transformed, built in ~1.2s** |
| **Logic & Security Tests**| `npx tsx src/lib/personaLogic.test.ts` | ✅ **31/31 Tests Passed (0 Failures)** |
| **Firebase Admin & Firestore** | `GET /api/status` | ✅ **Connected to Cloud Firestore `memento-7d7c1`** |
| **Server Quota API** | `GET /api/status` | ✅ **Returns message count, max messages, remaining** |
| **Multi-Provider BYOK** | `/api/models` & `/api/chat` | ✅ **All 6 providers supported with SSRF defense** |
