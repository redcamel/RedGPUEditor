import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../../../src/editor/core/LookDevTypes';
import {
  AssignSharedMaterialCommand,
  SetSharedMaterialPropertyCommand,
} from '../../../../src/editor/core/commands/SharedMaterialCommands';

describe('SharedMaterialCommands', () => {
  it('AssignSharedMaterialCommand binds and unbinds shared materials with full undo/redo', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    const nodeA = { name: 'BoxA' };
    const nodeB = { name: 'BoxB' };

    const bindings = new Map<object, { sharedId: string | null; pbr: PBRMaterialSnapshot }>([
      [nodeA, { sharedId: null, pbr: createDefaultPBRMaterialSnapshot('#ff0000') }],
      [nodeB, { sharedId: null, pbr: createDefaultPBRMaterialSnapshot('#00ff00') }],
    ]);
    const sharedGold = createDefaultPBRMaterialSnapshot('#d4af37');
    sharedGold.metallicFactor = 1;
    sharedGold.roughnessFactor = 0.2;

    let syncCount = 0;
    history.execute(
      new AssignSharedMaterialCommand({
        eventBus,
        syncAssetUsage: () => {
          syncCount += 1;
        },
        applyBinding: (node, sharedId, pbr) => {
          bindings.set(node, { sharedId, pbr });
          return true;
        },
        items: [
          {
            node: nodeA,
            nodeId: 'id-a',
            prevSharedMaterialId: null,
            prevPbrState: bindings.get(nodeA)!.pbr,
            nextSharedMaterialId: 'shared-gold',
            nextPbrState: sharedGold,
          },
          {
            node: nodeB,
            nodeId: 'id-b',
            prevSharedMaterialId: null,
            prevPbrState: bindings.get(nodeB)!.pbr,
            nextSharedMaterialId: 'shared-gold',
            nextPbrState: sharedGold,
          },
        ],
      })
    );

    expect(bindings.get(nodeA)?.sharedId).toBe('shared-gold');
    expect(bindings.get(nodeB)?.pbr.baseColorHex).toBe('#d4af37');
    expect(syncCount).toBe(1);

    history.undo();
    expect(bindings.get(nodeA)?.sharedId).toBeNull();
    expect(bindings.get(nodeA)?.pbr.baseColorHex).toBe('#ff0000');
    expect(bindings.get(nodeB)?.pbr.baseColorHex).toBe('#00ff00');

    history.redo();
    expect(bindings.get(nodeA)?.sharedId).toBe('shared-gold');
    expect(bindings.get(nodeB)?.sharedId).toBe('shared-gold');
  });

  it('SetSharedMaterialPropertyCommand syncs all users and merges consecutive drag edits', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    let currentShared = createDefaultPBRMaterialSnapshot('#ffffff');
    const syncedToNodes: string[] = [];

    const applySharedState = (_id: string, next: PBRMaterialSnapshot) => {
      currentShared = next;
      syncedToNodes.push(`r=${next.roughnessFactor}`);
      return ['id-a', 'id-b'];
    };

    const initial = currentShared;
    history.execute(
      new SetSharedMaterialPropertyCommand({
        sharedMaterialId: 'shared-1',
        prev: initial,
        next: { ...initial, roughnessFactor: 0.4 },
        applySharedState,
        eventBus,
        mergeKey: 'shared-rough-1',
      })
    );
    history.execute(
      new SetSharedMaterialPropertyCommand({
        sharedMaterialId: 'shared-1',
        prev: currentShared,
        next: { ...currentShared, roughnessFactor: 0.1 },
        applySharedState,
        eventBus,
        mergeKey: 'shared-rough-1',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(currentShared.roughnessFactor).toBe(0.1);

    history.undo();
    expect(currentShared.roughnessFactor).toBe(initial.roughnessFactor);
    expect(syncedToNodes.length).toBe(3);
  });
});
