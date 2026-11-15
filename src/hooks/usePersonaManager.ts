/**
 * ============================================================================
 * Memento AI — State Orchestration, Profile Scoping & Memory Synchronization
 * ============================================================================
 * 
 * Architecture Overview:
 * `usePersonaManager` is the master custom hook orchestrating the client-side state of Memento:
 * 
 * 1. Multi-Profile Workspaces & Auto-Provisioning:
 *    - On first launch, if no profiles exist in local storage, automatically seeds the default
 *      "Personal" profile (`DEFAULT_INITIAL_PROFILE`).
 *    - Enforces the strict Proof-of-Concept limit: `POC_MAX_PROFILES = 2` (Users can add 1 extra
 *      isolated workspace, e.g., "Work & Code" or "Creative Writing").
 *    - Handles profile selection, inline renaming (✎), and cascading deletion (deleting a profile
 *      safely purges its isolated memories and conversations).
 * 
 * 2. Strict Memory Isolation:
 *    - Filters the global memory array (`memories`) through `getMemoriesForPersona()` so that
 *      only facts belonging to the active profile's ID are passed to Gemini during chat.
 *    - Prevents cross-profile memory leakage between independent workspaces.
 * 
 * 3. Real-Time Chat & Automatic AI Fact Extraction:
 *    - Sends prompts to `/api/chat` via Server-Sent Events (SSE) streaming.
 *    - Attaches comprehensive generation metadata (`generationDetails`) to each message for
 *      the Developer Code Inspector modal.
 *    - In the background, triggers `extractFactsFromChat()` without blocking chat streaming.
 *    - When new facts/preferences are learned, immediately commits them to the profile's
 *      Memory Bank state (`setMemories`) without requiring a page reload, and surfaces a floating notification.
 * ============================================================================
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Persona,
  Profile,
  MemoryItem,
  ChatMessage,
  AppSettings,
  POC_MAX_PROFILES,
  ExtractedFact
} from '../types';
import {
  profileToPersona,
  getMemoriesForPersona,
  validateAndParseMemoryJson,
  buildContextPrompt
} from '../lib/personaLogic';
import { sendChatMessage, extractFactsFromChat } from '../utils/gemini';
import { fetchUserQuota } from '../lib/firebaseConfig';

const STORAGE_KEYS = {
  PROFILES: 'memento_profiles_poc_v1',
  ACTIVE_PROFILE_ID: 'memento_active_profile_id',
  MEMORIES: 'memento_memories',
  SETTINGS: 'memento_settings',
  CHATS_PREFIX: 'memento_chat_'
};

const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  model: 'gemini-1.5-flash',
  linkGlobalMemory: false,
  activePersonaId: ''
};

const DEFAULT_INITIAL_PROFILE: Profile = {
  id: 'prof_default_personal',
  name: 'Personal',
  emoji: '👤',
  createdAt: '2026-01-01T00:00:00.000Z',
  description: 'Default personal memory workspace'
};

const FALLBACK_PERSONA: Persona = {
  id: 'default',
  name: 'Memento',
  title: 'Memory Companion',
  emoji: '🧠',
  accent: 'purple',
  badgeLabel: 'Memento',
  description: 'Re-live your memories through a different lens',
  mockFact: 'Clean Slate Profile',
  systemPrompt: 'You are Memento. Re-live your memories through a different lens.',
  suggestedPrompts: [
    'How do profile memories work in Memento?',
    'Help me brainstorm ideas for this profile',
    'Summarize our conversation'
  ]
};

export function usePersonaManager() {
  // Dynamic user profiles (Auto-provisions Default "Personal" profile if empty)
  const [profiles, setProfiles] = useState<Profile[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.PROFILES);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Profiles read failed:', e);
    }
    return [DEFAULT_INITIAL_PROFILE];
  });

  // Active Profile ID: defaults to Default Profile on launch
  const [activeProfileId, setActiveProfileIdState] = useState<string | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
      if (stored) return stored;
    } catch {
      // ignore
    }
    return DEFAULT_INITIAL_PROFILE.id;
  });

  const [memories, setMemories] = useState<MemoryItem[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.MEMORIES);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Memories read failed:', e);
    }
    return [];
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (stored) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
      }
    } catch (e) {
      console.warn('Settings read failed:', e);
    }
    return DEFAULT_SETTINGS;
  });

  const [conversations, setConversations] = useState<Record<string, ChatMessage[]>>(() => {
    const loaded: Record<string, ChatMessage[]> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(STORAGE_KEYS.CHATS_PREFIX)) {
          const profileId = key.replace(STORAGE_KEYS.CHATS_PREFIX, '');
          const val = localStorage.getItem(key);
          if (val) {
            loaded[profileId] = JSON.parse(val);
          }
        }
      }
    } catch (e) {
      console.warn('Conversations load failed:', e);
    }
    return loaded;
  });

  const [isSending, setIsSending] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [isMemoryDrawerOpen, setIsMemoryDrawerOpen] = useState(false);
  const [isContextDrawerOpen, setIsContextDrawerOpen] = useState(false);
  const [isBYOKModalOpen, setIsBYOKModalOpen] = useState(false);
  const [hasServerKey, setHasServerKey] = useState(true);
  const [autoLearnedNotice, setAutoLearnedNotice] = useState<{
    profileName: string;
    facts: ExtractedFact[];
  } | null>(null);

  const clearAutoLearnedNotice = useCallback(() => {
    setAutoLearnedNotice(null);
  }, []);

  // Firestore-backed user demo message quota
  const [userQuota, setUserQuota] = useState<{
    authenticated: boolean;
    messageCount: number;
    maxMessages: number;
    remaining: number;
    limitReached: boolean;
  }>({
    authenticated: false,
    messageCount: 0,
    maxMessages: 50,
    remaining: 50,
    limitReached: false
  });

  const refreshUserQuota = useCallback(async () => {
    try {
      const quota = await fetchUserQuota();
      setUserQuota(quota);
      return quota;
    } catch {
      return null;
    }
  }, []);

  // Check server-side Gemini API status and user quota on mount
  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((data) => {
        if (data && data.hasServerApiKey !== undefined) {
          setHasServerKey(data.hasServerApiKey);
        }
      })
      .catch(() => {});

    refreshUserQuota();
  }, [refreshUserQuota]);

  // Ensure default profile always exists if deleted
  useEffect(() => {
    if (profiles.length === 0) {
      setProfiles([DEFAULT_INITIAL_PROFILE]);
      setActiveProfileIdState(DEFAULT_INITIAL_PROFILE.id);
    }
  }, [profiles]);

  // Save profiles
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
    } catch (e) {
      console.warn('Failed to save profiles:', e);
    }
  }, [profiles]);

  // Save active profile ID (or remove if null)
  useEffect(() => {
    try {
      if (activeProfileId) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, activeProfileId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
      }
    } catch (e) {
      console.warn('Failed to save active profile ID:', e);
    }
  }, [activeProfileId]);

  // Save memories
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.MEMORIES, JSON.stringify(memories));
    } catch (e) {
      console.warn('Failed to save memories:', e);
    }
  }, [memories]);

  // Save settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings:', e);
    }
  }, [settings]);

  // Active profile object
  const activeProfile = useMemo(() => {
    if (!activeProfileId) return null;
    return profiles.find((p) => p.id === activeProfileId) || null;
  }, [profiles, activeProfileId]);

  // Map active profile to Persona interface for ChatWorkspace and memory compatibility
  const activePersona = useMemo<Persona>(() => {
    if (activeProfile) {
      return profileToPersona(activeProfile);
    }
    return FALLBACK_PERSONA;
  }, [activeProfile]);

  // Auto-reset activeProfileId if profile was deleted
  useEffect(() => {
    if (activeProfileId && !profiles.some((p) => p.id === activeProfileId)) {
      setActiveProfileIdState(profiles[0]?.id || null);
    }
  }, [profiles, activeProfileId]);

  const saveConversation = useCallback((profileId: string, msgs: ChatMessage[]) => {
    setConversations((prev) => ({
      ...prev,
      [profileId]: msgs
    }));
    try {
      localStorage.setItem(STORAGE_KEYS.CHATS_PREFIX + profileId, JSON.stringify(msgs));
    } catch (e) {
      console.warn('Failed to save conversation:', e);
    }
  }, []);

  // Filter memories strictly for active profile
  const activePersonaMemories = useMemo(() => {
    if (!activeProfileId) return [];
    return getMemoriesForPersona(memories, activeProfileId, settings.linkGlobalMemory);
  }, [memories, activeProfileId, settings.linkGlobalMemory]);

  const personaIsolatedMemoryCount = useMemo(() => {
    if (!activeProfileId) return 0;
    return memories.filter((m) => m.personaId === activeProfileId).length;
  }, [memories, activeProfileId]);

  const getProfileMemoryCount = useCallback((profileId: string) => {
    return memories.filter((m) => m.personaId === profileId).length;
  }, [memories]);

  const currentMessages = useMemo(() => {
    if (!activeProfileId) return [];
    return conversations[activeProfileId] || [];
  }, [conversations, activeProfileId]);

  // Navigation handlers
  const selectProfile = useCallback((profileId: string | null) => {
    setActiveProfileIdState(profileId);
    setStreamingText(null);
  }, []);

  // Profile CRUD operations (enforcing strictly max 2 for PoC)
  const createProfile = useCallback((name: string, emoji: string = '👤') => {
    const trimmed = name.trim();
    if (!trimmed) return null;

    if (profiles.length >= POC_MAX_PROFILES) {
      return null;
    }

    const newProfile: Profile = {
      id: `prof_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      emoji: emoji || '👤',
      createdAt: new Date().toISOString(),
      description: `Personal workspace for ${trimmed}`
    };

    setProfiles((prev) => [...prev, newProfile]);
    return newProfile;
  }, [profiles.length]);

  const renameProfile = useCallback((id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;

    setProfiles((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p))
    );
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    setMemories((prev) => prev.filter((m) => m.personaId !== id));
    try {
      localStorage.removeItem(STORAGE_KEYS.CHATS_PREFIX + id);
    } catch {
      // Safe ignore
    }
    if (activeProfileId === id) {
      setActiveProfileIdState(null);
    }
  }, [activeProfileId]);

  const addMemory = useCallback((newMem: Omit<MemoryItem, 'id' | 'createdAt'>) => {
    const created: MemoryItem = {
      ...newMem,
      id: `mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString()
    };
    setMemories((prev) => [created, ...prev]);
    return created;
  }, []);

  const updateMemory = useCallback((id: string, updates: Partial<MemoryItem>) => {
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...updates, updatedAt: new Date().toISOString() } : m))
    );
  }, []);

  const deleteMemory = useCallback((id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const togglePinMemory = useCallback((id: string) => {
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, isPinned: !m.isPinned } : m))
    );
  }, []);

  const toggleLinkGlobalMemory = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      linkGlobalMemory: !prev.linkGlobalMemory
    }));
  }, []);

  const updateSettings = useCallback((newSettings: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...newSettings
    }));
  }, []);

  const clearCurrentChat = useCallback(() => {
    if (activeProfileId) {
      saveConversation(activeProfileId, []);
    }
  }, [activeProfileId, saveConversation]);

  const exportMemoriesJson = useCallback((target: 'current' | 'all' = 'current') => {
    const exportData = target === 'current'
      ? {
          profile: activePersona.name,
          profileId: activePersona.id,
          exportedAt: new Date().toISOString(),
          memories: memories.filter((m) => m.personaId === activePersona.id || m.personaId === 'global')
        }
      : {
          app: 'Memento',
          exportedAt: new Date().toISOString(),
          memories
        };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `memento-${target === 'current' ? activePersona.id : 'all'}-memories-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [activePersona, memories]);

  const importMemoriesJson = useCallback(async (file: File): Promise<{ success: boolean; count?: number; error?: string }> => {
    try {
      const text = await file.text();
      const validation = validateAndParseMemoryJson(text);
      if (!validation.success || !validation.data) {
        return { success: false, error: validation.error || 'Failed to parse JSON file' };
      }

      const importedItems = validation.data.map((item) => ({
        ...item,
        personaId: activeProfileId || item.personaId
      }));

      setMemories((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const newUnique = importedItems.filter((m) => !existingIds.has(m.id));
        return [...newUnique, ...prev];
      });

      return { success: true, count: importedItems.length };
    } catch (err) {
      return { success: false, error: (err as Error).message };
    }
  }, [activeProfileId]);

  const resetMemoriesToDefault = useCallback(() => {
    if (activeProfileId) {
      setMemories((prev) => prev.filter((m) => m.personaId !== activeProfileId));
    } else {
      setMemories([]);
    }
  }, [activeProfileId]);

  const sendMessage = useCallback(async (userContent: string) => {
    if (!userContent.trim() || isSending || !activeProfileId) return;

    // Check if demo quota is exhausted before proceeding
    if (userQuota.limitReached) {
      const limitMsg: ChatMessage = {
        id: `ast_limit_${Date.now()}`,
        personaId: activeProfileId,
        role: 'assistant',
        content: `⚠️ Demo limit reached (${userQuota.maxMessages}/${userQuota.maxMessages} messages used). Thank you for testing Memento!`,
        timestamp: new Date().toISOString()
      };
      saveConversation(activeProfileId, [...(conversations[activeProfileId] || []), limitMsg]);
      return;
    }

    const trimmed = userContent.trim();
    const userMsgId = `user_${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      personaId: activeProfileId,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString()
    };

    const updatedWithUser = [...(conversations[activeProfileId] || []), userMsg];
    saveConversation(activeProfileId, updatedWithUser);

    setIsSending(true);
    setStreamingText('');

    const injectedMemories = getMemoriesForPersona(
      memories,
      activeProfileId,
      settings.linkGlobalMemory
    );
    const appliedMemoryTitles = injectedMemories.map((m) => m.content);

    try {
      let accumulatedStreaming = '';

      const result = await sendChatMessage({
        persona: activePersona,
        userMessage: trimmed,
        activeMemories: injectedMemories,
        apiKey: settings.geminiApiKey,
        model: settings.model,
        linkGlobal: settings.linkGlobalMemory,
        history: updatedWithUser.map((m) => ({ role: m.role, content: m.content })),
        onStreamChunk: (chunk) => {
          accumulatedStreaming += chunk;
          setStreamingText(accumulatedStreaming);
        }
      });

      const localSystemPrompt = buildContextPrompt(
        activePersona,
        injectedMemories,
        settings.linkGlobalMemory
      );

      const effectiveSystemInstruction = result.systemInstruction || localSystemPrompt;

      const assistantMsg: ChatMessage = {
        id: `ast_${Date.now()}`,
        personaId: activeProfileId,
        role: 'assistant',
        content: result.text,
        timestamp: new Date().toISOString(),
        appliedMemories: appliedMemoryTitles,
        modelUsed: result.modelUsed,
        systemInstruction: effectiveSystemInstruction,
        generationDetails: {
          model: result.modelUsed,
          temperature: 0.7,
          topP: 0.95,
          userPrompt: trimmed,
          systemInstruction: effectiveSystemInstruction,
          injectedMemories: appliedMemoryTitles,
          historyCount: updatedWithUser.length
        }
      };

      const finalMessages = [...updatedWithUser, assistantMsg];
      saveConversation(activeProfileId, finalMessages);
      refreshUserQuota();

      // Option B: Background Automatic AI Fact Extraction
      const currentProfileId = activeProfileId;
      const currentProfileName = activeProfile?.name || 'Current Profile';
      (async () => {
        try {
          const extracted = await extractFactsFromChat({
            userMessage: trimmed,
            assistantResponse: result.text,
            existingMemories: memories
              .filter((m) => m.personaId === currentProfileId || m.personaId === 'global')
              .map((m) => m.content),
            apiKey: settings.geminiApiKey
          });

          if (extracted && extracted.length > 0) {
            const newMemories: MemoryItem[] = extracted.map((fact) => ({
              id: `mem_auto_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              personaId: currentProfileId,
              category: fact.category || 'fact',
              content: fact.content,
              isPinned: false,
              tags: [...(fact.tags || []), 'auto-learned'],
              createdAt: new Date().toISOString()
            }));

            setMemories((prev) => [...newMemories, ...prev]);
            setAutoLearnedNotice({
              profileName: currentProfileName,
              facts: extracted
            });
          }
        } catch (extErr) {
          console.warn('Background fact extraction failed:', extErr);
        }
      })();
    } catch (err) {
      console.error('Send message failed:', err);
      const errMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        personaId: activeProfileId,
        role: 'assistant',
        content: `⚠️ ${(err as Error).message}`,
        timestamp: new Date().toISOString()
      };
      saveConversation(activeProfileId, [...updatedWithUser, errMsg]);
      refreshUserQuota();
    } finally {
      setIsSending(false);
      setStreamingText(null);
    }
  }, [
    activeProfileId,
    activePersona,
    conversations,
    isSending,
    memories,
    saveConversation,
    settings.geminiApiKey,
    settings.linkGlobalMemory,
    settings.model,
    userQuota.limitReached,
    userQuota.maxMessages,
    refreshUserQuota
  ]);

  return {
    profiles,
    activeProfile,
    activeProfileId,
    activePersona,
    selectProfile,
    createProfile,
    renameProfile,
    deleteProfile,
    getProfileMemoryCount,
    memories,
    activePersonaMemories,
    personaIsolatedMemoryCount,
    addMemory,
    updateMemory,
    deleteMemory,
    togglePinMemory,
    toggleLinkGlobalMemory,
    exportMemoriesJson,
    importMemoriesJson,
    resetMemoriesToDefault,
    settings,
    updateSettings,
    messages: currentMessages,
    sendMessage,
    clearCurrentChat,
    isSending,
    streamingText,
    isMemoryDrawerOpen,
    setIsMemoryDrawerOpen,
    isContextDrawerOpen,
    setIsContextDrawerOpen,
    isBYOKModalOpen,
    setIsBYOKModalOpen,
    hasServerKey,
    maxProfiles: POC_MAX_PROFILES,
    userQuota,
    refreshUserQuota,
    autoLearnedNotice,
    clearAutoLearnedNotice
  };
}
