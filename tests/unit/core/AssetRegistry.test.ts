import { describe, expect, it, vi } from 'vitest';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import { AddObjectCommand, type SceneContainerLike } from '../../../src/editor/core/commands/AddObjectCommand';
import { RemoveObjectCommand } from '../../../src/editor/core/commands/RemoveObjectCommand';

function createMockScene(): SceneContainerLike<{ id: string; materialId: string }> {
  const children: Array<{ id: string; materialId: string }> = [];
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

describe('AssetRegistry', () => {
  it('destroys shared GPU resource only when refCount reaches 0', () => {
    const registry = new AssetRegistry();
    const destroyMaterial = vi.fn();
    const sharedMaterial = { destroy: destroyMaterial };

    const matId = registry.register(ASSET_KIND.MATERIAL, sharedMaterial, {
      name: 'SharedPBR',
      initialRefCount: 0,
    });
    expect(registry.register(ASSET_KIND.MATERIAL, sharedMaterial)).toBe(matId);

    expect(registry.retain(matId)).toBe(1);
    expect(registry.retain(matId)).toBe(2);

    expect(registry.release(matId)).toBe(false);
    expect(destroyMaterial).not.toHaveBeenCalled();
    expect(registry.getRefCount(matId)).toBe(1);

    expect(registry.release(matId)).toBe(true);
    expect(destroyMaterial).toHaveBeenCalledTimes(1);
    expect(registry.get(matId)).toBeNull();
    expect(registry.getIdByResource(sharedMaterial)).toBeNull();
  });

  it('integrates with RemoveObjectCommand and HistoryManager eviction safely', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus, { maxDepth: 1 });
    const registry = new AssetRegistry();
    const scene = createMockScene();

    const destroyMat = vi.fn();
    const matId = registry.register(ASSET_KIND.MATERIAL, { destroy: destroyMat }, { initialRefCount: 1 });
    const meshA = { id: 'mesh-a', materialId: matId };
    const meshB = { id: 'mesh-b', materialId: 'other' };
    scene.addChild(meshA);

    history.execute(
      new RemoveObjectCommand({
        parent: scene,
        object: meshA,
        objectId: meshA.id,
        eventBus: bus,
        onPermanentRemove: (removed) => {
          registry.release(removed.materialId);
        },
      })
    );

    expect(destroyMat).not.toHaveBeenCalled();

    history.undo();
    expect(scene.children).toContain(meshA);
    expect(destroyMat).not.toHaveBeenCalled();

    history.redo();
    expect(scene.children).not.toContain(meshA);
    expect(destroyMat).not.toHaveBeenCalled();

    history.execute(
      new AddObjectCommand({
        parent: scene,
        object: meshB,
        objectId: meshB.id,
        eventBus: bus,
      })
    );

    expect(destroyMat).toHaveBeenCalledTimes(1);
  });

  it('purges unused assets with refCount === 0', () => {
    const registry = new AssetRegistry();
    const destroyUnused = vi.fn();
    const destroyUsed = vi.fn();

    registry.register(ASSET_KIND.TEXTURE, { destroy: destroyUnused }, { initialRefCount: 0 });
    registry.register(ASSET_KIND.TEXTURE, { destroy: destroyUsed }, { initialRefCount: 1 });

    expect(registry.purgeUnusedEntries()).toHaveLength(1);
    expect(destroyUnused).toHaveBeenCalledTimes(1);
    expect(destroyUsed).not.toHaveBeenCalled();
    expect(registry.size).toBe(1);

    registry.disposeAll();
    expect(destroyUsed).toHaveBeenCalledTimes(1);
    expect(registry.size).toBe(0);
  });

  it('removes a registered entry directly via remove(id) without affecting others', () => {
    const registry = new AssetRegistry();
    const sharedId = registry.register(
      ASSET_KIND.MATERIAL,
      { baseColorHex: '#ff0000' },
      { initialRefCount: 0, keepAliveWhenUnused: true, metadata: { shared: true } }
    );
    const keepId = registry.register(
      ASSET_KIND.TEXTURE,
      { name: 'Tex' },
      { initialRefCount: 0, keepAliveWhenUnused: true }
    );

    expect(registry.remove(sharedId)).toBe(true);
    expect(registry.remove(sharedId)).toBe(false);
    expect(registry.get(sharedId)).toBeNull();
    expect(registry.get(keepId)).not.toBeNull();
  });
});
