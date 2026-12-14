import { useCallback, useEffect, useState } from 'react';
import type { HubMode } from '../simulation/engine';

export const PERSISTENT_DRAFT_STORAGE_PREFIX = 'krypt_form_draft_v1:';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultSessionStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // ignore storage access restrictions
  }
  return null;
}

export function buildPersistentDraftStorageKey(formKey: string): string {
  return `${PERSISTENT_DRAFT_STORAGE_PREFIX}${formKey.trim()}`;
}

export function readPersistentDraftFromStorage<T>(
  formKey: string,
  fallbackValue: T,
  storage: StorageLike | null = getDefaultSessionStorage()
): T {
  if (!storage) return fallbackValue;
  try {
    const raw = storage.getItem(buildPersistentDraftStorageKey(formKey));
    if (!raw) return fallbackValue;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'value' in parsed) {
      return parsed.value as T;
    }
    return fallbackValue;
  } catch {
    return fallbackValue;
  }
}

export function writePersistentDraftToStorage<T>(
  formKey: string,
  value: T,
  storage: StorageLike | null = getDefaultSessionStorage()
): void {
  if (!storage) return;
  try {
    const payload = JSON.stringify({
      value,
      updatedAtMs: Date.now(),
    });
    storage.setItem(buildPersistentDraftStorageKey(formKey), payload);
  } catch {
    // ignore quota or private mode errors
  }
}

export function clearPersistentDraftFromStorage(
  formKey: string,
  storage: StorageLike | null = getDefaultSessionStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(buildPersistentDraftStorageKey(formKey));
  } catch {
    // ignore
  }
}

export function listSavedPersistentDraftKeys(): string[] {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return [];
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(PERSISTENT_DRAFT_STORAGE_PREFIX)) {
        keys.push(k.slice(PERSISTENT_DRAFT_STORAGE_PREFIX.length));
      }
    }
    return keys;
  } catch {
    return [];
  }
}

export function clearAllPersistentDraftsFromStorage(): number {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return 0;
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(PERSISTENT_DRAFT_STORAGE_PREFIX)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.sessionStorage.removeItem(k);
    }
    return toRemove.length;
  } catch {
    return 0;
  }
}

/**
 * React hook that persists unsaved form drafts in `sessionStorage` keyed by `formKey`.
 * Drafts survive accidental view switches, modal closes, and browser Back/Forward navigation,
 * and are cleared only when `clearDraft()` is called after `ok: true`.
 */
export function usePersistentDraft<T>(
  formKey: string,
  initialValue: T
): [
  T,
  (next: T | ((prev: T) => T)) => void,
  {
    clearDraft: () => void;
    hasSavedDraft: boolean;
  }
] {
  const [draft, setDraftState] = useState<T>(() =>
    readPersistentDraftFromStorage<T>(formKey, initialValue)
  );
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(() => {
    const storage = getDefaultSessionStorage();
    if (!storage) return false;
    try {
      return storage.getItem(buildPersistentDraftStorageKey(formKey)) !== null;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setDraftState(readPersistentDraftFromStorage<T>(formKey, initialValue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formKey]);

  const setDraft = useCallback(
    (next: T | ((prev: T) => T)) => {
      setDraftState((prev) => {
        const resolved =
          typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        writePersistentDraftToStorage(formKey, resolved);
        setHasSavedDraft(true);
        return resolved;
      });
    },
    [formKey]
  );

  const clearDraft = useCallback(() => {
    clearPersistentDraftFromStorage(formKey);
    setHasSavedDraft(false);
    setDraftState(initialValue);
  }, [formKey, initialValue]);

  return [draft, setDraft, { clearDraft, hasSavedDraft }];
}

/**
 * URL Query Router helpers for syncing `activeView` and `hubMode` with browser Back/Forward history.
 * Examples:
 * - `?view=Whale+Alert`
 * - `?view=Agent+Hub&mode=council`
 */
export function parseViewAndModeFromUrlSearch(
  search: string,
  defaultView = 'Dashboard',
  defaultHubMode: HubMode = 'ship'
): { view: string; hubMode: HubMode } {
  const params = new URLSearchParams(search || '');
  const rawView = params.get('view');
  const rawMode = params.get('mode');
  const validMode: HubMode =
    rawMode === 'council' || rawMode === 'cine' || rawMode === 'ship'
      ? rawMode
      : defaultHubMode;

  if (rawView === 'hub') {
    return { view: 'Agent Hub', hubMode: validMode };
  }
  if (rawView && rawView.trim().length > 0) {
    return { view: rawView.trim(), hubMode: validMode };
  }
  if (params.get('autostart') === '1') {
    return { view: 'Agent Hub', hubMode: validMode };
  }
  return { view: defaultView, hubMode: validMode };
}

export function buildUrlSearchForViewAndMode(
  currentSearch: string,
  view: string,
  hubMode: HubMode = 'ship'
): string {
  const params = new URLSearchParams(currentSearch || '');
  params.delete('autostart');
  const trimmedView = (view || 'Dashboard').trim();
  params.set('view', trimmedView);
  if (trimmedView === 'Agent Hub') {
    params.set('mode', hubMode);
  } else {
    params.delete('mode');
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}
