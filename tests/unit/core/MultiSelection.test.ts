import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { EditorState } from '../../../src/editor/core/EditorState';

describe('Multi-selection & Snap state', () => {
  it('toggles individual items and selects contiguous ranges', () => {
    const bus = new EditorEventBus();
    const state = new EditorState(bus);
    const ordered = ['obj-1', 'obj-2', 'obj-3', 'obj-4'];

    state.setSelection(['obj-1']);
    state.toggleSelection('obj-3');
    expect(state.selectedIds).toEqual(['obj-1', 'obj-3']);

    state.toggleSelection('obj-1');
    expect(state.selectedIds).toEqual(['obj-3']);

    state.selectRange(ordered, 'obj-1');
    expect(state.selectedIds).toEqual(['obj-1', 'obj-2', 'obj-3']);

    // Consecutive Shift+click keeps the original anchor ('obj-3') stable
    state.selectRange(ordered, 'obj-4');
    expect(state.selectedIds).toEqual(['obj-3', 'obj-4']);

    state.clearSelection();
    expect(state.selectedIds).toEqual([]);
  });

  it('toggles snapEnabled and emits snapChanged', () => {
    const bus = new EditorEventBus();
    const state = new EditorState(bus);
    let lastSnap = false;
    bus.on('snapChanged', ({ enabled }) => {
      lastSnap = enabled;
    });

    expect(state.snapEnabled).toBe(false);
    state.setSnapEnabled(true);
    expect(state.snapEnabled).toBe(true);
    expect(lastSnap).toBe(true);
  });

  it('prunes detached selection ids, updates anchor, and skips emission when unchanged', () => {
    const bus = new EditorEventBus();
    const state = new EditorState(bus);
    let selectionEmitCount = 0;

    state.setSelection(['obj-1', 'obj-2', 'obj-3']);
    bus.on('selectionChanged', () => {
      selectionEmitCount += 1;
    });

    // No-op when all IDs remain valid
    expect(state.pruneSelection(() => true)).toBe(false);
    expect(selectionEmitCount).toBe(0);

    // Detaching obj-2 and obj-3 keeps only obj-1 and updates anchor cleanly
    const validIds = new Set(['obj-1']);
    expect(state.pruneSelection((id) => validIds.has(id))).toBe(true);
    expect(state.selectedIds).toEqual(['obj-1']);
    expect(selectionEmitCount).toBe(1);

    // Range selection afterwards anchors from obj-1 cleanly
    state.selectRange(['obj-1', 'obj-4', 'obj-5'], 'obj-5');
    expect(state.selectedIds).toEqual(['obj-1', 'obj-4', 'obj-5']);
  });
});
