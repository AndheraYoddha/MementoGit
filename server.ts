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

// Defensive HTTP Security Headers & Controlled CORS Middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  const origin = req.headers.origin;
  if (origin) {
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

// In-Memory Sliding Window Rate Limiter
interface RateLimitRecord {
  count: number;
  resetAt: number;
}
const rateLimitStore = new Map<string, RateLimitRecord>();

setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetAt) {
      rateLimitStore.delete(key);
    }
  }
}, 300000).unref();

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

// Helper to mask any sensitive API keys or credentials in error messages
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

// Helper to verify Firebase ID Token from Authorization header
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

// Initialize server-side Gemini client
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

// Check server status & API key presence
app.get('/api/status', (_req, res) => {
  res.json({
    status: 'online',
    hasServerApiKey: Boolean(apiKey && apiKey.trim().length > 0),
    model: 'gemini-3.8-flash',
    firestoreActive: Boolean(adminDb),
    maxDemoMessages: MAX_DEMO_MESSAGES
  });
});

// User quota check endpoint
app.get('/api/user-quota', async (req, res) => {
  const authUser = await verifyAuthToken(req);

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

// Server-side chat generation endpoint with SSE streaming & Firestore quota enforcement
app.post('/api/chat', chatRateLimiter, async (req, res) => {
  const {
    persona,
    userMessage,
    activeMemories,
    linkGlobal = true,
    history = [],
    stream = true,
    userApiKey
  }: {
    persona: Persona;
    userMessage: string;
    activeMemories: MemoryItem[];
    linkGlobal?: boolean;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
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

  if (!isBYOK && authUser && adminDb) {
    try {
      const userRef = adminDb.collection('users').doc(authUser.uid);
      const userDoc = await userRef.get();
      const userData = userDoc.data();
      currentCount = (userData && typeof userData.messageCount === 'number') ? userData.messageCount : 0;

      if (currentCount >= MAX_DEMO_MESSAGES) {
        res.status(429).json({
          error: `Demo limit reached (${MAX_DEMO_MESSAGES}/${MAX_DEMO_MESSAGES} messages used). Thank you for testing Memento!`,
          limitReached: true,
          messageCount: currentCount,
          maxMessages: MAX_DEMO_MESSAGES
        });
        return;
      }
    } catch (err) {
      console.warn('Quota check error (continuing gracefully):', err);
    }
  }

  // 2. Determine effective Gemini API Key
  const effectiveKey = (userApiKey && userApiKey.trim().length > 0) ? userApiKey.trim() : apiKey.trim();
  const systemInstruction = buildContextPrompt(persona, activeMemories || [], linkGlobal);

  // Helper to record successful message count in Firestore
  const recordMessageSuccess = async () => {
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
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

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
    const recentHistory = (history || []).slice(-6);
    for (const msg of recentHistory) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }]
      });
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
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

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

// Background endpoint for Automatic AI Fact Extraction (Does NOT consume demo message quota)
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
EXISTING KNOWN MEMORIES (DO NOT RE-EXTRACT OR DUPLICATE):
${existingMemories.length > 0 ? existingMemories.map((m: string, i: number) => `${i + 1}. ${m}`).join('\n') : '(None)'}

EXTRACTION RULES:
1. ONLY extract information about the USER (their preferences, tools, background, constraints, current projects).
2. DO NOT extract transient conversational questions, greetings, generic statements (e.g. "What is an API?", "Hello", "Thanks", "I have a question").
3. DO NOT duplicate any existing known memory.
4. If no new long-term facts/preferences are present in the user's message, return {"facts": []}.
5. Allowed categories:
   - 'stack': languages, frameworks, databases, tools, hardware
   - 'preference': code style, formatting, response length, tone
   - 'constraint': negative rules ("never do X", "no seafood", "budget limit")
   - 'project': project name, roadmap, upcoming milestones, deadlines
   - 'fact': personal bio, location, company, role
   - 'instruction': persistent procedural instructions
6. Format output strictly as JSON with this schema:
{
  "facts": [
    {
      "content": "Short declarative statement of fact (e.g. 'Prefers TypeScript over plain JavaScript')",
      "category": "stack" | "project" | "preference" | "constraint" | "fact" | "instruction",
      "tags": ["relevant", "keywords"]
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
      const validFacts = extractedJson.facts.filter((f: ExtractedFact) => {
        if (!f || !f.content || typeof f.content !== 'string') return false;
        const trimmed = f.content.trim();
        if (trimmed.length < 4) return false;
        return !existingLower.has(trimmed.toLowerCase());
      });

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

// Setup Live API WebSocket bridge on /api/live
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const host = request.headers.host || 'localhost:3000';
  const pathname = new URL(request.url || '', `http://${host}`).pathname;
  if (pathname === '/api/live' || pathname === '/live') {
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

// Mount Vite middleware in development, or serve production build in production
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const port = process.env.PORT || 3000;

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

  server.listen(port, () => {
    console.log(`Memento Server running on port ${port} (mode: ${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Memento server:', err);
  process.exit(1);
});
