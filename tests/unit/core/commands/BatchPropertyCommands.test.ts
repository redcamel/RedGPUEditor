import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../../../src/editor/core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
  type MeshRenderStateSnapshot,
} from '../../../../src/editor/core/PrimitiveTypes';
import { SceneNodeMeta } from '../../../../src/editor/core/SceneNodeMeta';
import {
  BatchMaterialPropertyCommand,
  BatchMeshRenderStateCommand,
  BatchNodeFlagsCommand,
} from '../../../../src/editor/core/commands/BatchPropertyCommands';

describe('BatchPropertyCommands', () => {
  it('BatchNodeFlagsCommand applies visibility to multiple nodes and restores individual states on undo', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    const nodeMeta = new SceneNodeMeta();
    const nodeA = { name: 'A' };
    const nodeB = { name: 'B' };
    nodeMeta.setVisible(nodeA, true);
    nodeMeta.setVisible(nodeB, false);

    history.execute(
      new BatchNodeFlagsCommand({
        nodeMeta,
        eventBus,
        items: [
          {
            node: nodeA,
            nodeId: 'id-a',
            prevFlags: nodeMeta.getFlags(nodeA),
            nextFlags: { visible: false, locked: false },
          },
          {
            node: nodeB,
            nodeId: 'id-b',
            prevFlags: nodeMeta.getFlags(nodeB),
            nextFlags: { visible: false, locked: false },
          },
        ],
      })
    );

    expect(nodeMeta.isVisible(nodeA)).toBe(false);
    expect(nodeMeta.isVisible(nodeB)).toBe(false);

    history.undo();
    expect(nodeMeta.isVisible(nodeA)).toBe(true);
    expect(nodeMeta.isVisible(nodeB)).toBe(false);

    history.redo();
    expect(nodeMeta.isVisible(nodeA)).toBe(false);
    expect(nodeMeta.isVisible(nodeB)).toBe(false);
  });

  it('BatchMeshRenderStateCommand applies and restores per-node render states', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    const states = new Map<string, MeshRenderStateSnapshot>([
      ['id-a', { ...DEFAULT_MESH_RENDER_STATE, castShadow: true }],
      ['id-b', { ...DEFAULT_MESH_RENDER_STATE, castShadow: false, cullMode: MESH_CULL_MODE.NONE }],
    ]);

    history.execute(
      new BatchMeshRenderStateCommand({
        eventBus,
        applyFn: (id, state) => {
          states.set(id, state);
          return true;
        },
        items: [
          {
            nodeId: 'id-a',
            prev: states.get('id-a')!,
            next: { ...states.get('id-a')!, castShadow: false },
          },
          {
            nodeId: 'id-b',
            prev: states.get('id-b')!,
            next: { ...states.get('id-b')!, castShadow: false },
          },
        ],
      })
    );

    expect(states.get('id-a')?.castShadow).toBe(false);
    expect(states.get('id-b')?.cullMode).toBe(MESH_CULL_MODE.NONE);

    history.undo();
    expect(states.get('id-a')?.castShadow).toBe(true);
    expect(states.get('id-b')?.castShadow).toBe(false);
  });

  it('BatchMaterialPropertyCommand merges consecutive drags with same mergeKey into one undo step', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    const nodeA = { name: 'A' };
    const nodeB = { name: 'B' };
    const stateMap = new Map<object, PBRMaterialSnapshot>([
      [nodeA, createDefaultPBRMaterialSnapshot('#ff0000')],
      [nodeB, createDefaultPBRMaterialSnapshot('#00ff00')],
    ]);

    const applyFn = (node: object, s: PBRMaterialSnapshot) => {
      stateMap.set(node, s);
      return true;
    };

    const prevA = stateMap.get(nodeA)!;
    const prevB = stateMap.get(nodeB)!;

    history.execute(
      new BatchMaterialPropertyCommand({
        eventBus,
        applyFn,
        mergeKey: 'mat-rough-multi',
        items: [
          { node: nodeA, nodeId: 'id-a', prev: prevA, next: { ...prevA, roughnessFactor: 0.4 } },
          { node: nodeB, nodeId: 'id-b', prev: prevB, next: { ...prevB, roughnessFactor: 0.4 } },
        ],
      })
    );

    history.execute(
      new BatchMaterialPropertyCommand({
        eventBus,
        applyFn,
        mergeKey: 'mat-rough-multi',
        items: [
          {
            node: nodeA,
            nodeId: 'id-a',
            prev: stateMap.get(nodeA)!,
            next: { ...stateMap.get(nodeA)!, roughnessFactor: 0.1 },
          },
          {
            node: nodeB,
            nodeId: 'id-b',
            prev: stateMap.get(nodeB)!,
            next: { ...stateMap.get(nodeB)!, roughnessFactor: 0.1 },
          },
        ],
      })
    );

    expect(history.undoCount).toBe(1);
    expect(stateMap.get(nodeA)?.roughnessFactor).toBe(0.1);
    expect(stateMap.get(nodeB)?.roughnessFactor).toBe(0.1);

    history.undo();
    expect(stateMap.get(nodeA)?.roughnessFactor).toBe(prevA.roughnessFactor);
    expect(stateMap.get(nodeB)?.roughnessFactor).toBe(prevB.roughnessFactor);
  });
});
