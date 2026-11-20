/**
 * =================================================================================================
 * Memento — Client-Side LLM Gateway & Multi-Provider Streaming Client (gemini.ts)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * This module orchestrates client-to-server communication for generative AI interactions:
 * 1. Secure Token Exchange: Obtains the authenticated Firebase ID Token via `getCurrentIdToken()`
 *    and attaches it as an `Authorization: Bearer <idToken>` HTTP header to every protected call.
 * 2. Multi-Provider BYOK Transport: Forwards `provider`, `apiKey`, `customBaseUrl`, and `model` to
 *    `POST /api/chat` to dispatch across Gemini, Claude, GPT, Grok, Kimi, or custom endpoints.
 * 3. Real-Time Server-Sent Events (SSE) Streaming: Consumes chunked SSE stream responses (`data: {...}`)
 *    via `ReadableStreamDefaultReader` and UTF-8 decoding, pushing incremental text tokens into
 *    React state via `onStreamChunk`.
 * 4. Dynamic Model Discovery & Key Validation: Queries `POST /api/models` to discover provider models
 *    in real time and validate credentials via `validateProviderApiKey()`.
 * 5. Single-Call BYOK Fact Extraction (`extractFactsFromChat`): Dispatches fire-and-forget background
 *    requests to `/api/extract-facts` using ONLY the Firebase auth header and conversation turns.
 *    User BYOK keys are strictly omitted so the user is never billed for memory extraction.
 * 6. Quota & Rate Limit Handling: Catches HTTP 429 quota exceptions and displays user-friendly
 *    explanations (advising the user of the 50-message demo quota or BYOK unlock).
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * All interfaces, payload schemas, SSE parsing formats, and error handling paths remain intact.
 * =================================================================================================
 */

import { Persona, MemoryItem, ExtractedFact, AvailableModel, LLMProvider } from '../types';
import { getCurrentIdToken } from '../lib/firebaseConfig';

export interface SendMessageOptions {
  persona: Persona;
  userMessage: string;
  activeMemories: MemoryItem[];
  apiKey?: string;
  model?: string;
  provider?: LLMProvider;
  customBaseUrl?: string;
  linkGlobal?: boolean;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  useConversationHistory?: boolean;
  onStreamChunk?: (chunkText: string) => void;
}

export interface SendMessageResult {
  text: string;
  isSimulated: boolean;
  modelUsed: string;
  systemInstruction?: string;
  isError?: boolean;
}

export interface FactExtractionResult {
  facts: ExtractedFact[];
  source?: string;
  modelUsed?: string;
  warning?: string | null;
}

/**
 * Validates connection to the server and provider API status
 */
export async function validateProviderApiKey(
  provider: LLMProvider = 'gemini',
  apiKey?: string,
  customBaseUrl?: string
): Promise<{ valid: boolean; message: string; models?: AvailableModel[] }> {
  const trimmed = apiKey?.trim();
  if (!trimmed) {
    return { valid: false, message: `Please enter a ${provider.toUpperCase()} API key to validate.` };
  }

  try {
    const res = await fetchAvailableModels(provider, trimmed, customBaseUrl);
    if (res && Array.isArray(res.models) && res.models.length > 0) {
      if (provider === 'gemini') {
        const isUnlocked = res.models.some((m) => m.id !== 'gemini-3.1-flash-lite' || (m.description && !m.description.includes('Locked')));
        if (!isUnlocked) {
          return { valid: false, message: 'No chat-compatible models returned for this API key.' };
        }
      }
      return {
        valid: true,
        message: `Key verified with ${provider.toUpperCase()} (${res.models.length} models available).`,
        models: res.models
      };
    }
    return { valid: false, message: `No chat-compatible models returned for ${provider.toUpperCase()}.` };
  } catch (err) {
    return { valid: false, message: `API Key validation failed: ${(err as Error).message}` };
  }
}

/**
 * Validates connection to the server and Gemini API status (backward-compatible wrapper)
 */
export async function validateGeminiApiKey(apiKey?: string): Promise<{ valid: boolean; message: string; models?: AvailableModel[] }> {
  return validateProviderApiKey('gemini', apiKey);
}

/**
 * Checks if the server or client has an active Gemini key configured
 */
export async function checkServerKeyStatus(): Promise<boolean> {
  try {
    const res = await fetch('/api/status');
    if (res.ok) {
      const data = await res.json();
      return Boolean(data.hasServerApiKey);
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Sends a message to the server-side Gemini endpoint with real-time SSE streaming.
 * 
 * PROTOCOL & SECURITY FLOW:
 * 1. Token Attachment: Fetches Firebase ID token via `getCurrentIdToken()` and injects
 *    `Authorization: Bearer <token>`.
 * 2. Payload Transport: Dispatches active persona profile, conversation history, and isolated memories.
 * 3. SSE Stream Processing:
 *    - Reads raw bytes chunk-by-chunk via `response.body.getReader()`.
 *    - Splits chunks on SSE double-newline boundaries (`\n\n`).
 *    - Parses lines prefixed with `data: ` into JSON objects.
 *    - Fires `onStreamChunk(chunkText)` callback to update React state smoothly in real time.
 * 4. Completion & Inspector Payloads:
 *    - When `data.done` arrives, captures `systemInstruction` and `modelUsed` to fuel
 *      the Developer Code Inspector modal.
 * 5. Error & 429 Quota Propagation:
 *    - Surfaces HTTP 429 quota exhaustion or backend error details cleanly to the chat transcript.
 */
export async function sendChatMessage(options: SendMessageOptions): Promise<SendMessageResult> {
  const {
    persona,
    userMessage,
    activeMemories,
    apiKey,
    history = [],
    onStreamChunk
  } = options;

  try {
    const idToken = await getCurrentIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        persona,
        userMessage,
        activeMemories,
        linkGlobal: false,
        history,
        useConversationHistory: options.useConversationHistory ?? false,
        stream: true,
        userApiKey: apiKey,
        model: options.model,
        provider: options.provider || 'gemini',
        customBaseUrl: options.customBaseUrl
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.error || `Server responded with HTTP ${response.status}`);
    }

    // Process Server-Sent Events (SSE) stream
    if (response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let accumulatedText = '';
      let isSimulated = false;
      let isError = false;
      let modelUsed = options.model || 'gemini-2.5-flash';
      let systemInstructionReceived: string | undefined = undefined;
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            try {
              const data = JSON.parse(trimmed.slice(6));
              if (data.chunk) {
                accumulatedText += data.chunk;
                if (onStreamChunk) {
                  onStreamChunk(data.chunk);
                }
              }
              if (data.done) {
                if (data.isSimulated !== undefined) isSimulated = data.isSimulated;
                if (data.isError !== undefined) isError = Boolean(data.isError);
                if (data.modelUsed) modelUsed = data.modelUsed;
                if (data.systemInstruction) systemInstructionReceived = data.systemInstruction;
                if (data.fullText && !accumulatedText) {
                  accumulatedText = data.fullText;
                }
              }
            } catch (err) {
              console.warn('Failed to parse SSE line:', line, err);
            }
          }
        }
      }

      return {
        text: accumulatedText.trim(),
        isSimulated,
        isError,
        modelUsed,
        systemInstruction: systemInstructionReceived
      };
    }

    // Fallback if no stream reader
    const data = await response.json();
    return {
      text: data.text || 'No response generated.',
      isSimulated: Boolean(data.isSimulated),
      isError: Boolean(data.isError),
      modelUsed: data.modelUsed || options.model || 'gemini-2.5-flash',
      systemInstruction: data.systemInstruction
    };
  } catch (error) {
    console.error('Chat endpoint error:', error);
    const rawMsg = (error as Error).message || 'Failed to connect to chat endpoint';
    const fallbackText = rawMsg.startsWith('⚠️') ? rawMsg : `⚠️ Error connecting to server endpoint: ${rawMsg}`;
    if (onStreamChunk) {
      onStreamChunk(fallbackText);
    }
    return {
      text: fallbackText,
      isSimulated: false,
      isError: true,
      modelUsed: options.model || 'gemini-2.5-flash'
    };
  }
}

/**
 * Creates a client connection to the server-side Gemini Live API WebSocket endpoint
 */
export function createLiveApiSession(callbacks: {
  onAudio?: (base64Audio: string) => void;
  onInterrupted?: () => void;
  onError?: (errorMsg: string) => void;
  onClose?: () => void;
}) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/api/live`;
  const socket = new WebSocket(wsUrl);

  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.audio && callbacks.onAudio) {
        callbacks.onAudio(data.audio);
      }
      if (data.interrupted && callbacks.onInterrupted) {
        callbacks.onInterrupted();
      }
      if (data.error && callbacks.onError) {
        callbacks.onError(data.error);
      }
    } catch (e) {
      console.error('Error handling WebSocket message:', e);
    }
  };

  socket.onerror = () => {
    if (callbacks.onError) callbacks.onError('WebSocket connection to Live API failed');
  };

  socket.onclose = () => {
    if (callbacks.onClose) callbacks.onClose();
  };

  return {
    sendAudio: (base64Pcm: string) => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ audio: base64Pcm }));
      }
    },
    sendText: (text: string) => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ text }));
      }
    },
    close: () => socket.close()
  };
}

/**
 * Calls the background fact extraction endpoint (`/api/extract-facts`) to discover permanent facts,
 * technical stack constraints, and preferences revealed in the user's conversation.
 * 
 * SCOPING & QUOTA CHARACTERISTICS:
 * - Scoped strictly to the active profile's memory bank: facts are associated only with the current `profileId`.
 * - Zero Quota Impact: This endpoint performs asynchronous inference using lightweight flash models and
 *   does NOT increment the user's 50-message demo quota counter.
 * - Fails Safely: Returns an empty array `[]` on network glitches or rate limits without interrupting the chat UI.
 */
export async function extractFactsFromChat(options: {
  userMessage: string;
  assistantResponse?: string;
  existingMemories?: string[];
  apiKey?: string;
  model?: string;
}): Promise<FactExtractionResult> {
  try {
    const idToken = await getCurrentIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }

    const response = await fetch('/api/extract-facts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userMessage: options.userMessage,
        assistantResponse: options.assistantResponse,
        existingMemories: options.existingMemories || []
      })
    });

    if (!response.ok) {
      return { facts: [], source: 'error', warning: `HTTP ${response.status}` };
    }

    const data = await response.json();
    return {
      facts: Array.isArray(data.facts) ? data.facts : [],
      source: data.source || 'ai',
      modelUsed: data.modelUsed,
      warning: data.warning || null
    };
  } catch (err) {
    console.warn('extractFactsFromChat error:', err);
    return { facts: [], source: 'error', warning: (err as Error).message };
  }
}

/**
 * Fetches available models from /api/models supporting generateContent.
 */
export async function fetchAvailableModels(
  provider: LLMProvider = 'gemini',
  apiKey?: string,
  customBaseUrl?: string
): Promise<{ provider: LLMProvider; models: AvailableModel[] }> {
  try {
    const idToken = await getCurrentIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }
    const res = await fetch('/api/models', {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider, apiKey, customBaseUrl })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error || `API returned status ${res.status}`);
    }
    return data;
  } catch (err) {
    console.warn('Failed to fetch models from /api/models:', err);
    throw err;
  }
}
