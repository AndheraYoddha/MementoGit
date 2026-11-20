/**
 * ============================================================================
 * Memento — Multi-Provider BYOK Gateway & Streaming Engine
 * Tagline: "Re-live your memories through a different lens"
 * ============================================================================
 * 
 * Architecture & Design Overview:
 * Standalone gateway module for multi-provider BYOK (Bring Your Own Key) chat.
 * Provides unified abstractions across 5 major AI ecosystems plus custom endpoints:
 * 
 * 1. Provider Coverage:
 *    - `gpt`: OpenAI official API (https://api.openai.com/v1)
 *    - `claude`: Anthropic Messages API (https://api.anthropic.com/v1)
 *    - `grok`: xAI API (https://api.x.ai/v1)
 *    - `kimi`: Moonshot AI API (https://api.moonshot.ai/v1)
 *    - `custom`: User-configured OpenAI-compatible endpoints (OpenRouter, DeepSeek,
 *      Groq, Together, local Ollama/vLLM)
 * 
 * 2. URL Resolution & SSRF Defense (resolveProviderBaseUrl):
 *    - Official provider URLs are hardcoded and immutable; `customBaseUrl` is ignored for them.
 *    - Custom endpoints are validated against:
 *      * Protocol restrictions (HTTPS required; HTTP allowed only for localhost in non-production).
 *      * Cloud metadata endpoints (`metadata.google.internal`, `169.254.169.254`).
 *      * Private RFC-1918 subnets (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16).
 *      * IPv6-mapped IPv4 bypasses (`::ffff:*`).
 *      * Trailing-dot loopback bypasses (`localhost.`).
 *      * Decimal/hex integer literals (`2130706433`, `0x7f000001`).
 *      * Trailing slash normalization to prevent malformed double-slash paths.
 * 
 * 3. Anti-Pivoting via Strict Redirect Policy:
 *    - All outbound fetch requests to custom endpoints enforce `redirect: 'error'`.
 *    - This prevents HTTP 301/302 redirects from bouncing through to cloud metadata
 *      or internal networks after initial host checks pass.
 * 
 * 4. Secret Redaction & Log Hygiene (redactSecrets):
 *    - Sanitizes Google AI keys (`AIza...`), Anthropic/OpenAI/xAI keys (`sk-ant-`, `sk-or-v1-`,
 *      `sk-proj-`, `sk-`, `xai-`), Bearer tokens, and URL credential query parameters.
 *    - Ensures upstream error payloads never echo caller credentials into server logs or clients.
 * 
 * 5. UTF-8 Line-Buffered SSE Streaming:
 *    - Robust chunk decoders buffer incoming bytes across chunk boundaries.
 *    - Handles both Anthropic SSE schemas (`content_block_delta` / `text_delta`) and
 *      OpenAI-compatible schemas (`choices[0].delta.content`), including `[DONE]` termination.
 * 
 * 6. Single-Call BYOK Billing Contract:
 *    - BYOK callers only spend their own API key quota on the primary chat response.
 *    - Background fact extraction (/api/extract-facts) is handled server-side via Memento's
 *      Gemini API key without touching or billing the user's BYOK key.
 * 
 * Zero external Express or React dependencies. Uses Node.js standard built-ins:
 * fetch, URL, TextDecoder, AbortController.
 * ============================================================================
 */

import { LLMProvider, AvailableModel } from '../src/types';

export interface GatewayStreamParams {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  customBaseUrl?: string;
  onChunk: (text: string) => void;
}

/**
 * Checks whether a given hostname targets internal cloud metadata, loopback,
 * or private RFC-1918 / link-local subnets to prevent Server-Side Request Forgery (SSRF).
 */
function isSsrfBlocked(hostname: string, isLocalDevAllowed: boolean): boolean {
  const host = hostname.toLowerCase().trim().replace(/^\[|\]$/g, '');

  // Unconditionally reject cloud metadata and unspecified/IPv6 loopback
  if (host === 'metadata.google.internal' || host === 'metadata') return true;
  if (host === '0.0.0.0' || host === '::1') return true;

  // Reject IPv6-mapped IPv4 addresses (e.g. ::ffff:169.254.169.254, ::ffff:10.0.0.1)
  if (host.startsWith('::ffff:')) return true;

  // Reject trailing-dot loopback bypasses (e.g. localhost.)
  if (host === 'localhost.' || host === '127.0.0.1.') return true;

  // Reject pure-numeric decimal IP literals > 32-bit (octal/hex bypass attempts)
  // A URL parser may resolve "2130706433" (0x7F000001) as 127.0.0.1
  if (/^\d{8,}$/.test(host)) return true;
  if (/^0x[0-9a-f]+$/i.test(host)) return true;

  // In production, reject localhost and loopback ranges
  if (!isLocalDevAllowed) {
    if (host === 'localhost' || host === '127.0.0.1' || host.startsWith('127.')) {
      return true;
    }
  }

  // Link-local: 169.254.0.0/16 or IPv6 fe80::/10
  if (host.startsWith('169.254.') || host.startsWith('fe80:')) {
    return true;
  }

  // RFC-1918 IPv4 Private Ranges:
  // 10.0.0.0/8
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) {
    return true;
  }
  // 192.168.0.0/16
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) {
    return true;
  }
  // 172.16.0.0/12 (172.16.0.0 to 172.31.255.255)
  const match172 = host.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match172) {
    const secondOctet = parseInt(match172[1], 10);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }

  return false;
}

/**
 * Resolves and validates the base URL for a given provider.
 * Enforces strict HTTPS and SSRF defenses for custom endpoints.
 */
export function resolveProviderBaseUrl(
  provider: LLMProvider,
  customBaseUrl?: string
): { ok: true; baseUrl: string } | { ok: false; error: string } {
  // Official provider mappings (hardcoded, ignoring customBaseUrl)
  if (provider === 'gpt') {
    return { ok: true, baseUrl: 'https://api.openai.com/v1' };
  }
  if (provider === 'grok') {
    return { ok: true, baseUrl: 'https://api.x.ai/v1' };
  }
  if (provider === 'kimi') {
    return { ok: true, baseUrl: 'https://api.moonshot.ai/v1' };
  }
  if (provider === 'claude') {
    return { ok: true, baseUrl: 'https://api.anthropic.com/v1' };
  }
  if (provider === 'gemini') {
    return { ok: false, error: 'Gemini provider uses Google GenAI SDK, not base URL gateway.' };
  }

  // Provider is 'custom'
  if (!customBaseUrl || !customBaseUrl.trim()) {
    return { ok: true, baseUrl: 'https://openrouter.ai/api/v1' };
  }

  let parsed: URL;
  try {
    parsed = new URL(customBaseUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid custom API Base URL format.' };
  }

  const isDev = process.env.NODE_ENV !== 'production';
  const isLocalhost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  const isLocalDevAllowed = isDev && isLocalhost;

  // Protocol check: Require https:, only allow http: in development for localhost / 127.0.0.1
  if (parsed.protocol === 'http:') {
    if (!isLocalDevAllowed) {
      return { ok: false, error: 'HTTP is only permitted for localhost or 127.0.0.1 in non-production environments. Use HTTPS.' };
    }
  } else if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Invalid URL protocol. Only HTTPS (or local HTTP in development) is allowed.' };
  }

  // SSRF host blocklist check
  if (isSsrfBlocked(parsed.hostname, isLocalDevAllowed)) {
    return { ok: false, error: 'SSRF protection: Disallowed host or private IP address.' };
  }

  // Strip trailing slashes so concatenating /models or /chat/completions never produces double slashes
  const baseUrl = parsed.toString().replace(/\/+$/, '');
  return { ok: true, baseUrl };
}

/**
 * Sanitizes and masks API keys, bearer tokens, and secrets from error messages and logs.
 */
export function redactSecrets(text: string): string {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/AIza[0-9A-Za-z\-_]{35}/g, 'AIza...[REDACTED]')
    .replace(/\b(?:sk-ant-|sk-or-v1-|sk-proj-|sk-|xai-)[A-Za-z0-9\-_]{12,}\b/g, '[API_KEY_REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/((?:key|token|secret)=)([^\s&]+)/gi, '$1[REDACTED]');
}

/**
 * Extracts and sanitizes upstream API error messages from failed fetch responses.
 */
export async function extractUpstreamError(response: Response, _provider: LLMProvider): Promise<string> {
  try {
    const raw = await response.text();
    try {
      const parsed = JSON.parse(raw);
      const message = parsed?.error?.message || parsed?.message || parsed?.detail;
      if (typeof message === 'string' && message.trim()) {
        return redactSecrets(message.trim());
      }
    } catch {
      // not JSON
    }
    if (raw && raw.trim()) {
      return redactSecrets(raw.trim().slice(0, 300));
    }
  } catch {
    // reading response body failed
  }
  return redactSecrets(`HTTP ${response.status} ${response.statusText || 'Error'}`);
}

/**
 * Queries and returns available chat models for a provider.
 */
export async function discoverProviderModels(params: {
  provider: LLMProvider;
  apiKey: string;
  customBaseUrl?: string;
}): Promise<AvailableModel[]> {
  const { provider, apiKey, customBaseUrl } = params;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    if (provider === 'claude') {
      const res = await fetch('https://api.anthropic.com/v1/models', {
        method: 'GET',
        headers: {
          'x-api-key': apiKey.trim(),
          'anthropic-version': '2023-06-01'
        },
        signal: controller.signal
      });

      if (!res.ok) {
        throw new Error(await extractUpstreamError(res, 'claude'));
      }

      const data = await res.json();
      const rawList: Array<{ id: string; display_name?: string }> = Array.isArray(data?.data) ? data.data : [];

      const parsedModels: AvailableModel[] = rawList.map((m) => ({
        id: m.id,
        name: m.display_name || m.id,
        description: 'Anthropic Claude',
        provider: 'claude'
      }));

      if (parsedModels.length === 0) {
        return [
          { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5', description: 'Anthropic Claude', provider: 'claude' },
          { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', description: 'Anthropic Claude', provider: 'claude' }
        ];
      }

      return parsedModels;
    }

    if (provider === 'gpt' || provider === 'grok' || provider === 'kimi' || provider === 'custom') {
      const resolved = resolveProviderBaseUrl(provider, customBaseUrl);
      if (!resolved.ok) {
        throw new Error(resolved.error);
      }

      const res = await fetch(`${resolved.baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey.trim()}`
        },
        signal: controller.signal,
        redirect: 'error'
      });

      if (!res.ok) {
        throw new Error(await extractUpstreamError(res, provider));
      }

      const data = await res.json();
      const list: any[] = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);

      const NON_CHAT_PATTERNS = [
        'embedding',
        'whisper',
        'tts',
        'dall-e',
        'moderation',
        'realtime',
        'transcribe',
        'audio',
        'sora',
        'imagine-image',
        'imagine-video',
        'video'
      ];

      const chatModels = list.filter((m: any) => {
        const id = String(m?.id || '').toLowerCase();
        if (!id) return false;
        return !NON_CHAT_PATTERNS.some((pattern) => id.includes(pattern));
      });

      chatModels.sort((a: any, b: any) => String(a.id).localeCompare(String(b.id)));

      return chatModels.map((m: any) => ({
        id: m.id,
        name: m.name || m.id,
        description: m.owned_by ? `${provider.toUpperCase()} (${m.owned_by})` : provider.toUpperCase(),
        provider
      }));
    }

    throw new Error(`Unsupported model discovery provider: ${provider}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Streams chat completions from OpenAI-compatible providers (gpt, grok, kimi, custom).
 */
export async function streamOpenAICompatibleChat(
  params: GatewayStreamParams
): Promise<{ fullText: string; modelUsed: string }> {
  const resolved = resolveProviderBaseUrl(params.provider, params.customBaseUrl);
  if (!resolved.ok) {
    throw new Error(resolved.error);
  }

  const baseUrl = resolved.baseUrl;
  const openAiMessages = [
    { role: 'system', content: params.systemInstruction },
    ...params.messages
  ];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${params.apiKey.trim()}`
  };

  if (params.provider === 'custom' && baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://memento-7d7c1.web.app';
    headers['X-Title'] = 'Memento';
  }

  // Header-only connection timeout: aborted only if connection isn't established within 15s
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let res: Response;

  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: params.model,
        messages: openAiMessages,
        stream: true
      }),
      signal: controller.signal,
      redirect: 'error'
    });
  } finally {
    // Clear connection timeout immediately after fetch resolves so stream can run uninhibited
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    throw new Error(await extractUpstreamError(res, params.provider));
  }

  if (!res.body) {
    throw new Error('Response body is null.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  const handleLine = (line: string): boolean => {
    const trimmed = line.replace(/\r$/, '').trim();
    if (!trimmed || trimmed.startsWith(':')) return false;

    if (trimmed.startsWith('data:')) {
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') {
        return true;
      }

      let parsed: any;
      try {
        parsed = JSON.parse(payload);
      } catch {
        return false;
      }

      if (parsed?.error?.message) {
        throw new Error(redactSecrets(parsed.error.message));
      }

      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta.length > 0) {
        fullText += delta;
        params.onChunk(delta);
      }
    }
    return false;
  };

  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
    }

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const isDone = handleLine(line);
      if (isDone) {
        return { fullText, modelUsed: params.model };
      }
    }

    if (done) {
      if (buffer.trim()) {
        const isDone = handleLine(buffer);
        if (isDone) {
          return { fullText, modelUsed: params.model };
        }
      }
      break;
    }
  }

  return { fullText, modelUsed: params.model };
}

/**
 * Streams chat messages from Anthropic Claude API.
 */
export async function streamAnthropicChat(
  params: GatewayStreamParams
): Promise<{ fullText: string; modelUsed: string }> {
  // Normalize messages to satisfy Anthropic alternating-turn contract:
  // 1. Drop leading assistant messages until first message has role 'user'
  let startIndex = 0;
  while (startIndex < params.messages.length && params.messages[startIndex].role === 'assistant') {
    startIndex++;
  }

  // 2. Merge consecutive messages with the same role using '\n\n'
  const normalizedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (let i = startIndex; i < params.messages.length; i++) {
    const msg = params.messages[i];
    const prev = normalizedMessages[normalizedMessages.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n\n${msg.content}`;
    } else {
      normalizedMessages.push({ role: msg.role, content: msg.content });
    }
  }

  if (normalizedMessages.length === 0) {
    normalizedMessages.push({ role: 'user', content: '' });
  }

  // Header-only connection timeout: 15s
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let res: Response;

  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': params.apiKey.trim(),
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: 4096,
        system: params.systemInstruction,
        messages: normalizedMessages,
        stream: true
      }),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    throw new Error(await extractUpstreamError(res, 'claude'));
  }

  if (!res.body) {
    throw new Error('Response body is null.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  const handleLine = (line: string): boolean => {
    const trimmed = line.replace(/\r$/, '').trim();
    if (!trimmed || trimmed.startsWith(':')) return false;

    if (trimmed.startsWith('data:')) {
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') {
        return true;
      }

      let parsed: any;
      try {
        parsed = JSON.parse(payload);
      } catch {
        return false;
      }

      if (parsed?.type === 'content_block_delta' && parsed?.delta?.type === 'text_delta' && typeof parsed.delta.text === 'string') {
        fullText += parsed.delta.text;
        params.onChunk(parsed.delta.text);
      } else if (parsed?.type === 'error') {
        throw new Error(redactSecrets(parsed?.error?.message || 'Anthropic stream error'));
      }
      // Safely ignore thinking_delta, ping, message_start, message_delta, content_block_start, content_block_stop, message_stop
    }
    return false;
  };

  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
    }

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const isDone = handleLine(line);
      if (isDone) {
        return { fullText, modelUsed: params.model };
      }
    }

    if (done) {
      if (buffer.trim()) {
        const isDone = handleLine(buffer);
        if (isDone) {
          return { fullText, modelUsed: params.model };
        }
      }
      break;
    }
  }

  return { fullText, modelUsed: params.model };
}
