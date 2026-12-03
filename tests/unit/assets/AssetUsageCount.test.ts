import { describe, expect, it } from 'vitest';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import {
  PBR_TEXTURE_CHANNELS,
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { AddObjectCommand, type SceneContainerLike } from '../../../src/editor/core/commands/AddObjectCommand';
import { ApplyEnvironmentCommand } from '../../../src/editor/core/commands/ApplyEnvironmentCommand';
import { RemoveObjectCommand } from '../../../src/editor/core/commands/RemoveObjectCommand';
import { SetMaterialPropertyCommand } from '../../../src/editor/core/commands/SetMaterialPropertyCommand';

interface MockSceneNode {
  id: string;
  modelAssetId?: string;
  pbrState?: PBRMaterialSnapshot;
  children: MockSceneNode[];
}

function createSceneRoot(): SceneContainerLike<MockSceneNode> {
  const children: MockSceneNode[] = [];
  return {
    children,
    addChild(child) {
      if (!children.includes(child)) children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx !== -1) children.splice(idx, 1);
      return child;
    },
  };
}

function reconcileLibraryCounts(
  registry: AssetRegistry,
  sceneRoot: SceneContainerLike<MockSceneNode>,
  envAssetId: string | null
): void {
  const counts = new Map<string, number>();
  const walk = (nodes: MockSceneNode[]) => {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      if (n.modelAssetId) counts.set(n.modelAssetId, (counts.get(n.modelAssetId) ?? 0) + 1);
      if (n.pbrState) {
        for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
          const texId = n.pbrState[PBR_TEXTURE_CHANNELS[c]];
          if (texId) counts.set(texId, (counts.get(texId) ?? 0) + 1);
        }
      }
      walk(n.children);
    }
  };
  walk(sceneRoot.children);
  if (envAssetId) counts.set(envAssetId, (counts.get(envAssetId) ?? 0) + 1);

  for (const entry of registry.listByKind()) {
    if (entry.keepAliveWhenUnused) {
      registry.setRefCount(entry.id, counts.get(entry.id) ?? 0);
    }
  }
}

describe('AssetUsageCount reconciliation', () => {
  it('sets clamped refCount cleanly via AssetRegistry.setRefCount', () => {
    const registry = new AssetRegistry();
    const id = registry.register(ASSET_KIND.TEXTURE, {}, { keepAliveWhenUnused: true });
    expect(registry.setRefCount(id, 3)).toBe(true);
    expect(registry.getRefCount(id)).toBe(3);
    expect(registry.setRefCount(id, 3)).toBe(false);
    expect(registry.setRefCount(id, -5)).toBe(true);
    expect(registry.getRefCount(id)).toBe(0);
  });

  it('tracks exact live scene counts immediately across Add, Remove, Undo, Redo, and Environment switch', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const registry = new AssetRegistry();
    const scene = createSceneRoot();
    let currentEnvId: string | null = null;

    const texId = registry.register(ASSET_KIND.TEXTURE, {}, { keepAliveWhenUnused: true });
    const glbId = registry.register(ASSET_KIND.GLTF, {}, { keepAliveWhenUnused: true });
    const hdrA = registry.register(ASSET_KIND.HDR, {}, { keepAliveWhenUnused: true });
    const hdrB = registry.register(ASSET_KIND.HDR, {}, { keepAliveWhenUnused: true });

    const pbrA = createDefaultPBRMaterialSnapshot();
    pbrA.baseColorTextureId = texId;
    const pbrB = createDefaultPBRMaterialSnapshot();
    pbrB.baseColorTextureId = texId;
    const boxA: MockSceneNode = { id: 'box-a', pbrState: pbrA, children: [] };
    const boxB: MockSceneNode = { id: 'box-b', pbrState: pbrB, children: [] };
    const glbNode: MockSceneNode = { id: 'glb-1', modelAssetId: glbId, children: [] };

    scene.addChild(boxA);
    scene.addChild(boxB);
    reconcileLibraryCounts(registry, scene, currentEnvId);
    expect(registry.getRefCount(texId)).toBe(2);

    // Deleting boxA drops texId immediately from 2 -> 1 (even before history eviction)
    history.execute(
      new RemoveObjectCommand({
        parent: scene,
        object: boxA,
        objectId: boxA.id,
        eventBus: bus,
        onAttach: () => reconcileLibraryCounts(registry, scene, currentEnvId),
        onDetach: () => reconcileLibraryCounts(registry, scene, currentEnvId),
      })
    );
    expect(registry.getRefCount(texId)).toBe(1);

    // Deleting boxB drops texId immediately to 0
    history.execute(
      new RemoveObjectCommand({
        parent: scene,
        object: boxB,
        objectId: boxB.id,
        eventBus: bus,
        onAttach: () => reconcileLibraryCounts(registry, scene, currentEnvId),
        onDetach: () => reconcileLibraryCounts(registry, scene, currentEnvId),
      })
    );
    expect(registry.getRefCount(texId)).toBe(0);

    // Undoing restores texId immediately to 1
    history.undo();
    expect(registry.getRefCount(texId)).toBe(1);

    // Adding glbNode sets glbId = 1, undoing drops immediately to 0, redoing restores 1
    history.execute(
      new AddObjectCommand({
        parent: scene,
        object: glbNode,
        objectId: glbNode.id,
        eventBus: bus,
        onAttach: () => reconcileLibraryCounts(registry, scene, currentEnvId),
        onDetach: () => reconcileLibraryCounts(registry, scene, currentEnvId),
      })
    );
    expect(registry.getRefCount(glbId)).toBe(1);

    history.undo();
    expect(registry.getRefCount(glbId)).toBe(0);

    history.redo();
    expect(registry.getRefCount(glbId)).toBe(1);

    // Switching HDR updates hdrA and hdrB immediately
    history.execute(
      new ApplyEnvironmentCommand({
        sceneId: 's',
        prevEnvironmentAssetId: null,
        nextEnvironmentAssetId: hdrA,
        applyFn: (id) => {
          currentEnvId = id;
          reconcileLibraryCounts(registry, scene, currentEnvId);
          return true;
        },
        eventBus: bus,
      })
    );
    expect(registry.getRefCount(hdrA)).toBe(1);

    history.execute(
      new ApplyEnvironmentCommand({
        sceneId: 's',
        prevEnvironmentAssetId: hdrA,
        nextEnvironmentAssetId: hdrB,
        applyFn: (id) => {
          currentEnvId = id;
          reconcileLibraryCounts(registry, scene, currentEnvId);
          return true;
        },
        eventBus: bus,
      })
    );
    expect(registry.getRefCount(hdrA)).toBe(0);
    expect(registry.getRefCount(hdrB)).toBe(1);

    history.undo();
    expect(registry.getRefCount(hdrA)).toBe(1);
    expect(registry.getRefCount(hdrB)).toBe(0);
  });

  it('tracks multi-channel PBR texture usage accurately across slot updates, deletion, and undo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const registry = new AssetRegistry();
    const scene = createSceneRoot();

    const texId = registry.register(ASSET_KIND.TEXTURE, {}, { keepAliveWhenUnused: true });
    const pbrInitial = createDefaultPBRMaterialSnapshot('#5b8def');
    const pbrTwoSlots: PBRMaterialSnapshot = {
      ...pbrInitial,
      baseColorTextureId: texId,
      emissiveTextureId: texId,
    };
    const pbrOneSlot: PBRMaterialSnapshot = {
      ...pbrTwoSlots,
      emissiveTextureId: null,
    };

    const boxNode: MockSceneNode = { id: 'pbr-box', pbrState: pbrTwoSlots, children: [] };
    scene.addChild(boxNode);
    reconcileLibraryCounts(registry, scene, null);
    expect(registry.getRefCount(texId)).toBe(2);

    // Clearing one PBR slot updates refCount from 2 -> 1
    history.execute(
      new SetMaterialPropertyCommand({
        node: boxNode,
        nodeId: boxNode.id,
        prev: pbrTwoSlots,
        next: pbrOneSlot,
        applyFn: (target, state) => {
          (target as MockSceneNode).pbrState = state;
          reconcileLibraryCounts(registry, scene, null);
          return true;
        },
        eventBus: bus,
        emitAssetsChanged: true,
      })
    );
    expect(registry.getRefCount(texId)).toBe(1);

    // Removing the mesh drops refCount immediately to 0
    history.execute(
      new RemoveObjectCommand({
        parent: scene,
        object: boxNode,
        objectId: boxNode.id,
        eventBus: bus,
        onAttach: () => reconcileLibraryCounts(registry, scene, null),
        onDetach: () => reconcileLibraryCounts(registry, scene, null),
      })
    );
    expect(registry.getRefCount(texId)).toBe(0);

    // Undoing mesh deletion restores refCount to 1, and undoing slot clear restores 2
    history.undo();
    expect(registry.getRefCount(texId)).toBe(1);

    history.undo();
    expect(registry.getRefCount(texId)).toBe(2);
  });
});
