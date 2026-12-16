import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'redgpu-editor.panel-card-open.v1';

let stateMap: Record<string, boolean> | null = null;
const registeredKeys = new Set<string>();
const listeners = new Set<() => void>();
let snapshotRevision = 0;

function readInitialMap(): Record<string, boolean> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'boolean') {
        result[k] = v;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function ensureLoaded(): Record<string, boolean> {
  if (!stateMap) {
    stateMap = readInitialMap();
  }
  return stateMap;
}

function persist(map: Record<string, boolean>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function notify(): void {
  snapshotRevision += 1;
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getRevision(): number {
  return snapshotRevision;
}

export function getPanelCardOpen(key: string, defaultOpen: boolean = true): boolean {
  const map = ensureLoaded();
  registeredKeys.add(key);
  return key in map ? map[key] : defaultOpen;
}

export function setPanelCardOpen(key: string, open: boolean): void {
  const map = ensureLoaded();
  registeredKeys.add(key);
  if (map[key] === open) return;
  map[key] = open;
  persist(map);
  notify();
}

export function setPanelCardsOpenByPrefix(prefix: string, open: boolean): void {
  const map = ensureLoaded();
  let changed = false;
  for (const key of registeredKeys) {
    if (!key.startsWith(prefix)) continue;
    if (map[key] !== open) {
      map[key] = open;
      changed = true;
    }
  }
  for (const key of Object.keys(map)) {
    if (!key.startsWith(prefix)) continue;
    if (map[key] !== open) {
      map[key] = open;
      changed = true;
    }
  }
  if (changed) {
    persist(map);
    notify();
  }
}

export function areAnyPanelCardsOpenByPrefix(prefix: string, defaultOpen: boolean = true): boolean {
  const map = ensureLoaded();
  let found = false;
  for (const key of registeredKeys) {
    if (!key.startsWith(prefix)) continue;
    found = true;
    const isOpen = key in map ? map[key] : defaultOpen;
    if (isOpen) return true;
  }
  if (!found) return defaultOpen;
  return false;
}

export function resetPanelCardStateStoreForTest(): void {
  stateMap = {};
  registeredKeys.clear();
  snapshotRevision += 1;
}

export function usePanelCardOpen(
  storageKey: string | undefined,
  defaultOpen: boolean = true
): [boolean, (nextOpen: boolean) => void] {
  useSyncExternalStore(subscribe, getRevision, getRevision);
  const open = storageKey ? getPanelCardOpen(storageKey, defaultOpen) : defaultOpen;
  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (storageKey) {
        setPanelCardOpen(storageKey, nextOpen);
      }
    },
    [storageKey]
  );
  return [open, setOpen];
}

export function usePanelCardsAnyOpen(prefix: string, defaultOpen: boolean = true): boolean {
  useSyncExternalStore(subscribe, getRevision, getRevision);
  return areAnyPanelCardsOpenByPrefix(prefix, defaultOpen);
}
