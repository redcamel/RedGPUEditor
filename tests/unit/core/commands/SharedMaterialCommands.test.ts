import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { EditorState } from '../../../../src/editor/core/EditorState';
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

  it('SetSharedMaterialPropertyCommand emits sharedMaterial PROPERTY_CHANGED even for unused materials', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    let currentShared = createDefaultPBRMaterialSnapshot('#5b8def');
    const emittedTargets: Array<{ targetId: string; property: string }> = [];

    const off = eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      emittedTargets.push({ targetId: payload.targetId, property: payload.property });
    });

    const initial = currentShared;
    history.execute(
      new SetSharedMaterialPropertyCommand({
        sharedMaterialId: 'unused-mat-1',
        prev: initial,
        next: { ...initial, metallicFactor: 0.9 },
        applySharedState: (_id, next) => {
          currentShared = next;
          return [];
        },
        eventBus,
      })
    );
    expect(currentShared.metallicFactor).toBe(0.9);
    expect(emittedTargets).toEqual([{ targetId: 'unused-mat-1', property: 'sharedMaterial' }]);

    history.undo();
    expect(currentShared.metallicFactor).toBe(initial.metallicFactor);
    expect(emittedTargets.length).toBe(2);
    off();
  });

  it('EditorState switches cleanly between scene object selection and standalone asset selection', () => {
    const eventBus = new EditorEventBus();
    const state = new EditorState(eventBus);
    const assetEvents: Array<string | null> = [];
    const off = eventBus.on(EDITOR_EVENT.ASSET_SELECTION_CHANGED, (payload) => {
      assetEvents.push(payload.selectedAssetId);
    });

    state.setSelection(['node-1']);
    expect(state.selectedIds).toEqual(['node-1']);
    expect(state.selectedAssetId).toBeNull();

    state.setSelectedAsset('mat-1');
    expect(state.selectedIds).toEqual([]);
    expect(state.selectedAssetId).toBe('mat-1');

    state.setSelection(['node-1']);
    expect(state.selectedIds).toEqual(['node-1']);
    expect(state.selectedAssetId).toBeNull();

    state.setSelectedAsset('mat-2');
    state.setScene({}, 'scene-2');
    expect(state.selectedAssetId).toBeNull();
    expect(assetEvents).toEqual(['mat-1', null, 'mat-2', null]);
    off();
  });
});
