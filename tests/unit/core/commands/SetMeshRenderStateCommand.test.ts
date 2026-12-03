import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
  type MeshRenderStateSnapshot,
} from '../../../../src/editor/core/PrimitiveTypes';
import { SetMeshRenderStateCommand } from '../../../../src/editor/core/commands/SetMeshRenderStateCommand';

describe('SetMeshRenderStateCommand', () => {
  it('executes, undoes, and redoes mesh render state changes while emitting events', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    let current: MeshRenderStateSnapshot = { ...DEFAULT_MESH_RENDER_STATE };
    const events: Array<{ targetId: string; property: string; source?: string }> = [];

    eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      events.push(payload);
    });

    const next: MeshRenderStateSnapshot = {
      transparent: true,
      castShadow: false,
      receiveShadow: false,
      cullMode: MESH_CULL_MODE.NONE,
      ignoreFrustumCulling: true,
    };

    history.execute(
      new SetMeshRenderStateCommand({
        nodeId: 'mesh-1',
        prev: current,
        next,
        applyFn: (_id, state) => {
          current = { ...state };
          return true;
        },
        eventBus,
      })
    );

    expect(current).toEqual(next);
    expect(events[events.length - 1]).toEqual({
      targetId: 'mesh-1',
      property: 'meshRenderState',
      source: 'inspector',
    });

    expect(history.undo()).toBe(true);
    expect(current).toEqual(DEFAULT_MESH_RENDER_STATE);
    expect(events[events.length - 1].source).toBe('history');

    expect(history.redo()).toBe(true);
    expect(current).toEqual(next);
  });

  it('merges consecutive updates sharing the same mergeKey into one undo step', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    let current: MeshRenderStateSnapshot = { ...DEFAULT_MESH_RENDER_STATE };

    const applyFn = (_id: string, state: MeshRenderStateSnapshot) => {
      current = { ...state };
      return true;
    };

    history.execute(
      new SetMeshRenderStateCommand({
        nodeId: 'gltf-wheel',
        prev: { ...current },
        next: { ...current, cullMode: MESH_CULL_MODE.FRONT },
        mergeKey: 'mesh-cull-gltf-wheel',
        applyFn,
        eventBus,
      })
    );
    history.execute(
      new SetMeshRenderStateCommand({
        nodeId: 'gltf-wheel',
        prev: { ...current },
        next: { ...current, cullMode: MESH_CULL_MODE.NONE },
        mergeKey: 'mesh-cull-gltf-wheel',
        applyFn,
        eventBus,
      })
    );

    expect(history.undoCount).toBe(1);
    expect(current.cullMode).toBe(MESH_CULL_MODE.NONE);

    expect(history.undo()).toBe(true);
    expect(current.cullMode).toBe(MESH_CULL_MODE.BACK);
    expect(history.undoCount).toBe(0);
  });
});
