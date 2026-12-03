import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { EditorState, GIZMO_MODE, TRANSFORM_SPACE } from '../../../src/editor/core/EditorState';

describe('EditorEventBus & EditorState', () => {
  it('subscribes, emits, and unsubscribes without residual listeners', () => {
    const bus = new EditorEventBus();
    const calls: string[][] = [];

    const unsub = bus.on(EDITOR_EVENT.SELECTION_CHANGED, ({ selectedIds }) => {
      calls.push(selectedIds);
    });

    expect(bus.getListenerCount(EDITOR_EVENT.SELECTION_CHANGED)).toBe(1);
    bus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: ['obj-1'] });
    expect(calls).toEqual([['obj-1']]);

    unsub();
    unsub();
    expect(bus.getListenerCount()).toBe(0);

    bus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: ['obj-2'] });
    expect(calls).toEqual([['obj-1']]);
  });

  it('safely handles unsubscribing during emit', () => {
    const bus = new EditorEventBus();
    const second = vi.fn();
    let unsubSecond = () => {};

    bus.on(EDITOR_EVENT.GIZMO_MODE_CHANGED, () => {
      unsubSecond();
    });
    unsubSecond = bus.on(EDITOR_EVENT.GIZMO_MODE_CHANGED, second);

    bus.emit(EDITOR_EVENT.GIZMO_MODE_CHANGED, { mode: GIZMO_MODE.ROTATE });
    expect(second).not.toHaveBeenCalled();
    expect(bus.getListenerCount(EDITOR_EVENT.GIZMO_MODE_CHANGED)).toBe(1);
  });

  it('deduplicates selection and avoids redundant emissions in EditorState', () => {
    const bus = new EditorEventBus();
    const state = new EditorState(bus);
    const onSelect = vi.fn();
    bus.on(EDITOR_EVENT.SELECTION_CHANGED, onSelect);

    state.setSelection(['a', 'b', 'a']);
    expect(state.selectedIds).toEqual(['a', 'b']);
    expect(state.primarySelectedId).toBe('a');
    expect(onSelect).toHaveBeenCalledTimes(1);

    state.setSelection(['a', 'b']);
    expect(onSelect).toHaveBeenCalledTimes(1);

    state.setGizmoMode(GIZMO_MODE.SCALE);
    state.setTransformSpace(TRANSFORM_SPACE.LOCAL);
    state.setSnapEnabled(true);

    expect(state.gizmoMode).toBe(GIZMO_MODE.SCALE);
    expect(state.transformSpace).toBe(TRANSFORM_SPACE.LOCAL);
    expect(state.snapEnabled).toBe(true);
  });
});
