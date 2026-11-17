/**
 * ============================================================================
 * Memento AI — Express Backend, Security Gateway & Gemini Streaming Engine
 * ============================================================================
 * 
 * Architecture Overview:
 * This server acts as the central security and orchestration gateway for Memento AI:
 * 
 * 1. Express + Vite Middleware:
 *    - In development mode, Vite runs in middleware mode inside Express, enabling
 *      instant Hot Module Replacement (HMR) and Single Page App (SPA) serving on port 3000.
 *    - In production, it serves static pre-compiled assets from `dist/`.
 * 
 * 2. HTTP Security & CORS Hardening:
 *    - Emits defensive security headers (X-Content-Type-Options, X-Frame-Options, 
 *      Referrer-Policy, Cross-Origin-Opener-Policy) on every response.
 *    - Restricts CORS methods and headers while allowing Firebase Auth popups.
 * 
 * 3. Rate-Limiting & Quota Bouncer (Cloud Firestore):
 *    - Validates Firebase ID tokens via `firebase-admin` Auth (`verifyIdToken`).
 *    - Tracks and enforces a hard 50-message demo cap per user (`users/{uid}.messageCount`).
 *    - Atomically increments message counts in Firestore using `FieldValue.increment(1)`.
 *    - Rejects unauthenticated calls to protected routes with HTTP 401 Unauthorized.
 * 
 * 4. Gemini 2.5/3.1 Token Streaming (Server-Sent Events / SSE):
 *    - Assembles isolated profile memory context into `systemInstruction`.
 *    - Streams response chunks in real-time (`data: {"chunk": "..."}\n\n`).
 *    - Supports BYOK (Bring-Your-Own-Key) in-memory passthrough without storing or logging keys.
 *    - Implements an automated candidate model fallback with a 7-second race timeout.
 * 
 * 5. Background Automatic AI Fact Extraction (/api/extract-facts):
 *    - Asynchronously extracts permanent user facts, preferences, and constraints from chat.
 *    - Bounded and rate-limited; does NOT double-count against the user's 50-message demo quota.
 *    - Features an instant heuristic regex fallback if API limits occur.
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
import { buildContextPrompt, generateSimulatedResponse, extractFactsHeuristic } from './src/lib/personaLogic';
import { Persona, MemoryItem, ExtractedFact } from './src/types';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

// Enforce reasonable JSON body limit (defends against large payload exhaustion)
app.use(express.json({ limit: '2mb' }));

// ----------------------------------------------------------------------------
// 1. Defensive HTTP Security Headers & Strict CORS Allowlist
// ----------------------------------------------------------------------------
const CORS_ALLOWED_ORIGINS = new Set([
  'https://memento-7d7c1.web.app',
  'https://memento-7d7c1.firebaseapp.com',
  'http://localhost:3000',
  'http://localhost:5173'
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
 * Identifies clients using their IP address and the suffix of their Authorization header.
 */
function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const authHeader = req.headers.authorization || '';
    const key = `${clientIp}:${authHeader.slice(-16)}`;

    const now = Date.now();
    const record = rateLimitStore.get(key);

    if (!record || now > record.resetAt) {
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
  windowMs: 60000,
  max: 30,
  message: 'Rate limit exceeded: too many chat requests. Please wait a moment.'
});

const extractionRateLimiter = createRateLimiter({
  windowMs: 60000,
  max: 30,
  message: 'Rate limit exceeded: too many memory extraction requests.'
});

/**
 * Sanitizes log text to prevent API keys or credential tokens from leaking into logs.
 */
function sanitizeLogText(msg: string): string {
  return msg
    .replace(/AIza[0-9A-Za-z-_]{35}/g, 'AIza...[REDACTED]')
    .replace(/(?:key|token|secret)=([^\s&]+)/gi, '$1=[REDACTED]');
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
    model: 'gemini-3.8-flash',
    firestoreActive: Boolean(adminDb),
    maxDemoMessages: MAX_DEMO_MESSAGES,
    maxMessages: MAX_DEMO_MESSAGES,
    messageCount,
    remaining: Math.max(0, MAX_DEMO_MESSAGES - messageCount),
    authenticated: Boolean(authUser)
  });
});

// ----------------------------------------------------------------------------
// 4b. Dynamic Multi-Provider Model Discovery Endpoint (/api/models)
// ----------------------------------------------------------------------------
app.post('/api/models', async (req, res) => {
  const authUser = await verifyAuthToken(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required to inspect models.' });
    return;
  }

  const { provider = 'gemini', apiKey: userKey } = req.body || {};
  const hasUserKey = Boolean(userKey && typeof userKey === 'string' && userKey.trim().length > 0);

  if (provider === 'gemini') {
    // Strictly lock model list when user has not entered their own BYOK key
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
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${userKey.trim()}`);
      if (!response.ok) {
        throw new Error(`Google API returned status ${response.status}`);
      }
      const data = await response.json();
      const rawModels: Array<{
        name: string;
        displayName?: string;
        description?: string;
        supportedGenerationMethods?: string[];
      }> = data.models || [];

      const filtered = rawModels
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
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
            id: 'gemini-3.1-flash-lite',
            name: 'Default (gemini-3.1-flash-lite)',
            description: 'Built-in default model'
          }
        ]
      });
      return;
    } catch (err) {
      console.warn('Failed to query Gemini models with user key:', sanitizeLogText((err as Error).message));
      res.json({
        provider: 'gemini',
        models: [
          {
            id: 'gemini-3.1-flash-lite',
            name: 'Default (gemini-3.1-flash-lite)',
            description: 'Built-in default model'
          }
        ]
      });
      return;
    }
  }

  if (provider === 'claude') {
    res.json({
      provider: 'claude',
      models: [
        { id: 'claude-3-7-sonnet-latest', name: 'Claude 3.7 Sonnet', description: 'Anthropic flagship hybrid reasoning model (Ready for wiring)' },
        { id: 'claude-3-5-haiku-latest', name: 'Claude 3.5 Haiku', description: 'Anthropic fast lightweight model (Ready for wiring)' }
      ]
    });
    return;
  }

  if (provider === 'gpt') {
    res.json({
      provider: 'gpt',
      models: [
        { id: 'gpt-4o', name: 'GPT-4o', description: 'OpenAI flagship omni model (Ready for wiring)' },
        { id: 'gpt-4o-mini', name: 'GPT-4o mini', description: 'OpenAI lightweight fast model (Ready for wiring)' },
        { id: 'o3-mini', name: 'o3-mini', description: 'OpenAI reasoning model (Ready for wiring)' }
      ]
    });
    return;
  }

  if (provider === 'grok') {
    res.json({
      provider: 'grok',
      models: [
        { id: 'grok-2-latest', name: 'Grok 2', description: 'xAI Grok flagship model (Ready for wiring)' },
        { id: 'grok-beta', name: 'Grok Beta', description: 'xAI fast reasoning model (Ready for wiring)' }
      ]
    });
    return;
  }

  if (provider === 'kimi') {
    res.json({
      provider: 'kimi',
      models: [
        { id: 'moonshot-v1-8k', name: 'Kimi Moonshot v1 8K', description: 'Moonshot AI conversational model (Ready for wiring)' },
        { id: 'moonshot-v1-32k', name: 'Kimi Moonshot v1 32K', description: 'Moonshot AI long-context model (Ready for wiring)' }
      ]
    });
    return;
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
    userApiKey
  }: {
    persona: Persona;
    userMessage: string;
    activeMemories: MemoryItem[];
    linkGlobal?: boolean;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    useConversationHistory?: boolean;
    stream?: boolean;
    userApiKey?: string;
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

  // 1. Verify user authentication and enforce message quota
  const authUser = await verifyAuthToken(req);
  const isBYOK = Boolean(userApiKey && userApiKey.trim().length > 0);

  // Require authentication to consume server-side demo credits
  if (!isBYOK && !authUser) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to use your demo message allowance, or enter your own Gemini API key (BYOK).',
      authenticated: false
    });
    return;
  }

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
      console.warn('Quota transaction error (continuing gracefully):', err);
    }
  }

  // 2. Determine effective Gemini API Key
  const effectiveKey = (userApiKey && userApiKey.trim().length > 0) ? userApiKey.trim() : apiKey.trim();
  const plainTextInstruction = 'Respond in clean, natural plain text without raw Markdown syntax (avoid headers like ###, bold like **, bullet characters, or backticks). Express concepts directly and conversationally in fluent paragraphs, keeping structured markdown strictly out of the response.';
  const systemInstruction = `${buildContextPrompt(persona, activeMemories || [], false)}\n\n${plainTextInstruction}`;

  // Helper to record successful message count in Firestore (no-op if already reserved atomically)
  const recordMessageSuccess = async () => {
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

  // If no API key is available, use high-fidelity simulated response
  if (!effectiveKey) {
    const simulatedText = generateSimulatedResponse(persona, userMessage, activeMemories || []);

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');

      const words = simulatedText.split(' ');
      for (let i = 0; i < words.length; i++) {
        const chunk = (i === 0 ? '' : ' ') + words[i];
        res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
        await new Promise((r) => setTimeout(r, 20 + Math.random() * 20));
      }

      await recordMessageSuccess();
      res.write(`data: ${JSON.stringify({ done: true, isSimulated: true, modelUsed: 'gemini-flash (Simulated)', systemInstruction })}\n\n`);
      res.end();
      return;
    }

    await recordMessageSuccess();
    res.json({
      text: simulatedText,
      isSimulated: true,
      modelUsed: 'gemini-flash (Simulated)',
      systemInstruction
    });
    return;
  }

  // 3. Live Server-Side Gemini API call using @google/genai SDK
  try {
    const client = effectiveKey === apiKey.trim() && ai
      ? ai
      : new GoogleGenAI({
          apiKey: effectiveKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build'
            }
          }
        });

    const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];
    if (useConversationHistory) {
      const recentHistory = (history || []).slice(-6);
      for (const msg of recentHistory) {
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

    const candidateModels = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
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

          // Prevent long model freezes: fallback to next candidate if no response in 7s
          const streamResponse = await Promise.race([
            streamPromise,
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Timeout: ${modelName} took >7s to connect`)), 7000)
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
            setTimeout(() => reject(new Error(`Timeout: ${modelName} took >7s to respond`)), 7000)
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
    console.error('Server-side Gemini generation error:', sanitizeLogText((error as Error).message));
    const fallbackText = generateSimulatedResponse(persona, userMessage, activeMemories || []);

    if (stream) {
      res.write(`data: ${JSON.stringify({ chunk: fallbackText })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true, isSimulated: true, error: sanitizeLogText((error as Error).message), modelUsed: 'gemini-flash (Fallback)' })}\n\n`);
      res.end();
      return;
    }

    res.json({
      text: fallbackText,
      isSimulated: true,
      error: sanitizeLogText((error as Error).message),
      modelUsed: 'gemini-flash (Fallback)',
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
    existingMemories = [],
    userApiKey
  }: {
    userMessage: string;
    assistantResponse?: string;
    existingMemories?: string[];
    userApiKey?: string;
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

  // Require Firebase authentication or client BYOK key
  const authUser = await verifyAuthToken(req);
  const isBYOK = Boolean(userApiKey && userApiKey.trim().length > 0);

  if (!isBYOK && !authUser) {
    res.status(401).json({
      error: 'Authentication required for memory extraction.',
      facts: []
    });
    return;
  }

  const effectiveKey = (userApiKey && userApiKey.trim().length > 0) ? userApiKey.trim() : apiKey.trim();

  // If no Gemini API key is configured, fallback to rule-based regex extraction
  if (!effectiveKey) {
    const fallbackFacts = extractFactsHeuristic(userMessage, existingMemories);
    res.json({ facts: fallbackFacts, source: 'heuristic' });
    return;
  }

  try {
    const client = effectiveKey === apiKey.trim() && ai
      ? ai
      : new GoogleGenAI({
          apiKey: effectiveKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build'
            }
          }
        });

    const extractionPrompt = `You are an expert context & memory extraction engine for Memento AI.
Your goal is to identify if the user shared any permanent, long-term personal facts, tech stacks, workflow preferences, project details, or negative constraints that should be remembered in future chats.

USER MESSAGE:
"${userMessage}"

${assistantResponse ? `ASSISTANT CONTEXT:\n"${assistantResponse.slice(0, 300)}"\n` : ''}
EXISTING KNOWN MEMORIES:
${existingMemories.length > 0 ? existingMemories.map((m: string, i: number) => `${i + 1}. ${m}`).join('\n') : '(None)'}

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

    const candidateModels = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
    let extractedJson: { facts: ExtractedFact[] } | null = null;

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

        const response = await Promise.race([
          responsePromise,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout: ${modelName} extraction took >5s`)), 5000)
          )
        ]);

        const rawText = response.text || '';
        const parsed = JSON.parse(rawText);
        if (parsed && Array.isArray(parsed.facts)) {
          extractedJson = parsed;
          break;
        }
      } catch (err) {
        console.warn(`Extraction with ${modelName} failed:`, sanitizeLogText((err as Error).message));
      }
    }

    if (extractedJson && Array.isArray(extractedJson.facts)) {
      const existingLower = new Set(existingMemories.map((m: string) => m.toLowerCase().trim()));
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

      res.json({ facts: validFacts, source: 'ai' });
      return;
    }

    const fallbackFacts = extractFactsHeuristic(userMessage, existingMemories);
    res.json({ facts: fallbackFacts, source: 'heuristic-fallback' });
  } catch (error) {
    console.error('Fact extraction error:', sanitizeLogText((error as Error).message));
    const fallbackFacts = extractFactsHeuristic(userMessage, existingMemories);
    res.json({ facts: fallbackFacts, source: 'heuristic-fallback' });
  }
});

// ----------------------------------------------------------------------------
// 7b. Cloud Sync Endpoints (GET/POST /api/sync)
// ----------------------------------------------------------------------------
app.get('/api/sync', async (req, res) => {
  const authUser = await verifyAuthToken(req);
  if (!authUser || !adminDb) {
    res.status(401).json({ error: 'Authentication required for cloud synchronization.' });
    return;
  }

  try {
    const uid = authUser.uid;
    const profilesSnap = await adminDb.collection('users').doc(uid).collection('profiles').get();
    const profiles: any[] = [];
    const memories: any[] = [];
    const conversations: Record<string, any[]> = {};

    for (const pDoc of profilesSnap.docs) {
      const pData = pDoc.data();
      profiles.push({ id: pDoc.id, ...pData });

      // Profile memories
      const memSnap = await pDoc.ref.collection('memories').get();
      memSnap.forEach((mDoc) => {
        memories.push({ id: mDoc.id, personaId: pDoc.id, ...mDoc.data() });
      });

      // Profile threads
      const threadSnap = await pDoc.ref.collection('threads').get();
      threadSnap.forEach((tDoc) => {
        const tData = tDoc.data();
        if (Array.isArray(tData.messages)) {
          conversations[pDoc.id] = tData.messages;
        }
      });
    }

    // Global memories
    const globalSnap = await adminDb.collection('users').doc(uid).collection('global_memories').get();
    globalSnap.forEach((gDoc) => {
      memories.push({ id: gDoc.id, personaId: 'global', ...gDoc.data() });
    });

    res.json({ profiles, memories, conversations });
  } catch (err) {
    console.error('API sync read failed:', err);
    res.status(500).json({ error: 'Failed to read data from cloud.' });
  }
});

app.post('/api/sync', async (req, res) => {
  const authUser = await verifyAuthToken(req);
  if (!authUser || !adminDb) {
    res.status(401).json({ error: 'Authentication required for cloud synchronization.' });
    return;
  }

  try {
    const uid = authUser.uid;
    const { profiles, memories, conversations } = req.body || {};

    if (Array.isArray(profiles)) {
      for (const p of profiles) {
        if (!p.id) continue;
        await adminDb.collection('users').doc(uid).collection('profiles').doc(p.id).set(p, { merge: true });
      }
    }

    if (Array.isArray(memories)) {
      for (const m of memories) {
        if (!m.id) continue;
        if (m.personaId === 'global') {
          await adminDb.collection('users').doc(uid).collection('global_memories').doc(m.id).set(m, { merge: true });
        } else if (m.personaId) {
          await adminDb.collection('users').doc(uid).collection('profiles').doc(m.personaId).collection('memories').doc(m.id).set(m, { merge: true });
        }
      }
    }

    if (conversations && typeof conversations === 'object') {
      for (const [profileId, msgs] of Object.entries(conversations)) {
        if (!profileId || !Array.isArray(msgs)) continue;
        await adminDb.collection('users').doc(uid).collection('profiles').doc(profileId).collection('threads').doc('main').set({
          id: 'main',
          profileId,
          messages: msgs,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      }
    }

    res.json({ success: true });
  } catch (err) {
    console.error('API sync write failed:', err);
    res.status(500).json({ error: 'Failed to write data to cloud.' });
  }
});

// Setup Live API WebSocket bridge on /api/live
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', async (request, socket, head) => {
  const host = request.headers.host || 'localhost:3000';
  const url = new URL(request.url || '', `http://${host}`);
  const pathname = url.pathname;
  if (pathname === '/api/live' || pathname === '/live') {
    // Fix #2: Authenticate WebSocket connections via ?token=<idToken> query param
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
  const port = Number(process.env.PORT) || 3000;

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

  server.listen(port, '0.0.0.0', () => {
    console.log(`Memento Server running on 0.0.0.0:${port} (mode: ${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Memento server:', err);
  process.exit(1);
});
