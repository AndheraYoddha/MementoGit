# Memento AI — Baseline Knowledge Base & Architectural Reference (v2.0.0)
> **Document Status:** Complete & Current  
> **Target Audience:** Future AI Agents, Engineering Onboarding, System Architects  
> **Release Version:** Memento v2.0.0  
> **Last Verified:** November 17, 2026 (v2.0.0 Stable Release: Firestore Sync, Pure Memento Mode, BYOK Multi-Provider, Split Conversations & Wide UI)  
> **Working Directory:** `c:\Users\Arman\antigravity\Memento-AI`  

---

## 1. Current Version Snapshot

### Git Baseline
* **Active Branch:** `main` (Synchronized with `origin/main` at `https://github.com/AndheraYoddha/MementoGit.git`)
* **Milestone:** Memento v2.0.0 (Firestore Cloud Sync, Pure Memento Mode, BYOK Multi-Provider & Responsive UI Overhaul)
* **Release Tag:** `v2.0.0`
* **Status:** Zero compilation or lint errors (`npm run lint`), all 17 unit tests passing (`npx tsx src/lib/personaLogic.test.ts`), and production bundle builds cleanly (`npm run build`).

### Active Dependencies (`package.json`)
* **Core Runtime Dependencies:**
  * `@google/genai`: `^2.4.0` (Official Google Gen AI SDK for Node.js / Gemini API)
  * `@tailwindcss/vite`: `^4.3.3` (Tailwind CSS v4 Vite integration)
  * `@vitejs/plugin-react`: `^6.1.1` (React 19 JSX / Fast Refresh plugin)
  * `dotenv`: `^17.2.3` (Environment configuration loader)
  * `express`: `^4.21.2` (HTTP gateway & API server)
  * `firebase`: `^13.1.0` (Client-side Firebase Web SDK: Auth & Firestore client)
  * `firebase-admin`: `^14.5.1` (Server-side Firebase Admin SDK: Auth verification & Firestore Admin)
  * `lucide-react`: `^0.546.0` (Icon library)
  * `motion`: `^12.23.24` (Motion / animation library)
  * `react`: `^19.0.1` (React 19 UI library)
  * `react-dom`: `^19.0.1` (DOM renderer for React 19)
  * `vite`: `^8.3.0` (Frontend dev server & asset bundler)
  * `ws`: `^8.22.0` (WebSocket server for Gemini Live API audio streaming)
* **Development Dependencies:**
  * `@types/express`: `^4.17.21`
  * `@types/node`: `^22.14.0`
  * `@types/react`: `^19.3.0`
  * `@types/react-dom`: `^19.3.0`
  * `@types/ws`: `^8.18.2`
  * `autoprefixer`: `^10.4.21`
  * `esbuild`: `^0.25.0`
  * `tailwindcss`: `^4.3.3`
  * `tsx`: `^4.21.0` (TypeScript Node execution engine)
  * `typescript`: `^7.0.2` (TypeScript compiler)

### Environment Variable Schema

| Environment Variable Key | Scope | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Server (`server.ts`) | Google AI Studio API key used for server-side generation, streaming, and background fact extraction |
| `VITE_FIREBASE_API_KEY` | Client (`src/lib/firebaseConfig.ts`) | Firebase Web client API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Client (`src/lib/firebaseConfig.ts`) | Firebase Auth domain (e.g. `memento-7d7c1.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | Client (`src/lib/firebaseConfig.ts`) | Google Cloud / Firebase project identifier (`memento-7d7c1`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | Client (`src/lib/firebaseConfig.ts`) | Cloud Storage bucket URL (`memento-7d7c1.firebasestorage.app`) |
| `VITE_FIREBASE_MESSAGING_SENDER_ID`| Client (`src/lib/firebaseConfig.ts`)| FCM sender ID |
| `VITE_FIREBASE_APP_ID` | Client (`src/lib/firebaseConfig.ts`) | Web App ID registered in Firebase Console |
| `VITE_FIREBASE_MEASUREMENT_ID` | Client (`src/lib/firebaseConfig.ts`) | Google Analytics measurement ID (`G-XXXXXXXXXX`) |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Server (`server.ts`) | Filesystem path to `firebase-service-account.json` for Firebase Admin |
| `MAX_DEMO_MESSAGES` | Server (`server.ts`) | Maximum lifetime messages allowed per user before requiring BYOK (set to `50`) |
| `PORT` | Server (`server.ts`) | Local HTTP listening port (defaults to `3000`) |
| `NODE_ENV` | Server & Vite | Runtime environment (`development` vs `production`) |

---

## 2. End-to-End Architecture & Data Boundaries

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ BROWSER CLIENT (React 19 + Vite 8 PWA)                                                 │
│                                                                                        │
│  State & Persistence Architecture:                                                     │
│   • isSyncingData: Loading gate on auth change preventing empty-fact flash after SSO    │
│   • One-Time Migration: Automatically moves legacy localStorage items to Cloud Firestore│
│   • Optimistic UI Updates: In-memory React state mirrors Firestore updates instantly   │
│   • Pure Memento Mode: useConversationHistory defaults to false (zero ghost memories)  │
│                                                                                        │
│  Firebase Client Auth & Firestore SDK:                                                 │
│   • signInWithPopup / signInWithRedirect via GoogleAuthProvider                        │
│   • Real-time token exchange via getCurrentIdToken() (Authorization: Bearer <idToken>) │
│   • Client Firestore SDK operations via src/lib/firestoreSync.ts                       │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │ HTTP / Server-Sent Events (SSE)
                                            │ Header: Authorization: Bearer <idToken>
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ EXPRESS BACKEND (server.ts - Port 3000)                                                │
│                                                                                        │
│  Security & Guardrails:                                                                │
│   • verifyAuthToken: Decodes Firebase ID Token via firebase-admin.auth().verifyIdToken │
│   • Sliding-window rate limiters (30 req/min for chat & fact extraction)               │
│   • COOP deliberately omitted to allow Firebase Auth postMessage popup communication   │
│                                                                                        │
│  Endpoints:                                                                            │
│   • GET /api/status: Returns server health, messageCount, maxMessages (50)             │
│   • POST /api/models: Live dynamic Gemini model discovery (generateContent filtered)   │
│   • POST /api/chat: Pure Memento Mode streaming SSE; plain-text output directive       │
│   • POST /api/extract-facts: Background extraction with superseding fact upserts       │
│   • GET /api/sync & POST /api/sync: Admin SDK cloud synchronization fallbacks          │
│   • WS /api/live: Real-time Gemini Live bidirectional audio WebSocket stream           │
└─────────────────────┬──────────────────────────────────────────────────┬───────────────┘
                      │                                                  │
                      ▼                                                  ▼
┌───────────────────────────────────────────────┐      ┌─────────────────────────────────┐
│ GOOGLE CLOUD FIRESTORE (memento-7d7c1)        │      │ GENERATIVE AI PROVIDERS         │
│                                               │      │                                 │
│  users/{uid}/profiles/{profileId}:            │      │  • Google Gemini:               │
│   • Profile doc: name, emoji, color, created  │      │    - gemini-1.5-flash           │
│   • memories subcol: isolated profile facts   │      │    - gemini-2.5-flash           │
│   • threads subcol: {threadId} message history│      │    - gemini-1.5-pro             │
│  users/{uid}/global_memories/{memId}:         │      │    - Live Gemini model querying │
│   • Cross-profile shared facts                │      │  • BYOK Multi-Provider Ready:   │
│  users/{uid}:                                 │      │    - Claude (Anthropic)         │
│   • messageCount (atomic counter, max 50)     │      │    - OpenAI GPT                 │
│  Security Rules (firestore.rules):            │      │    - xAI Grok                   │
│   • isOwner(uid) strictly controls all reads  │      │    - Moonshot Kimi              │
│   • Clients blocked from mutating messageCount│      └─────────────────────────────────┘
└───────────────────────────────────────────────┘
```

### Boundary Guarantees
1. **Zero Ghost Memory (Pure Memento Mode):**
   - By default (`useConversationHistory: false`), chat generation passes **only** the active profile's Memento facts inside `systemInstruction` along with the user's current prompt.
   - Prior conversation turns are never fed into Gemini, guaranteeing that deleted facts or temporary constraints (e.g. "respond in under 50 words") never bleed into future turns.
2. **Strict Profile Isolation (Zero Cross-Profile Leakage):**
   - Global shared memory merging has been completely deprecated and removed from the active prompt pipeline and UI.
   - Every profile context strictly partitions memories by `m.personaId === activeProfileId`.
   - Prompt templates contain zero hardcoded example names (e.g., historical conflict resolution examples mentioning "Tom" were permanently eliminated), preventing hallucinations or identity confusion across profiles.
3. **Strict BYOK Model Catalog Gating:**
   - When no custom user API key is provided, the model selector is strictly locked to `Default (gemini-3.1-flash-lite)`.
   - `POST /api/models` strictly requires the caller to provide their custom API key in the request body; the server never falls back to server-side `GEMINI_API_KEY` for model enumeration.
   - The full Gemini model catalog unlocks only after a valid user API key is entered and verified.
4. **Left-Hand Sticky Conversations Rail & Independent Scrolling:**
   - The Conversations / Threads sidebar and `+ New Chat` button are located on the left side of `ChatWorkspace.tsx`.
   - The left sidebar and the main message feed use independent `overflow-y-auto` scroll containers within a fixed viewport height (`h-[calc(100vh-3.5rem)]`), ensuring that `+ New Chat` and thread switching remain permanently pinned and accessible.
5. **Fact Upserts & Deduplication:**
   - `/api/extract-facts` compares newly extracted facts against existing profile memories.
   - When a fact updates or supersedes an older attribute (e.g. name change or changed preference), `replacesContent` is set, updating the existing memory document in Firestore instead of creating conflicting duplicate records.
6. **Natural Plain-Text Output:**
   - Assistant prompts instruct the model to respond in clean, natural plain text without raw Markdown symbols (`###`, `**`, backticks).
   - `stripMarkdown()` in `ChatWorkspace.tsx` cleans any stray syntax in assistant chat bubbles, while preserving complete formatted markdown and prompt envelopes inside `DevInspectorModal.tsx`.
7. **BYOK Status & Key Isolation:**
   - Header badge shows muted gray `API: Default (Demo)` when using the server demo key.
   - Header badge shows green `BYOK: Active` **only** when the user provides their own API key.
   - User keys are stored locally and sent as authorization overrides for inference; they are never persisted server-side.

---

## 3. File-by-File Map & Module Responsibilities

### Server Tier
* **`server.ts`**
  * HTTP server, Firebase Admin verification, rate limiting, and Gemini LLM gateway.
  * `GET /api/status`: Hydrates initial user message quota directly from Firestore `users/{uid}.messageCount` (default `maxMessages: 50`).
  * `POST /api/models`: Dynamic model enumeration. Requires `apiKey` in request body; returns strictly locked default model `Default (gemini-3.1-flash-lite)` if empty, preventing unauthorized model discovery. Returns clean metadata placeholders for `claude`, `gpt`, `grok`, and `kimi`.
  * `POST /api/chat`: Pure Memento Mode streaming SSE; uses only current prompt and active profile Memento facts when `useConversationHistory: false`.
  * `POST /api/extract-facts`: Extracts new facts and tags superseding replacements with `replacesContent`.
  * `POST /api/sync` and `GET /api/sync`: Admin SDK cloud sync endpoints.

### Cloud Firestore Sync Engine
* **`src/lib/firestoreSync.ts`**
  * Manages two-way Firestore synchronization:
    * `hydrateUserFirestoreData(uid)`: Hydrates profiles, profile memories, and threads.
    * `migrateLegacyDataToFirestore(uid)`: Performs one-time migration of legacy `localStorage` data on initial login.
    * `saveProfileDoc(uid, profile)` & `deleteProfileDoc(uid, profileId)`: Profile lifecycle.
    * `saveMemoryDoc(uid, memory)` & `deleteMemoryDoc(uid, memory)`: Profile memory persistence.
    * `saveThreadDoc(uid, profileId, messages, threadId, title)` & `deleteThreadDoc(uid, profileId, threadId)`: Multi-thread conversation persistence.
    * `fetchCloudMemories(uid, profileIds)`: Dedicated cloud memory re-fetch without ever clearing or deleting records.

### Client State & Logic
* **`src/hooks/usePersonaManager.ts`**
  * Master React hook orchestrating client state:
    * `isSyncingData`: Auth loading gate to prevent empty-fact flashes after SSO redirects.
    * Strict Profile Isolation: `activePersonaMemories` filtered strictly by `m.personaId === activeProfileId`.
    * Thread management: `threads`, `activeThreadId`, `selectThread`, `createThread`, `deleteThread`.
    * Cloud refresh: `refreshMemoriesFromCloud()` reloads memories from Firestore safely.
    * Fact upserts: Replaces conflicting memory items when `replacesContent` is returned.
    * Model locking: `availableModels` locked to `Default (gemini-3.1-flash-lite)` until user enters custom BYOK key.
* **`src/lib/personaLogic.ts`**
  * Pure functional memory engine:
    * `getMemoriesForPersona()`: Pure 1-to-1 isolation filtering strictly on `m.personaId === activePersonaId`.
    * `buildContextPrompt()`: Formats memories under `=== ISOLATED CONTEXT MEMORIES FOR PROFILE ===` with zero global memory overlap and zero prompt examples causing name confusion. Enforces natural plain-text output directive.
    * `validateAndParseMemoryJson()`: Reassigns imported items to `activeProfileId` and generates fresh unique IDs so imports display immediately.
    * `stripMarkdown(text)`: Cleans headers, bold/italics, backticks, and blockquotes for clean chat bubble display.
    * `sanitizeText(str)`: Defensive XSS sanitizer.

### UI Components
* **`src/components/Header.tsx`**
  * Fully responsive on mobile portrait (`< 640px`): logo, active profile pill, quota pill (`Demo: X/50`), and compact mobile menu trigger (`☰`).
  * Secondary actions (`Switch Profile`, `BYOK Status`, `Install App`, `Settings`, `Sign Out`) fold cleanly into mobile drawer.
  * BYOK badge: Muted neutral pill `API: Default (Demo)` when using server key; green `BYOK: Active` badge only when custom key is present.
  * All interactive touch targets meet `44px` minimum.
* **`src/components/BYOKModal.tsx`**
  * Multi-provider selector tabs (`Gemini` active; `Claude`, `GPT`, `Grok`, `Kimi` wiring-ready).
  * Strict Model Gating: Model dropdown is disabled/locked to default until a valid user API key is entered. Automatically fetches full live Gemini model list once key is provided.
  * 44px minimum touch targets.
* **`src/components/ChatWorkspace.tsx`**
  * Sticky Left-Hand **Conversations** sidebar: Pinned `+ New Chat` button and thread list with independent scrolling (`overflow-y-auto`) inside `h-[calc(100vh-3.5rem)]`.
  * Plain-text message bubbles: Uses `stripMarkdown()` on assistant responses. Full markdown and prompt context remain available in `DevInspectorModal`.
  * Stacked FIFO memory notification toasts: New facts queue into a vertical stack with 5-second auto-dismiss and manual `✕` close.
  * Dynamic starter prompts: Synthesizes starter prompt chips from active profile facts, hidden once the thread has messages.
  * Horizontally scrollable prompt chips with mobile padding and 44px touch targets.
* **`src/components/ProfileDashboard.tsx`**
  * Inline rename button (`✏️`) enabled on the default profile (`prof_default_personal`) as well as secondary profiles.
  * Action buttons visible on mobile touch devices (`opacity-100 sm:opacity-0 sm:group-hover:opacity-100`).
  * 44px minimum touch targets on all buttons.
* **`src/components/MemoryDrawer.tsx`**
  * Displays isolated profile facts with category tags, pinning, and deletion.
  * Global memory toggle and badges completely removed to preserve pure profile isolation.
  * Refresh icon (`↻`) next to `Import JSON` wired strictly to `onRefreshCloud()` (`refreshMemoriesFromCloud()`) to safely reload cloud memories without clearing anything.
  * 44px minimum touch targets on all action buttons.

---

## 4. Firestore Data Schema & Hierarchy

```
users/{uid}
├── messageCount: number (lifetime demo quota usage, max 50)
├── lastActive: string (ISO timestamp)
├── email: string
│
├── profiles/{profileId}
│   ├── id: string (e.g. "prof_default_personal")
│   ├── name: string (e.g. "Personal", "Work")
│   ├── emoji: string (e.g. "👤", "💻")
│   ├── description: string
│   ├── color: string
│   │
│   ├── memories/{memoryId}
│   │   ├── id: string
│   │   ├── personaId: string (matches profileId)
│   │   ├── category: 'stack' | 'project' | 'preference' | 'constraint' | 'fact' | 'instruction'
│   │   ├── content: string
│   │   ├── isPinned: boolean
│   │   ├── tags: string[]
│   │   ├── createdAt: string (ISO timestamp)
│   │   └── updatedAt?: string (ISO timestamp)
│   │
│   └── threads/{threadId}
│       ├── id: string (e.g. "main", "thread_1731738291000")
│       ├── profileId: string
│       ├── title: string (e.g. "Main Chat", "Architecture Review")
│       ├── createdAt: string
│       └── messages: Array<ChatMessage>
│
└── global_memories/{memoryId}
    ├── id: string
    ├── personaId: "global"
    ├── category: MemoryCategory
    ├── content: string
    ├── isPinned: boolean
    ├── tags: string[]
    └── createdAt: string
```

---

## 5. Security Rules (`firestore.rules`)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAuthenticated() {
      return request.auth != null && request.auth.uid != null;
    }
    function isOwner(userId) {
      return isAuthenticated() && request.auth.uid == userId;
    }
    function isValidPayload() {
      return request.resource.size() < 64 * 1024;
    }

    match /users/{userId} {
      allow read: if isOwner(userId);
      allow create: if isOwner(userId) && isValidPayload() && 
        (!request.resource.data.keys().hasAny(['messageCount', 'adminRole']));
      allow update: if isOwner(userId) && isValidPayload() && 
        (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['messageCount', 'adminRole']));
      allow delete: if isOwner(userId);

      match /profiles/{profileId} {
        allow read, write: if isOwner(userId) && isValidPayload();

        match /memories/{memoryId} {
          allow read, write: if isOwner(userId) && isValidPayload();
        }

        match /threads/{threadId} {
          allow read, write: if isOwner(userId) && isValidPayload();
        }
      }

      match /global_memories/{memoryId} {
        allow read, write: if isOwner(userId) && isValidPayload();
      }

      match /memories/{memoryId} {
        allow read, write: if isOwner(userId) && isValidPayload();
      }
      match /chats/{chatId} {
        allow read, write: if isOwner(userId) && isValidPayload();
      }
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

---

## 6. Resolved in Alpha Overhaul (Parts 1 & 2)

All 8 known alpha issues identified in previous baselines have been fully addressed and verified:

1. **Cross-Device Firestore Data Synchronization (Resolved):**
   * Implemented two-way Firestore synchronization for profiles, profile memories, global memories, and conversation threads in `firestoreSync.ts` and `usePersonaManager.ts`. Added `isSyncingData` loading gate to prevent empty-fact flashes after SSO redirects.
2. **BYOK Model Discovery & Badge Alignment (Resolved):**
   * Neutral muted pill labeled `API: Default (Demo)` displays when using server key; green `BYOK: Active` badge displays only when custom user key is active. Added `POST /api/models` endpoint for live Gemini model querying.
3. **Pure Memento Mode & Zero Ghost Memory (Resolved):**
   * Defaulted `useConversationHistory: false`, sending only active profile Memento facts in `systemInstruction` along with the user's current prompt to eliminate ghost memory.
4. **Multi-Thread / Split Conversations per Profile (Resolved):**
   * Added collapsible right-hand Conversations panel allowing users to start (`+ New Chat`), switch, and delete conversation threads within a single profile.
5. **Mobile Portrait Layout & Header Density (Resolved):**
   * Fixed horizontal clipping on screens `< 640px`. Mobile header keeps logo, active profile pill, quota pill, and hamburger menu (`☰`), folding secondary controls into a slide-out drawer. All buttons satisfy 44px min touch targets.
6. **JSON Memory Import Scoping (Resolved):**
   * `validateAndParseMemoryJson()` reassigns imported items to `activeProfileId` and generates fresh unique IDs so imported memories display immediately in the target workspace.
7. **Quota Synchronization (Resolved):**
   * Unified quota fallback to `50/50`. `GET /api/status` returns accurate Firestore `messageCount` on login/mount so `8/50` or `18/50` renders immediately.
8. **Safe Cloud Refresh vs Reset (Resolved):**
   * Refresh icon (`↻`) in `MemoryDrawer.tsx` wired strictly to `refreshMemoriesFromCloud()` to reload Firestore memories without clearing or resetting state.

---

## 7. Targeted Architectural Fixes (Post-Alpha Overhaul)

Four critical post-alpha architectural refinements were completed and verified:

1. **Strict BYOK Model Gating (`server.ts`, `BYOKModal.tsx`, `usePersonaManager.ts`):**
   * Default state strictly locks model selection to `Default (gemini-3.1-flash-lite)` as read-only.
   * `POST /api/models` strictly requires a user-supplied `apiKey` in the request body; server-side keys are never used to enumerate models for unauthenticated/non-BYOK users.
   * Full Gemini model catalog is dynamically unlocked and populated only after the user provides their custom API key.
2. **Left-Hand Sticky Conversations Rail (`ChatWorkspace.tsx`):**
   * Moved the Conversations sidebar and `+ New Chat` button to the left side.
   * Both the left rail and the chat feed feature independent `overflow-y-auto` scrolling within `h-[calc(100vh-3.5rem)]`, ensuring `+ New Chat` remains pinned at all times regardless of message history depth.
3. **Pure Profile Isolation & Elimination of Hallucinated Context (`personaLogic.ts`, `server.ts`, `usePersonaManager.ts`):**
   * Guaranteed 100% strict profile isolation: all memory reads, drawer cards, and prompt injections filter strictly by `m.personaId === activeProfileId`.
   * Purged prompt directives containing example names (e.g. "Tom" and "George") which previously leaked into LLM inference, completely resolving the issue where "Tom" was referenced in a "David" profile.
4. **Removal of Global Shared Memory from UI & Pipeline (`MemoryDrawer.tsx`, `personaLogic.ts`, `usePersonaManager.ts`, `App.tsx`):**
   * Removed the `Link Global Memory` switch and `[GLOBAL]` tags from `MemoryDrawer.tsx`.
   * Drawer footer now displays strictly `{count} profile facts`.
   * Memory pipeline operates solely on pure, isolated profile partitions.
5. **Reclaimed Horizontal Whitespace & Sub-Header Grouping (`ChatWorkspace.tsx`):**
   * Replaced constricting `max-w-2xl` / `max-w-3xl` limits with `w-full max-w-6xl mx-auto px-4 sm:px-8` across the chat messages feed, dynamic starter prompts, and bottom-pinned input bar.
   * Scaled assistant and streaming bubbles up to `max-w-[95%] sm:max-w-5xl` for clean presentation of code blocks and technical responses without artificial line wrapping.
   * Grouped `Chats (X)` and `+ New Chat` side-by-side on the left in the sub-header bar (`flex items-center gap-2`), followed by a subtle vertical divider and active profile/thread breadcrumbs.
