# Memento

> *"Re-live your memories through a different lens."*

Memento is an intelligent, multi-profile conversational workspace powered by **Google Gemini**, **Anthropic Claude**, **OpenAI GPT**, **xAI Grok**, **Moonshot Kimi**, and custom OpenAI-compatible endpoints, backed by **Google Cloud Firestore** and **Firebase Authentication**.

Unlike monolithic AI assistants that blend work code, personal habits, health constraints, and lifestyle details into a single chaotic context window, Memento enforces **mathematical memory isolation across purpose-built workspaces** with **automatic background AI fact extraction**, **transparent memory recall trays**, and a **developer generation inspector**.

---

## Table of Contents
- [Part 1: Plain-English Product & Architectural Walkthrough](#part-1-plain-english-product--architectural-walkthrough)
  - [1. Executive Summary & The Problem](#1-executive-summary--the-problem)
  - [2. Core Product Capabilities (V3)](#2-core-product-capabilities-v3)
  - [3. End-to-End System Architecture (ASCII Diagram)](#3-end-to-end-system-architecture)
  - [4. Security, Quota & Cost-Protection Architecture](#4-security-quota--cost-protection-architecture)
- [Part 2: Developer Onboarding & Operations Reference](#part-2-developer-onboarding--operations-reference)
  - [1. Annotated Project Structure](#1-annotated-project-structure)
  - [2. Cloud Firestore Database Schema](#2-cloud-firestore-database-schema)
  - [3. Environment Variables & Secret Configuration](#3-environment-variables--secret-configuration)
  - [4. Essential CLI Commands & Automated Tests](#4-essential-cli-commands--automated-tests)
  - [5. API Route Specification](#5-api-route-specification)
  - [6. Cloud Run & Firebase Deployment Runbook](#6-cloud-run--firebase-deployment-runbook)

---

# Part 1: Plain-English Product & Architectural Walkthrough
*(Written for Founders, Product Reviewers, and System Architects)*

### 1. Executive Summary & The Problem
Modern Large Language Models (LLMs) are exceptionally capable, but their conversational memory is fundamentally broken:
1. **Context Pollution:** Mentioning your diet, workout schedule, or family commitments in one chat contaminates your technical coding or architecture sessions with irrelevant baggage.
2. **Black-Box Recall:** Users have zero visibility into *what* facts an assistant remembers, *when* it references them, or *why* it gave a specific recommendation.
3. **Manual Curation Burden:** Traditional "memory" systems force users to manually type, edit, and categorize memory bullet points.
4. **Provider Lock-In & Unfair Billing:** Users who bring their own API keys (BYOK) are often double-billed for background indexing tasks or locked into a single AI ecosystem.

**Memento solves these challenges with a clean architectural division:**
- **Isolated Workspaces:** Users effortlessly switch between distinct workspaces (e.g. *Personal*, *Work & Code*, *Creative Writing*). Each workspace maintains an independent, strictly isolated Memory Bank. Work memories never leak into Personal chats.
- **Pure Memento Mode:** Chat turns default to zero ghost memory (`useConversationHistory: false`), injecting only the active profile's explicit facts alongside the current prompt to ensure clean, deterministic reasoning.
- **Automatic Background Fact Extraction:** As you converse, a lightweight background engine automatically discovers permanent facts, tech stacks, constraints, and preferences, directly saving them to your active workspace without manual data entry.
- **Complete Recall Transparency:** Every AI response features a collapsible **`▸ Used X memories`** tray detailing the exact profile facts injected into that specific turn.
- **Multi-Provider BYOK Gateway with Single-Call Billing:** Users can bring their own keys for 6 major ecosystems (Gemini, Claude, GPT, Grok, Kimi, and Custom). Background memory extraction is powered exclusively by Memento's server key—BYOK users are only billed for their primary chat turn.
- **Mandatory 18+ Legal Consent Gate:** Explicit terms and privacy policy consent are required prior to account creation or OAuth authentication.
- **Installable PWA:** Full Progressive Web App support allows one-click installation on iOS Safari and Desktop/Android Chrome.

---

### 2. Core Product Capabilities (V3)

#### A. Multi-Profile Workspaces
- Upon initial sign-in, Memento auto-provisions a default `"Personal"` workspace (👤).
- Users can create customized workspaces (e.g. `"Work & Code"`, `"Creative Writing"`).
- Workspaces feature inline renaming via the pencil icon (✎) and safe cascading deletion with double confirmation.

#### B. Strict Memory Isolation Engine (`personaLogic.ts`)
- Profile memories are tagged with semantic categories:
  - `[STACK]` (e.g. *React 19, TypeScript, Tailwind CSS, Firebase*)
  - `[PREFERENCE]` (e.g. *Prefers concise bullet points, no corporate preamble*)
  - `[CONSTRAINT]` (e.g. *Strictly functional React components, dietary rules*)
  - `[PROJECT]` (e.g. *Building Memento V3 Production Release*)
  - `[FACT]` / `[INSTRUCTION]` (e.g. *Timezone: PST, work hours 8:00 AM – 11:30 AM*)
- During prompt construction, `getMemoriesForPersona()` strictly filters memories where `m.personaId === activeProfileId`. Cross-profile contamination is mathematically impossible.

#### C. Automatic Background Fact Extraction
- After every assistant response, the client dispatches an asynchronous call to `/api/extract-facts`.
- A fast model synthesizes newly shared permanent attributes and updates Firestore (`users/{uid}/profiles/{profileId}/memories/{memId}`).
- Newly learned facts trigger an emerald floating notification toast and update the live UI without a page reload.
- **Zero Demo Quota Consumption:** Fact extraction runs independently and does **not** decrement the user's 50-message demo quota.
- **Client Heuristic Fallback:** If API limits occur, `extractFactsHeuristic()` performs instant regex-based pattern extraction.

#### D. Transparent Memory Recall Trays & Developer Inspector
- Every assistant bubble surfaces an expandable button: **`▸ Used X memories`**. Clicking it reveals the exact facts referenced.
- Clicking **`View Generation Code`** opens the **DevInspectorModal**, containing:
  - **Code Tab:** The exact executable Node.js server call.
  - **Prompt Tab:** Raw synthesized system instructions with memory boundaries.
  - **Fact Extractor Tab:** Real-time overview of background extraction prompts and logic.
  - **Raw JSON Tab:** Full structured message payload with 1-click clipboard copy.

#### E. 6-Provider BYOK Gateway & Single-Call Billing
- In **BYOKModal**, users can configure credentials for:
  - **Google Gemini** (`gemini-2.5-flash`, `gemini-3.5-flash-lite`, etc.)
  - **Anthropic Claude** (`claude-sonnet-4-5`, `claude-haiku-4-5`)
  - **OpenAI GPT** (`gpt-4o`, `gpt-4o-mini`)
  - **xAI Grok** (`grok-2-latest`)
  - **Moonshot Kimi** (`moonshot-v1-8k`, `kimi-latest`)
  - **Custom Endpoints** (OpenRouter, DeepSeek, Groq, Together, local Ollama/vLLM)
- **Single-Call Billing:** Memento covers background fact extraction via its server Gemini key. BYOK users are never billed twice for a single message.

---

### 3. End-to-End System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│ BROWSER (Client SPA: https://memento-7d7c1.web.app)                              │
│ React 19 + TypeScript + Tailwind CSS v4 PWA                                      │
│                                                                                  │
│  • Workspaces: Multi-profile state (Personal, Work & Code, etc.)                 │
│  • Memory Drawer: Isolated CRUD, full-text search, and secure JSON import/export │
│  • Pure Memento Mode: useConversationHistory defaults to false (clean context)   │
│  • Transparent Trays: "▸ Used X memories" and Developer Generation Inspector     │
│  • Firebase Web Auth: Google OAuth (select_account) & Email/Password             │
│  • Legal Gate: 18+ Terms of Service & Privacy Policy acceptance gate             │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │
                                         │ HTTPS / SSE Stream (Authorization: Bearer <idToken>)
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│ FIREBASE HOSTING (CDN Edge)                                                      │
│ Rewrites: /api/** -> Cloud Run (memento-api in asia-south1)                      │
│ Static Assets: dist/ (immutable caching, security headers)                       │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │
                                         │ Forwarded HTTPS Request
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│ CLOUD RUN BACKEND (server.ts)                                                    │
│ Node.js 20 Express Runtime                                                       │
│                                                                                  │
│  • Security Headers: nosniff, SAMEORIGIN, strict-origin-when-cross-origin        │
│  • Token Verification: verifyAuthToken() via Firebase Admin SDK                  │
│  • Atomic Quota Guard: Firestore runTransaction() on users/{uid}.messageCount    │
│  • Sliding-Window Rate Limiters: 30 req/min for chat & fact extraction           │
│  • Authenticated BYOK Proxy Gate: Rejects anonymous open-proxy requests          │
└───────────────────┬──────────────────────────────────────┬───────────────────────┘
                    │                                      │
                    │ Route non-Gemini BYOK                │ Route Gemini / Demo
                    ▼                                      ▼
┌──────────────────────────────────────┐  ┌────────────────────────────────────────┐
│ PROVIDER GATEWAY                     │  │ GEMINI STREAMING ENGINE                │
│ (server/providerGateway.ts)          │  │ (GoogleGenAI SDK)                      │
│                                      │  │                                        │
│  • SSRF Defense: Blocks metadata,    │  │  • System Instruction Compilation      │
│    RFC-1918, link-local, ::ffff:*,   │  │  • Automated Model Fallback:           │
│    and numeric/hex IP literals       │  │    gemini-2.5-flash -> 3.1-flash-lite   │
│  • Anti-Pivoting: redirect: 'error'  │  │  • 7s Race Timeout Protection          │
│  • Secret Redaction: Masks API keys  │  │  • SSE Real-Time Token Streaming       │
│  • Line-Buffered SSE Stream Readers  │  │  • Single-Call Fact Extraction         │
└───────────────────┬──────────────────┘  └───────────────────┬────────────────────┘
                    │                                         │
                    ▼ Outbound BYOK API                       ▼
┌──────────────────────────────────────┐  ┌────────────────────────────────────────┐
│ UPSTREAM AI PROVIDERS                │  │ GOOGLE CLOUD FIRESTORE                 │
│                                      │  │ (Project: memento-7d7c1)               │
│  • Anthropic Claude API              │  │                                        │
│  • OpenAI Chat Completions API       │  │  users/{uid}: metadata & quota counter │
│  • xAI Grok API                      │  │  users/{uid}/profiles/{profileId}:     │
│  • Moonshot Kimi API                 │  │    • memories/ subcollection           │
│  • Custom Base URLs (OpenRouter,     │  │    • threads/ subcollection            │
│    DeepSeek, Groq, Ollama)           │  │  users/{uid}/global_memories/          │
└──────────────────────────────────────┘  └────────────────────────────────────────┘
```

---

### 4. Security, Quota & Cost-Protection Architecture

| Security Domain | Defense Layer | Implementation Details |
| :--- | :--- | :--- |
| **Secret Protection** | Zero Client Leaks | Server keys (`GEMINI_API_KEY`) and `firebase-service-account.json` reside strictly on the backend. Zero secret keys exist in `src/` or `VITE_*` public variables. |
| **Authentication** | Firebase Admin SDK | All protected endpoints (`/api/chat`, `/api/extract-facts`, `/api/models`, `/api/status`) verify the caller's `Authorization: Bearer <idToken>`. |
| **Authenticated BYOK Proxy Gate** | Open-Proxy Defense | `/api/chat` requires verified authentication even when `isBYOK: true`, preventing anonymous callers from using Cloud Run as an unauthenticated proxy. |
| **SSRF Defenses** | Gateway Host Validation | Custom base URLs are validated to block `metadata.google.internal`, `169.254.169.254`, private subnets (10.*, 172.16-31.*, 192.168.*), IPv6-mapped IPv4 (`::ffff:*`), trailing-dot loopbacks, and numeric/hex IP literals. |
| **Anti-Pivoting Redirect Policy** | Strict Fetch Redirects | Outbound `fetch()` calls to custom endpoints enforce `redirect: 'error'` to prevent HTTP 301/302 redirects from pivoting to cloud metadata. |
| **Secret Redaction** | Log & Response Sanitizer | `redactSecrets()` automatically masks Google (`AIza...`), Anthropic/OpenAI/xAI (`sk-ant-`, `sk-or-v1-`, `sk-proj-`, `sk-`, `xai-`), Bearer tokens, and credential query parameters. |
| **Demo Quota Bouncer** | Atomic Firestore Transactions | Free demo users are capped at **50 messages** tracked at `users/{uid}.messageCount`. Enforced atomically via `adminDb.runTransaction()` to eliminate TOCTOU race conditions. |
| **Single-Call Billing** | Cost Protection | BYOK users only spend API quota on their primary chat turn. Background fact extraction is handled exclusively by Memento's server key. |
| **Database Isolation** | Cloud Firestore Rules | Enforces `request.auth.uid == userId` across all profile, memory, and thread subcollections. Client writes cannot tamper with `messageCount` or `adminRole`. |
| **JSON Import Defense** | Input Sanitization & Bounds | `validateAndParseMemoryJson()` enforces: max 1MB payload, max 300 items, max 1,000 chars per item, prototype pollution protection (`__proto__`, `constructor`), and XSS stripping. |
| **Rate Limiting** | Sliding-Window Store | In-memory rate limiting caps requests at 30 req/min for chat and fact extraction with automatic cleanup. |

---

# Part 2: Developer Onboarding & Operations Reference
*(Written for Engineers, DevOps, and Contributors)*

### 1. Annotated Project Structure

```text
Memento-AI/
├── firestore.rules               # Production Cloud Firestore owner-isolated security rules
├── firebase.json                 # Firebase Hosting rewrites (/api/** -> Cloud Run) & caching headers
├── package.json                  # NPM dependencies (React 19, Tailwind CSS v4, Vite 8, Express 4)
├── server.ts                     # Express + Vite server, Firebase Admin auth, quota bouncer, SSE proxy
├── tsconfig.json                 # TypeScript compiler configuration
├── vite.config.ts                # Vite 8 config with Tailwind v4 & Cloudflare tunnel host allowlist
├── Dockerfile                    # Multi-stage production container build for Google Cloud Run
├── .dockerignore                 # Excludes local node_modules, .env*, and service accounts
├── .gitignore                    # Prevents secret leaks (*service-account*.json, .env*, etc.)
│
├── server/                       # Dedicated backend gateway modules
│   └── providerGateway.ts        # Standalone multi-provider BYOK gateway (SSRF defense, SSE adapters)
│
├── public/                       # Static public assets
│   ├── favicon.ico               # Browser favicon
│   ├── logo.png                  # Primary Memento brand logo
│   └── manifest.json             # Progressive Web App (PWA) manifest
│
└── src/                          # Frontend source code (React 19 + TypeScript)
    ├── App.tsx                   # Top-level application shell, auth gate, and route switching
    ├── main.tsx                  # React DOM root entrypoint
    ├── index.css                 # Tailwind CSS v4 directives & typography rules
    ├── types/                    # Shared TypeScript interfaces
    │   └── index.ts              # Core schemas: Profile, MemoryItem, ChatMessage, LLMProvider, BYOK
    │
    ├── components/               # UI components
    │   ├── Header.tsx            # Navigation header, profile switcher, live quota pill, BYOK trigger
    │   ├── ChatWorkspace.tsx     # Chat canvas, SSE streaming, recall trays, conversation threads
    │   ├── BYOKModal.tsx         # 6-provider BYOK settings modal, live model discovery, billing banner
    │   ├── MemoryDrawer.tsx      # Isolated memory bank manager (CRUD, categories, JSON import/export)
    │   ├── DevInspectorModal.tsx # Developer / QA generation inspector (Code, Prompt, Extractor, JSON)
    │   ├── ProfileDashboard.tsx  # Multi-profile workspace manager with inline renaming (✎)
    │   ├── Login.tsx             # Firebase Auth modal (Google OAuth, Email/Pass, 18+ consent gate)
    │   ├── LegalDocs.tsx         # In-app standalone Terms of Service and Privacy Policy viewers
    │   └── HelpModal.tsx         # Interactive feature tour and onboarding walkthrough
    │
    ├── hooks/                    # Custom React hooks
    │   ├── usePersonaManager.ts  # Master state machine: profile sync, memory banks, Firestore listeners
    │   └── usePWAInstall.ts      # Native PWA installation and install prompt detection
    │
    ├── lib/                      # Core business logic and cloud integrations
    │   ├── firebaseConfig.ts     # Firebase Web SDK initialization, auth helpers, quota reader
    │   ├── firestoreSync.ts      # Cloud Firestore two-way sync engine & legacy localStorage migration
    │   ├── personaLogic.ts       # Context prompt builder, memory isolator, XSS sanitizer, model selector
    │   └── personaLogic.test.ts  # 31 automated unit tests (SSRF, secret redaction, model selection, XSS)
    │
    └── utils/                    # Network and API utilities
        └── gemini.ts             # Client-side SSE stream reader, token injector, model discovery client
```

---

### 2. Cloud Firestore Database Schema

Cloud Firestore organizes data in a strict user-isolated tree:

```text
users/{userId}
  ├── messageCount: number        # Lifetime demo messages used (0 to 50, server-managed)
  ├── email: string               # User's primary email address
  ├── createdAt: timestamp        # User creation timestamp
  │
  ├── profiles/{profileId}        # Workspace document (e.g. 'prof_default_personal', 'work_code')
  │     ├── name: string          # Display name (e.g. "Personal", "Work & Code")
  │     ├── emoji: string         # Profile icon (e.g. '👤', '💻', '🏡')
  │     ├── color: string         # Accent color theme
  │     ├── createdAt: timestamp  # Profile creation timestamp
  │     │
  │     ├── memories/{memoryId}   # Isolated memories belonging strictly to this profile
  │     │     ├── content: string # Factual statement, constraint, or preference
  │     │     ├── category: string# 'stack' | 'project' | 'preference' | 'constraint' | 'fact'
  │     │     ├── isPinned: bool  # Pinned to top of Memory Drawer
  │     │     ├── tags: string[]  # Search and categorization tags
  │     │     └── createdAt: time # ISO timestamp
  │     │
  │     └── threads/{threadId}    # Scoped conversation threads belonging to this profile
  │           ├── title: string   # Thread title (e.g. "Main Chat", "API Architecture")
  │           ├── messages: []    # Serialized ChatMessage array with generation metadata
  │           └── updatedAt: time # Timestamp of last message
  │
  └── global_memories/{memId}     # Optional cross-profile shared memories
        └── content: string       # Global fact visible across workspaces when enabled
```

---

### 3. Environment Variables & Secret Configuration

Create a `.env` file in the project root:

```env
# -------------------------------------------------------------------------------------------------
# SERVER-SIDE SECRETS (Never exposed to the browser or prefixed with VITE_)
# -------------------------------------------------------------------------------------------------
GEMINI_API_KEY=your_google_ai_studio_api_key_here
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
MAX_DEMO_MESSAGES=50
PORT=3000

# -------------------------------------------------------------------------------------------------
# CLIENT-SIDE FIREBASE WEB CONFIGURATION (Safe for browser bundle)
# -------------------------------------------------------------------------------------------------
VITE_FIREBASE_API_KEY=your_firebase_web_api_key
VITE_FIREBASE_AUTH_DOMAIN=memento-7d7c1.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=memento-7d7c1
VITE_FIREBASE_STORAGE_BUCKET=memento-7d7c1.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

#### Firebase Admin Service Account Placement
To enable server-side token verification and atomic quota tracking, place your service account key at:
```text
./firebase-service-account.json
```
*(This file is strictly excluded by `.gitignore` and `.dockerignore` and is never committed).*

---

### 4. Essential CLI Commands & Automated Tests

#### A. Install Dependencies
```bash
npm install
```

#### B. Run Automated Unit Tests (31/31 Passing Assertions)
Validates memory isolation, category tagging, XSS sanitization, prototype pollution defense, 1MB payload limits, multi-provider model selection, SSRF resolution, and secret redaction:
```bash
npx tsx src/lib/personaLogic.test.ts
```

#### C. Run TypeScript Typechecking
```bash
npm run lint
```

#### D. Start Fullstack Dev Server (Port 3000 / 3001)
Runs the unified Express + Vite development environment with instant HMR:
```bash
npm run dev
```

#### E. Production Build
Generates the optimized static distribution inside `dist/`:
```bash
npm run build
```

---

### 5. API Route Specification

#### `GET /healthz`
- **Auth:** None (Public).
- **Description:** Cloud Run container health check probe.
- **Response:** `{ "status": "ok" }`

#### `GET /api/status`
- **Auth:** Optional (`Authorization: Bearer <idToken>`).
- **Description:** Returns server readiness, backend Gemini API key status, and current user quota.
- **Response:**
  ```json
  {
    "status": "ok",
    "hasServerApiKey": true,
    "messageCount": 12,
    "maxMessages": 50,
    "remaining": 38,
    "authenticated": true
  }
  ```

#### `POST /api/models`
- **Auth:** Required (`Authorization: Bearer <idToken>`) or valid provider API key supplied.
- **Payload:** `{ "provider": "gemini" | "claude" | "gpt" | "grok" | "kimi" | "custom", "apiKey": "...", "customBaseUrl": "..." }`
- **Description:** Dynamically discovers chat-compatible models from the provider.
- **Response:** `{ "models": [{ "id": "...", "name": "...", "description": "...", "provider": "..." }] }`

#### `POST /api/chat`
- **Auth:** Required (`Authorization: Bearer <idToken>`).
- **Description:** Server-Sent Events (SSE) streaming chat endpoint.
- **Payload:**
  ```json
  {
    "persona": { "id": "work_code", "name": "Work & Code" },
    "userMessage": "How should we structure our caching layer?",
    "activeMemories": [...],
    "history": [],
    "useConversationHistory": false,
    "stream": true,
    "provider": "gemini",
    "userApiKey": "",
    "model": "gemini-2.5-flash",
    "customBaseUrl": ""
  }
  ```
- **Stream Format:** Incremental chunks `data: {"chunk": "..."}\n\n` followed by completion signal `data: {"done": true, "modelUsed": "...", "systemInstruction": "..."}\n\n`.

#### `POST /api/extract-facts`
- **Auth:** Required (`Authorization: Bearer <idToken>`).
- **Description:** Asynchronously extracts personal facts, constraints, and tech stacks from a chat turn. Runs via Memento's server key and does **not** decrement user demo quota or bill user BYOK keys.
- **Payload:** `{ "userMessage": "...", "assistantResponse": "...", "existingMemories": ["..."] }`
- **Response:**
  ```json
  {
    "facts": [
      {
        "content": "Tech Stack: React 19 and Tailwind CSS v4",
        "category": "stack",
        "tags": ["stack", "tech"]
      }
    ]
  }
  ```

---

### 6. Cloud Run & Firebase Deployment Runbook

#### A. Deploy Backend to Google Cloud Run
```bash
# 1. Build and submit container image via Google Cloud Build
gcloud builds submit --tag asia-south1-docker.pkg.dev/memento-7d7c1/memento-repo/memento-api:latest

# 2. Deploy container to Cloud Run (asia-south1)
gcloud run deploy memento-api \
  --image asia-south1-docker.pkg.dev/memento-7d7c1/memento-repo/memento-api:latest \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,MAX_DEMO_MESSAGES=50 \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest \
  --max-instances 2 \
  --memory 512Mi \
  --cpu 1
```

#### B. Deploy Frontend & Rules to Firebase
```bash
# 1. Build optimized production assets
npm run build

# 2. Deploy hosting and Firestore security rules
firebase deploy --only hosting,firestore:rules --project memento-7d7c1
```

---

## License
Apache-2.0
