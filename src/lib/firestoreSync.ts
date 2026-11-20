/**
 * =================================================================================================
 * Memento — Cloud Firestore Sync Engine (firestoreSync.ts)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 * 
 * PURPOSE & RESPONSIBILITY:
 * Provides robust two-way synchronization between client state and Google Cloud Firestore:
 * 1. Collection Hierarchy:
 *    - Profiles: `users/{uid}/profiles/{profileId}`
 *    - Profile Isolated Memories: `users/{uid}/profiles/{profileId}/memories/{memoryId}`
 *    - Conversation Threads: `users/{uid}/profiles/{profileId}/threads/{threadId}`
 *    - Global Shared Memories: `users/{uid}/global_memories/{memoryId}`
 * 2. Legacy Migration (`migrateLegacyDataToFirestore`):
 *    - Automatically migrates legacy browser localStorage records to Firestore on initial login,
 *      ensuring desktop, tablet, and mobile browsers remain seamlessly synchronized.
 * 3. Complete Hydration (`hydrateUserFirestoreData`):
 *    - Reads all profile documents, subcollection memories, threads, and global memories upon login.
 * 4. Cascading Cleanup (`deleteProfileDoc`):
 *    - Atomically deletes all memories and conversation threads attached to a profile via Firestore
 *      `writeBatch` before removing the profile document itself.
 * 5. Cloud Refresh (`fetchCloudMemories`):
 *    - Re-fetches memories from Firestore without ever overwriting or deleting active local UI state.
 * =================================================================================================
 */

import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  writeBatch
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { Profile, MemoryItem, ChatMessage, ConversationThread } from '../types';

export const DEFAULT_INITIAL_PROFILE: Profile = {
  id: 'prof_default_personal',
  name: 'Personal',
  emoji: '👤',
  createdAt: '2026-01-01T00:00:00.000Z',
  description: 'Default personal memory workspace'
};

const LEGACY_STORAGE_KEYS = {
  PROFILES: 'memento_profiles_poc_v1',
  ACTIVE_PROFILE_ID: 'memento_active_profile_id',
  MEMORIES: 'memento_memories',
  CHATS_PREFIX: 'memento_chat_'
};

/**
 * Hydrates all profiles, isolated memories, global memories, and conversation threads
 * from Cloud Firestore for the authenticated user.
 */
export async function hydrateUserFirestoreData(uid: string): Promise<{
  profiles: Profile[];
  memories: MemoryItem[];
  conversations: Record<string, ChatMessage[]>;
  threads: Record<string, ConversationThread[]>;
}> {
  if (!db || !uid) {
    const defaultThread: ConversationThread = {
      id: 'main',
      profileId: DEFAULT_INITIAL_PROFILE.id,
      title: 'Main Chat',
      createdAt: new Date().toISOString(),
      messages: []
    };
    return {
      profiles: [DEFAULT_INITIAL_PROFILE],
      memories: [],
      conversations: { [DEFAULT_INITIAL_PROFILE.id]: [] },
      threads: { [DEFAULT_INITIAL_PROFILE.id]: [defaultThread] }
    };
  }

  try {
    // 1. Fetch profiles under users/{uid}/profiles
    const profilesCol = collection(db, 'users', uid, 'profiles');
    const profilesSnap = await getDocs(profilesCol);

    if (profilesSnap.empty) {
      // First login or uninitialized Firestore — perform one-time legacy migration
      return await migrateLegacyDataToFirestore(uid);
    }

    const profiles: Profile[] = [];
    profilesSnap.forEach((docSnap) => {
      const data = docSnap.data();
      profiles.push({
        id: docSnap.id,
        name: data.name || 'Personal',
        emoji: data.emoji || '👤',
        createdAt: data.createdAt || new Date().toISOString(),
        description: data.description || '',
        color: data.color || 'purple'
      });
    });

    // 2. Fetch profile-specific memories and threads for each profile
    const memories: MemoryItem[] = [];
    const conversations: Record<string, ChatMessage[]> = {};
    const threads: Record<string, ConversationThread[]> = {};

    for (const profile of profiles) {
      // Profile memories subcollection: users/{uid}/profiles/{profileId}/memories
      try {
        const memCol = collection(db, 'users', uid, 'profiles', profile.id, 'memories');
        const memSnap = await getDocs(memCol);
        memSnap.forEach((docSnap) => {
          const d = docSnap.data();
          memories.push({
            id: docSnap.id,
            personaId: profile.id,
            category: d.category || 'fact',
            content: d.content || '',
            isPinned: Boolean(d.isPinned),
            createdAt: d.createdAt || new Date().toISOString(),
            updatedAt: d.updatedAt,
            tags: Array.isArray(d.tags) ? d.tags : []
          });
        });
      } catch (err) {
        console.warn(`Could not load memories for profile ${profile.id}:`, err);
      }

      // Threads subcollection: users/{uid}/profiles/{profileId}/threads
      try {
        const threadCol = collection(db, 'users', uid, 'profiles', profile.id, 'threads');
        const threadSnap = await getDocs(threadCol);
        const profileThreads: ConversationThread[] = [];

        if (!threadSnap.empty) {
          threadSnap.forEach((docSnap) => {
            const d = docSnap.data();
            const threadMsgs = Array.isArray(d.messages) ? d.messages : [];
            profileThreads.push({
              id: docSnap.id,
              profileId: profile.id,
              title: d.title || 'Chat',
              createdAt: d.createdAt || new Date().toISOString(),
              updatedAt: d.updatedAt,
              messages: threadMsgs
            });
          });
        }

        if (profileThreads.length === 0) {
          profileThreads.push({
            id: 'main',
            profileId: profile.id,
            title: 'Main Chat',
            createdAt: new Date().toISOString(),
            messages: []
          });
        }

        threads[profile.id] = profileThreads;
        conversations[profile.id] = profileThreads[0]?.messages || [];
      } catch (err) {
        console.warn(`Could not load threads for profile ${profile.id}:`, err);
        threads[profile.id] = [{
          id: 'main',
          profileId: profile.id,
          title: 'Main Chat',
          createdAt: new Date().toISOString(),
          messages: []
        }];
        conversations[profile.id] = [];
      }
    }

    // 3. Fetch global shared memories: users/{uid}/global_memories
    try {
      const globalCol = collection(db, 'users', uid, 'global_memories');
      const globalSnap = await getDocs(globalCol);
      globalSnap.forEach((docSnap) => {
        const d = docSnap.data();
        memories.push({
          id: docSnap.id,
          personaId: 'global',
          category: d.category || 'fact',
          content: d.content || '',
          isPinned: Boolean(d.isPinned),
          createdAt: d.createdAt || new Date().toISOString(),
          updatedAt: d.updatedAt,
          tags: Array.isArray(d.tags) ? d.tags : []
        });
      });
    } catch (err) {
      console.warn('Could not load global_memories:', err);
    }

    // 4. Legacy check: users/{uid}/memories
    try {
      const legacyMemCol = collection(db, 'users', uid, 'memories');
      const legacyMemSnap = await getDocs(legacyMemCol);
      legacyMemSnap.forEach((docSnap) => {
        const d = docSnap.data();
        if (!memories.some((m) => m.id === docSnap.id)) {
          memories.push({
            id: docSnap.id,
            personaId: d.personaId || profiles[0]?.id || 'prof_default_personal',
            category: d.category || 'fact',
            content: d.content || '',
            isPinned: Boolean(d.isPinned),
            createdAt: d.createdAt || new Date().toISOString(),
            updatedAt: d.updatedAt,
            tags: Array.isArray(d.tags) ? d.tags : []
          });
        }
      });
    } catch {
      // Safe ignore
    }

    return {
      profiles: profiles.length > 0 ? profiles : [DEFAULT_INITIAL_PROFILE],
      memories,
      conversations,
      threads
    };
  } catch (err) {
    console.error('Error hydrating Firestore data:', err);
    return {
      profiles: [DEFAULT_INITIAL_PROFILE],
      memories: [],
      conversations: {},
      threads: {}
    };
  }
}

/**
 * Saves a Profile document to Firestore users/{uid}/profiles/{profileId}
 */
export async function saveProfileDoc(uid: string, profile: Profile): Promise<void> {
  if (!db || !uid || !profile?.id) return;
  try {
    const profileRef = doc(db, 'users', uid, 'profiles', profile.id);
    await setDoc(profileRef, {
      id: profile.id,
      name: profile.name,
      emoji: profile.emoji || '👤',
      createdAt: profile.createdAt || new Date().toISOString(),
      description: profile.description || '',
      color: profile.color || 'purple',
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.warn(`Failed to save profile ${profile.id} to Firestore:`, err);
  }
}

/**
 * Deletes a Profile document and its subcollections from Firestore
 */
export async function deleteProfileDoc(uid: string, profileId: string): Promise<void> {
  if (!db || !uid || !profileId) return;
  try {
    // 1. Delete memories subcollection
    const memCol = collection(db, 'users', uid, 'profiles', profileId, 'memories');
    const memSnap = await getDocs(memCol);
    const batch = writeBatch(db);
    memSnap.forEach((d) => batch.delete(d.ref));

    // 2. Delete threads subcollection
    const threadCol = collection(db, 'users', uid, 'profiles', profileId, 'threads');
    const threadSnap = await getDocs(threadCol);
    threadSnap.forEach((d) => batch.delete(d.ref));

    // 3. Delete profile document itself
    const profileRef = doc(db, 'users', uid, 'profiles', profileId);
    batch.delete(profileRef);

    await batch.commit();
  } catch (err) {
    console.warn(`Failed to delete profile ${profileId} from Firestore:`, err);
  }
}

/**
 * Saves a memory item to Firestore.
 * If memory.personaId === 'global', writes to users/{uid}/global_memories/{id}
 * Otherwise writes to users/{uid}/profiles/{personaId}/memories/{id}
 */
export async function saveMemoryDoc(uid: string, memory: MemoryItem): Promise<void> {
  if (!db || !uid || !memory?.id) return;
  try {
    const memData = {
      id: memory.id,
      personaId: memory.personaId,
      category: memory.category,
      content: memory.content,
      isPinned: Boolean(memory.isPinned),
      createdAt: memory.createdAt || new Date().toISOString(),
      updatedAt: memory.updatedAt || new Date().toISOString(),
      tags: memory.tags || []
    };

    if (memory.personaId === 'global') {
      const globalRef = doc(db, 'users', uid, 'global_memories', memory.id);
      await setDoc(globalRef, memData, { merge: true });
    } else {
      const profileMemRef = doc(db, 'users', uid, 'profiles', memory.personaId, 'memories', memory.id);
      await setDoc(profileMemRef, memData, { merge: true });
    }
  } catch (err) {
    console.warn(`Failed to save memory ${memory.id} to Firestore:`, err);
  }
}

/**
 * Deletes a memory item from Firestore.
 */
export async function deleteMemoryDoc(uid: string, memory: MemoryItem): Promise<void> {
  if (!db || !uid || !memory?.id) return;
  try {
    if (memory.personaId === 'global') {
      const globalRef = doc(db, 'users', uid, 'global_memories', memory.id);
      await deleteDoc(globalRef);
    } else {
      const profileMemRef = doc(db, 'users', uid, 'profiles', memory.personaId, 'memories', memory.id);
      await deleteDoc(profileMemRef);
    }
  } catch (err) {
    console.warn(`Failed to delete memory ${memory.id} from Firestore:`, err);
  }
}

/**
 * Saves conversation messages into the profile's threads subcollection:
 * users/{uid}/profiles/{profileId}/threads/{threadId}
 */
export async function saveThreadDoc(
  uid: string,
  profileId: string,
  messages: ChatMessage[],
  threadId: string = 'main',
  title?: string
): Promise<void> {
  if (!db || !uid || !profileId) return;
  try {
    const threadRef = doc(db, 'users', uid, 'profiles', profileId, 'threads', threadId);
    const data: Record<string, any> = {
      id: threadId,
      profileId,
      messages,
      updatedAt: new Date().toISOString()
    };
    if (title) {
      data.title = title;
    }
    await setDoc(threadRef, data, { merge: true });
  } catch (err) {
    console.warn(`Failed to save thread for profile ${profileId} in Firestore:`, err);
  }
}

/**
 * Deletes a conversation thread from Firestore:
 * users/{uid}/profiles/{profileId}/threads/{threadId}
 */
export async function deleteThreadDoc(
  uid: string,
  profileId: string,
  threadId: string
): Promise<void> {
  if (!db || !uid || !profileId || !threadId) return;
  try {
    const threadRef = doc(db, 'users', uid, 'profiles', profileId, 'threads', threadId);
    await deleteDoc(threadRef);
  } catch (err) {
    console.warn(`Failed to delete thread ${threadId} from Firestore:`, err);
  }
}

/**
 * Re-fetches all Firestore memories for the given user without deleting local records.
 */
export async function fetchCloudMemories(uid: string, profileIds: string[]): Promise<MemoryItem[]> {
  if (!db || !uid) return [];
  const cloudMemories: MemoryItem[] = [];

  try {
    // 1. Fetch profile-specific memories
    for (const profileId of profileIds) {
      try {
        const memCol = collection(db, 'users', uid, 'profiles', profileId, 'memories');
        const snap = await getDocs(memCol);
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          cloudMemories.push({
            id: docSnap.id,
            personaId: profileId,
            category: d.category || 'fact',
            content: d.content || '',
            isPinned: Boolean(d.isPinned),
            createdAt: d.createdAt || new Date().toISOString(),
            updatedAt: d.updatedAt,
            tags: Array.isArray(d.tags) ? d.tags : []
          });
        });
      } catch (err) {
        console.warn(`Failed to fetch cloud memories for ${profileId}:`, err);
      }
    }

    // 2. Fetch global memories
    try {
      const globalCol = collection(db, 'users', uid, 'global_memories');
      const snap = await getDocs(globalCol);
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        cloudMemories.push({
          id: docSnap.id,
          personaId: 'global',
          category: d.category || 'fact',
          content: d.content || '',
          isPinned: Boolean(d.isPinned),
          createdAt: d.createdAt || new Date().toISOString(),
          updatedAt: d.updatedAt,
          tags: Array.isArray(d.tags) ? d.tags : []
        });
      });
    } catch (err) {
      console.warn('Failed to fetch cloud global memories:', err);
    }
  } catch (err) {
    console.error('Error fetching cloud memories:', err);
  }

  return cloudMemories;
}

/**
 * Performs a one-time migration of any legacy localStorage profiles, memories,
 * and chats to Cloud Firestore upon initial login.
 */
export async function migrateLegacyDataToFirestore(uid: string): Promise<{
  profiles: Profile[];
  memories: MemoryItem[];
  conversations: Record<string, ChatMessage[]>;
  threads: Record<string, ConversationThread[]>;
}> {
  let legacyProfiles: Profile[] = [];
  let legacyMemories: MemoryItem[] = [];
  const legacyChats: Record<string, ChatMessage[]> = {};
  const threads: Record<string, ConversationThread[]> = {};

  try {
    // Read legacy profiles
    const rawProfiles = localStorage.getItem(LEGACY_STORAGE_KEYS.PROFILES);
    if (rawProfiles) {
      const parsed = JSON.parse(rawProfiles);
      if (Array.isArray(parsed) && parsed.length > 0) {
        legacyProfiles = parsed;
      }
    }

    // Read legacy memories
    const rawMemories = localStorage.getItem(LEGACY_STORAGE_KEYS.MEMORIES);
    if (rawMemories) {
      const parsed = JSON.parse(rawMemories);
      if (Array.isArray(parsed)) {
        legacyMemories = parsed;
      }
    }

    // Read legacy chats
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LEGACY_STORAGE_KEYS.CHATS_PREFIX)) {
        const profileId = key.replace(LEGACY_STORAGE_KEYS.CHATS_PREFIX, '');
        const val = localStorage.getItem(key);
        if (val) {
          legacyChats[profileId] = JSON.parse(val);
        }
      }
    }
  } catch (e) {
    console.warn('Error reading legacy localStorage data:', e);
  }

  // If no legacy profiles found, seed default profile
  if (legacyProfiles.length === 0) {
    legacyProfiles = [DEFAULT_INITIAL_PROFILE];
  }

  for (const profile of legacyProfiles) {
    const msgs = legacyChats[profile.id] || [];
    threads[profile.id] = [{
      id: 'main',
      profileId: profile.id,
      title: 'Main Chat',
      createdAt: new Date().toISOString(),
      messages: msgs
    }];
  }

  // Persist to Cloud Firestore
  if (db && uid) {
    try {
      for (const profile of legacyProfiles) {
        await saveProfileDoc(uid, profile);
      }
      for (const memory of legacyMemories) {
        await saveMemoryDoc(uid, memory);
      }
      for (const [profileId, profileThreads] of Object.entries(threads)) {
        for (const t of profileThreads) {
          await saveThreadDoc(uid, profileId, t.messages, t.id, t.title);
        }
      }
    } catch (err) {
      console.warn('Failed to commit legacy migration to Firestore:', err);
    }
  }

  return {
    profiles: legacyProfiles,
    memories: legacyMemories,
    conversations: legacyChats,
    threads
  };
}
