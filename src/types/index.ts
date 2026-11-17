export type PersonaAccent = 'cyan' | 'purple' | 'emerald' | 'amber';

export type MemoryCategory = 'stack' | 'project' | 'preference' | 'constraint' | 'fact' | 'instruction';

export type LLMProvider = 'gemini' | 'claude' | 'gpt' | 'grok' | 'kimi';

export interface MemoryItem {
  id: string;
  personaId: string; // persona id or 'global'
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

export interface ChatMessage {
  id: string;
  personaId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  appliedMemories?: string[];
  modelUsed?: string;
  systemInstruction?: string;
  generationDetails?: {
    model: string;
    temperature: number;
    topP: number;
    userPrompt: string;
    systemInstruction: string;
    injectedMemories: string[];
    historyCount: number;
    useConversationHistory?: boolean;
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
}

export interface AppSettings {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  geminiApiKey: string; // backward compatibility with existing UI
  linkGlobalMemory: boolean;
  activePersonaId?: string;
  useConversationHistory?: boolean;
}

export interface AvailableModel {
  id: string;
  name: string;
  description?: string;
  provider?: LLMProvider;
}
