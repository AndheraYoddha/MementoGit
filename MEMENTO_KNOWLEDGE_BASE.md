# Memento AI — Baseline Knowledge Base & Architectural Reference
> **Document Status:** Complete & Current  
> **Target Audience:** Future AI Agents, Engineering Onboarding, System Architects  
> **Last Verified:** November 17, 2026  
> **Working Directory:** `c:\Users\Arman\antigravity\Memento-AI`  

---

## 1. Current Version Snapshot

### Git Baseline
* **Active Branch:** `main` (Synchronized with `origin/main` at `https://github.com/AndheraYoddha/MementoGit.git`)
* **Latest Commit Hash:** `5324ec234b290624e288c369a10ffcc394ed7488`
* **Latest Commit Message:** `fix(auth): remove COOP header blocking OAuth popup and add redirect sign-in fallback`
* **Recent Commit Log:**
  1. `5324ec2` — `fix(auth): remove COOP header blocking OAuth popup and add redirect sign-in fallback`
  2. `f56dd46` — `docs: comprehensive code annotation, textbook headers, and two-part README guide`
  3. `df0de3f` — `security: comprehensive security audit and hardening pass across server, firestore rules, and input sanitization`
  4. `2344ba2` — `perf: switch default model priority to gemini-3.1-flash-lite and add 7s fallback race timeout for instant sub-second streaming`
  5. `769c9ae` — `feat: implement Option B automatic AI fact extraction and interactive developer code & prompt inspector`
  6. `cbb1d10` — `docs: add comprehensive project walkthrough and architecture guide`
  7. `12bccc6` — `feat: add help guide modal with notification indicator next to settings, raise quota to 50, and enable tunnel host`
  8. `2eb8686` — `feat: complete Memento PoC with Firebase Auth, Cloud Firestore quota, and Gemini streaming`
* **Working Tree State:** Clean (0 uncommitted or untracked changes).

### Active Dependencies (`package.json`)
* **Core Runtime Dependencies:**
  * `@google/genai`: `^2.4.0` (Official Google Gen AI SDK for Node.js / Gemini API)
  * `@tailwindcss/vite`: `^4.3.3` (Tailwind CSS v4 Vite integration)
  * `@vitejs/plugin-react`: `^6.1.1` (React 19 JSX / Fast Refresh plugin)
  * `dotenv`: `^17.2.3` (Environment configuration loader)
  * `express`: `^4.21.2` (HTTP gateway & API server)
  * `firebase`: `^13.1.0` (Client-side Firebase Web SDK: Auth & modular identity)
  * `firebase-admin`: `^14.5.1` (Server-side Firebase Admin SDK: Auth verification & Firestore quota)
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
*(Secret values are strictly quarantined in `.env` and `firebase-service-account.json`. Only configuration keys are documented here.)*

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
| `DISABLE_HMR` | Vite / Server | Set to `true` to disable HMR WebSockets in sandbox environments |

---

## 2. End-to-End Architecture & Data Boundaries

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ BROWSER CLIENT (React 19 + Vite 8 PWA)                                                 │
│                                                                                        │
│  LocalStorage Keys:                                                                    │
│   • memento_profiles_poc_v1      --> Array of Profile objects (Max 2: Personal + 1)   │
│   • memento_active_profile_id    --> ID of currently active workspace (or null)       │
│   • memento_memories             --> Array of MemoryItem records (isolated by personaId│
│   • memento_settings             --> AppSettings (BYOK API key, model, global link)    │
│   • memento_chat_<profileId>     --> ChatMessage array for the selected profile        │
│   • memento_authenticated_user   --> Cached AppUser profile metadata                   │
│                                                                                        │
│  Firebase Client Auth SDK:                                                             │
│   • signInWithPopup / signInWithRedirect via GoogleAuthProvider                        │
│   • Email/Password sign-in, account creation, and password reset                      │
│   • auth.currentUser.getIdToken() extraction for HTTP Authorization header             │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │ HTTP / Server-Sent Events (SSE)
                                            │ Header: Authorization: Bearer <idToken>
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ EXPRESS BACKEND (server.ts - Port 3000)                                                │
│                                                                                        │
│  Security & Guardrails:                                                                │
│   • HTTP defensive headers (X-Frame-Options, nosniff, XSS protection)                  │
│   • COOP deliberately omitted to allow Firebase Auth postMessage popup communication   │
│   • In-memory sliding-window rate limiters (30 req/min for chat & fact extraction)     │
│   • verifyAuthToken: Decodes Firebase ID Token via firebase-admin.auth().verifyIdToken │
│                                                                                        │
│  Quota Guard:                                                                          │
│   • Verifies users/{uid}.messageCount in Cloud Firestore                               │
│   • Rejects requests with HTTP 429 when messageCount >= MAX_DEMO_MESSAGES (50)         │
│   • Bypassed entirely when client supplies userApiKey (BYOK mode)                      │
│   • Atomically increments messageCount via FieldValue.increment(1) upon completion     │
│                                                                                        │
│  Gemini Orchestration:                                                                 │
│   • Context Assembly: buildContextPrompt() compiles isolated memories                  │
│   • Streaming Engine: client.models.generateContentStream via SSE                      │
│   • Fast Model Fallback: gemini-3.1-flash-lite -> gemini-3.5-flash-lite -> 3.8-flash    │
│   • 7-second Promise.race timeout prevents model hangs                                 │
│   • Background Fact Extractor (/api/extract-facts): 0-quota background inference       │
│   • Live API WebSocket Gateway (/api/live): Audio/PCM streaming                        │
└─────────────────────┬──────────────────────────────────────────────────┬───────────────┘
                      │                                                  │
                      ▼                                                  ▼
┌───────────────────────────────────────────────┐      ┌─────────────────────────────────┐
│ GOOGLE CLOUD FIRESTORE (memento-7d7c1)        │      │ GOOGLE GEMINI API               │
│                                               │      │                                 │
│  users/{uid}:                                 │      │  • gemini-3.1-flash-lite (fast) │
│   • messageCount: integer (atomic counter)    │      │  • gemini-3.5-flash-lite        │
│   • lastActive: ISO string timestamp          │      │  • gemini-3.8-flash             │
│   • email: user email string                  │      │  • gemini-3.8-live (WebSockets) │
│                                               │      │  • JSON schema mode extraction  │
│  Security Rules (firestore.rules):            │      └─────────────────────────────────┘
│   • Read: isOwner(uid)                        │
│   • Write: blocked for messageCount/adminRole │
│   • Subcollections: profiles, memories, chats │
└───────────────────────────────────────────────┘
```

### Boundary Guarantees
1. **Memory Isolation:** Facts recorded in Profile A (`personaId: "prof_default_personal"`) are never passed to the system prompt when Profile B is active. Memory filtering happens via `getMemoriesForPersona()`.
2. **Quota Isolation:** Background fact extraction (`POST /api/extract-facts`) runs independently of chat streaming and **never** increments `users/{uid}.messageCount`.
3. **Key Isolation:** BYOK keys provided by the user are stored strictly in client-side `localStorage`. When passed to `/api/chat` or `/api/extract-facts`, they exist in server memory only for the duration of the request and are never logged or stored.
4. **Cloudflare Tunnel Bridging:** Built-in tunnel support via `tools/cloudflared.exe` forwards public HTTPS traffic to `localhost:3000`. `allowedHosts: true as const` in `vite.config.ts` prevents Vite 8 host header rejections.

---

## 3. File-by-File Map & Key Functions

### Server Tier
* **`server.ts`** (30,708 bytes)
  * **Role:** Central HTTP server, security barrier, Firebase Admin verifier, and Gemini streaming engine.
  * **Middlewares:**
    * JSON body parsing bounded to 2MB (`express.json({ limit: '2mb' })`).
    * Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 1; mode=block`). Note: `Cross-Origin-Opener-Policy` is omitted to allow Firebase Auth popups.
    * `chatRateLimiter`: 30 requests/minute per client IP + token.
    * `extractionRateLimiter`: 30 requests/minute per client IP + token.
  * **Key Functions:**
    * `createRateLimiter(options)`: Sliding-window in-memory rate limiter with 5-minute cleanup intervals.
    * `sanitizeLogText(msg)`: Redacts API keys (`AIza...`) and secret query parameters from stdout/stderr.
    * `verifyAuthToken(req)`: Validates `Authorization: Bearer <token>` via `adminAuth.verifyIdToken()` returning `{ uid, email }`.
    * `recordMessageSuccess(authUser)`: Atomically increments Firestore `users/{uid}.messageCount` by 1.
    * `startServer()`: Initializes Vite in middleware mode during development, or serves static files from `dist/` in production.
  * **API Routes:**
    * `GET /api/status`: Returns server health, active Gemini model name, Firestore availability, and `maxDemoMessages`.
    * `GET /api/user-quota`: Reads `users/{uid}` in Firestore, returning `{ messageCount, maxMessages, remaining, limitReached }`.
    * `POST /api/chat`: Validates auth and quota, constructs prompt with isolated memories, executes candidate model fallback race (7s), and streams SSE chunks (`data: {"chunk": "..."}`).
    * `POST /api/extract-facts`: Asynchronously runs lightweight Gemini inference with a structured JSON schema to extract user preferences, tech stack, constraints, and facts without deducting demo quota. Falls back to `extractFactsHeuristic()`.
    * `WS /api/live`: WebSocket upgrade handler bridging real-time bidirectional PCM audio/text with Gemini Live API (`gemini-3.8-live`).

### Client Core & State
* **`src/main.tsx`**
  * Mounts the React application into `#root`.
* **`src/App.tsx`**
  * Root UI container. Subscribes to Firebase `onAuthStateChanged()`.
  * Manages gated views: shows `<Login />` if unauthenticated; shows `<ProfileDashboard />` if `activeProfileId === null`; shows `<ChatWorkspace />` if a profile is active.
  * Manages global modals: `<MemoryDrawer />`, `<BYOKModal />`, and `<Login />` switch-account modal.
  * Shows sticky offline warning banner via `useOnlineStatus()`.
* **`src/types/index.ts`**
  * Defines core TypeScript interfaces:
    * `PersonaAccent`: `'cyan' | 'purple' | 'emerald' | 'amber'`
    * `MemoryCategory`: `'stack' | 'project' | 'preference' | 'constraint' | 'fact' | 'instruction'`
    * `MemoryItem`: Schema for memories (`id`, `personaId`, `category`, `content`, `isPinned`, `createdAt`, `updatedAt`, `tags`)
    * `Persona`: Persona execution template (`id`, `name`, `title`, `emoji`, `accent`, `badgeLabel`, `description`, `mockFact`, `systemPrompt`, `suggestedPrompts`)
    * `Profile`: User workspace profile (`id`, `name`, `emoji`, `createdAt`, `description`, `color`)
    * `POC_MAX_PROFILES`: Hard constant set to `2`
    * `ExtractedFact`: Schema for facts returned by extraction (`content`, `category`, `tags`)
    * `ChatMessage`: Chat feed item including `appliedMemories`, `modelUsed`, and `generationDetails`
    * `AppSettings`: Settings schema (`geminiApiKey`, `model`, `linkGlobalMemory`, `activePersonaId`)
* **`src/lib/firebaseConfig.ts`**
  * Initializes Firebase Web SDK with environment configuration.
  * Exports auth helpers: `signInWithPopup`, `signInWithRedirect`, `getRedirectResult`, `signInWithEmailAndPassword`, `createUserWithEmailAndPassword`, `sendPasswordResetEmail`, `signOut`, `onAuthStateChanged`.
  * `getCurrentIdToken()`: Resolves fresh Firebase ID token for HTTP requests.
  * `getStoredMockUser()` / `setStoredMockUser()`: Persists local session state to `localStorage.getItem('memento_authenticated_user')`.
  * `fetchUserQuota()`: Calls `GET /api/user-quota` with bearer token.
* **`src/lib/personaLogic.ts`**
  * Cognitive core and pure logic module:
    * `profileToPersona(profile)`: Dynamically generates a `Persona` object from a user `Profile`.
    * `INITIAL_PERSONAS`: Built-in starter personas (`work_code`, `daily_life`, `creative_writing`).
    * `INITIAL_MEMORIES`: Pre-configured mock memories showcasing isolation.
    * `getMemoriesForPersona(allMemories, activePersonaId, linkGlobal)`: Filters memories strictly by `personaId === activePersonaId` (plus `personaId === 'global'` if enabled).
    * `buildContextPrompt(persona, activeMemories, linkGlobal)`: Synthesizes system instructions with bracketed category tags under `=== ISOLATED CONTEXT MEMORIES ===`.
    * `sanitizeText(str)`: Defensive XSS sanitizer removing script tags, HTML markup, and `javascript:` URIs.
    * `validateAndParseMemoryJson(rawJson)`: Validates memory imports with 1MB size limit, prototype pollution rejection (`__proto__`, `constructor`), and 300-item ceiling.
    * `generateSimulatedResponse(persona, userMessage, activeMemories)`: Deterministic markdown generator for offline/unauthenticated simulation.
    * `extractFactsHeuristic(userMessage, existingMemories)`: Client-side regex engine capturing tech stacks, preferences, constraints, projects, and instructions with deduplication.
* **`src/lib/personaLogic.test.ts`**
  * Automated test suite executed via `npx tsx src/lib/personaLogic.test.ts`. Verifies isolation, sanitization, prototype defense, and heuristic extraction.

### Custom React Hooks
* **`src/hooks/usePersonaManager.ts`**
  * Master state orchestration hook:
    * Manages `profiles`, auto-provisioning `DEFAULT_INITIAL_PROFILE` (`"Personal"`).
    * Enforces `POC_MAX_PROFILES = 2`.
    * Manages `memories`, `settings`, `conversations`, `isSending`, `streamingText`, and modal visibility flags.
    * Implements `sendMessage()`: pushes user message, reads isolated memories, executes SSE streaming via `sendChatMessage()`, updates quota, and kicks off background fact extraction.
    * Implements background learning: dispatches `extractFactsFromChat()`, updates memories state with `auto-learned` tags, and triggers `autoLearnedNotice` toast.
    * Manages JSON import/export, profile CRUD, inline renaming, and memory CRUD.
* **`src/hooks/useOnlineStatus.ts`**
  * Tracks network connectivity using `window.addEventListener('online' | 'offline')`.
* **`src/hooks/usePWAInstall.ts`**
  * Captures browser `beforeinstallprompt` event and exposes `install()` trigger.

### Utility & Network
* **`src/utils/gemini.ts`**
  * `sendChatMessage(options)`: Posts to `/api/chat` with bearer token, decodes SSE chunks via `TextDecoder` and `ReadableStreamDefaultReader`, pushes tokens to `onStreamChunk`, and resolves full response with `systemInstruction` and `modelUsed`.
  * `extractFactsFromChat(options)`: Posts to `/api/extract-facts` with bearer token, returning array of `ExtractedFact` objects.
  * `createLiveApiSession(callbacks)`: Initiates WebSocket connection to `/api/live` for real-time Gemini Live audio streaming.
  * `validateGeminiApiKey(apiKey)`: Pings `/api/status` to check server-side Gemini key validity.

### UI Components
* **`src/components/Header.tsx`**
  * Sticky top bar displaying brand, active profile badge, `Switch Profile` button, Firestore demo quota pill (`Demo: X/50`), BYOK modal trigger, PWA `Install App` button, Help dialog trigger (`?` with pulse indicator), Settings gear (`⚙️`), and user avatar/sign-out.
* **`src/components/Login.tsx`**
  * Modern light-mode login screen. Features Google Sign-In with popup, redirect fallback (`signInWithRedirect`), Email/Password sign-in/sign-up tabs, and password reset dialog. Displays actionable error guidance for unauthorized domain configuration.
* **`src/components/ProfileDashboard.tsx`**
  * Netflix-style profile selection grid. Shows profile emoji, memory count, inline rename input (✎), and delete confirmation. Provides an `Add Profile` card capped at 2 profiles.
* **`src/components/ChatWorkspace.tsx`**
  * Main conversation pane. Displays chat bubbles, suggested prompt pills, live streaming cursor, collapsible `▸ Used X memories` recall trays, and `View Generation Code` buttons. Contains slide-out Context Drawer and floating auto-learned memory toast.
* **`src/components/MemoryDrawer.tsx`**
  * Comprehensive Memory Bank management drawer. Provides full-text search, category filter chips (`stack`, `project`, `preference`, `constraint`, `fact`, `instruction`), manual memory creation form, pin/unpin toggles, delete action, JSON export, and JSON import file picker.
* **`src/components/BYOKModal.tsx`**
  * Client settings modal allowing users to enter a personal Gemini API key to bypass demo quota limits, select target model, and test connection validity.
* **`src/components/DevInspectorModal.tsx`**
  * 4-tab developer inspection modal:
    1. **Code:** Server-side Node.js + `@google/genai` TypeScript snippet.
    2. **Prompt:** Raw synthesized system instruction with isolated memory boundaries.
    3. **Extractor:** Fact extraction prompt and JSON schema definition.
    4. **Raw JSON:** Complete structured message payload with 1-click copy.

---

## 4. Memory Engine & Prompt Pipeline

### Fact Schema (`MemoryItem`)
```typescript
export interface MemoryItem {
  id: string;               // e.g. "mem_1731738291000_a1b2"
  personaId: string;        // Profile ID (e.g. "prof_default_personal") or "global"
  category: MemoryCategory; // 'stack' | 'project' | 'preference' | 'constraint' | 'fact' | 'instruction'
  content: string;          // Sanitized fact string (max 1,000 characters)
  isPinned?: boolean;       // Pinned to top of Memory Drawer
  createdAt: string;        // ISO 8601 timestamp
  updatedAt?: string;       // ISO 8601 timestamp (optional)
  tags?: string[];          // Categorization tags (e.g. ['auto-learned', 'frontend'])
}
```

### Prompt Construction Pipeline (`buildContextPrompt`)
When a message is sent, `buildContextPrompt()` produces the following structured system context envelope:

```text
You are Memento operating in "Work & Code" profile mode. Always adhere strictly to the user's isolated profile memories. Answer naturally in clean, formatted Markdown.

=== ISOLATED CONTEXT MEMORIES FOR PERSONA: [WORK & CODE] ===
1. [STACK] React 19, TypeScript, and Tailwind CSS v4.
2. [PREFERENCE] Prefers concise, clean code snippets without corporate preamble.
3. [CONSTRAINT] Never suggest Class components or legacy var syntax. Always use functional React.
=== END CONTEXT MEMORIES ===

=== LINKED GLOBAL MEMORIES (CROSS-PERSONA CONTEXT) ===
1. [GLOBAL FACT] User is based in Pacific Time (PST).
=== END CONTEXT MEMORIES ===

Strictly adhere to the constraints and facts above in your response, but do NOT echo or paste the raw memory list into your response. Answer naturally in clean, formatted Markdown.
```

### Fact Extraction Workflow (Option B)
1. **Trigger:** Upon completion of an assistant response stream, `usePersonaManager` asynchronously invokes `extractFactsFromChat()`.
2. **Execution:** Dispatched to `/api/extract-facts`. If an API key is available, Gemini runs with `responseMimeType: 'application/json'` and `temperature: 0.1` against strict extraction rules.
3. **Fail-Safe:** If the API times out (>5s) or fails, `extractFactsHeuristic()` performs synchronous client-side regex matching.
4. **Deduplication:** Extracted items are checked against existing profile memories (case-insensitive substring and exact matches).
5. **Persistence:** New facts are prepended to `memories` state with the `auto-learned` tag and saved to `localStorage`.
6. **Notification:** A floating toast (`"Auto-Learned Memory (+N)"`) allows immediate review in the Memory Bank drawer.

---

## 5. Security Rules & Quota Guardrails

### Firestore Security Rules (`firestore.rules`)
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
      return request.resource.size() < 64 * 1024; // 64KB ceiling
    }

    match /users/{userId} {
      allow read: if isOwner(userId);
      // Client cannot mutate messageCount or adminRole
      allow create: if isOwner(userId) && isValidPayload() && 
        (!request.resource.data.keys().hasAny(['messageCount', 'adminRole']));
      allow update: if isOwner(userId) && isValidPayload() && 
        (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['messageCount', 'adminRole']));
      allow delete: if isOwner(userId);

      match /profiles/{profileId} {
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

### Server Token Verification & Quota Enforcement
* **Authentication Gate:** Requests to `/api/chat` require a valid Firebase ID token unless a client BYOK key is supplied.
* **Quota Guard:** Authenticated users without BYOK are restricted to `MAX_DEMO_MESSAGES` (50). The count is tracked centrally in Firestore (`users/{uid}.messageCount`).
* **Atomic Increment:** The message count increments only upon successful stream delivery using Firestore's `FieldValue.increment(1)`.
* **Rate Limiting:** Both `/api/chat` and `/api/extract-facts` enforce a strict 30 requests/minute limit via an in-memory sliding window keyed by client IP and token signature.
* **Payload Sanitation:** Inputs to `/api/chat` are bounded to 8,000 characters; inputs to `/api/extract-facts` are bounded to 4,000 characters.

---

## 6. Known Alpha Bugs & Next Refactor Queue

The following items are identified and queued for the upcoming Alpha upgrade:

1. **Cross-Device Firestore Data Synchronization:**
   * *Current State:* Profiles, memories, and chat conversations reside exclusively in browser `localStorage`.
   * *Problem:* Logging in on another device or browser results in an empty profile slate, even though Firestore security rules already support `/profiles`, `/memories`, and `/chats` subcollections.
   * *Action Item:* Implement two-way Firestore synchronization for profiles, memories, and chat messages with offline-first caching.

2. **BYOK Model Discovery & Badge Alignment:**
   * *Current State:* `BYOKModal.tsx` offers `gemini-1.5-flash`, `gemini-2.5-flash`, and `gemini-1.5-pro`, while `server.ts` prioritizes `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, and `gemini-3.8-flash`. Furthermore, the header badge shows `"Sandbox"` when the user hasn't entered a personal key, even if the server-side API key is active.
   * *Action Item:* Synchronize client model options with server model candidates, update badge semantics to distinguish between `"Server Demo Key"` and `"User BYOK Key"`.

3. **Pure Memento Stateless Simulation Engine:**
   * *Current State:* `generateSimulatedResponse()` relies on a switch statement with hardcoded IDs (`work_code`, `daily_life`, `creative_writing`). Custom profiles created by the user receive generic fallback responses.
   * *Action Item:* Make simulated responses dynamically contextual to any user-created profile name and active memory facts.

4. **Multi-Thread / Split Conversations per Profile:**
   * *Current State:* Each profile has a single chat stream keyed by `memento_chat_<profileId>`.
   * *Problem:* Users cannot start a new topic or thread without clearing their entire conversation history.
   * *Action Item:* Add conversation thread management within each profile workspace.

5. **Mobile Portrait Layout & Header Density:**
   * *Current State:* The desktop header packs the profile badge, quota counter, BYOK button, Install button, Help button, Settings gear, and user avatar horizontally.
   * *Problem:* On narrow mobile screens (<380px width), buttons overlap or clip.
   * *Action Item:* Implement an adaptive mobile header that folds secondary actions into a hamburger or overflow menu.

6. **JSON Memory Import `personaId` Reassignment:**
   * *Current State:* In `usePersonaManager.ts` (`importMemoriesJson`), imported items unconditionally have their `personaId` overwritten with `activeProfileId || item.personaId`.
   * *Problem:* Importing a memory backup containing cross-profile or `global` memories forcibly reassigns all records to the currently active profile ID.
   * *Action Item:* Preserve `global` persona IDs or prompt the user whether to scope imported items to the current profile vs. global context.

7. **Quota Fallback & Refresh State Desynchronization:**
   * *Current State:* `fetchUserQuota()` in `firebaseConfig.ts` falls back to `maxMessages: 10, remaining: 10` on network hiccups instead of 50. During rapid page reloads, the quota badge can briefly flicker between 10 and 50.
   * *Action Item:* Unify quota constants across client and server to prevent UI flicker.

8. **Global Memory Tagging UI:**
   * *Current State:* The Memory Drawer has a `"Link Global Memory"` toggle, but no UI controls exist to create or edit a memory with `personaId: "global"`. All newly added memories are assigned to `activePersona.id`.
   * *Action Item:* Add a `"Make Global (Cross-Profile)"` checkbox in the Add Memory form.
