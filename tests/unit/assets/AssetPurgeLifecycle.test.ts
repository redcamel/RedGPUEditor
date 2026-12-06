import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetBlobStore } from '../../../src/editor/assets/AssetBlobStore';
import { AssetImporter } from '../../../src/editor/assets/AssetImporter';
import { AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';

describe('AssetPurgeLifecycle', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retains library assets across release(0) and purges only unreferenced entries with ObjectURL revocation', async () => {
    const createSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:mock-${Math.random().toString(36).slice(2, 8)}`);
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const bus = new EditorEventBus();
    const registry = new AssetRegistry();
    const blobStore = new AssetBlobStore();
    const importer = new AssetImporter(registry, blobStore, bus);

    const tex = await importer.importSource({
      name: 'crate.png',
      buffer: new Uint8Array([1, 2, 3, 4]).buffer,
    });
    const glb = await importer.importSource({
      name: 'chair.glb',
      buffer: new Uint8Array([5, 6, 7, 8]).buffer,
    });
    const hdr = await importer.importSource({
      name: 'sky.hdr',
      buffer: new Uint8Array([9, 10, 11, 12]).buffer,
    });

    expect(tex).not.toBeNull();
    expect(glb).not.toBeNull();
    expect(hdr).not.toBeNull();
    if (!tex || !glb || !hdr) return;

    // Acquire blob URLs and retain tex + glb, leaving hdr unused
    const texUrl = importer.acquireObjectUrl(tex.id);
    const hdrUrl = importer.acquireObjectUrl(hdr.id);
    expect(texUrl?.taggedUrl).toMatch(/#\.png$/);
    expect(hdrUrl?.taggedUrl).toMatch(/#\.hdr$/);
    expect(createSpy).toHaveBeenCalledTimes(2);

    registry.retain(tex.id);
    registry.retain(glb.id);

    // Releasing tex back to 0 must keep it alive in Asset Browser until explicit purge
    expect(registry.release(tex.id)).toBe(false);
    expect(registry.get(tex.id)).not.toBeNull();
    expect(registry.getRefCount(tex.id)).toBe(0);

    // Explicit purge removes tex and hdr, revokes their ObjectURLs, deletes BlobStore records, preserves glb
    const purgedIds = await importer.purgeUnusedIds();
    expect(purgedIds).toHaveLength(2);
    expect(purgedIds).toContain(tex.id);
    expect(purgedIds).toContain(hdr.id);
    expect(purgedIds).not.toContain(glb.id);
    expect(revokeSpy).toHaveBeenCalledTimes(2);
    expect(revokeSpy).toHaveBeenCalledWith(texUrl?.rawUrl);
    expect(revokeSpy).toHaveBeenCalledWith(hdrUrl?.rawUrl);
    expect(registry.get(tex.id)).toBeNull();
    expect(registry.get(hdr.id)).toBeNull();
    expect(registry.get(glb.id)).not.toBeNull();
    expect(await blobStore.listAll()).toHaveLength(1);
    expect(await blobStore.get(glb.id)).not.toBeNull();

    // Calling purgeUnusedIds again when all remaining assets are retained returns empty array
    expect(await importer.purgeUnusedIds()).toHaveLength(0);
  });

  it('deleteUnusedAsset removes a single unused asset and refuses in-use assets', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(
      () => `blob:mock-${Math.random().toString(36).slice(2, 8)}`
    );
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const bus = new EditorEventBus();
    const registry = new AssetRegistry();
    const blobStore = new AssetBlobStore();
    const importer = new AssetImporter(registry, blobStore, bus);

    const tex = await importer.importSource({
      name: 'brick.png',
      buffer: new Uint8Array([1, 2, 3, 4]).buffer,
    });
    expect(tex).not.toBeNull();
    if (!tex) return;

    const url = importer.acquireObjectUrl(tex.id);
    registry.retain(tex.id);
    expect(await importer.deleteUnusedAsset(tex.id)).toBe(false);
    expect(registry.get(tex.id)).not.toBeNull();

    registry.release(tex.id);
    expect(await importer.deleteUnusedAsset(tex.id)).toBe(true);
    expect(registry.get(tex.id)).toBeNull();
    expect(await blobStore.get(tex.id)).toBeNull();
    expect(revokeSpy).toHaveBeenCalledWith(url?.rawUrl);
  });
});
