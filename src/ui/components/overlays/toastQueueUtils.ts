import type {
  EditorNotificationLevel,
  EditorNotificationPayload,
} from '../../../editor/core/EditorEventBus';

export interface ToastItem {
  id: number;
  level: EditorNotificationLevel;
  message: string;
  source?: string;
  count: number;
  durationMs: number;
  updatedAt: number;
}

export const TOAST_MAX_ITEMS = 4;

export function resolveToastDuration(
  level: EditorNotificationLevel,
  explicitDurationMs?: number
): number {
  if (typeof explicitDurationMs === 'number' && Number.isFinite(explicitDurationMs) && explicitDurationMs > 0) {
    return explicitDurationMs;
  }
  if (level === 'error') return 7000;
  if (level === 'warn') return 5000;
  return 3000;
}

export function pushToastItem(
  list: ToastItem[],
  incoming: EditorNotificationPayload,
  nextId: number,
  now: number = Date.now(),
  maxItems: number = TOAST_MAX_ITEMS
): ToastItem[] {
  const trimmed = incoming.message.trim();
  if (!trimmed) return list;

  const durationMs = resolveToastDuration(incoming.level, incoming.durationMs);
  const existingIndex = list.findIndex(
    (item) =>
      item.level === incoming.level &&
      item.message === trimmed &&
      item.source === incoming.source
  );

  if (existingIndex >= 0) {
    const existing = list[existingIndex];
    const updated: ToastItem = {
      ...existing,
      count: existing.count + 1,
      durationMs,
      updatedAt: now,
    };
    const next = list.slice();
    next.splice(existingIndex, 1);
    next.push(updated);
    return next;
  }

  const created: ToastItem = {
    id: nextId,
    level: incoming.level,
    message: trimmed,
    source: incoming.source,
    count: 1,
    durationMs,
    updatedAt: now,
  };
  const next = [...list, created];
  if (next.length > maxItems) {
    return next.slice(next.length - maxItems);
  }
  return next;
}

export function removeToastItem(list: ToastItem[], id: number): ToastItem[] {
  return list.filter((item) => item.id !== id);
}
