/**
 * ============================================================================
 * Memento — Core Type Definitions & Domain Contracts
 * Tagline: "Re-live your memories through a different lens"
 * ============================================================================
 * 
 * Domain Overview:
 * This module defines the foundational TypeScript contracts used across both the
 * React frontend and Node.js backend:
 * 
 * 1. Memory Isolation Model:
 *    - `MemoryItem`: Atomic knowledge unit tagged with a semantic `MemoryCategory`.
 *      Strictly scoped by `personaId` to ensure total isolation between workspaces.
 *    - `MemoryCategory`: 'stack' | 'project' | 'preference' | 'constraint' | 'fact' | 'instruction'.
 * 
 * 2. Multi-Profile Workspaces:
 *    - `Profile`: User-defined workspace identity (e.g. "Personal", "Work & Code").
 *    - `Persona`: Active conversational runtime configuration containing system prompts,
 *      accent themes, and contextual starter prompts synthesized from the profile.
 * 
 * 3. Multi-Provider BYOK Gateway:
 *    - `LLMProvider`: 'gemini' | 'claude' | 'gpt' | 'grok' | 'kimi' | 'custom'.
 *    - `BYOKSettings` / `AppSettings`: User configuration for API keys, custom base URLs,
 *      and active model selections.
 *    - `AvailableModel`: Discovered model descriptor for UI model selectors.
 * 
 * 4. Conversational History & Telemetry:
 *    - `ChatMessage`: Chat turn with applied memory audit trails and generation telemetry.
 *    - `ConversationThread`: Profile-scoped conversation thread persisted in Firestore.
 *    - `ExtractedFact` / `ExtractionTelemetry`: Structured output from background fact extraction.
 * ============================================================================
 */

export type PersonaAccent = 'cyan' | 'purple' | 'emerald' | 'amber';

/**
 * Semantic category assigned to each memory fact:
 * - `stack`: Technical libraries, tools, frameworks, programming languages
 * - `project`: Active initiatives, repositories, deliverables, milestones
 * - `preference`: Communication tone, length, formatting, workflow preferences
 * - `constraint`: Negative rules, dietary/medical restrictions, forbidden styles
 * - `fact`: Personal attributes, timezone, schedules, static truths
 * - `instruction`: Explicit standing orders for assistant behavior
 */
export type MemoryCategory = 'stack' | 'project' | 'preference' | 'constraint' | 'fact' | 'instruction';

/**
 * Supported LLM providers in Memento V3:
 * - `gemini`: Google Gemini via official @google/genai SDK
 * - `claude`: Anthropic Claude via Messages API
 * - `gpt`: OpenAI via Chat Completions API
 * - `grok`: xAI Grok via OpenAI-compatible endpoint
 * - `kimi`: Moonshot AI Kimi via OpenAI-compatible endpoint
 * - `custom`: Arbitrary OpenAI-compatible endpoints (OpenRouter, DeepSeek, Groq, Ollama, etc.)
 */
export type LLMProvider = 'gemini' | 'claude' | 'gpt' | 'grok' | 'kimi' | 'custom';

/**
 * An isolated memory item belonging to a specific workspace profile.
 */
export interface MemoryItem {
  id: string;
  personaId: string; // Scoped profile ID (e.g. 'prof_default_personal', 'work_code') or 'global'
  category: MemoryCategory;
  content: string;
  isPinned?: boolean;
  createdAt: string;
  updatedAt?: string;
  tags?: string[];
}

export interface Persona {
  id: string;
  name: string;
  title: string;
  emoji: string;
  accent: PersonaAccent;
  badgeLabel: string;
  description: string;
  mockFact: string;
  systemPrompt: string;
  suggestedPrompts: string[];
}

export interface Profile {
  id: string;
  name: string;
  emoji: string;
  createdAt: string;
  description?: string;
  color?: string;
}

export const POC_MAX_PROFILES = 2;

export interface ExtractedFact {
  content: string;
  category: MemoryCategory;
  tags?: string[];
  replacesContent?: string | null;
}

export interface ExtractionTelemetry {
  extractedFacts?: ExtractedFact[];
  extractionSource?: string;
  extractionModel?: string;
  extractionWarning?: string | null;
}

export interface ChatMessage {
  id: string;
  personaId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  appliedMemories?: string[];
  modelUsed?: string;
  systemInstruction?: string;
  extractionTelemetry?: ExtractionTelemetry;
  generationDetails?: {
    model: string;
    temperature: number;
    topP: number;
    userPrompt: string;
    systemInstruction: string;
    injectedMemories: string[];
    historyCount: number;
    useConversationHistory?: boolean;
    extractionTelemetry?: ExtractionTelemetry;
  };
}

export interface PersonaConversation {
  id: string;
  personaId: string;
  title: string;
  createdAt: string;
  messages: ChatMessage[];
}

export interface ConversationThread {
  id: string;
  profileId: string;
  title: string;
  createdAt: string;
  updatedAt?: string;
  messages: ChatMessage[];
}

export interface BYOKSettings {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  customBaseUrl?: string;
}

export interface AppSettings {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  geminiApiKey: string; // backward compatibility with existing UI
  linkGlobalMemory: boolean;
  activePersonaId?: string;
  useConversationHistory?: boolean;
  customBaseUrl?: string;
}

export interface AvailableModel {
  id: string;
  name: string;
  description?: string;
  provider?: LLMProvider;
}
