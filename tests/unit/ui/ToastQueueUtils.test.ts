import { describe, expect, it } from 'vitest';
import {
  pushToastItem,
  removeToastItem,
  resolveToastDuration,
  type ToastItem,
} from '../../../src/ui/components/overlays/toastQueueUtils';

describe('toastQueueUtils', () => {
  it('resolves default durations by notification level', () => {
    expect(resolveToastDuration('info')).toBe(3000);
    expect(resolveToastDuration('success')).toBe(3000);
    expect(resolveToastDuration('warn')).toBe(5000);
    expect(resolveToastDuration('error')).toBe(7000);
    expect(resolveToastDuration('info', 1200)).toBe(1200);
  });

  it('deduplicates identical notifications by incrementing count and moving to latest', () => {
    let list: ToastItem[] = [];
    list = pushToastItem(list, { level: 'warn', message: 'Missing texture', source: 'Asset' }, 1, 100);
    list = pushToastItem(list, { level: 'info', message: 'Saved', source: 'Scene' }, 2, 200);
    list = pushToastItem(list, { level: 'warn', message: 'Missing texture', source: 'Asset' }, 3, 300);

    expect(list).toHaveLength(2);
    expect(list[0].message).toBe('Saved');
    expect(list[1].message).toBe('Missing texture');
    expect(list[1].count).toBe(2);
    expect(list[1].updatedAt).toBe(300);
  });

  it('caps visible items to maxItems and supports manual removal', () => {
    let list: ToastItem[] = [];
    for (let i = 1; i <= 6; i += 1) {
      list = pushToastItem(list, { level: 'info', message: `Msg ${i}` }, i, i * 10, 4);
    }
    expect(list).toHaveLength(4);
    expect(list.map((t) => t.message)).toEqual(['Msg 3', 'Msg 4', 'Msg 5', 'Msg 6']);

    const afterRemove = removeToastItem(list, 4);
    expect(afterRemove.map((t) => t.message)).toEqual(['Msg 3', 'Msg 5', 'Msg 6']);
  });
});
