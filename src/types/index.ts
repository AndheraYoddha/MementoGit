export type PersonaAccent = 'cyan' | 'purple' | 'emerald' | 'amber';

export type MemoryCategory = 'stack' | 'project' | 'preference' | 'constraint' | 'fact' | 'instruction';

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
  };
}

export interface PersonaConversation {
  id: string;
  personaId: string;
  title: string;
  createdAt: string;
  messages: ChatMessage[];
}

export interface AppSettings {
  geminiApiKey: string;
  model: 'gemini-1.5-flash' | 'gemini-2.5-flash' | 'gemini-1.5-pro';
  linkGlobalMemory: boolean;
  activePersonaId: string;
}
