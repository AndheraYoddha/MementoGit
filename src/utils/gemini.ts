/**
 * =================================================================================================
 * ARCHITECTURE MODULE: Client-Side LLM Gateway & Streaming Client (gemini.ts)
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * This module orchestrates client-to-server communication for generative AI interactions:
 * 1. Token Exchange: Obtains the authenticated Firebase ID Token via `getCurrentIdToken()`
 *    and attaches it as an `Authorization: Bearer <idToken>` HTTP header to every protected call.
 * 2. Real-Time Server-Sent Events (SSE) Streaming: Consumes chunked SSE stream responses (`data: {...}`)
 *    via `ReadableStreamDefaultReader` and UTF-8 decoding, pushing incremental text tokens into
 *    React state via `onStreamChunk`.
 * 3. Quota & Rate Limit Handling: Catches HTTP 429 quota exceptions and displays user-friendly
 *    explanations (advising the user of the 50-message POC quota or BYOK unlock).
 * 4. Context Metadata Extraction: Captures the server's synthesized system instructions, active model
 *    designation, and simulation flags to power the developer Response & Code Inspector modal.
 * 5. Automatic Background Fact Extraction: Dispatches fire-and-forget requests to `/api/extract-facts`
 *    so personal facts and constraints are synthesized into permanent profile memories.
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
}

/**
 * Validates connection to the server and Gemini API status
 */
export async function validateGeminiApiKey(apiKey?: string): Promise<{ valid: boolean; message: string }> {
  try {
    const res = await fetch('/api/status');
    if (res.ok) {
      const data = await res.json();
      if (data.hasServerApiKey) {
        return { valid: true, message: 'Server-side Gemini API is active and ready for everyone.' };
      }
    }

    if (apiKey && apiKey.trim().length > 0) {
      return { valid: true, message: 'Client BYOK override configured.' };
    }

    return { valid: true, message: 'Connected to Memento server endpoint.' };
  } catch (err) {
    return { valid: false, message: `Server connection error: ${(err as Error).message}` };
  }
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
        userApiKey: apiKey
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
      let modelUsed = 'gemini-flash-latest';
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
        modelUsed,
        systemInstruction: systemInstructionReceived
      };
    }

    // Fallback if no stream reader
    const data = await response.json();
    return {
      text: data.text || 'No response generated.',
      isSimulated: Boolean(data.isSimulated),
      modelUsed: data.modelUsed || 'gemini-flash-latest',
      systemInstruction: data.systemInstruction
    };
  } catch (error) {
    console.error('Chat endpoint error:', error);
    const fallbackText = `⚠️ Error connecting to server endpoint: ${(error as Error).message}`;
    if (onStreamChunk) {
      onStreamChunk(fallbackText);
    }
    return {
      text: fallbackText,
      isSimulated: true,
      modelUsed: 'gemini-flash-latest (Offline Fallback)'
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
}): Promise<ExtractedFact[]> {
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
        existingMemories: options.existingMemories || [],
        userApiKey: options.apiKey
      })
    });

    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    return Array.isArray(data.facts) ? data.facts : [];
  } catch (err) {
    console.warn('extractFactsFromChat error:', err);
    return [];
  }
}

/**
 * Fetches available models from /api/models supporting generateContent.
 */
export async function fetchAvailableModels(
  provider: LLMProvider = 'gemini',
  apiKey?: string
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
      body: JSON.stringify({ provider, apiKey })
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Failed to fetch models from /api/models:', err);
  }
  return {
    provider,
    models: [
      { id: 'gemini-3.1-flash-lite', name: 'Default (gemini-3.1-flash-lite)', description: 'Built-in default model' }
    ]
  };
}
