import { describe, expect, it } from 'vitest';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { AssetBlobStore } from '../../../src/editor/assets/AssetBlobStore';
import { AssetImporter, classifyAssetFile } from '../../../src/editor/assets/AssetImporter';

describe('AssetImporter', () => {
  it('classifies supported asset extensions and ignores unsupported files', () => {
    expect(classifyAssetFile('hero.glb')).toEqual({
      kind: ASSET_KIND.GLTF,
      extension: 'glb',
      mimeType: 'model/gltf-binary',
    });
    expect(classifyAssetFile('scene.GLTF')?.kind).toBe(ASSET_KIND.GLTF);
    expect(classifyAssetFile('albedo.webp')?.kind).toBe(ASSET_KIND.TEXTURE);
    expect(classifyAssetFile('studio.hdr')?.kind).toBe(ASSET_KIND.HDR);
    expect(classifyAssetFile('notes.txt')).toBeNull();
    expect(classifyAssetFile('noext')).toBeNull();
  });

  it('imports, deduplicates identical content, persists, hydrates, and purges unused assets', async () => {
    const bus = new EditorEventBus();
    const registry = new AssetRegistry();
    const blobStore = new AssetBlobStore();
    const importer = new AssetImporter(registry, blobStore, bus);

    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer;
    const glbBytes = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]).buffer;

    const imported = await importer.importFiles([
      { name: 'albedo.png', buffer: pngBytes },
      { name: 'albedo_duplicate.png', buffer: pngBytes },
      { name: 'model.glb', buffer: glbBytes },
      { name: 'ignored.txt', buffer: new Uint8Array([1, 2]).buffer },
    ]);

    expect(imported).toHaveLength(3);
    expect(imported[0].id).toBe(imported[1].id);
    expect(registry.listByKind()).toHaveLength(2);
    expect(await blobStore.listAll()).toHaveLength(2);

    // Simulate reload hydration into fresh registry & importer backed by same blob store
    const freshRegistry = new AssetRegistry();
    const freshImporter = new AssetImporter(freshRegistry, blobStore, bus);
    const hydratedCount = await freshImporter.hydrateFromBlobStore();
    expect(hydratedCount).toBe(2);
    expect(freshRegistry.get(imported[0].id)?.name).toBe('albedo.png');
    // v0.0.19 lazy loading: metadata is hydrated, binary buffers remain unloaded until requested
    expect(freshImporter.hasAssetBuffer(imported[0].id)).toBe(false);
    expect(freshImporter.hasAssetBuffer(imported[2].id)).toBe(false);

    // On-demand load fetches binary into cache
    const loadedModel = await freshImporter.ensureAssetBuffer(imported[2].id);
    expect(loadedModel).toBe(true);
    expect(freshImporter.hasAssetBuffer(imported[2].id)).toBe(true);
    expect(freshImporter.hasAssetBuffer(imported[0].id)).toBe(false);

    // Update thumbnail via metadata-only write without touching binary
    await freshImporter.updateAssetThumbnail(imported[2].id, 'data:image/png;base64,UPDATED', 2);
    expect((await blobStore.getMeta(imported[2].id))?.thumbnailDataUrl).toBe(
      'data:image/png;base64,UPDATED'
    );
    expect((await blobStore.getMeta(imported[2].id))?.thumbnailVersion).toBe(2);
    expect(new Uint8Array((await blobStore.getBlob(imported[2].id)) ?? new ArrayBuffer(0))).toEqual(
      new Uint8Array(glbBytes)
    );

    // Retain model asset, purge unused texture
    freshRegistry.retain(imported[2].id);
    const purgedIds = await freshImporter.purgeUnusedIds();
    expect(purgedIds).toHaveLength(1);
    expect(freshRegistry.get(imported[0].id)).toBeNull();
    expect(freshRegistry.get(imported[2].id)).not.toBeNull();
    expect(await blobStore.get(imported[0].id)).toBeNull();
  });
});
