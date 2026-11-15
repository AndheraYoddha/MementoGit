# Memento AI — Complete Project Walkthrough & Architecture Reference

This document provides an end-to-end breakdown of everything designed, developed, and deployed for **Memento AI**: a multi-profile AI workspace powered by Google Gemini, featuring strict memory isolation, transparent context recall, Firebase authentication, server-enforced quota tracking, and PWA capabilities.

---

## 1. High-Level System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│ Client Tier: React 19 + Vite + Tailwind CSS v4 PWA                     │
│  • Modern Light-Mode Chat UI (#ffffff, #f7f7f8, rounded-2xl geometry)   │
│  • Multi-Profile Manager (Max 2 Profiles: Personal & Custom)          │
│  • Memory Engine Drawer (⚙️) (Inspect, Add, Import/Export JSON)         │
│  • Help Me Guide (?) (Notification Badge & Feature Tour)               │
│  • Firebase Auth Modal (Google Sign-In & Email/Password)               │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP / SSE Stream (with Bearer Token)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Server Tier: Node.js Express + TypeScript (port 3000)                  │
│  • Firebase Admin SDK (verifyIdToken)                                  │
│  • Quota Guard: Cloud Firestore (users/{uid}/messageCount, 50 cap)     │
│  • Context Injection Engine (buildContextPrompt)                       │
│  • Multi-tier Gemini API client (@google/genai SDK)                    │
└──────────────────┬──────────────────────────────────┬──────────────────┘
                   │                                  │
                   ▼                                  ▼
┌──────────────────────────────────────┐   ┌─────────────────────────────┐
│ Cloud Firestore (memento-7d7c1)      │   │ Google Gemini 2.5 Flash     │
│ Tracks persistent user message count │   │ Real-time token streaming   │
└──────────────────────────────────────┘   └─────────────────────────────┘
```

---

## 2. Core Functional Pillars

### A. Dual Isolated Profile Workspaces
- **Automatic Provisioning:** On first login, if no profiles exist, the app automatically generates the default `"Personal"` workspace (👤).
- **Hard PoC Cap:** Strictly limits profiles to `2` (`POC_MAX_PROFILES = 2`). Users can create a second workspace (e.g. *"Work & Code"*, *"Research"*, *"Creative"*).
- **Profile Management:**
  - Easy switching via the top navigation button: `← Switch Profile`.
  - Inline profile renaming via the pencil icon (✎) on the Profile Dashboard.
  - Deleting a profile automatically removes its scoped chat conversations and isolated memories.

### B. Strict Fact & Memory Isolation
- **No Cross-Contamination:** What you share in Profile 1 stays in Profile 1. Profile 2 has zero access to Profile 1's facts, eliminating context pollution.
- **System Prompt Injection:** In `src/lib/personaLogic.ts`, `buildContextPrompt()` compiles only the active profile's memories into structured categories:
  ```text
  === ISOLATED CONTEXT MEMORIES FOR PERSONA: [WORK & CODE] ===
  1. [STACK] React 19, TypeScript, and Tailwind CSS v4.
  2. [CONSTRAINT] Never suggest legacy var syntax. Always use functional React.
  3. [PREFERENCE] Keep answers concise and bullet-pointed.
  === END CONTEXT MEMORIES ===
  ```
- **Transparent Recall Tray:** Under every assistant response, a collapsible `▸ Used X memories` accordion tray lets the user inspect the exact facts Gemini referenced.
- **Full User Control:** Facts can be viewed, edited, pinned, deleted, exported to JSON, or bulk-imported via the Memory Engine Drawer (⚙️).

### C. Live Firebase Authentication & Firestore Quota Enforcement
- **Authentication:** Replaced all sandboxes and mock accounts with live Firebase Web SDK (`signInWithPopup` for Google and Email/Password auth).
- **ID Token Verification:** Every request to `POST /api/chat` passes an `Authorization: Bearer <idToken>` header, verified server-side via `firebase-admin`.
- **50-Message Demo Limit:**
  - Tracked centrally in Cloud Firestore under `users/{uid}/messageCount`.
  - Resistant to local storage clearing, cookie wiping, or incognito switching.
  - Atomic increment using Firestore's `FieldValue.increment(1)`.
  - If `messageCount >= 50`, the server blocks generation with HTTP `429 Too Many Requests`.
  - Live quota tracker displayed in the header: `Demo: X/50`.
- **BYOK (Bring Your Own Key):** Users can enter their personal Gemini API key in the header to bypass the 50-message limit for unlimited chatting.

### D. UI/UX & Discovery Enhancements
- **ChatGPT Modern Aesthetic:** Clean white backgrounds (`#ffffff`), soft neutral accents (`#f7f7f8`), subtle gray borders (`#e5e5e5`), smooth transitions, and rounded geometry.
- **Help Me Feature Guide (`?`):**
  - Added next to Settings (⚙️) with an animated green pulse badge for discovery.
  - Opens a popup dialog walking through profile creation, memory isolation, transparent memory recall, demo quota limits, and PWA installation.
- **PWA (Progressive Web App):** Installable on iOS Safari ("Add to Home Screen") and Desktop/Android Chrome with offline support and standalone app launching.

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
}
```

### Fact Categories
| Category | Purpose | Example |
| :--- | :--- | :--- |
| **`preference`** | Tone, formatting, or communication style | `"Prefers bullet-point summaries and strict TypeScript."` |
| **`constraint`** | Hard negative rules and limits | `"Never recommend Python 2. No seafood recipes."` |
| **`stack`** | Tools, libraries, languages, hardware | `"Primary stack: React 19, Vite, and Google Cloud Run."` |
| **`project`** | Current goals, milestones, and deadlines | `"Current goal: Launching the Memento PWA PoC."` |
| **`fact`** | Factual background or biographical info | `"Company standup is at 10:00 AM IST daily."` |
| **`instruction`**| Standing operational procedures | `"Always write unit tests before writing component code."` |

### Sample Import JSON (e.g. for a 2nd "Work" Profile)
```json
{
  "profile": "Work Profile",
  "memories": [
    {
      "id": "mem_01",
      "category": "preference",
      "content": "Prefers concise, clean code snippets with TypeScript types and modern ES modules.",
      "isPinned": true,
      "tags": ["code-style", "typescript"]
    },
    {
      "id": "mem_02",
      "category": "stack",
      "content": "Primary tech stack: React 19, Vite, Tailwind CSS v4, and Node.js with Google Cloud Run.",
      "isPinned": true,
      "tags": ["tech-stack", "frontend"]
    },
    {
      "id": "mem_03",
      "category": "constraint",
      "content": "Never suggest Class components or legacy var syntax. Always use functional React with hooks.",
      "isPinned": false,
      "tags": ["rules", "react"]
    }
  ]
}
```

---

## 4. Option B: Automatic AI Fact Extraction & Memory Persistence

To eliminate the need for manual fact entry, Memento implements an **asynchronous background fact extraction pipeline**:

1. **Trigger:** After every assistant response finishes streaming in an active profile, `usePersonaManager` triggers a lightweight background request to `POST /api/extract-facts`.
2. **Analysis:** The backend analyzes the user's latest statement against known profile facts using Gemini (`gemini-3.8-flash` with low temperature `0.1` and strict JSON output), with an instant regex heuristic fallback.
3. **Filtering & Deduplication:** Transient banter ("hello", "thanks") is discarded. Only new permanent facts, preferences, constraints, or tech stack declarations are extracted.
4. **Isolated Persistence:** Extracted memories are tagged `auto-learned` and scoped strictly to `activeProfileId`. They are saved immediately into `localStorage` and profile state.
5. **Future Turns:** On the very next prompt, `buildContextPrompt()` automatically includes the newly learned memories, so Gemini remembers them immediately.
6. **User Transparency & Notification:** A subtle floating toast notification alerts the user (`"🧠 Auto-Learned Memory (+1)"`) with a direct link to inspect, edit, or delete the fact in the Memory Bank drawer.

---

## 5. Developer Code & Generation Inspector (`DevInspectorModal`)

Every assistant response bubble features a **`View Generation Code`** button next to the memory accordion tray. Clicking it opens the interactive Developer Inspector with 4 dedicated tabs:

1. **🛠️ Generation Call (TypeScript):** The exact server-side code executed in `server.ts` to call Gemini via `@google/genai` SDK (`generateContentStream` with model parameters, temperature, topP, thinkingConfig, and contents history).
2. **🧠 Injected System Prompt & Isolated Memories:** The exact raw text passed to Gemini's `systemInstruction`, highlighting the active profile boundaries and all active memory facts.
3. **⚡ Fact Extractor Logic:** The background extraction prompt, JSON schema, and deduplication logic used to learn facts from the user.
4. **📦 Raw Payload (JSON):** The complete JSON request and response metadata for testing and verification in Google AI Studio or Postman.
- Every tab includes a **1-click Copy button** for dev testers to review, copy, and modify.

---

## 6. Infrastructure, Deployment & Git Sync

### A. Git Repository
- **Remote:** `https://github.com/AndheraYoddha/MementoGit.git`
- **Branch:** `main`
- **Security Guardrails:** `.env`, `firebase-service-account.json`, executable binaries (`*.exe`, `tools/`), and cache directories are strictly excluded via `.gitignore`.

### B. Cloudflare Quick Tunnel
- Runs zero-cost tunneling from local port `3000` to a public HTTPS domain:
  - **Tool:** `tools/cloudflared.exe tunnel --url http://localhost:3000`
  - **Vite 8 Security Fix:** Configured `allowedHosts: true as const` in `vite.config.ts` and `server.ts` to prevent external host rejection.

---

## 5. Verification & Test Matrix

| Component | Test / Inspection | Result |
| :--- | :--- | :--- |
| **TypeScript Typecheck** | `npm run lint` (`tsc --noEmit`) | ✅ **0 Errors** |
| **Production Build** | `npm run build` (`vite build`) | ✅ **1684 modules transformed, built in ~1.05s** |
| **Logic Unit Tests** | `npx tsx src/lib/personaLogic.test.ts` | ✅ **8/8 Tests Passed** |
| **Firebase Admin & Firestore** | `GET /api/status` & `scripts/test_firebase.mjs` | ✅ **Connected to `memento-7d7c1`** |
| **Server Quota API** | `GET /api/user-quota` | ✅ **Returns user message count and remaining out of 50** |
| **Cloudflare Tunnel** | `curl -I https://...trycloudflare.com` | ✅ **HTTP/1.1 200 OK** |
| **Git Synchronization** | `git push origin main` | ✅ **Up to date with origin/main** |
