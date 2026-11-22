/**
 * ============================================================================
 * Memento — Express Backend, Security Gateway & Multi-Provider Streaming Engine
 * Tagline: "Re-live your memories through a different lens"
 * ============================================================================
 * 
 * Architecture Overview:
 * This server acts as the central security, rate-limiting, and orchestration gateway:
 * 
 * 1. Express + Vite Dual Mode:
 *    - In development mode, Vite runs as Express middleware, enabling instant Hot Module
 *      Replacement (HMR) and Single Page App (SPA) serving on port 3000 (with port 3001 fallback).
 *    - In production (e.g. Google Cloud Run in asia-south1), it serves pre-compiled static assets from `dist/`.
 * 
 * 2. HTTP Security & Defensive Headers:
 *    - Emits defensive headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
 *      `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 1; mode=block`).
 *    - Restricts CORS origins to Firebase Hosting (`memento-7d7c1.web.app`, `memento-7d7c1.firebaseapp.com`)
 *      and local dev ports. Note: `Cross-Origin-Opener-Policy` is omitted intentionally so Firebase
 *      Google Sign-In popups can postMessage back to window.opener.
 * 
 * 3. Authentication & Atomic Quota Bouncer (Cloud Firestore):
 *    - Validates cryptographically signed Firebase ID tokens via `firebase-admin` (`verifyIdToken`).
 *    - Free-tier demo users are allocated 50 lifetime messages tracked at `users/{uid}.messageCount`.
 *    - Atomic quota check and reservation are performed via `adminDb.runTransaction()` to prevent
 *      Time-of-Check to Time-of-Use (TOCTOU) race conditions.
 *    - On successful stream completion, the counter is atomically committed with `FieldValue.increment(1)`.
 *    - Rejects unauthenticated calls to protected routes with HTTP 401 Unauthorized.
 * 
 * 4. Multi-Provider BYOK Routing (server/providerGateway.ts):
 *    - Supports 6 LLM providers: `gemini`, `claude`, `gpt`, `grok`, `kimi`, and `custom` (OpenRouter,
 *      DeepSeek, Groq, Together, local Ollama/vLLM).
 *    - Dispatches non-Gemini providers directly to `server/providerGateway.ts` for UTF-8 line-buffered
 *      Server-Sent Events (SSE) streaming.
 *    - Authenticated proxy gate: Requires verified Firebase Auth (`verifyAuthToken`) even for BYOK requests
 *      to ensure Cloud Run cannot be abused as an open proxy by anonymous actors.
 *    - SSRF Guardrails: Validates `customBaseUrl` against private subnets (RFC-1918), link-local (169.254.*),
 *      cloud metadata (`metadata.google.internal`), IPv6-mapped IPv4 (`::ffff:*`), and enforces `redirect: 'error'`.
 * 
 * 5. Gemini Streaming Engine & Automated Fallback:
 *    - Injects isolated profile context into `systemInstruction`.
 *    - Implements automated candidate model fallback (`gemini-2.5-flash`, `gemini-3.1-flash-lite`,
 *      `gemini-1.5-flash`, `gemini-1.5-pro`) with a 25-second race timeout.
 * 
 * 6. Single-Call BYOK Fact Extraction (/api/extract-facts):
 *    - Asynchronously extracts permanent user facts, preferences, and constraints from chat.
 *    - MEMENTO 1-CALL BILLING RULE: Fact extraction runs exclusively using Memento's server-side
 *      `GEMINI_API_KEY`. User BYOK keys (Claude, OpenAI, Grok, etc.) are NEVER forwarded or billed
 *      for background memory extraction.
 *    - Does NOT decrement the user's 50-message demo quota.
 * ============================================================================
 */

import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, LiveServerMessage, ThinkingLevel } from '@google/genai';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { buildContextPrompt, extractFactsHeuristic, parseJsonSafely } from './src/lib/personaLogic';
import { Persona, MemoryItem, ExtractedFact, LLMProvider } from './src/types';
import {
  redactSecrets,
  discoverProviderModels,
  streamOpenAICompatibleChat,
  streamAnthropicChat,
  GatewayStreamParams
} from './server/providerGateway';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
// Trust first proxy hop (Google Cloud Run / Firebase Hosting load balancer) so req.ip reflects real client IP
app.set('trust proxy', 1);

const server = http.createServer(app);

// Enforce reasonable JSON body limit (defends against large payload exhaustion)
app.use(express.json({ limit: '2mb' }));

// ----------------------------------------------------------------------------
// 1. Defensive HTTP Security Headers & Strict CORS Allowlist
// ----------------------------------------------------------------------------
const CORS_ALLOWED_ORIGINS = new Set([
  'https://memento-7d7c1.web.app',
  'https://memento-7d7c1.firebaseapp.com',
  ...(process.env.NODE_ENV !== 'production'
    ? ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:5173']
    : [])
]);

app.use((req, res, next) => {
  // Prevent browser MIME-sniffing away from the declared content-type
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Prevent clickjacking by forbidding embedding in foreign iframes
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  // Limit referrer leakage to cross-origin destinations
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Enable legacy cross-site scripting filter in older browsers
  res.setHeader('X-XSS-Protection', '1; mode=block');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // Note: Cross-Origin-Opener-Policy is deliberately omitted so that Firebase Auth
  // Google Sign-In popups (hosted on firebaseapp.com) can communicate postMessage back to window.opener.

  const origin = req.headers.origin;
  if (origin && CORS_ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// ----------------------------------------------------------------------------
// 2. In-Memory Sliding Window Rate Limiter
// Prevents endpoint flooding and resource exhaustion on chat and fact extraction.
// ----------------------------------------------------------------------------
interface RateLimitRecord {
  count: number;
  resetAt: number;
}
const rateLimitStore = new Map<string, RateLimitRecord>();
const MAX_RATE_LIMIT_ENTRIES = 10000;

// Garbage-collect expired rate-limit records every 5 minutes to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetAt) {
      rateLimitStore.delete(key);
    }
  }
}, 300000).unref();

/**
 * Creates an in-memory sliding-window rate-limiting middleware.
 * Identifies clients using their client IP and a bucket namespace.
 */
function createRateLimiter(options: { bucket: string; windowMs: number; max: number; message: string }) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.bucket}:${clientIp}`;

    const now = Date.now();
    const record = rateLimitStore.get(key);

    if (!record || now > record.resetAt) {
      if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
        const oldestKey = rateLimitStore.keys().next().value;
        if (oldestKey) rateLimitStore.delete(oldestKey);
      }
      rateLimitStore.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (record.count >= options.max) {
      const retryAfter = Math.ceil((record.resetAt - now) / 1000);
      res.setHeader('Retry-After', retryAfter);
      res.status(429).json({ error: options.message, retryAfterSeconds: retryAfter });
      return;
    }

    record.count++;
    next();
  };
}

// Dedicated rate limiters by endpoint sensitivity
const chatRateLimiter = createRateLimiter({
  bucket: 'chat',
  windowMs: 60000,
  max: 30,
  message: 'Rate limit exceeded: too many chat requests. Please wait a moment.'
});

const extractionRateLimiter = createRateLimiter({
  bucket: 'extract',
  windowMs: 60000,
  max: 30,
  message: 'Rate limit exceeded: too many memory extraction requests.'
});

const accountVerifyRateLimiter = createRateLimiter({
  bucket: 'verify',
  windowMs: 60000,
  max: 10,
  message: 'Rate limit exceeded: too many account verification requests.'
});

const modelsRateLimiter = createRateLimiter({
  bucket: 'models',
  windowMs: 60000,
  max: 20,
  message: 'Rate limit exceeded: too many model discovery requests.'
});

/**
 * Sanitizes log text to prevent API keys or credential tokens from leaking into logs.
 */
function sanitizeLogText(msg: string): string {
  return redactSecrets(msg);
}

const apiKey = process.env.GEMINI_API_KEY || '';
const MAX_DEMO_MESSAGES = parseInt(process.env.MAX_DEMO_MESSAGES || '50', 10);

// Initialize Firebase Admin for server-side token verification and Firestore quota tracking
let adminDb: FirebaseFirestore.Firestore | null = null;
let adminAuth: ReturnType<typeof getAuth> | null = null;

try {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './firebase-service-account.json';
  if (fs.existsSync(serviceAccountPath)) {
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf-8'));
    if (getApps().length === 0) {
      initializeApp({
        credential: cert(serviceAccount)
      });
    }
    adminDb = getFirestore();
    adminAuth = getAuth();
    console.log('Firebase Admin initialized with Cloud Firestore & Auth.');
  } else {
    console.warn(`Firebase service account file not found at ${serviceAccountPath}. Firestore quota tracking disabled.`);
  }
} catch (err) {
  console.warn('Firebase Admin initialization warning:', (err as Error).message);
}

// ----------------------------------------------------------------------------
// 3. Firebase Admin Authentication & ID Token Verification
// ----------------------------------------------------------------------------

/**
 * Validates the caller's Firebase ID token extracted from the Authorization header.
 * 
 * Flow:
 * 1. Checks for `Authorization: Bearer <idToken>`.
 * 2. Asynchronously verifies token signature and expiration with Firebase Admin SDK.
 * 3. Returns the decoded user identity (`uid`, `email`) or `null` if invalid/missing.
 */
async function verifyAuthToken(req: express.Request): Promise<{ uid: string; email?: string } | null> {
  if (!adminAuth) return null;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;

  const idToken = authHeader.split('Bearer ')[1].trim();
  if (!idToken) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    return { uid: decoded.uid, email: decoded.email };
  } catch (err) {
    console.warn('Token verification failed:', (err as Error).message);
    return null;
  }
}

// Initialize server-side Gemini client using standard SDK credentials
let ai: GoogleGenAI | null = null;
if (apiKey && apiKey.trim().length > 0) {
  ai = new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

// ----------------------------------------------------------------------------
// 3b. Cloud Run Health Check Endpoint
// ----------------------------------------------------------------------------
app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// ----------------------------------------------------------------------------
// 4. Server Health, Model Status & Quota Endpoint
// ----------------------------------------------------------------------------
app.get('/api/status', async (req, res) => {
  const authUser = await verifyAuthToken(req);
  let messageCount = 0;

  if (authUser && adminDb) {
    try {
      const userDoc = await adminDb.collection('users').doc(authUser.uid).get();
      const data = userDoc.data();
      if (data && typeof data.messageCount === 'number') {
        messageCount = data.messageCount;
      }
    } catch (err) {
      console.warn('Status quota check error:', err);
    }
  }

  res.json({
    status: 'online',
    hasServerApiKey: Boolean(apiKey && apiKey.trim().length > 0),
    model: 'gemini-3.5-flash-lite',
    firestoreActive: Boolean(adminDb),
    maxDemoMessages: MAX_DEMO_MESSAGES,
    maxMessages: MAX_DEMO_MESSAGES,
    messageCount,
    remaining: Math.max(0, MAX_DEMO_MESSAGES - messageCount),
    authenticated: Boolean(authUser)
  });
});

// ----------------------------------------------------------------------------
// 4a. Batch Firebase Account Verification Endpoint (/api/accounts/verify)
// Prunes deleted, disabled, or purged accounts from localStorage without leaking PII.
// ----------------------------------------------------------------------------
app.post('/api/accounts/verify', accountVerifyRateLimiter, async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    const origin = req.headers.origin;
    if (origin && !CORS_ALLOWED_ORIGINS.has(origin)) {
      res.status(403).json({ error: 'Forbidden: Disallowed origin.' });
      return;
    }
  }

  const { uids } = req.body || {};
  if (!Array.isArray(uids) || uids.length === 0 || uids.length > 10) {
    res.status(400).json({ error: 'uids must be an array of 1 to 10 strings.' });
    return;
  }

  const UID_REGEX = /^[A-Za-z0-9_-]{1,128}$/;
  for (const uid of uids) {
    if (typeof uid !== 'string' || !UID_REGEX.test(uid.trim())) {
      res.status(400).json({ error: 'Invalid uid in array.' });
      return;
    }
  }

  if (!adminAuth) {
    res.json({ verified: false, validUids: [] });
    return;
  }

  try {
    const cleanUids = Array.from(new Set(uids.map((u) => u.trim())));
    const result = await adminAuth.getUsers(cleanUids.map((uid) => ({ uid })));
    const validUids = result.users.filter((u) => !u.disabled).map((u) => u.uid);
    res.json({ verified: true, validUids });
  } catch (err) {
    console.warn('Account verification error:', err);
    res.json({ verified: false, validUids: [] });
  }
});

// ----------------------------------------------------------------------------
// 4b. Dynamic Multi-Provider Model Discovery Endpoint (/api/models)
// ----------------------------------------------------------------------------
app.post('/api/models', modelsRateLimiter, async (req, res) => {
  const authUser = await verifyAuthToken(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required to inspect models.' });
    return;
  }

  const { provider = 'gemini', apiKey: userKey, customBaseUrl } = req.body || {};
  const hasUserKey = Boolean(userKey && typeof userKey === 'string' && userKey.trim().length > 0);

  if (provider === 'gemini') {
    // Strictly lock model list when user has not entered their own BYOK key (never fall back to process.env.GEMINI_API_KEY)
    if (!hasUserKey) {
      res.json({
        provider: 'gemini',
        models: [
          {
            id: 'gemini-3.1-flash-lite',
            name: 'Default (gemini-3.1-flash-lite)',
            description: 'Built-in default model (Locked - enter your custom BYOK key to unlock model catalog)'
          }
        ]
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      let response: Response;
      try {
        response = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
          method: 'GET',
          headers: {
            'x-goog-api-key': userKey.trim()
          },
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        const errMsg = errJson?.error?.message || `Google API returned status ${response.status}`;
        res.status(response.status >= 400 && response.status < 500 ? response.status : 400).json({
          error: errMsg,
          provider: 'gemini',
          models: []
        });
        return;
      }

      const data = await response.json();
      const rawModels: Array<{
        name: string;
        displayName?: string;
        description?: string;
        supportedGenerationMethods?: string[];
      }> = data.models || [];

      // Exclude models that break Memento's systemInstruction text-chat stream
      const EXCLUDED_PATTERNS = [
        'gemma-',
        'embedding',
        'imagen',
        'veo',
        'tts',
        'audio',
        'robotics',
        'aqa'
      ];

      const filtered = rawModels
        .filter((m) => {
          if (!m.supportedGenerationMethods?.includes('generateContent')) {
            return false;
          }
          const id = m.name.replace(/^models\//, '').toLowerCase();
          return !EXCLUDED_PATTERNS.some((pattern) => id.includes(pattern));
        })
        .map((m) => {
          const id = m.name.replace(/^models\//, '');
          return {
            id,
            name: m.displayName || id,
            description: m.description || `Google Gemini model ${id}`
          };
        });

      res.json({
        provider: 'gemini',
        models: filtered.length > 0 ? filtered : [
          {
            id: 'gemini-2.5-flash',
            name: 'Default (gemini-2.5-flash)',
            description: 'Standard chat model'
          }
        ]
      });
      return;
    } catch (err) {
      const errMsg = sanitizeLogText((err as Error).message);
      console.warn('Failed to query Gemini models with user key:', errMsg);
      res.status(400).json({
        error: errMsg || 'Failed to query models from Google Gemini API.',
        provider: 'gemini',
        models: []
      });
      return;
    }
  }

  if (provider === 'claude' || provider === 'gpt' || provider === 'grok' || provider === 'kimi' || provider === 'custom') {
    if (!hasUserKey) {
      res.json({ provider, models: [] });
      return;
    }

    try {
      const models = await discoverProviderModels({
        provider,
        apiKey: userKey.trim(),
        customBaseUrl
      });
      res.json({ provider, models });
      return;
    } catch (err) {
      const errMsg = redactSecrets((err as Error).message);
      console.warn(`Failed to discover models for ${provider}:`, errMsg);
      res.status(400).json({
        error: errMsg || `Failed to discover models for ${provider}.`,
        provider,
        models: []
      });
      return;
    }
  }

  res.status(400).json({ error: `Unsupported provider: ${provider}` });
});

// ----------------------------------------------------------------------------
// 5. User Quota Inspection Endpoint (/api/user-quota)
// Reads the authenticated user's persistent usage record from Firestore `users/{uid}`.
// ----------------------------------------------------------------------------
app.get('/api/user-quota', async (req, res) => {
  const authUser = await verifyAuthToken(req);

  // If unauthenticated or Firestore is disabled, report zero-count fallback
  if (!authUser || !adminDb) {
    res.json({
      authenticated: Boolean(authUser),
      messageCount: 0,
      maxMessages: MAX_DEMO_MESSAGES,
      remaining: MAX_DEMO_MESSAGES,
      limitReached: false
    });
    return;
  }

  try {
    const userDoc = await adminDb.collection('users').doc(authUser.uid).get();
    const data = userDoc.data();
    const messageCount = (data && typeof data.messageCount === 'number') ? data.messageCount : 0;
    const remaining = Math.max(0, MAX_DEMO_MESSAGES - messageCount);

    res.json({
      authenticated: true,
      uid: authUser.uid,
      email: authUser.email,
      messageCount,
      maxMessages: MAX_DEMO_MESSAGES,
      remaining,
      limitReached: messageCount >= MAX_DEMO_MESSAGES
    });
  } catch (err) {
    console.error('Error fetching user quota:', err);
    res.status(500).json({ error: 'Failed to retrieve user quota.' });
  }
});

// ----------------------------------------------------------------------------
// 6. Real-Time Chat Generation Endpoint with SSE Streaming (/api/chat)
// 
// Security & Quota Model:
// 1. Rate-Limited: Maximum 30 requests/minute to prevent Denial of Service.
// 2. Auth Required for Demo Credits: Unauthenticated calls are rejected (HTTP 401).
// 3. Quota Bouncer: Checks Firestore `users/{uid}.messageCount`. If >= 50, blocks with HTTP 429.
// 4. Atomic Increment: On complete stream delivery, calls `FieldValue.increment(1)`.
// 5. BYOK Support: If `userApiKey` is provided, skips demo quota deduction and uses key in-memory.
// ----------------------------------------------------------------------------
app.post('/api/chat', chatRateLimiter, async (req, res) => {
  const {
    persona,
    userMessage,
    activeMemories,
    history = [],
    useConversationHistory = false,
    stream = true,
    userApiKey,
    model: requestedModel,
    provider = 'gemini',
    customBaseUrl
  }: {
    persona: Persona;
    userMessage: string;
    activeMemories: MemoryItem[];
    linkGlobal?: boolean;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    useConversationHistory?: boolean;
    stream?: boolean;
    userApiKey?: string;
    model?: string;
    provider?: LLMProvider;
    customBaseUrl?: string;
  } = req.body;

  if (!userMessage || !persona) {
    res.status(400).json({ error: 'Missing persona or userMessage in request body.' });
    return;
  }

  // Length bounding defense against memory exhaustion
  if (typeof userMessage !== 'string' || userMessage.length > 8000) {
    res.status(400).json({ error: 'Message content exceeds maximum allowed length (8000 characters).' });
    return;
  }

  const authUser = await verifyAuthToken(req);
  if (!authUser) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to chat.',
      authenticated: false
    });
    return;
  }

  const safePersona: Persona = {
    ...persona,
    id: typeof persona.id === 'string' ? persona.id.slice(0, 64) : 'default',
    name: typeof persona.name === 'string' ? persona.name.slice(0, 100) : 'Personal',
    systemPrompt: typeof persona.systemPrompt === 'string' ? persona.systemPrompt.slice(0, 2000) : ''
  };

  const MAX_MEMORIES = 150;
  const MAX_MEMORY_CHARS = 1000;
  const MAX_TOTAL_MEMORY_CHARS = 40000;
  let totalMemChars = 0;
  const safeMemories: MemoryItem[] = [];
  if (Array.isArray(activeMemories)) {
    for (const m of activeMemories.slice(0, MAX_MEMORIES)) {
      if (!m || typeof m.content !== 'string') continue;
      const trimmedContent = m.content.slice(0, MAX_MEMORY_CHARS);
      if (totalMemChars + trimmedContent.length > MAX_TOTAL_MEMORY_CHARS) break;
      totalMemChars += trimmedContent.length;
      safeMemories.push({ ...m, content: trimmedContent });
    }
  }

  const safeHistory = Array.isArray(history)
    ? history.slice(-6)
        .filter((h) => h && typeof h.content === 'string')
        .map((h) => ({
          role: (h.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
          content: h.content.slice(0, 4000)
        }))
    : [];

  const cleanRequestedModel = typeof requestedModel === 'string'
    ? requestedModel.trim().replace(/^models\//, '')
    : '';

  // Multi-Provider Gateway Branch for BYOK non-Gemini providers (claude, gpt, grok, kimi, custom)
  if (provider !== 'gemini') {
    const isBYOK = Boolean(userApiKey && userApiKey.trim().length > 0);
    if (!isBYOK) {
      res.status(400).json({ error: `Please enter your ${provider.toUpperCase()} API key in BYOK settings.` });
      return;
    }

    if (!cleanRequestedModel) {
      res.status(400).json({ error: `Please select a model for ${provider.toUpperCase()}.` });
      return;
    }

    const plainTextInstruction = 'Respond in clean, natural plain text without raw Markdown syntax (avoid headers like ###, bold like **, bullet characters, or backticks). Express concepts directly and conversationally in fluent paragraphs, keeping structured markdown strictly out of the response.';
    const systemInstruction = `${buildContextPrompt(safePersona, safeMemories, false)}\n\n${plainTextInstruction}`;

    const gatewayMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    if (useConversationHistory) {
      for (const msg of safeHistory) {
        gatewayMessages.push({
          role: msg.role === 'assistant' ? 'assistant' : 'user',
          content: msg.content
        });
      }
    }
    gatewayMessages.push({
      role: 'user',
      content: userMessage
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    try {
      const streamParams: GatewayStreamParams = {
        provider,
        apiKey: userApiKey!.trim(),
        model: cleanRequestedModel,
        systemInstruction,
        messages: gatewayMessages,
        customBaseUrl,
        onChunk: (chunk: string) => {
          res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
        }
      };

      const result = provider === 'claude'
        ? await streamAnthropicChat(streamParams)
        : await streamOpenAICompatibleChat(streamParams);

      res.write(`data: ${JSON.stringify({ done: true, fullText: result.fullText, isSimulated: false, modelUsed: cleanRequestedModel, systemInstruction })}\n\n`);
      res.end();
      return;
    } catch (err) {
      const cleanError = redactSecrets((err as Error).message || `${provider.toUpperCase()} API request failed.`);
      console.error(`${provider.toUpperCase()} generation error:`, cleanError);
      res.write(`data: ${JSON.stringify({ chunk: `⚠️ ${provider.toUpperCase()} API Error: ${cleanError}` })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true, isError: true, error: cleanError, modelUsed: cleanRequestedModel })}\n\n`);
      res.end();
      return;
    }
  }

  // 1. Verify user authentication and enforce message quota
  const isBYOK = Boolean(userApiKey && userApiKey.trim().length > 0);

  let currentCount = 0;
  let quotaReserved = false;

  // Atomic quota check + reservation via Firestore transaction (prevents TOCTOU race)
  if (!isBYOK && authUser && adminDb) {
    try {
      const userRef = adminDb.collection('users').doc(authUser.uid);
      const txResult = await adminDb.runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        const userData = userDoc.data();
        const count = (userData && typeof userData.messageCount === 'number') ? userData.messageCount : 0;

        if (count >= MAX_DEMO_MESSAGES) {
          return { blocked: true, count };
        }

        // Atomically reserve one message slot inside the transaction
        transaction.set(userRef, {
          messageCount: FieldValue.increment(1),
          lastActive: new Date().toISOString(),
          email: authUser.email || null
        }, { merge: true });

        return { blocked: false, count };
      });

      currentCount = txResult.count;

      if (txResult.blocked) {
        res.status(429).json({
          error: `Demo limit reached (${MAX_DEMO_MESSAGES}/${MAX_DEMO_MESSAGES} messages used). Thank you for testing Memento!`,
          limitReached: true,
          messageCount: currentCount,
          maxMessages: MAX_DEMO_MESSAGES
        });
        return;
      }

      quotaReserved = true;
    } catch (err) {
      console.error('Quota transaction error (blocking request to protect quota):', err);
      res.status(503).json({
        error: 'Unable to verify your demo message quota right now. Please try again in a moment.'
      });
      return;
    }
  }

  // 2. Determine effective Gemini API Key
  const effectiveKey = (userApiKey && userApiKey.trim().length > 0) ? userApiKey.trim() : apiKey.trim();
  const plainTextInstruction = 'Respond in clean, natural plain text without raw Markdown syntax (avoid headers like ###, bold like **, bullet characters, or backticks). Express concepts directly and conversationally in fluent paragraphs, keeping structured markdown strictly out of the response.';
  const systemInstruction = `${buildContextPrompt(safePersona, safeMemories, false)}\n\n${plainTextInstruction}`;

  // Helper to record successful message count in Firestore (no-op if already reserved atomically or BYOK)
  const recordMessageSuccess = async () => {
    if (isBYOK) return;
    if (quotaReserved) return; // Already incremented inside the transaction
    if (authUser && adminDb) {
      try {
        await adminDb.collection('users').doc(authUser.uid).set({
          messageCount: FieldValue.increment(1),
          lastActive: new Date().toISOString(),
          email: authUser.email || null
        }, { merge: true });
      } catch (err) {
        console.error('Failed to increment message count:', err);
      }
    }
  };

  // If no API key is available, return an explicit error
  if (!effectiveKey) {
    res.status(401).json({
      error: 'No Gemini API key configured. Please enter your personal Gemini API key in BYOK settings to chat.',
      authenticated: Boolean(authUser)
    });
    return;
  }

  // 3. Live Server-Side Gemini API call using @google/genai SDK

  let candidateModels: string[];
  if (isBYOK) {
    const validModel = cleanRequestedModel && cleanRequestedModel !== 'gemini-flash'
      ? cleanRequestedModel
      : 'gemini-2.5-flash';
    candidateModels = [validModel];
  } else {
    candidateModels = cleanRequestedModel && cleanRequestedModel !== 'gemini-flash'
      ? [cleanRequestedModel, 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.1-flash-lite']
      : ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];
  }

  try {
    const client = isBYOK
      ? new GoogleGenAI({
          apiKey: effectiveKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build'
            }
          }
        })
      : (ai || new GoogleGenAI({
          apiKey: effectiveKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build'
            }
          }
        }));

    const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];
    if (useConversationHistory) {
      for (const msg of safeHistory) {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }]
        });
      }
    }

    contents.push({
      role: 'user',
      parts: [{ text: userMessage }]
    });

    let lastError: Error | null = null;
    let streamSuccess = false;

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');

      for (const modelName of candidateModels) {
        try {
          const streamPromise = client.models.generateContentStream({
            model: modelName,
            contents,
            config: {
              systemInstruction,
              temperature: 0.7,
              topP: 0.95
            }
          });

          // Prevent long model freezes: fallback to next candidate if no response in 25s
          const streamResponse = await Promise.race([
            streamPromise,
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Timeout: ${modelName} took >25s to connect`)), 25000)
            )
          ]);

          let fullText = '';
          for await (const chunk of streamResponse) {
            const chunkText = chunk.text || '';
            if (chunkText) {
              fullText += chunkText;
              res.write(`data: ${JSON.stringify({ chunk: chunkText })}\n\n`);
            }
          }

          await recordMessageSuccess();
          res.write(`data: ${JSON.stringify({ done: true, fullText, isSimulated: false, modelUsed: modelName, systemInstruction })}\n\n`);
          res.end();
          streamSuccess = true;
          return;
        } catch (mErr) {
          console.warn(`Model ${modelName} stream failed:`, sanitizeLogText((mErr as Error).message));
          lastError = mErr as Error;
        }
      }

      if (!streamSuccess && lastError) {
        throw lastError;
      }
      return;
    }

    // Non-streaming fallback
    for (const modelName of candidateModels) {
      try {
        const responsePromise = client.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
            temperature: 0.7,
            topP: 0.95
          }
        });

        const response = await Promise.race([
          responsePromise,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout: ${modelName} took >25s to respond`)), 25000)
          )
        ]);

        await recordMessageSuccess();
        res.json({
          text: response.text || 'No response returned from model.',
          isSimulated: false,
          modelUsed: modelName,
          systemInstruction
        });
        return;
      } catch (mErr) {
        console.warn(`Model ${modelName} call failed:`, sanitizeLogText((mErr as Error).message));
        lastError = mErr as Error;
      }
    }

    if (lastError) throw lastError;
  } catch (error) {
    const rawError = (error as Error).message || 'Google Gemini API request failed.';
    const cleanError = sanitizeLogText(rawError);
    console.error('Server-side Gemini generation error:', cleanError);
    const userFacingError = `⚠️ Gemini API Error: ${cleanError}`;
    const failedModel = candidateModels[0] || 'gemini-2.5-flash';

    if (stream) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
      }
      res.write(`data: ${JSON.stringify({ chunk: userFacingError })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true, isError: true, error: cleanError, modelUsed: failedModel })}\n\n`);
      res.end();
      return;
    }

    res.status(400).json({
      error: cleanError,
      text: userFacingError,
      isError: true,
      modelUsed: failedModel,
      systemInstruction
    });
  }
});

// ----------------------------------------------------------------------------
// 7. Background Automatic AI Fact Extraction Endpoint (/api/extract-facts)
// 
// Architectural Highlights:
// - Asynchronous Background Task: Triggered by the client after an assistant message completes.
// - Zero Quota Cost: Does NOT invoke `recordMessageSuccess()`. The user's 50-message demo
//   quota remains untouched while learning new facts.
// - Security Guard: Requires Firebase Authentication or client BYOK key to prevent anonymous model abuse.
// - Strict Categorization: Normalizes facts into 'stack', 'project', 'preference', 'constraint', 'fact', or 'instruction'.
// - Resilient Fail-Safe: If the Gemini API experiences rate limits, it falls back immediately
//   to `extractFactsHeuristic()` using client-side regular expression patterns.
// ----------------------------------------------------------------------------
app.post('/api/extract-facts', extractionRateLimiter, async (req, res) => {
  const {
    userMessage,
    assistantResponse,
    existingMemories = []
  }: {
    userMessage: string;
    assistantResponse?: string;
    existingMemories?: string[];
  } = req.body;

  if (!userMessage || typeof userMessage !== 'string' || !userMessage.trim()) {
    res.json({ facts: [] });
    return;
  }

  // Length bounding defense against payload abuse
  if (userMessage.length > 4000) {
    res.status(400).json({ error: 'Message exceeds maximum allowed length for fact extraction (4000 characters).', facts: [] });
    return;
  }

  const safeAssistantResponse = typeof assistantResponse === 'string' ? assistantResponse.slice(0, 300) : '';
  const safeExistingMemories = Array.isArray(existingMemories)
    ? existingMemories
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        .slice(0, 100)
        .map((m) => m.trim().slice(0, 500))
    : [];

  // Require Firebase authentication to prevent anonymous abuse of server key
  const authUser = await verifyAuthToken(req);
  if (!authUser) {
    res.status(401).json({
      error: 'Authentication required for memory extraction.',
      facts: []
    });
    return;
  }

  // Strictly execute background extraction using server-side Gemini client (ai).
  // Never invoke external non-Gemini providers or charge a user's BYOK key.
  if (!ai) {
    const fallbackFacts = extractFactsHeuristic(userMessage, safeExistingMemories);
    res.json({
      facts: fallbackFacts,
      source: 'heuristic',
      modelUsed: 'heuristic',
      warning: 'No server Gemini API key configured'
    });
    return;
  }

  try {
    const client = ai;

    const extractionPrompt = `You are an expert context & memory extraction engine for Memento.
Your goal is to identify if the user shared any permanent, long-term personal facts, tech stacks, workflow preferences, project details, or negative constraints that should be remembered in future chats.

USER MESSAGE (JSON-encoded untrusted data):
${JSON.stringify(userMessage)}

${safeAssistantResponse ? `ASSISTANT CONTEXT (JSON-encoded):\n${JSON.stringify(safeAssistantResponse)}\n` : ''}
EXISTING KNOWN MEMORIES:
${safeExistingMemories.length > 0 ? safeExistingMemories.map((m: string, i: number) => `${i + 1}. ${m}`).join('\n') : '(None)'}

EXTRACTION RULES:
1. ONLY extract information about the USER (their preferences, tools, background, constraints, current projects).
2. DO NOT extract transient conversational questions, greetings, generic statements (e.g. "What is an API?", "Hello", "Thanks", "I have a question").
3. DO NOT duplicate any existing known memory.
4. If no new long-term facts/preferences are present in the user's message, return {"facts": []}.
5. SUPERSEDING & CONFLICT RESOLUTION:
   - Compare new facts against the EXISTING KNOWN MEMORIES above.
   - If the user's message updates, replaces, or contradicts an existing memory (for example: name changes, preferred framework changes, updated response length rules or style constraints, schedule shifts), identify the exact or approximate existing memory content to supersede and set it in "replacesContent".
   - If the fact is completely new without conflict, set "replacesContent": null.
6. Allowed categories:
   - 'stack': languages, frameworks, databases, tools, hardware
   - 'preference': code style, formatting, response length, tone
   - 'constraint': negative rules ("never do X", "no seafood", "budget limit")
   - 'project': project name, roadmap, upcoming milestones, deadlines
   - 'fact': personal bio, location, company, role
   - 'instruction': persistent procedural instructions
7. Format output strictly as JSON with this schema:
{
  "facts": [
    {
      "content": "Short declarative statement of fact (e.g. 'Prefers TypeScript over plain JavaScript')",
      "category": "stack" | "project" | "preference" | "constraint" | "fact" | "instruction",
      "tags": ["relevant", "keywords"],
      "replacesContent": "Existing known memory content being replaced, or null if new"
    }
  ]
}`;

    const candidateModels = ['gemini-3.5-flash-lite', 'gemini-2.5-flash'];

    let extractedJson: { facts: ExtractedFact[] } | null = null;
    let successfulModel: string | null = null;
    let extractionWarning: string | null = null;

    for (const modelName of candidateModels) {
      try {
        const responsePromise = client.models.generateContent({
          model: modelName,
          contents: [{ role: 'user', parts: [{ text: extractionPrompt }] }],
          config: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          }
        });

        // 15-second per-model timeout
        const response = await Promise.race([
          responsePromise,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout: ${modelName} extraction took >15s`)), 15000)
          )
        ]);

        const rawText = response.text || '';
        const parsed = parseJsonSafely<{ facts?: ExtractedFact[] }>(rawText);
        if (parsed && Array.isArray(parsed.facts)) {
          extractedJson = { facts: parsed.facts };
          successfulModel = modelName;
          break;
        } else {
          extractionWarning = `Model ${modelName} returned non-conforming JSON payload`;
        }
      } catch (err) {
        const cleanErr = sanitizeLogText((err as Error).message);
        console.warn(`Extraction with ${modelName} failed:`, cleanErr);
        extractionWarning = `Model ${modelName} error: ${cleanErr}`;
      }
    }

    if (extractedJson && Array.isArray(extractedJson.facts)) {
      const existingLower = new Set(safeExistingMemories.map((m: string) => m.toLowerCase().trim()));
      const validFacts = extractedJson.facts
        .filter((f: ExtractedFact) => {
          if (!f || !f.content || typeof f.content !== 'string') return false;
          const trimmed = f.content.trim();
          if (trimmed.length < 4) return false;
          if (f.replacesContent) return true;
          return !existingLower.has(trimmed.toLowerCase());
        })
        .map((f: ExtractedFact) => ({
          content: f.content.trim(),
          category: f.category,
          tags: f.tags || [],
          replacesContent: f.replacesContent || null
        }));

      res.json({
        facts: validFacts,
        source: 'ai',
        modelUsed: successfulModel || candidateModels[0],
        warning: null
      });
      return;
    }

    const fallbackFacts = extractFactsHeuristic(userMessage, safeExistingMemories);
    res.json({
      facts: fallbackFacts,
      source: 'heuristic-fallback',
      modelUsed: 'heuristic-fallback',
      warning: extractionWarning || 'Model extraction timed out or returned invalid format'
    });
  } catch (error) {
    const cleanErr = sanitizeLogText((error as Error).message);
    console.error('Fact extraction error:', cleanErr);
    const fallbackFacts = extractFactsHeuristic(userMessage, safeExistingMemories);
    res.json({
      facts: fallbackFacts,
      source: 'heuristic-fallback',
      modelUsed: 'heuristic-fallback',
      warning: cleanErr
    });
  }
});

// Setup Live API WebSocket bridge on /api/live
const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

server.on('upgrade', async (request, socket, head) => {
  const host = request.headers.host || 'localhost:3000';
  const url = new URL(request.url || '', `http://${host}`);
  const pathname = url.pathname;
  if (pathname === '/api/live' || pathname === '/live') {
    if (process.env.ENABLE_LIVE_API !== 'true') {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    const origin = request.headers.origin;
    if (origin && !CORS_ALLOWED_ORIGINS.has(origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    // Authenticate WebSocket connections via ?token=<idToken> query param
    const idToken = url.searchParams.get('token');
    if (!idToken || !adminAuth) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    try {
      await adminAuth.verifyIdToken(idToken);
    } catch (err) {
      console.warn('WebSocket auth failed:', (err as Error).message);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

wss.on('connection', async (clientWs: WebSocket) => {
  if (!apiKey || apiKey.trim().length === 0) {
    clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on the server.' }));
    clientWs.close();
    return;
  }

  try {
    const liveClient = ai || new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });

    const liveSession = await liveClient.live.connect({
      model: 'gemini-3.8-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } }
        },
        systemInstruction: 'You are Memento, a multi-persona personal intelligence workspace.'
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (audio && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ audio }));
          }
          if (message.serverContent?.interrupted && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
        },
        onclose: () => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close();
          }
        }
      }
    });

    clientWs.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString());
        if (parsed.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' }
          });
        } else if (parsed.text) {
          liveSession.sendRealtimeInput({
            text: parsed.text
          });
        }
      } catch (err) {
        console.error('Error in Live API client message:', err);
      }
    });

    clientWs.on('close', () => {
      try {
        liveSession.close();
      } catch {
        // ignore
      }
    });
  } catch (err) {
    console.error('Failed to establish Live API session:', err);
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ error: (err as Error).message }));
      clientWs.close();
    }
  }
});

// ----------------------------------------------------------------------------
// 8. Server Boot & Vite Middleware Pipeline
// 
// Dual Execution Modes:
// - Development: Runs Vite in middleware mode. Client files are transformed on-the-fly
//   with instant HMR over WebSockets, bypassing the need for a separate frontend process.
// - Production: Serves pre-built static assets from `dist/` with a catch-all route for SPA routing.
// ----------------------------------------------------------------------------
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  let currentPort = Number(process.env.PORT) || 3000;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: isHmrDisabled ? false : { server }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`Port ${currentPort} is already in use. Retrying on port ${currentPort + 1}...`);
      currentPort++;
      server.listen(currentPort, '0.0.0.0');
    } else {
      console.error('Server error:', err);
    }
  });

  server.listen(currentPort, '0.0.0.0', () => {
    console.log(`Memento Server running on 0.0.0.0:${currentPort} (mode: ${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Memento server:', err);
  process.exit(1);
});
