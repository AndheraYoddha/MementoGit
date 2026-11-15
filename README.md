# Memento AI

> *"Re-live your memories through a different lens."*

Memento is an intelligent, multi-profile conversational workspace powered by **Google Gemini** and **Firebase**. Unlike traditional monolithic AI assistants that blur work projects, personal preferences, and lifestyle constraints into a single chaotic context, Memento enforces **strict memory isolation across purpose-built workspaces** while offering **automatic background fact extraction**, **transparent memory recall trays**, and a **developer generation inspector**.

---

## Table of Contents
- [Part 1: Plain-English Architecture & Product Walkthrough](#part-1-plain-english-architecture--product-walkthrough)
  - [1. Executive Summary & The Problem](#1-executive-summary--the-problem)
  - [2. Core Product Capabilities](#2-core-product-capabilities)
  - [3. End-to-End Data Flow (Mermaid & ASCII)](#3-end-to-end-data-flow)
  - [4. Security, Quota & Cost-Protection Architecture](#4-security-quota--cost-protection-architecture)
- [Part 2: Developer & Operations Reference](#part-2-developer--operations-reference)
  - [1. Annotated Project Structure](#1-annotated-project-structure)
  - [2. Environment Variables & Secret Configuration](#2-environment-variables--secret-configuration)
  - [3. Firebase & Firestore Security Rules Setup](#3-firebase--firestore-security-rules-setup)
  - [4. Essential CLI Commands & Testing](#4-essential-cli-commands--testing)
  - [5. API Route Specification](#5-api-route-specification)

---

# Part 1: Plain-English Architecture & Product Walkthrough
*(Written for Founders, Architects, and Product Reviewers)*

### 1. Executive Summary & The Problem
Modern Large Language Models (LLMs) possess vast knowledge, but their conversational memory is fundamentally broken:
1. **Context Pollution:** Mentioning your diet, workout schedule, or family commitments contaminates technical coding chats with irrelevant personal baggage.
2. **Black-Box Recall:** Users have no visibility into what an assistant "remembers" or why it gave a specific recommendation.
3. **Manual Burden:** Traditional "memory" systems force users to manually curate, tag, and organize memory bullet points.

**Memento solves this with a clean architectural division:**
- **Workspaces with Strict Isolation:** Users switch seamlessly between distinct workspaces (e.g. *Personal* vs. *Work & Code*). Each workspace maintains an independent, isolated Memory Bank. Work memories never leak into Personal chats.
- **Automatic AI Fact Extraction:** As you converse, a lightweight background engine automatically synthesizes facts, technical stacks, constraints, and preferences, directly saving them to your active workspace without manual input.
- **Complete Recall Transparency:** Every AI response includes a collapsible **`▸ Used X memories`** tray detailing the exact profile facts injected into that specific turn's prompt context.
- **Developer / QA Code Inspector:** A built-in modal provides one-click inspection of the executable Node.js server SDK call, system prompt boundaries, and extraction logic.

---

### 2. Core Product Capabilities

#### A. Multi-Profile Workspaces (`POC_MAX_PROFILES = 2`)
- Upon first sign-in, Memento auto-provisions a default `"Personal"` workspace.
- Users can spin up a second workspace (e.g. `"Work & Code"`, `"Creative Writing"`) to experience strict memory separation.
- Workspaces feature inline renaming via the pencil icon (✎) and double-confirmation deletion.

#### B. Strict Memory Isolation Engine (`personaLogic.ts`)
- Profile memories are tagged with semantic categories:
  - `[STACK]` (e.g. *React, TypeScript, Tailwind, Firebase*)
  - `[PREFERENCE]` (e.g. *Prefers concise bullet points, no corporate preamble*)
  - `[CONSTRAINT]` (e.g. *Dietary restrictions, strictly functional React components*)
  - `[PROJECT]` (e.g. *Building Memento PWA MVP*)
  - `[FACT]` / `[INSTRUCTION]` (e.g. *Lives in PST, work hours 8:00 AM – 11:30 AM*)
- During prompt construction, `getMemoriesForPersona()` strictly filters memories where `m.personaId === activeProfileId`. Cross-profile contamination is mathematically impossible.

#### C. Automatic AI Fact Extraction (Option B)
- After every assistant response, the client triggers an asynchronous, non-blocking call to `/api/extract-facts`.
- A fast flash model evaluates what the user said and extracts permanent attributes.
- Newly learned facts automatically persist to Firestore (`users/{uid}/memories/{memId}`) and update the live React state without requiring a page reload, accompanied by an emerald floating toast.
- **Zero Quota Double-Counting:** Background fact extraction runs independently and does **not** decrement the user's 50-message demo quota.
- **Instant Client Heuristic Safety-Net:** In offline or low-connectivity scenarios, `extractFactsHeuristic()` performs immediate regex pattern matching with duplicate-filtering logic.

#### D. Transparent Memory Recall Trays & Response Inspector
- Every assistant bubble surfaces an expandable button: **`▸ Used X memories`**. Clicking it displays the exact active memories that shaped the response.
- Clicking **`View Generation Code`** opens the **DevInspectorModal**, containing:
  - **Code Tab:** The exact executable `@google/genai` TypeScript call.
  - **Prompt Tab:** Raw synthesized system instructions with boundary fences.
  - **Fact Extractor Tab:** Real-time overview of background extraction prompts and logic.
  - **Raw JSON Tab:** Full structured message payload with 1-click clipboard copy.

---

### 3. End-to-End Data Flow

#### Mermaid Sequence Diagram
```mermaid
sequenceDiagram
    autonumber
    actor User as User (Browser)
    participant React as React 19 Client
    participant Express as Express (server.ts)
    participant Auth as Firebase Admin Auth
    participant DB as Cloud Firestore
    participant Gemini as Google Gemini (Flash-Lite)

    User->>React: Submits chat message in Profile A
    React->>React: Retrieve active Profile A memories (Strict Isolation)
    React->>Auth: Asynchronously fetch Firebase ID Token (Bearer)
    React->>Express: POST /api/chat (SSE stream request + ID token)

    Express->>Auth: verifyIdToken(token) -> Authenticated UID
    Express->>DB: Check users/{uid}.messageCount quota (< 50 messages)
    Express->>DB: Atomic increment: FieldValue.increment(1)

    Express->>Gemini: generateContentStream(systemInstruction + memory context)
    loop Server-Sent Events (SSE)
        Gemini-->>Express: Text Chunk
        Express-->>React: data: {"chunk": "..."}
        React-->>User: Smooth token rendering in chat UI
    end
    Express-->>React: data: {"done": true, "modelUsed": "...", "systemInstruction": "..."}

    rect rgb(240, 253, 244)
        Note over React,Gemini: Background Automatic Fact Extraction (Zero Quota Impact)
        React->>Express: POST /api/extract-facts (userMessage + assistantResponse)
        Express->>Gemini: generateContent(extract facts prompt)
        Gemini-->>Express: JSON array of new facts [{category, content}]
        Express-->>React: Return extracted facts
        React->>DB: Persist new facts to users/{uid}/memories
        React-->>User: Floating toast: "+N Auto-Learned Memories"
    end
```

---

### 4. Security, Quota & Cost-Protection Architecture

| Security Domain | Defense Layer | Implementation Details |
| :--- | :--- | :--- |
| **Secret Protection** | Zero Client Leaks | `GEMINI_API_KEY` and `firebase-service-account.json` reside strictly on the Node.js backend. Zero keys exist in `src/` or `VITE_*` public variables. |
| **Authentication** | Firebase Admin SDK | All protected routes (`/api/chat`, `/api/extract-facts`, `/api/user-quota`) verify the client's `Authorization: Bearer <idToken>`. |
| **Demo Quota Bouncer** | Server-Enforced Cap | Each user is allocated **50 demo messages** stored at `users/{uid}.messageCount`. Quota increments atomically via `FieldValue.increment(1)`. When depleted, the server returns `HTTP 429 Too Many Requests`. |
| **BYOK Security** | In-Memory Passthrough | Users providing their own Gemini API key bypass the 50-message cap. BYOK keys are held strictly in ephemeral RAM for the request duration and masked in server logs (`AIzaSy...****`). |
| **Database Isolation** | Firestore Rules | Strict rule: `request.auth.uid == userId`. Users can only read and write their own documents, profiles, and memories. Writes are restricted to valid payloads `< 10KB`. |
| **JSON Import Defense** | Sanitization & DoS Bounds | `validateAndParseMemoryJson()` enforces: max 1MB file size, max 300 items, max 1000 chars per item, prototype pollution protection (`__proto__`, `constructor`), and XSS tag stripping. |
| **HTTP Hardening** | Security Headers | `server.ts` injects `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cross-Origin-Opener-Policy`. |
| **Rate Limiting** | Sliding Window Memory Store | IP-based rate limiting caps excessive bursts to 45 requests per 3 minutes on chat and 60 requests per 3 minutes on fact extraction. |

---

# Part 2: Developer & Operations Reference
*(Written for Engineers, DevOps, and Contributors)*

### 1. Annotated Project Structure

```text
Memento-AI/
├── firestore.rules               # Production Firestore owner-only security rules
├── package.json                  # NPM dependencies (React 19, Tailwind, Vite, Express)
├── server.ts                     # Express + Vite backend, auth bouncer, SSE proxy & rate limiter
├── tsconfig.json                 # TypeScript project configuration
├── vite.config.ts                # Vite 8 config with allowedHosts for Cloudflare tunneling
│
├── public/                       # Static public assets
│   ├── logo.png                  # Memento primary brand mark
│   └── favicon.ico               # Browser favicon
│
└── src/                          # Frontend source code (React 19 + TypeScript)
    ├── App.tsx                   # Top-level root layout, auth gate, and route switching
    ├── index.css                 # Global Tailwind CSS directives and custom typography
    ├── main.tsx                  # React DOM client mount
    ├── types.ts                  # Shared data schemas (Profile, MemoryItem, ChatMessage, Quota)
    │
    ├── components/               # React UI components
    │   ├── ChatWorkspace.tsx     # Chat canvas, SSE streaming feed, recall tray, suggestion chips
    │   ├── DevInspectorModal.tsx # Developer / QA Generation Code & Prompt Inspector modal
    │   ├── HelpModal.tsx         # Interactive product guide & walkthrough popup
    │   ├── Login.tsx             # Firebase Auth modal (Google OAuth, Email/Pass, Guest fallback)
    │   ├── MemoryDrawer.tsx      # Comprehensive memory bank manager (CRUD, JSON import/export)
    │   ├── Navbar.tsx            # Navigation header, profile switcher, quota pill, settings gear
    │   ├── ProfileDashboard.tsx  # Multi-profile workspace management, inline renaming (✎)
    │   └── SettingsModal.tsx     # Settings dialogue (BYOK API key input, model selector)
    │
    ├── hooks/                    # Custom React hooks
    │   └── usePersonaManager.ts  # Master state machine: profile sync, memory banks, Firestore listeners
    │
    ├── lib/                      # Core business logic and cloud integrations
    │   ├── firebaseConfig.ts     # Firebase Web SDK initialization, auth helpers, quota reader
    │   ├── personaLogic.ts       # Context prompt builder, memory isolator, XSS sanitizer
    │   └── personaLogic.test.ts  # 14 unit test assertions for memory isolation & sanitization
    │
    └── utils/                    # Network and external API utilities
        └── gemini.ts             # Client-side SSE stream reader, token injector, fact extraction client
```

---

### 2. Environment Variables & Secret Configuration

Create a `.env` file in the project root:

```env
# -------------------------------------------------------------------------------------------------
# SERVER-SIDE SECRETS (Never exposed to the browser or prefixed with VITE_)
# -------------------------------------------------------------------------------------------------
GEMINI_API_KEY=AIzaSy...YOUR_OFFICIAL_GEMINI_API_KEY

# -------------------------------------------------------------------------------------------------
# CLIENT-SIDE FIREBASE WEB CONFIGURATION (Safe for browser bundle)
# -------------------------------------------------------------------------------------------------
VITE_FIREBASE_API_KEY=AIzaSy...
VITE_FIREBASE_AUTH_DOMAIN=your-app.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-app.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef

# Optional server port override (defaults to 3000)
PORT=3000
```

#### Firebase Admin Service Account Placement
To enable server-side token verification and the 50-message quota bouncer, place your service account private key at:
```text
./firebase-service-account.json
```
*(This file is strictly excluded by `.gitignore` and is never committed to source control).*

---

### 3. Firebase & Firestore Security Rules Setup

Deploy the production security rules defined in `firestore.rules`:

```bash
# Login to Firebase CLI
firebase login

# Set your active project
firebase use your-project-id

# Deploy Firestore rules exclusively
firebase deploy --only firestore:rules
```

**Rule Summary:**
- `/users/{userId}`: Only accessible if `request.auth.uid == userId`.
- `/users/{userId}/profiles/{profileId}`: Profile creation is capped at `POC_MAX_PROFILES = 2`.
- `/users/{userId}/memories/{memoryId}`: Owner-only access; rejects memory content exceeding 2,000 characters.
- `/users/{userId}/chats/{chatId}`: Owner-only access with strict payload bounds.

---

### 4. Essential CLI Commands & Testing

#### A. Install Dependencies
```bash
npm install
```

#### B. Run Automated Unit Tests (14/14 Assertions)
Validates memory isolation, category tagging, XSS sanitization, 1MB payload limits, and duplicate-filtering:
```bash
npx tsx src/lib/personaLogic.test.ts
```

#### C. Run TypeScript Typechecking
```bash
npm run lint
```

#### D. Start Fullstack Dev Server (Port 3000)
Runs the unified Express + Vite development environment:
```bash
npm run dev
```

#### E. Production Build
Generates the optimized static distribution inside `dist/`:
```bash
npm run build
```

#### F. Expose via Cloudflare Quick Tunnel (External Testing)
To share the live local dev server with remote testers without port forwarding:
```powershell
.\tools\cloudflared.exe tunnel --url http://localhost:3000
```

---

### 5. API Route Specification

#### `GET /api/status`
- **Auth:** None (Public).
- **Description:** Returns server readiness and indicates whether a backend `GEMINI_API_KEY` is loaded.
- **Response:** `{ "status": "ok", "hasServerApiKey": true }`

#### `GET /api/user-quota`
- **Auth:** Required (`Authorization: Bearer <idToken>`).
- **Description:** Returns the authenticated user's message quota status.
- **Response:**
  ```json
  {
    "messageCount": 12,
    "maxMessages": 50,
    "remaining": 38,
    "limitReached": false
  }
  ```

#### `POST /api/chat`
- **Auth:** Required (`Authorization: Bearer <idToken>`) or BYOK key supplied.
- **Content-Type:** `application/json`
- **Description:** Server-Sent Events (SSE) streaming chat endpoint powered by `gemini-3.1-flash-lite`.
- **Payload:**
  ```json
  {
    "persona": { "id": "work", "name": "Work" },
    "userMessage": "What is our current stack?",
    "activeMemories": [...],
    "linkGlobal": true,
    "history": [],
    "stream": true,
    "userApiKey": ""
  }
  ```
- **Stream Format:** `data: {"chunk": "..."}\n\n` followed by `data: {"done": true, "modelUsed": "...", "systemInstruction": "..."}\n\n`

#### `POST /api/extract-facts`
- **Auth:** Required (`Authorization: Bearer <idToken>`) or BYOK key supplied.
- **Description:** Background task that extracts personal facts, constraints, and stack details from a conversation turn. Does **not** count towards user quota.
- **Response:**
  ```json
  {
    "facts": [
      {
        "content": "Tech Stack: React and Tailwind",
        "category": "stack",
        "tags": ["stack", "tech"]
      }
    ]
  }
  ```

---

## License
Apache-2.0
