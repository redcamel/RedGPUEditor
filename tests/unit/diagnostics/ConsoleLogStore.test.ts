import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { CONSOLE_LEVEL } from '../../../src/editor/core/RenderDiagnosticsTypes';
import { ConsoleLogStore } from '../../../src/editor/diagnostics/ConsoleLogStore';

describe('ConsoleLogStore', () => {
  it('tracks entries, level filters, counts, and emits CONSOLE_CHANGED events', () => {
    const eventBus = new EditorEventBus();
    const store = new ConsoleLogStore(eventBus);
    const listener = vi.fn();
    eventBus.on(EDITOR_EVENT.CONSOLE_CHANGED, listener);

    store.push(CONSOLE_LEVEL.INFO, 'WebGPU', 'Initialized');
    store.push(CONSOLE_LEVEL.WARN, 'Asset', 'Missing texture fallback');
    store.push(CONSOLE_LEVEL.ERROR, 'GLTF', 'Failed to parse bin');

    expect(store.count).toBe(3);
    expect(store.warnCount).toBe(1);
    expect(store.errorCount).toBe(1);
    expect(store.list('all')).toHaveLength(3);
    expect(store.list(CONSOLE_LEVEL.INFO)).toHaveLength(1);
    expect(store.list(CONSOLE_LEVEL.WARN)).toHaveLength(1);
    expect(store.list(CONSOLE_LEVEL.ERROR)).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenLastCalledWith({ count: 3, errorCount: 1 });

    store.clear();
    expect(store.count).toBe(0);
    expect(store.warnCount).toBe(0);
    expect(store.errorCount).toBe(0);
    expect(store.list('all')).toEqual([]);
  });

  it('caps stored entries at 300 and evicts oldest error/warn counters accurately', () => {
    const eventBus = new EditorEventBus();
    const store = new ConsoleLogStore(eventBus);

    store.push(CONSOLE_LEVEL.ERROR, 'WebGPU', 'Initial error');
    store.push(CONSOLE_LEVEL.WARN, 'WebGPU', 'Initial warn');
    for (let i = 0; i < 300; i += 1) {
      store.push(CONSOLE_LEVEL.INFO, 'Frame', `Tick ${i}`);
    }

    expect(store.count).toBe(300);
    expect(store.errorCount).toBe(0);
    expect(store.warnCount).toBe(0);
    expect(store.list('all')[0]?.message).toBe('Tick 0');
  });
});
