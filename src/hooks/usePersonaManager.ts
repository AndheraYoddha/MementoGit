/**
 * ============================================================================
 * Memento — State Orchestration, Profile Scoping & Memory Synchronization
 * Tagline: "Re-live your memories through a different lens"
 * ============================================================================
 * 
 * Architecture Overview:
 * `usePersonaManager` is the master custom hook orchestrating the client-side state of Memento:
 * 
 * 1. Multi-Profile Workspaces & Cloud Firestore Synchronization:
 *    - Persists and hydrates all profiles, isolated memories, global memories, and conversation
 *      threads directly in Cloud Firestore (`users/{uid}/profiles/{profileId}`,
 *      `users/{uid}/global_memories`, and `threads` subcollections).
 *    - Provides an `isSyncingData` loading gate on auth state change to prevent empty-fact flashes
 *      after mobile SSO redirects and performs one-time migration of legacy localStorage data.
 *    - Fetches user message quota via `GET /api/status` immediately on mount/login for instant
 *      accurate count display (e.g. 8/50 or 18/50) instead of 0/50.
 * 
 * 2. Pure Memento Mode (Zero Ghost Memory):
 *    - Defaults chat generation to `useConversationHistory: false`, injecting only the active
 *      profile's Memento facts in `systemInstruction` plus the user's current prompt.
 * 
 * 3. Multi-Provider BYOK Orchestration:
 *    - Manages active provider selection (`gemini`, `claude`, `gpt`, `grok`, `kimi`, `custom`),
 *      per-provider API keys, custom base URLs, and dynamically discovered model catalogs.
 *    - Forwards active provider credentials and custom endpoints to client transport (`sendChatMessage`).
 * 
 * 4. Single-Call BYOK Billing Contract:
 *    - Memento guarantees that BYOK users are only billed for their primary chat turn.
 *    - `extractFactsFromChat` is called without user BYOK keys or custom endpoints, delegating
 *      background memory extraction to Memento's server-side Gemini key.
 * 
 * 5. Dedicated Cloud Memory Refresh & Secure JSON Import:
 *    - `refreshMemoriesFromCloud()` re-fetches Cloud Firestore memories without deleting local state.
 *    - JSON Import reassigns items to the active profile ID with fresh unique IDs for instant display.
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
  ExtractedFact,
  LLMProvider,
  AvailableModel,
  ExtractionTelemetry
} from '../types';
import {
  profileToPersona,
  getMemoriesForPersona,
  validateAndParseMemoryJson,
  buildContextPrompt,
  selectBestModel
} from '../lib/personaLogic';
import { sendChatMessage, extractFactsFromChat, fetchAvailableModels } from '../utils/gemini';
import { fetchUserQuota, auth, onAuthStateChanged, type AppUser, getStoredMockUser } from '../lib/firebaseConfig';
import {
  DEFAULT_INITIAL_PROFILE,
  hydrateUserFirestoreData,
  saveProfileDoc,
  deleteProfileDoc,
  saveMemoryDoc,
  deleteMemoryDoc,
  saveThreadDoc,
  deleteThreadDoc,
  fetchCloudMemories
} from '../lib/firestoreSync';
import { ConversationThread } from '../types';

const STORAGE_KEYS = {
  ACTIVE_PROFILE_ID: 'memento_active_profile_id',
  SETTINGS: 'memento_settings'
};

const DEFAULT_SETTINGS: AppSettings = {
  provider: 'gemini',
  apiKey: '',
  geminiApiKey: '',
  model: 'gemini-3.1-flash-lite',
  linkGlobalMemory: false,
  activePersonaId: '',
  useConversationHistory: false,
  customBaseUrl: 'https://openrouter.ai/api/v1'
};

const DEFAULT_LOCKED_MODEL: AvailableModel = {
  id: 'gemini-3.1-flash-lite',
  name: 'Default (gemini-3.1-flash-lite)',
  description: 'Built-in default model',
  provider: 'gemini'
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

export function usePersonaManager(userOverride?: AppUser | null) {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => userOverride || getStoredMockUser());
  const [isSyncingData, setIsSyncingData] = useState<boolean>(true);

  // Dynamic user profiles (Hydrated from Firestore)
  const [profiles, setProfiles] = useState<Profile[]>([DEFAULT_INITIAL_PROFILE]);

  // Active Profile ID
  const [activeProfileId, setActiveProfileIdState] = useState<string | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
      if (stored) return stored;
    } catch {
      // ignore
    }
    return DEFAULT_INITIAL_PROFILE.id;
  });

  const [memories, setMemories] = useState<MemoryItem[]>([]);

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (stored) {
        const parsed = JSON.parse(stored);
        const hasCustomKey = Boolean((parsed.apiKey && parsed.apiKey.trim()) || (parsed.geminiApiKey && parsed.geminiApiKey.trim()));
        const rawModel = parsed.model;
        const provider: LLMProvider = parsed.provider || 'gemini';
        let safeModel = rawModel;
        if (provider === 'gemini') {
          safeModel = (rawModel && rawModel !== 'gemini-flash' && rawModel.trim() !== '')
            ? rawModel
            : (hasCustomKey ? 'gemini-2.5-flash' : 'gemini-3.1-flash-lite');
        } else {
          safeModel = rawModel && rawModel.trim() !== '' ? rawModel : '';
        }
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          provider,
          apiKey: parsed.apiKey || parsed.geminiApiKey || '',
          geminiApiKey: parsed.geminiApiKey || parsed.apiKey || '',
          model: safeModel,
          customBaseUrl: parsed.customBaseUrl || 'https://openrouter.ai/api/v1',
          linkGlobalMemory: false,
          useConversationHistory: Boolean(parsed.useConversationHistory)
        };
      }
    } catch (e) {
      console.warn('Settings read failed:', e);
    }
    return DEFAULT_SETTINGS;
  });

  const [conversations, setConversations] = useState<Record<string, ChatMessage[]>>({});
  const [threads, setThreads] = useState<Record<string, ConversationThread[]>>({});
  const [activeThreadId, setActiveThreadId] = useState<string>('main');

  const [isSending, setIsSending] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [isMemoryDrawerOpen, setIsMemoryDrawerOpen] = useState(false);
  const [isContextDrawerOpen, setIsContextDrawerOpen] = useState(false);
  const [isBYOKModalOpen, setIsBYOKModalOpen] = useState(false);
  const [hasServerKey, setHasServerKey] = useState(true);
  const [availableModels, setAvailableModels] = useState<AvailableModel[]>([
    {
      id: 'gemini-3.1-flash-lite',
      name: 'Default (gemini-3.1-flash-lite)',
      description: 'Built-in default model',
      provider: 'gemini'
    }
  ]);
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

  // Listen for Firebase Auth state changes & trigger initial hydration
  useEffect(() => {
    if (userOverride !== undefined) {
      setCurrentUser(userOverride);
    }
    if (!auth) {
      setIsSyncingData(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const appUser: AppUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Memento User',
          photoURL: fbUser.photoURL,
          isMockUser: false
        };
        setCurrentUser(appUser);
        setIsSyncingData(true);

        // Fetch quota immediately on mount/login so count displays accurately right away
        refreshUserQuota();

        // Hydrate all user data from Firestore
        try {
          const hydrated = await hydrateUserFirestoreData(fbUser.uid);
          setProfiles(hydrated.profiles);
          setMemories(hydrated.memories);
          setConversations(hydrated.conversations);
          if (hydrated.threads) {
            setThreads(hydrated.threads);
          }

          // Restore or pick active profile
          const storedProfileId = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
          if (storedProfileId && hydrated.profiles.some((p) => p.id === storedProfileId)) {
            setActiveProfileIdState(storedProfileId);
          } else if (hydrated.profiles.length > 0) {
            setActiveProfileIdState(hydrated.profiles[0].id);
          }
        } catch (err) {
          console.error('Initial Firestore hydration failed:', err);
        } finally {
          setIsSyncingData(false);
        }
      } else {
        setCurrentUser(null);
        setIsSyncingData(false);
        setProfiles([DEFAULT_INITIAL_PROFILE]);
        setMemories([]);
        setConversations({});
        setThreads({});
        setAutoLearnedNotice(null);
        setActiveProfileIdState(DEFAULT_INITIAL_PROFILE.id);
        try {
          localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
        } catch {
          // ignore
        }
      }
    });

    return () => unsubscribe();
  }, [userOverride, refreshUserQuota]);

  // Check server-side Gemini API status and initial quota
  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((data) => {
        if (data && data.hasServerApiKey !== undefined) {
          setHasServerKey(data.hasServerApiKey);
        }
        if (data && typeof data.messageCount === 'number') {
          setUserQuota((prev) => ({
            ...prev,
            messageCount: data.messageCount,
            maxMessages: data.maxMessages || 50,
            remaining: data.remaining || Math.max(0, 50 - data.messageCount),
            limitReached: data.messageCount >= (data.maxMessages || 50)
          }));
        }
      })
      .catch(() => {});

    refreshUserQuota();
  }, [refreshUserQuota]);

  // Discover models for active provider (locked to default unless custom key is provided)
  const loadModels = useCallback(async (provider: LLMProvider = 'gemini', key?: string, customBaseUrl?: string) => {
    const trimmedKey = key?.trim();
    if (!trimmedKey) {
      if (provider === 'gemini') {
        setAvailableModels([DEFAULT_LOCKED_MODEL]);
      } else {
        setAvailableModels([]);
      }
      return;
    }
    try {
      const res = await fetchAvailableModels(provider, trimmedKey, customBaseUrl);
      if (res && Array.isArray(res.models)) {
        setAvailableModels(res.models);
        setSettings((prev) => {
          const hasKey = Boolean((prev.apiKey && prev.apiKey.trim()) || (prev.geminiApiKey && prev.geminiApiKey.trim()));
          if (!hasKey) return prev;
          const current = prev.model;
          if (!current || current === 'gemini-flash' || current.trim() === '' || !res.models.some((m) => m.id === current)) {
            const nextModel = selectBestModel(res.models, current, provider);
            return { ...prev, model: nextModel };
          }
          return prev;
        });
      }
    } catch (e) {
      console.warn('loadModels error:', e);
    }
  }, []);

  useEffect(() => {
    loadModels(settings.provider, settings.apiKey || settings.geminiApiKey, settings.customBaseUrl);
  }, [loadModels, settings.provider, settings.apiKey, settings.geminiApiKey, settings.customBaseUrl]);

  // Ensure default profile exists if array is empty
  useEffect(() => {
    if (profiles.length === 0) {
      setProfiles([DEFAULT_INITIAL_PROFILE]);
      setActiveProfileIdState(DEFAULT_INITIAL_PROFILE.id);
    }
  }, [profiles]);

  // Save active profile ID to localStorage for local session caching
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

  // Map active profile to Persona interface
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

  const activeProfileThreads = useMemo<ConversationThread[]>(() => {
    if (!activeProfileId) return [];
    const list = threads[activeProfileId];
    if (list && list.length > 0) return list;
    return [{
      id: 'main',
      profileId: activeProfileId,
      title: 'Main Chat',
      createdAt: new Date().toISOString(),
      messages: conversations[activeProfileId] || []
    }];
  }, [threads, activeProfileId, conversations]);

  const currentMessages = useMemo(() => {
    if (!activeProfileId) return [];
    const thread = activeProfileThreads.find((t) => t.id === activeThreadId);
    if (thread) return thread.messages;
    return activeProfileThreads[0]?.messages || conversations[activeProfileId] || [];
  }, [activeProfileThreads, activeThreadId, activeProfileId, conversations]);

  const selectThread = useCallback((threadId: string) => {
    setActiveThreadId(threadId);
    setStreamingText(null);
  }, []);

  const createThread = useCallback((title?: string) => {
    if (!activeProfileId) return 'main';
    const newId = `thread_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newThread: ConversationThread = {
      id: newId,
      profileId: activeProfileId,
      title: title || 'New Chat',
      createdAt: new Date().toISOString(),
      messages: []
    };

    setThreads((prev) => ({
      ...prev,
      [activeProfileId]: [newThread, ...(prev[activeProfileId] || [])]
    }));
    setActiveThreadId(newId);
    setStreamingText(null);

    if (currentUser?.uid) {
      saveThreadDoc(currentUser.uid, activeProfileId, [], newId, newThread.title).catch((e) =>
        console.warn('Failed to save new thread:', e)
      );
    }

    return newId;
  }, [activeProfileId, currentUser]);

  const deleteThread = useCallback((threadId: string) => {
    if (!activeProfileId) return;

    setThreads((prev) => {
      const current = prev[activeProfileId] || [];
      const filtered = current.filter((t) => t.id !== threadId);
      const remaining = filtered.length > 0 ? filtered : [{
        id: 'main',
        profileId: activeProfileId,
        title: 'Main Chat',
        createdAt: new Date().toISOString(),
        messages: []
      }];
      if (activeThreadId === threadId) {
        setActiveThreadId(remaining[0].id);
      }
      return {
        ...prev,
        [activeProfileId]: remaining
      };
    });

    if (currentUser?.uid) {
      deleteThreadDoc(currentUser.uid, activeProfileId, threadId).catch((e) =>
        console.warn('Failed to delete thread from Firestore:', e)
      );
    }
  }, [activeProfileId, activeThreadId, currentUser]);

  // Persist conversation thread to Firestore with optimistic state update
  const saveConversation = useCallback((profileId: string, msgs: ChatMessage[], threadId: string = activeThreadId, title?: string) => {
    setConversations((prev) => ({
      ...prev,
      [profileId]: msgs
    }));

    setThreads((prev) => {
      const currentList = prev[profileId] || [];
      const existingIdx = currentList.findIndex((t) => t.id === threadId);
      if (existingIdx !== -1) {
        const updated = [...currentList];
        updated[existingIdx] = {
          ...updated[existingIdx],
          messages: msgs,
          title: title || updated[existingIdx].title,
          updatedAt: new Date().toISOString()
        };
        return { ...prev, [profileId]: updated };
      } else {
        const newThread: ConversationThread = {
          id: threadId,
          profileId,
          title: title || 'New Chat',
          createdAt: new Date().toISOString(),
          messages: msgs,
          updatedAt: new Date().toISOString()
        };
        return { ...prev, [profileId]: [newThread, ...currentList] };
      }
    });

    if (currentUser?.uid) {
      saveThreadDoc(currentUser.uid, profileId, msgs, threadId, title).catch((e) =>
        console.warn('Failed to save thread to Firestore:', e)
      );
    }
  }, [currentUser, activeThreadId]);

  // Filter memories strictly for active profile (100% strict profile isolation)
  const activePersonaMemories = useMemo(() => {
    if (!activeProfileId) return [];
    return getMemoriesForPersona(memories, activeProfileId);
  }, [memories, activeProfileId]);

  const personaIsolatedMemoryCount = useMemo(() => {
    if (!activeProfileId) return 0;
    return memories.filter((m) => m.personaId === activeProfileId).length;
  }, [memories, activeProfileId]);

  const getProfileMemoryCount = useCallback((profileId: string) => {
    return memories.filter((m) => m.personaId === profileId).length;
  }, [memories]);

  // Navigation handlers
  const selectProfile = useCallback((profileId: string | null) => {
    setActiveProfileIdState(profileId);
    setActiveThreadId('main');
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

    if (currentUser?.uid) {
      saveProfileDoc(currentUser.uid, newProfile).catch((e) =>
        console.warn('Failed to save profile to Firestore:', e)
      );
    }

    return newProfile;
  }, [profiles.length, currentUser]);

  const renameProfile = useCallback((id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;

    setProfiles((prev) => {
      const updated = prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p));
      const target = updated.find((p) => p.id === id);
      if (target && currentUser?.uid) {
        saveProfileDoc(currentUser.uid, target).catch((e) =>
          console.warn('Failed to update profile in Firestore:', e)
        );
      }
      return updated;
    });
  }, [currentUser]);

  const deleteProfile = useCallback((id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    setMemories((prev) => prev.filter((m) => m.personaId !== id));
    if (activeProfileId === id) {
      setActiveProfileIdState(null);
    }
    if (currentUser?.uid) {
      deleteProfileDoc(currentUser.uid, id).catch((e) =>
        console.warn('Failed to delete profile from Firestore:', e)
      );
    }
  }, [activeProfileId, currentUser]);

  const addMemory = useCallback((newMem: Omit<MemoryItem, 'id' | 'createdAt'>) => {
    const created: MemoryItem = {
      ...newMem,
      id: `mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString()
    };
    setMemories((prev) => [created, ...prev]);

    if (currentUser?.uid) {
      saveMemoryDoc(currentUser.uid, created).catch((e) =>
        console.warn('Failed to save memory to Firestore:', e)
      );
    }

    return created;
  }, [currentUser]);

  const updateMemory = useCallback((id: string, updates: Partial<MemoryItem>) => {
    setMemories((prev) => {
      const updated = prev.map((m) =>
        m.id === id ? { ...m, ...updates, updatedAt: new Date().toISOString() } : m
      );
      const target = updated.find((m) => m.id === id);
      if (target && currentUser?.uid) {
        saveMemoryDoc(currentUser.uid, target).catch((e) =>
          console.warn('Failed to update memory in Firestore:', e)
        );
      }
      return updated;
    });
  }, [currentUser]);

  const deleteMemory = useCallback((id: string) => {
    setMemories((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target && currentUser?.uid) {
        deleteMemoryDoc(currentUser.uid, target).catch((e) =>
          console.warn('Failed to delete memory from Firestore:', e)
        );
      }
      return prev.filter((m) => m.id !== id);
    });
  }, [currentUser]);

  const togglePinMemory = useCallback((id: string) => {
    setMemories((prev) => {
      const updated = prev.map((m) =>
        m.id === id ? { ...m, isPinned: !m.isPinned, updatedAt: new Date().toISOString() } : m
      );
      const target = updated.find((m) => m.id === id);
      if (target && currentUser?.uid) {
        saveMemoryDoc(currentUser.uid, target).catch((e) =>
          console.warn('Failed to toggle pin memory in Firestore:', e)
        );
      }
      return updated;
    });
  }, [currentUser]);

  const toggleLinkGlobalMemory = useCallback(() => {
    // No-op: Global shared memory is disabled for 100% strict profile isolation
  }, []);

  const updateSettings = useCallback((newSettings: Partial<AppSettings>) => {
    setSettings((prev) => {
      const merged = { ...prev, ...newSettings };
      if (newSettings.apiKey !== undefined && newSettings.geminiApiKey === undefined) {
        merged.geminiApiKey = newSettings.apiKey;
      } else if (newSettings.geminiApiKey !== undefined && newSettings.apiKey === undefined) {
        merged.apiKey = newSettings.geminiApiKey;
      }
      const hasKey = Boolean((merged.apiKey && merged.apiKey.trim()) || (merged.geminiApiKey && merged.geminiApiKey.trim()));
      if (hasKey) {
        if (!merged.model || merged.model === 'gemini-flash' || merged.model.trim() === '') {
          merged.model = selectBestModel(availableModels, merged.model, merged.provider);
        }
      } else {
        if (merged.provider === 'gemini') {
          merged.model = 'gemini-3.1-flash-lite';
        }
      }
      return merged;
    });
  }, [availableModels]);

  const clearCurrentChat = useCallback(() => {
    if (activeProfileId) {
      saveConversation(activeProfileId, [], activeThreadId);
    }
  }, [activeProfileId, activeThreadId, saveConversation]);

  // Re-fetches memories from Cloud Firestore without deleting active records
  const refreshMemoriesFromCloud = useCallback(async () => {
    if (!currentUser?.uid) return;
    try {
      const profileIds = profiles.map((p) => p.id);
      const cloudMemories = await fetchCloudMemories(currentUser.uid, profileIds);

      if (cloudMemories.length > 0) {
        setMemories((prev) => {
          const map = new Map<string, MemoryItem>();
          // Preserve all existing records in active state
          for (const m of prev) {
            map.set(m.id, m);
          }
          // Merge in cloud memories
          for (const cm of cloudMemories) {
            map.set(cm.id, cm);
          }
          return Array.from(map.values());
        });
      }
    } catch (err) {
      console.warn('Failed to refresh memories from cloud:', err);
    }
  }, [currentUser, profiles]);

  const exportMemoriesJson = useCallback((target: 'current' | 'all' = 'current') => {
    const exportData = target === 'current'
      ? {
          profile: activePersona.name,
          profileId: activePersona.id,
          exportedAt: new Date().toISOString(),
          memories: memories.filter((m) => m.personaId === activePersona.id)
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
      const validation = validateAndParseMemoryJson(text, activeProfileId || undefined);
      if (!validation.success || !validation.data) {
        return { success: false, error: validation.error || 'Failed to parse JSON file' };
      }

      // Reassign every imported item's personaId to the active profile ID and give fresh unique ID
      const targetId = activeProfileId || DEFAULT_INITIAL_PROFILE.id;
      const importedItems: MemoryItem[] = validation.data.map((item) => ({
        ...item,
        id: `mem_imp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        personaId: targetId
      }));

      setMemories((prev) => [...importedItems, ...prev]);

      if (currentUser?.uid) {
        for (const item of importedItems) {
          saveMemoryDoc(currentUser.uid, item).catch((e) =>
            console.warn('Failed to persist imported memory to Firestore:', e)
          );
        }
      }

      return { success: true, count: importedItems.length };
    } catch (err) {
      return { success: false, error: (err as Error).message };
    }
  }, [activeProfileId, currentUser]);

  const resetMemoriesToDefault = useCallback(() => {
    if (activeProfileId) {
      const toDelete = memories.filter((m) => m.personaId === activeProfileId);
      setMemories((prev) => prev.filter((m) => m.personaId !== activeProfileId));
      if (currentUser?.uid) {
        for (const m of toDelete) {
          deleteMemoryDoc(currentUser.uid, m).catch((e) => console.warn(e));
        }
      }
    }
  }, [activeProfileId, memories, currentUser]);

  const sendMessage = useCallback(async (userContent: string) => {
    if (!userContent.trim() || isSending || !activeProfileId) return;

    // Check if demo quota is exhausted before proceeding
    if (userQuota.limitReached && !settings.apiKey && !settings.geminiApiKey) {
      const limitMsg: ChatMessage = {
        id: `ast_limit_${Date.now()}`,
        personaId: activeProfileId,
        role: 'assistant',
        content: `⚠️ Demo limit reached (${userQuota.maxMessages}/${userQuota.maxMessages} messages used). Thank you for testing Memento! Enter your personal API key in BYOK settings to continue unlimited.`,
        timestamp: new Date().toISOString()
      };
      saveConversation(activeProfileId, [...currentMessages, limitMsg], activeThreadId);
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

    const activeThread = activeProfileThreads.find((t) => t.id === activeThreadId);
    const isFirstMessage = (activeThread?.messages.length || 0) === 0;
    let threadTitle = activeThread?.title;
    if (isFirstMessage && (!threadTitle || threadTitle === 'Main Chat' || threadTitle === 'New Chat')) {
      threadTitle = trimmed.length > 28 ? trimmed.slice(0, 28) + '...' : trimmed;
    }

    const updatedWithUser = [...currentMessages, userMsg];
    saveConversation(activeProfileId, updatedWithUser, activeThreadId, threadTitle);

    setIsSending(true);
    setStreamingText('');

    const injectedMemories = getMemoriesForPersona(
      memories,
      activeProfileId
    );
    const appliedMemoryTitles = injectedMemories.map((m) => m.content);

    try {
      let accumulatedStreaming = '';

      const effectiveProvider = settings.provider || 'gemini';
      const effectiveApiKey = (settings.apiKey && settings.apiKey.trim()) || (effectiveProvider === 'gemini' ? settings.geminiApiKey?.trim() || '' : '');
      const effectiveModel = effectiveProvider === 'gemini'
        ? (effectiveApiKey ? (settings.model || 'gemini-2.5-flash') : 'gemini-3.5-flash-lite')
        : settings.model;

      const result = await sendChatMessage({
        persona: activePersona,
        userMessage: trimmed,
        activeMemories: injectedMemories,
        apiKey: effectiveApiKey,
        model: effectiveModel,
        provider: effectiveProvider,
        customBaseUrl: settings.customBaseUrl,
        linkGlobal: false,
        history: updatedWithUser.map((m) => ({ role: m.role, content: m.content })),
        useConversationHistory: settings.useConversationHistory ?? false,
        onStreamChunk: (chunk) => {
          accumulatedStreaming += chunk;
          setStreamingText(accumulatedStreaming);
        }
      });

      const localSystemPrompt = buildContextPrompt(
        activePersona,
        injectedMemories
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
          historyCount: (settings.useConversationHistory ?? false) ? updatedWithUser.length : 1,
          useConversationHistory: settings.useConversationHistory ?? false
        }
      };

      const finalMessages = [...updatedWithUser, assistantMsg];
      saveConversation(activeProfileId, finalMessages, activeThreadId, threadTitle);
      refreshUserQuota();

      // Skip background automatic fact extraction if chat response was an error
      if (result.isError) {
        return;
      }

      // Background Automatic AI Fact Extraction
      const currentProfileId = activeProfileId;
      const currentProfileName = activeProfile?.name || 'Current Profile';
      (async () => {
        try {
          const extractionResult = await extractFactsFromChat({
            userMessage: trimmed,
            assistantResponse: result.text,
            existingMemories: memories
              .filter((m) => m.personaId === currentProfileId)
              .map((m) => m.content)
          });

          const extracted = extractionResult.facts;
          const telemetry: ExtractionTelemetry = {
            extractedFacts: extracted,
            extractionSource: extractionResult.source,
            extractionModel: extractionResult.modelUsed,
            extractionWarning: extractionResult.warning
          };

          // Save extraction telemetry onto the assistant message
          setConversations((prev) => {
            const list = prev[currentProfileId] || [];
            const idx = list.findIndex((m) => m.id === assistantMsg.id);
            if (idx === -1) return prev;
            const updated = [...list];
            updated[idx] = {
              ...updated[idx],
              extractionTelemetry: telemetry,
              generationDetails: updated[idx].generationDetails ? {
                ...updated[idx].generationDetails!,
                extractionTelemetry: telemetry
              } : undefined
            };
            return { ...prev, [currentProfileId]: updated };
          });

          if (extracted && extracted.length > 0) {
            setMemories((prev) => {
              const currentMemories = [...prev];
              const newlyCreated: MemoryItem[] = [];

              for (const fact of extracted) {
                // If fact specifies a superseding replacement of an existing memory
                if (fact.replacesContent) {
                  const targetIndex = currentMemories.findIndex(
                    (m) =>
                      m.personaId === currentProfileId &&
                      (m.content.toLowerCase().includes(fact.replacesContent!.toLowerCase().trim()) ||
                       fact.replacesContent!.toLowerCase().trim().includes(m.content.toLowerCase()))
                  );

                  if (targetIndex !== -1) {
                    const updatedItem: MemoryItem = {
                      ...currentMemories[targetIndex],
                      content: fact.content,
                      category: fact.category || currentMemories[targetIndex].category,
                      tags: [...(fact.tags || []), 'auto-learned', 'updated'],
                      updatedAt: new Date().toISOString()
                    };
                    currentMemories[targetIndex] = updatedItem;
                    if (currentUser?.uid) {
                      saveMemoryDoc(currentUser.uid, updatedItem).catch((e) => console.warn(e));
                    }
                    continue;
                  }
                }

                // If not replacing or target not found, append as new memory
                const newMem: MemoryItem = {
                  id: `mem_auto_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  personaId: currentProfileId,
                  category: fact.category || 'fact',
                  content: fact.content,
                  isPinned: false,
                  tags: [...(fact.tags || []), 'auto-learned'],
                  createdAt: new Date().toISOString()
                };
                newlyCreated.push(newMem);
                if (currentUser?.uid) {
                  saveMemoryDoc(currentUser.uid, newMem).catch((e) => console.warn(e));
                }
              }

              return [...newlyCreated, ...currentMemories];
            });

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
    currentMessages,
    activeProfileThreads,
    activeThreadId,
    isSending,
    memories,
    saveConversation,
    settings.provider,
    settings.apiKey,
    settings.geminiApiKey,
    settings.model,
    settings.customBaseUrl,
    settings.useConversationHistory,
    userQuota.limitReached,
    userQuota.maxMessages,
    refreshUserQuota,
    currentUser,
    activeProfile?.name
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
    refreshMemoriesFromCloud,
    settings,
    updateSettings,
    messages: currentMessages,
    threads: activeProfileThreads,
    activeThreadId,
    selectThread,
    createThread,
    deleteThread,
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
    clearAutoLearnedNotice,
    isSyncingData,
    availableModels,
    loadModels
  };
}
