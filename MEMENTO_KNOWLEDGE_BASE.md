# Memento — Baseline Knowledge Base & Architectural Reference (v3.0.0)
> **Document Status:** Complete & Current  
> **Target Audience:** Future AI Agents, Engineering Onboarding, System Architects  
> **Release Version:** Memento v3.0.0  
> **Tagline:** *"Re-live your memories through a different lens"*  
> **Last Verified:** November 20, 2026 (v3.0.0 Production Release: Multi-Provider BYOK Gateway, SSRF & Anti-Pivoting Defenses, Authenticated Proxy Gate, Single-Call BYOK Billing, Pure Memento Mode, 31 Automated Tests)  
> **Working Directory:** `c:\Users\Arman\antigravity\Memento-AI`  

---

## 1. Current Version Snapshot

### Git Baseline
* **Active Branch:** `v3-updates`
* **Milestone:** Memento v3.0.0 (Multi-Provider BYOK Gateway, Server-Side Security Hardening, Single-Call Billing Architecture, 31 Unit Tests)
* **Status:** Zero compilation or lint errors (`npm run lint`), all 31 unit tests passing (`npx tsx src/lib/personaLogic.test.ts`), and production bundle builds cleanly in ~1.2s (`npm run build`).

### Active Dependencies (`package.json`)
* **Core Runtime Dependencies:**
  * `@google-cloud/firestore`: `^9.4.1` (Explicit Google Cloud Firestore SDK for Cloud Run runtime)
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
  * `tsx`: `^4.21.0` (TypeScript Node execution engine)
  * `vite`: `^8.3.0` (Frontend dev server & asset bundler)
  * `ws`: `^8.22.0` (WebSocket server for Gemini Live API audio streaming)
* **Development Dependencies:**
  * `@types/express`: `^4.17.21`
  * `@types/node`: `^22.14.0`
  * `@types/react`: `^19.3.0`
  * `@types/react-dom`: `^19.3.0`
  * `@types/ws`: `^8.18.2`
  * `autoprefixer`: `^10.4.21`
  * `tailwindcss`: `^4.3.3`
  * `typescript`: `^7.0.2` (TypeScript compiler)

### Environment Variable Schema (Names & Purposes Only — Zero Plaintext Secrets)

| Environment Variable Key | Scope | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Server (`server.ts`) | Google AI Studio API key used for server-side generation, streaming, and background fact extraction |
| `VITE_FIREBASE_API_KEY` | Client (`src/lib/firebaseConfig.ts`) | Firebase Web client API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Client (`src/lib/firebaseConfig.ts`) | Firebase Auth domain (e.g. `memento-7d7c1.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | Client (`src/lib/firebaseConfig.ts`) | Google Cloud / Firebase project identifier (`memento-7d7c1`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | Client (`src/lib/firebaseConfig.ts`) | Cloud Storage bucket URL (`memento-7d7c1.firebasestorage.app`) |
| `VITE_FIREBASE_MESSAGING_SENDER_ID`| Client (`src/lib/firebaseConfig.ts`)| FCM sender ID |
| `VITE_FIREBASE_APP_ID` | Client (`src/lib/firebaseConfig.ts`) | Web App ID registered in Firebase Console |
| `VITE_FIREBASE_MEASUREMENT_ID` | Client (`src/lib/firebaseConfig.ts`) | Google Analytics measurement ID |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Server (`server.ts`) | Filesystem path to `firebase-service-account.json` for Firebase Admin |
| `MAX_DEMO_MESSAGES` | Server (`server.ts`) | Maximum lifetime messages allowed per user before requiring BYOK (set to `50`) |
| `PORT` | Server (`server.ts`) | Local / Cloud Run HTTP listening port (defaults to `3000` or Cloud Run `PORT`, with `3001` fallback) |
| `NODE_ENV` | Server & Vite | Runtime environment (`development` vs `production`) |
| `DISABLE_HMR` | Server & Vite | Optional flag to disable Vite Hot Module Replacement in containerized setups |

---

## 2. End-to-End Architecture & Data Boundaries

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ FIREBASE HOSTING (Client SPA: https://memento-7d7c1.web.app)                           │
│ React 19 + Vite 8 PWA                                                                  │
│                                                                                        │
│  State, Routes & Consent Architecture:                                                 │
│   • Public /terms & /privacy: Standalone unauthenticated legal document routes         │
│   • Mandatory 18+ Sign-up Gate: Legal consent required before account creation/OAuth   │
│   • isSyncingData: Loading gate on auth change preventing empty-fact flash after SSO    │
│   • Pure Memento Mode: useConversationHistory defaults to false (zero ghost memories)  │
│   • Strict Profile Isolation: All memory views filtered strictly by personaId          │
│   • BYOK Multi-Provider UI: Support for Gemini, Claude, GPT, Grok, Kimi, and Custom   │
│                                                                                        │
│  Firebase Client Auth & Firestore SDK:                                                 │
│   • signInWithPopup / signInWithRedirect via GoogleAuthProvider (prompt: select_account│
│   • Real-time token exchange via getCurrentIdToken() (Authorization: Bearer <idToken>) │
│   • Client Firestore SDK operations via src/lib/firestoreSync.ts                       │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │ HTTPS / WSS API Requests
                                            │ Bearer <idToken> & WebSocket ?token=<idToken>
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ CLOUD RUN BACKEND (memento-api in asia-south1)                                         │
│ Express 4 + TypeScript Engine (server.ts)                                              │
│                                                                                        │
│  Security Hardening & Guardrails:                                                      │
│   • Strict CORS Allowlist: memento-7d7c1.web.app, memento-7d7c1.firebaseapp.com, etc.  │
│   • Authenticated Proxy Gate: Requires verifyAuthToken() on /api/chat even for BYOK    │
│   • WebSocket Auth Gate: /api/live verified via adminAuth.verifyIdToken(?token)        │
│   • Atomic Quota Reservation: Firestore transaction on users/{uid}.messageCount        │
│   • Defensive Headers: X-Content-Type-Options, X-Frame-Options, Referrer-Policy        │
│   • Sliding-window rate limiters (30 req/min for chat & fact extraction)               │
│                                                                                        │
│  Multi-Provider Gateway Integration (server/providerGateway.ts):                       │
│   • SSRF Host Defense: Blocks metadata, RFC-1918, link-local, ::ffff:*, trailing-dot   │
│   • Anti-Pivoting: Enforces redirect: 'error' on custom endpoint fetch calls           │
│   • Secret Redaction: Masks all provider keys and bearer tokens in logs and errors     │
│   • Line-Buffered SSE Stream Decoders for Anthropic & OpenAI formats                   │
│                                                                                        │
│  Endpoints:                                                                            │
│   • GET /healthz: Cloud Run health probe (returns { status: 'ok' })                    │
│   • GET /api/status: Returns server health, messageCount, maxMessages, remaining       │
│   • POST /api/models: Live dynamic model discovery across all 6 providers              │
│   • POST /api/chat: SSE streaming chat endpoint with multi-provider routing            │
│   • POST /api/extract-facts: Single-Call BYOK memory extraction via Memento server key │
│   • GET /api/sync & POST /api/sync: Admin SDK cloud synchronization fallbacks          │
│   • WS /api/live: Real-time Gemini Live bidirectional audio WebSocket stream           │
└─────────────────────┬──────────────────────────────────────────────────┬───────────────┘
                      │                                                  │
                      ▼                                                  ▼
┌───────────────────────────────────────────────┐      ┌─────────────────────────────────┐
│ GOOGLE CLOUD FIRESTORE (memento-7d7c1)        │      │ GENERATIVE AI PROVIDERS         │
│                                               │      │                                 │
│  users/{uid}/profiles/{profileId}:            │      │  • Google Gemini:               │
│   • Profile doc: name, emoji, color, created  │      │    - gemini-2.5-flash           │
│   • memories subcol: isolated profile facts   │      │    - gemini-3.5-flash-lite      │
│   • threads subcol: {threadId} message history│      │    - gemini-3.1-flash-lite      │
│  users/{uid}/global_memories/{memId}:         │      │  • Anthropic Claude:            │
│   • Cross-profile shared facts                │      │    - claude-sonnet-4-5 / haiku  │
│  users/{uid}:                                 │      │  • OpenAI GPT:                  │
│   • messageCount (atomic counter, max 50)     │      │    - gpt-4o / gpt-4o-mini       │
│  Security Rules (firestore.rules):            │      │  • xAI Grok (grok-2-latest)     │
│   • isOwner(uid) strictly controls all reads  │      │  • Moonshot Kimi (moonshot-v1)  │
│   • messageCount and adminRole tamper-locked  │      │  • Custom (OpenRouter/Ollama)   │
└───────────────────────────────────────────────┘      └─────────────────────────────────┘
```

---

## 3. Multi-Provider BYOK Gateway Architecture (`server/providerGateway.ts`)

Memento V3 features a dedicated, modular gateway architecture:

```text
Incoming /api/chat Request
      │
      ├─► Provider === 'gemini' ──► Server GoogleGenAI SDK (Fallback race: 2.5-flash, 3.1-lite)
      │
      └─► Provider !== 'gemini' ──► server/providerGateway.ts
                                          │
                                          ├─► resolveProviderBaseUrl()
                                          │     ├─ Validate HTTPS protocol
                                          │     ├─ Block Cloud Metadata (169.254.169.254)
                                          │     ├─ Block RFC-1918 Private Subnets
                                          │     ├─ Block IPv6-mapped IPv4 (::ffff:*)
                                          │     ├─ Block trailing-dot loopbacks (localhost.)
                                          │     └─ Block numeric/hex IP literals
                                          │
                                          ├─► Outbound fetch() with redirect: 'error'
                                          │
                                          ├─► Anthropic Claude Messages Adapter (or)
                                          │   OpenAI-Compatible Chat Completions Adapter
                                          │
                                          └─► Line-Buffered UTF-8 SSE Stream Output
```

### Single-Call BYOK Billing Contract
A primary design pillar of Memento V3 is **fair user billing**:
1. When a user configures a BYOK key (e.g. Anthropic, OpenAI, Grok), that key is used **strictly for the user-facing chat completion**.
2. Background fact extraction (`/api/extract-facts`) is triggered by the client without passing the user's BYOK key.
3. The server handles memory synthesis using Memento's own `GEMINI_API_KEY`.
4. As a result, BYOK users are **never charged twice** for a single conversation turn.

---

## 4. Security Hardening Posture & Invariants

| Vulnerability Vector | Defense Mechanism | Implementation Details |
| :--- | :--- | :--- |
| **Open Proxy via BYOK** | Authenticated Proxy Gate | `/api/chat` enforces `verifyAuthToken()` unconditionally. Even with a valid userApiKey, anonymous callers receive HTTP 401. |
| **Server-Side Request Forgery** | Host Blocklist & CIDR Filter | `isSsrfBlocked()` in `providerGateway.ts` blocks metadata (`metadata.google.internal`), link-local (`169.254.*`), private subnets (`10.*`, `172.16-31.*`, `192.168.*`), IPv6-mapped IPv4 (`::ffff:*`), trailing-dot loopback (`localhost.`), and numeric/hex IP literals. |
| **SSRF Redirect Pivots** | Strict Redirect Disallow | Outbound `fetch()` calls to custom endpoints specify `redirect: 'error'`. |
| **Secret Leaks in Logs/Errors** | Multi-Pattern Redaction | `redactSecrets()` sanitizes `AIza...`, `sk-ant-`, `sk-or-v1-`, `sk-proj-`, `sk-`, `xai-`, Bearer tokens, and credential query strings. |
| **Quota TOCTOU Race Condition**| Firestore Transactions | Quota checking and reservation use `adminDb.runTransaction()` to atomically check and reserve message capacity before invoking LLM streams. |
| **Database Tampering** | Cloud Firestore Rules v2 | Rules enforce `request.auth.uid == userId` on all subcollections. Client updates to `messageCount` and `adminRole` are rejected via `diff(resource.data).affectedKeys()`. |
| **Client-Side JSON Injection** | Sanitization & DoS Bounds | `validateAndParseMemoryJson()` enforces: max 1MB payload, max 300 items, max 1,000 chars per item, prototype pollution protection (`__proto__`, `constructor`), and XSS stripping. |
| **Missing Container Assets** | Dockerfile Production Stage | `Dockerfile` includes `COPY server/ ./server/` alongside `server.ts` to prevent missing-module crashes in Cloud Run. |

---

## 5. Resolved V2 → V3 Bug & Architecture Improvements List

1. **Multi-Provider Gateway Architecture:**
   - *Problem in V2:* Memento was coupled exclusively to Google Gemini.
   - *Solution in V3:* Introduced `server/providerGateway.ts` and `src/types/index.ts` `LLMProvider` supporting Gemini, Claude, GPT, Grok, Kimi, and Custom OpenAI-compatible endpoints.
2. **Authenticated BYOK Proxy Vulnerability:**
   - *Problem in V2:* An unauthenticated caller providing any dummy API key could attempt to use Cloud Run as an open outbound proxy.
   - *Solution in V3:* Added `verifyAuthToken(req)` check at the top of the non-Gemini BYOK branch in `server.ts`.
3. **SSRF Hardening Gaps:**
   - *Problem in V2:* Base URL validation did not catch IPv6-mapped IPv4 (`::ffff:169.254.169.254`), trailing-dot loopback (`localhost.`), or integer IP literals.
   - *Solution in V3:* Added comprehensive checks in `isSsrfBlocked()` and verified them with automated unit tests.
4. **Anti-Pivoting via Fetch Redirects:**
   - *Problem in V2:* Upstream HTTP 301/302 redirects could pivot to internal or metadata URLs.
   - *Solution in V3:* Enforced `redirect: 'error'` on all outbound fetch calls to custom endpoints.
5. **Single-Call BYOK Billing Enforcement:**
   - *Problem in V2:* Background fact extraction threatened to double-bill user BYOK tokens.
   - *Solution in V3:* Removed userApiKey and customBaseUrl from client `/api/extract-facts` payloads. Extraction is handled exclusively by Memento's server key.
6. **Dockerfile Missing Gateway Module:**
   - *Problem in V2:* `Dockerfile` production stage only copied `server.ts`, omitting `server/providerGateway.ts`.
   - *Solution in V3:* Added `COPY server/ ./server/` to the production stage.
7. **Model Prioritization & Provider Defaults:**
   - *Problem in V2:* Model selector could leak Gemini model names into Claude or GPT settings.
   - *Solution in V3:* Updated `selectBestModel()` with per-provider intelligence and safe fallback to empty strings for non-Gemini providers when model lists are empty.
8. **Dev Server Port Conflict Handling:**
   - *Problem in V2:* Local dev server crashed if port 3000 was occupied.
   - *Solution in V3:* Added automatic retry and fallback to port 3001 in `server.ts`.
9. **Expanded Automated Test Suite:**
   - *Problem in V2:* Test suite had 17 assertions covering only basic persona logic.
   - *Solution in V3:* Expanded to 31 assertions covering memory isolation, JSON sanitization, prototype pollution, model selection per provider, SSRF guards, and secret redaction.

---

## 6. Verification & Health Commands

```bash
# 1. Typecheck & Lint
npm run lint

# 2. Automated Unit Tests (31/31 Pass)
npx tsx src/lib/personaLogic.test.ts

# 3. Production Build
npm run build

# 4. Local Development Server
npm run dev
```
