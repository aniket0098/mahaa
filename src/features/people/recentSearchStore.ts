/**
 * Persistence for the recent-people-search list — one small JSON array.
 *
 * Mirrors `notifications/deviceStore.ts` and `auth/tokenStorage.ts` in shape
 * (secure store on device, a browser store on web, an in-memory fallback so an
 * unavailable store degrades to "history does not persist" rather than a crash),
 * with one deliberate difference in *which* browser store it uses:
 *
 *  - The credential stores use `sessionStorage`, because a token should not
 *    outlive the tab. A **recent search is not a credential** — its entire
 *    purpose is to survive the session, so it uses `localStorage`. Neither store
 *    is a security boundary (both are readable by any script on the origin), which
 *    is exactly why nothing sensitive is ever written here: only the term text.
 *
 * The value written is always the sanitised array produced by
 * `recentSearches.sanitizeRecentSearches`, so an invalid or partial payload on
 * the way in can never become an invalid row on the way out.
 */

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import {
  MAX_RECENT_SEARCHES,
  sanitizeRecentSearches,
} from '@/features/people/recentSearches';

const STORAGE_KEY = 'mahajob.recent_people_searches';

let memoryValue: string[] = [];

function isSecureStoreAvailable(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // A browser with storage disabled throws on access, not just on write.
    return null;
  }
}

function decode(raw: string | null): string[] {
  if (!raw) return [];
  try {
    return sanitizeRecentSearches(JSON.parse(raw));
  } catch {
    // A corrupt payload is not an error to surface — it is simply no history.
    return [];
  }
}

export const recentSearchStore = {
  async get(): Promise<string[]> {
    if (!isSecureStoreAvailable()) {
      const raw = safeLocalStorage()?.getItem(STORAGE_KEY) ?? null;
      if (raw !== null) {
        memoryValue = decode(raw);
        return memoryValue;
      }
      return memoryValue;
    }
    try {
      const raw = await SecureStore.getItemAsync(STORAGE_KEY);
      if (raw !== null) {
        memoryValue = decode(raw);
        return memoryValue;
      }
    } catch {
      // Fall through to the in-memory copy.
    }
    return memoryValue;
  },

  async set(values: readonly string[]): Promise<void> {
    // Cap and normalise at the boundary, so what is stored is what is rendered.
    const next = sanitizeRecentSearches(values).slice(0, MAX_RECENT_SEARCHES);
    memoryValue = next;
    const raw = JSON.stringify(next);
    if (!isSecureStoreAvailable()) {
      try {
        safeLocalStorage()?.setItem(STORAGE_KEY, raw);
      } catch {
        // The memory copy above already covers this tab.
      }
      return;
    }
    try {
      await SecureStore.setItemAsync(STORAGE_KEY, raw);
    } catch {
      // Never throw from storage on a write the caller cannot act on.
    }
  },

  async clear(): Promise<void> {
    memoryValue = [];
    if (!isSecureStoreAvailable()) {
      try {
        safeLocalStorage()?.removeItem(STORAGE_KEY);
      } catch {
        // Nothing to clear is a success for our purposes.
      }
      return;
    }
    try {
      await SecureStore.deleteItemAsync(STORAGE_KEY);
    } catch {
      // Nothing to clear is a success for our purposes.
    }
  },
};
