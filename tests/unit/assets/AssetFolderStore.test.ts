import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { AssetFolderStore } from '../../../src/editor/assets/AssetFolderStore';

describe('AssetFolderStore', () => {
  it('supports folder CRUD, nested paths, descendant queries, and cycle prevention', () => {
    const bus = new EditorEventBus();
    const store = new AssetFolderStore(bus, 'test-folders-crud');

    const rootA = store.createFolder('Characters');
    const subB = store.createFolder('Textures', rootA.id);
    const subC = store.createFolder('Armor', subB.id);

    expect(store.listFolders()).toHaveLength(3);
    expect(store.getFolderPath(subC.id).map((f) => f.name)).toEqual([
      'Characters',
      'Textures',
      'Armor',
    ]);

    const descendants = store.getDescendantFolderIds(rootA.id);
    expect(descendants.has(rootA.id)).toBe(true);
    expect(descendants.has(subB.id)).toBe(true);
    expect(descendants.has(subC.id)).toBe(true);

    // Cycle prevention: cannot move a folder into itself or its descendant
    expect(store.canMoveFolder(rootA.id, rootA.id)).toBe(false);
    expect(store.canMoveFolder(rootA.id, subC.id)).toBe(false);
    expect(store.moveFolder(rootA.id, subC.id)).toBe(false);

    // Rename folder
    expect(store.renameFolder(subB.id, 'PBR Maps')).toBe(true);
    expect(store.getFolder(subB.id)?.name).toBe('PBR Maps');
  });

  it('safely migrates child folders and assigned assets to parent when deleting a folder', () => {
    const bus = new EditorEventBus();
    const store = new AssetFolderStore(bus, 'test-folders-delete');

    const parent = store.createFolder('Environment');
    const mid = store.createFolder('Foliage', parent.id);
    const leaf = store.createFolder('Trees', mid.id);

    expect(store.setAssetFolder('asset-leaf-1', mid.id)).toBe(true);
    expect(store.setAssetFolder('asset-tree-1', leaf.id)).toBe(true);
    expect(store.getAssetFolderId('asset-leaf-1')).toBe(mid.id);

    // Delete middle folder: child folder `leaf` and asset `asset-leaf-1` must move up to `parent`
    expect(store.deleteFolder(mid.id)).toBe(true);
    expect(store.getFolder(mid.id)).toBeNull();
    expect(store.getFolder(leaf.id)?.parentId).toBe(parent.id);
    expect(store.getAssetFolderId('asset-leaf-1')).toBe(parent.id);
    expect(store.getAssetFolderId('asset-tree-1')).toBe(leaf.id);

    // Delete top-level parent: asset-leaf-1 becomes unfiled (null)
    expect(store.deleteFolder(parent.id)).toBe(true);
    expect(store.getAssetFolderId('asset-leaf-1')).toBeNull();
    expect(store.getFolder(leaf.id)?.parentId).toBeNull();
  });

  it('handles asset folder assignment and cleanup cleanly', () => {
    const bus = new EditorEventBus();
    const store = new AssetFolderStore(bus, 'test-folders-assets');

    const folder = store.createFolder('Materials');
    expect(store.setAssetFolder('mat-1', folder.id)).toBe(true);
    expect(store.getAssetFolderId('mat-1')).toBe(folder.id);

    // Assigning to unknown folder safely falls back to null (unfiled)
    expect(store.setAssetFolder('mat-1', 'non-existent-id')).toBe(true);
    expect(store.getAssetFolderId('mat-1')).toBeNull();

    // Remove mapping
    store.setAssetFolder('mat-2', folder.id);
    store.removeAssetMapping('mat-2');
    expect(store.getAssetFolderId('mat-2')).toBeNull();
  });
});
