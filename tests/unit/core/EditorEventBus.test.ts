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

  it('coalesces high-frequency events inside beginBatch/endBatch, preserves ASSETS_CHANGED priority, and passes through notifications', () => {
    const bus = new EditorEventBus();
    const order: string[] = [];
    const onSelection = vi.fn((p: { selectedIds: string[] }) => {
      order.push(`selection:${p.selectedIds.join(',')}`);
    });
    const onHierarchy = vi.fn(() => {
      order.push('hierarchy');
    });
    const onAssets = vi.fn((p: { reason: string }) => {
      order.push(`assets:${p.reason}`);
    });
    const onProp = vi.fn((p: { targetId: string; property: string }) => {
      order.push(`prop:${p.targetId}:${p.property}`);
    });
    const onHistory = vi.fn(() => {
      order.push('history');
    });
    const onNotify = vi.fn(() => {
      order.push('notify');
    });

    bus.on(EDITOR_EVENT.SELECTION_CHANGED, onSelection);
    bus.on(EDITOR_EVENT.HIERARCHY_CHANGED, onHierarchy);
    bus.on(EDITOR_EVENT.ASSETS_CHANGED, onAssets);
    bus.on(EDITOR_EVENT.PROPERTY_CHANGED, onProp);
    bus.on(EDITOR_EVENT.HISTORY_CHANGED, onHistory);
    bus.on(EDITOR_EVENT.NOTIFICATION, onNotify);

    bus.beginBatch();
    bus.beginBatch(); // Nested batch must NOT flush prematurely
    for (let i = 0; i < 60; i += 1) {
      bus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'add', targetId: `n-${i}` });
      bus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: [`n-${i}`] });
      bus.emit(EDITOR_EVENT.HISTORY_CHANGED, {
        canUndo: true,
        canRedo: false,
        undoCount: i + 1,
        redoCount: 0,
      });
    }
    bus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'import', assetId: 'tex-1' });
    bus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' }); // Lower priority must NOT downgrade 'import'
    bus.emit(EDITOR_EVENT.PROPERTY_CHANGED, { targetId: 'n-1', property: 'transform' });
    bus.emit(EDITOR_EVENT.PROPERTY_CHANGED, { targetId: 'n-1', property: 'transform' }); // Duplicate key coalesced
    bus.emit(EDITOR_EVENT.PROPERTY_CHANGED, { targetId: 'n-2', property: 'material' });
    bus.emit(EDITOR_EVENT.NOTIFICATION, { level: 'info', message: 'immediate' });

    // Only non-coalesced NOTIFICATION should have fired so far
    expect(onNotify).toHaveBeenCalledTimes(1);
    expect(onSelection).not.toHaveBeenCalled();
    expect(onHierarchy).not.toHaveBeenCalled();

    bus.endBatch(); // Still nested depth=1
    expect(onSelection).not.toHaveBeenCalled();

    bus.endBatch(); // Depth=0 -> deterministic flush
    expect(onHierarchy).toHaveBeenCalledTimes(1);
    expect(onAssets).toHaveBeenCalledTimes(1);
    expect(onAssets).toHaveBeenCalledWith({ reason: 'import', assetId: 'tex-1' });
    expect(onProp).toHaveBeenCalledTimes(2);
    expect(onSelection).toHaveBeenCalledTimes(1);
    expect(onSelection).toHaveBeenCalledWith({ selectedIds: ['n-59'] });
    expect(onHistory).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'notify',
      'hierarchy',
      'assets:import',
      'prop:n-1:transform',
      'prop:n-2:material',
      'selection:n-59',
      'history',
    ]);

    // Extra endBatch() guard must be a safe no-op
    bus.endBatch();
    expect(onHierarchy).toHaveBeenCalledTimes(1);
  });
});
