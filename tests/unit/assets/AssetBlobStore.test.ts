import { describe, expect, it } from 'vitest';
import { ASSET_KIND } from '../../../src/editor/core/AssetRegistry';
import { AssetBlobStore } from '../../../src/editor/assets/AssetBlobStore';

describe('AssetBlobStore', () => {
  it('saves, reads, lists, deletes, and clears binary asset records via in-memory fallback', async () => {
    const store = new AssetBlobStore();
    const bytes = new Uint8Array([1, 2, 3, 4]).buffer;

    await store.save({
      assetId: 'asset-1',
      kind: ASSET_KIND.TEXTURE,
      name: 'brick.png',
      extension: 'png',
      mimeType: 'image/png',
      byteLength: 4,
      contentKey: 'texture:4:1234',
      buffer: bytes,
      thumbnailDataUrl: 'data:image/png;base64,AAAA',
      createdAt: 1000,
    });

    const loaded = await store.get('asset-1');
    expect(loaded).not.toBeNull();
    expect(loaded?.name).toBe('brick.png');
    expect(new Uint8Array(loaded?.buffer ?? new ArrayBuffer(0))).toEqual(new Uint8Array([1, 2, 3, 4]));

    // v0.0.19 2-store API: listAllMeta, getMeta, getBlob, updateMeta (binary untouched)
    const metas = await store.listAllMeta();
    expect(metas).toHaveLength(1);
    expect(metas[0].name).toBe('brick.png');
    expect('buffer' in metas[0]).toBe(false);

    const updated = await store.updateMeta('asset-1', {
      name: 'brick_renamed.png',
      folderId: 'folder-textures',
      thumbnailDataUrl: 'data:image/png;base64,BBBB',
      thumbnailVersion: 3,
    });
    expect(updated).toBe(true);
    const reloadedMeta = await store.getMeta('asset-1');
    expect(reloadedMeta?.name).toBe('brick_renamed.png');
    expect(reloadedMeta?.folderId).toBe('folder-textures');
    expect(reloadedMeta?.thumbnailVersion).toBe(3);

    const reloadedBlob = await store.getBlob('asset-1');
    expect(new Uint8Array(reloadedBlob ?? new ArrayBuffer(0))).toEqual(new Uint8Array([1, 2, 3, 4]));

    const all = await store.listAll();
    expect(all).toHaveLength(1);

    await store.delete('asset-1');
    expect(await store.get('asset-1')).toBeNull();
    expect(await store.getMeta('asset-1')).toBeNull();
    expect(await store.getBlob('asset-1')).toBeNull();

    await store.save({
      assetId: 'asset-2',
      kind: ASSET_KIND.GLTF,
      name: 'box.glb',
      extension: 'glb',
      mimeType: 'model/gltf-binary',
      byteLength: 4,
      contentKey: 'gltf:4:5678',
      buffer: bytes,
      thumbnailDataUrl: null,
      createdAt: 2000,
    });
    await store.clear();
    expect(await store.listAll()).toHaveLength(0);
  });
});
