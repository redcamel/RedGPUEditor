import { describe, expect, it } from 'vitest';
import { AssetBlobStore } from '../../../src/editor/assets/AssetBlobStore';
import { AssetImporter } from '../../../src/editor/assets/AssetImporter';
import { extractZipBuffer } from '../../../src/editor/assets/ZipArchiveExtractor';
import {
  computeCrc32,
  isZipMagicBytes,
  packZipStoreBlob,
} from '../../../src/editor/assets/ZipArchivePacker';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import {
  packRedgpuProjectPackage,
  unpackRedgpuProjectPackage,
} from '../../../src/editor/serialization/RedgpuProjectPackage';

describe('ZipArchivePacker & RedgpuProjectPackage', () => {
  it('computes IEEE 802.3 CRC32 accurately and detects ZIP magic bytes', () => {
    const vector = new TextEncoder().encode('123456789');
    expect(computeCrc32(vector)).toBe(0xcbf43926);

    expect(isZipMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00]))).toBe(true);
    expect(isZipMagicBytes(new TextEncoder().encode('{"schemaVersion":"1.3.0"}'))).toBe(false);
    expect(isZipMagicBytes(new Uint8Array([0x50, 0x4b]))).toBe(false);
  });

  it('round-trips UTF-8 paths and binary payloads through packZipStoreBlob and extractZipBuffer', async () => {
    const binary = new Uint8Array([0, 1, 2, 3, 250, 251, 252, 255]);
    const text = new TextEncoder().encode('안녕하세요 RedGPU');
    const blob = packZipStoreBlob([
      { path: 'notes/한글_테스트.txt', data: text },
      { path: 'assets/model.glb', data: binary },
    ]);

    const archiveBuf = await blob.arrayBuffer();
    expect(isZipMagicBytes(archiveBuf)).toBe(true);

    const { files, warnings } = await extractZipBuffer('test.redgpu', archiveBuf);
    expect(warnings).toEqual([]);
    expect(files.length).toBe(2);

    const byPath = new Map(files.map((f) => [f.relativePath, f.buffer]));
    expect(new TextDecoder().decode(byPath.get('notes/한글_테스트.txt'))).toBe('안녕하세요 RedGPU');
    expect(Array.from(new Uint8Array(byPath.get('assets/model.glb') ?? new ArrayBuffer(0)))).toEqual(
      Array.from(binary)
    );
  });

  it('packs and unpacks a full .redgpu project package and restores exact UUIDs on a fresh PC', async () => {
    const glbBytes = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 16, 0, 0, 0]);
    const texBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 99, 100]);

    // PC #1: import assets and export into .redgpu package
    const bus1 = new EditorEventBus();
    const reg1 = new AssetRegistry();
    const store1 = new AssetBlobStore();
    const importer1 = new AssetImporter(reg1, store1, bus1, {
      generate: async () => 'data:image/webp;base64,AAAA',
    });

    const glbEntry = await importer1.importSource({
      name: 'Truck.glb',
      buffer: glbBytes.buffer,
    });
    const texEntry = await importer1.importSource({
      name: 'Diffuse.png',
      buffer: texBytes.buffer,
    });
    expect(glbEntry).not.toBeNull();
    expect(texEntry).not.toBeNull();

    const glbAsset = await importer1.exportAssetForPackage(glbEntry?.id ?? '');
    const texAsset = await importer1.exportAssetForPackage(texEntry?.id ?? '');
    expect(glbAsset).not.toBeNull();
    expect(texAsset).not.toBeNull();

    const sceneJson = JSON.stringify({
      schemaVersion: '1.3.0',
      sceneName: 'Portable Showroom',
      nodes: [{ id: 'n1', modelAssetId: glbEntry?.id, textureAssetId: texEntry?.id }],
    });

    const pkgBlob = packRedgpuProjectPackage(
      sceneJson,
      [glbAsset, texAsset].filter((a): a is NonNullable<typeof a> => a !== null)
    );
    const pkgBuf = await pkgBlob.arrayBuffer();
    expect(isZipMagicBytes(pkgBuf)).toBe(true);

    // PC #2: brand-new empty Registry & BlobStore
    const bus2 = new EditorEventBus();
    const reg2 = new AssetRegistry();
    const store2 = new AssetBlobStore();
    const importer2 = new AssetImporter(reg2, store2, bus2, {
      generate: async () => null,
    });

    const unpacked = await unpackRedgpuProjectPackage(pkgBuf, 'Portable_Showroom.redgpu');
    expect(unpacked.warnings).toEqual([]);
    expect(unpacked.sceneJson).toBe(sceneJson);
    expect(unpacked.assets.length).toBe(2);

    for (const asset of unpacked.assets) {
      const newlyAdded = await importer2.restoreAssetFromPackage(asset);
      expect(newlyAdded).toBe(true);
    }
    // Second restore is idempotent (no duplicates)
    expect(await importer2.restoreAssetFromPackage(unpacked.assets[0])).toBe(false);

    const restoredGlb = reg2.get(glbEntry?.id ?? '');
    const restoredTex = reg2.get(texEntry?.id ?? '');
    expect(restoredGlb?.kind).toBe(ASSET_KIND.GLTF);
    expect(restoredGlb?.name).toBe('Truck.glb');
    expect(restoredTex?.kind).toBe(ASSET_KIND.TEXTURE);
    expect(restoredTex?.name).toBe('Diffuse.png');

    const storedGlbBuf = await store2.getBlob(glbEntry?.id ?? '');
    expect(Array.from(new Uint8Array(storedGlbBuf ?? new ArrayBuffer(0)))).toEqual(
      Array.from(glbBytes)
    );
  });
});
