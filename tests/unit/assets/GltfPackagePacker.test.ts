import { describe, expect, it } from 'vitest';
import { AssetBlobStore } from '../../../src/editor/assets/AssetBlobStore';
import { AssetImporter } from '../../../src/editor/assets/AssetImporter';
import { packGltfPackages } from '../../../src/editor/assets/GltfPackagePacker';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';

function parseGlb(buffer: ArrayBuffer): {
  json: Record<string, unknown>;
  bin: Uint8Array;
} {
  const view = new DataView(buffer);
  expect(view.getUint32(0, true)).toBe(0x46546c67); // 'glTF'
  expect(view.getUint32(4, true)).toBe(2);
  expect(view.getUint32(8, true)).toBe(buffer.byteLength);

  const jsonChunkLength = view.getUint32(12, true);
  expect(view.getUint32(16, true)).toBe(0x4e4f534a); // 'JSON'
  expect(jsonChunkLength % 4).toBe(0);

  const jsonBytes = new Uint8Array(buffer, 20, jsonChunkLength);
  const json = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes)) as Record<string, unknown>;

  const binHeaderOffset = 20 + jsonChunkLength;
  if (binHeaderOffset >= buffer.byteLength) {
    return { json, bin: new Uint8Array(0) };
  }
  const binChunkLength = view.getUint32(binHeaderOffset, true);
  expect(view.getUint32(binHeaderOffset + 4, true)).toBe(0x004e4942); // 'BIN\0'
  expect(binChunkLength % 4).toBe(0);

  const bin = new Uint8Array(buffer, binHeaderOffset + 8, binChunkLength);
  return { json, bin };
}

function encodeJson(obj: unknown): ArrayBuffer {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

describe('GltfPackagePacker', () => {
  it('packs separate .gltf + .bin + external textures into a valid single .glb and consumes companion files', () => {
    const binBytes = new Uint8Array([10, 20, 30, 40, 50]); // 5 bytes (tests 4-byte alignment)
    const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9, 8]);
    const unrelatedPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 7, 7]);

    const gltfJson = {
      asset: { version: '2.0' },
      buffers: [{ uri: 'DragonDispersion.bin', byteLength: binBytes.byteLength }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: binBytes.byteLength }],
      images: [
        { uri: 'Dragon_ThicknessMap.jpg' },
        { uri: './CheckerWithLines.png' },
      ],
    };

    const result = packGltfPackages([
      { name: 'DragonDispersion.gltf', buffer: encodeJson(gltfJson) },
      { name: 'DragonDispersion.bin', buffer: binBytes.buffer },
      { name: 'Dragon_ThicknessMap.jpg', buffer: jpgBytes.buffer },
      { name: 'CheckerWithLines.png', buffer: pngBytes.buffer },
      { name: 'UnrelatedSky.png', buffer: unrelatedPng.buffer },
    ]);

    expect(result.warnings).toHaveLength(0);
    expect(result.packedCount).toBe(1);
    // 1 packed GLB + 1 unrelated texture (companion .bin/.jpg/.png are consumed)
    expect(result.files).toHaveLength(2);
    expect(result.files[0].name).toBe('DragonDispersion.gltf');
    expect(result.files[0].runtimeExtension).toBe('glb');
    expect(result.files[0].mimeType).toBe('model/gltf-binary');
    expect(result.files[1].name).toBe('UnrelatedSky.png');

    const { json, bin } = parseGlb(result.files[0].buffer);
    const buffers = json.buffers as Array<{ byteLength: number; uri?: string }>;
    const bufferViews = json.bufferViews as Array<{
      buffer: number;
      byteOffset: number;
      byteLength: number;
    }>;
    const images = json.images as Array<{
      bufferView?: number;
      mimeType?: string;
      uri?: string;
    }>;

    expect(buffers).toHaveLength(1);
    expect(buffers[0].uri).toBeUndefined();
    expect(bufferViews).toHaveLength(3);

    // Check original .bin payload
    expect(bin.slice(bufferViews[0].byteOffset, bufferViews[0].byteOffset + 5)).toEqual(binBytes);

    // Check embedded JPG & PNG images
    expect(images[0].uri).toBeUndefined();
    expect(images[0].mimeType).toBe('image/jpeg');
    expect(images[0].bufferView).toBe(1);
    expect(bufferViews[1].byteOffset % 4).toBe(0);
    expect(
      bin.slice(bufferViews[1].byteOffset, bufferViews[1].byteOffset + jpgBytes.byteLength)
    ).toEqual(jpgBytes);

    expect(images[1].uri).toBeUndefined();
    expect(images[1].mimeType).toBe('image/png');
    expect(images[1].bufferView).toBe(2);
    expect(bufferViews[2].byteOffset % 4).toBe(0);
    expect(
      bin.slice(bufferViews[2].byteOffset, bufferViews[2].byteOffset + pngBytes.byteLength)
    ).toEqual(pngBytes);
  });

  it('remaps multi-buffer offsets and EXT_meshopt_compression bufferViews with nested relative paths', () => {
    const buf0 = new Uint8Array([1, 2, 3]); // aligned -> 4
    const buf1 = new Uint8Array([4, 5, 6, 7]);
    const texBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46]); // webp header stub

    const gltfJson = {
      asset: { version: '2.0' },
      buffers: [
        { uri: 'mesh0.bin', byteLength: buf0.byteLength },
        { uri: 'data/mesh1.bin', byteLength: buf1.byteLength },
      ],
      bufferViews: [
        {
          buffer: 1,
          byteOffset: 2,
          byteLength: 2,
          extensions: {
            EXT_meshopt_compression: {
              buffer: 1,
              byteOffset: 1,
              byteLength: 3,
            },
          },
        },
      ],
      images: [{ uri: 'textures/albedo.webp' }],
    };

    const result = packGltfPackages([
      {
        name: 'hero.gltf',
        relativePath: 'HeroModel/hero.gltf',
        buffer: encodeJson(gltfJson),
      },
      {
        name: 'mesh0.bin',
        relativePath: 'HeroModel/mesh0.bin',
        buffer: buf0.buffer,
      },
      {
        name: 'mesh1.bin',
        relativePath: 'HeroModel/data/mesh1.bin',
        buffer: buf1.buffer,
      },
      {
        name: 'albedo.webp',
        relativePath: 'HeroModel/textures/albedo.webp',
        buffer: texBytes.buffer,
      },
    ]);

    expect(result.warnings).toHaveLength(0);
    expect(result.files).toHaveLength(1);
    const { json, bin } = parseGlb(result.files[0].buffer);
    const bvs = json.bufferViews as Array<{
      buffer: number;
      byteOffset: number;
      extensions?: { EXT_meshopt_compression?: { buffer: number; byteOffset: number } };
    }>;

    // buf0 was 3 bytes -> padded to 4, so buf1 starts at offset 4
    expect(bvs[0].buffer).toBe(0);
    expect(bvs[0].byteOffset).toBe(4 + 2);
    expect(bvs[0].extensions?.EXT_meshopt_compression?.buffer).toBe(0);
    expect(bvs[0].extensions?.EXT_meshopt_compression?.byteOffset).toBe(4 + 1);
    expect(bin.slice(4, 8)).toEqual(buf1);
  });

  it('reports missing external companion files via warnings and integrates with AssetImporter', async () => {
    const bus = new EditorEventBus();
    const registry = new AssetRegistry();
    const blobStore = new AssetBlobStore();
    const importer = new AssetImporter(registry, blobStore, bus);
    const warnings: string[] = [];
    importer.setWarningHandler((msg) => warnings.push(msg));

    const gltfJson = {
      asset: { version: '2.0' },
      buffers: [{ uri: 'missing.bin', byteLength: 16 }],
      images: [{ uri: 'missing_tex.jpg' }],
    };

    const imported = await importer.importFiles([
      { name: 'Incomplete.gltf', buffer: encodeJson(gltfJson) },
    ]);

    expect(imported).toHaveLength(0);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('missing.bin');
    expect(warnings[0]).toContain('missing_tex.jpg');

    // Now import complete package through AssetImporter.importFiles
    const binBytes = new Uint8Array([1, 2, 3, 4]);
    const completeJson = {
      asset: { version: '2.0' },
      buffers: [{ uri: 'complete.bin', byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 4 }],
    };
    const importedComplete = await importer.importFiles([
      { name: 'Complete.gltf', buffer: encodeJson(completeJson) },
      { name: 'complete.bin', buffer: binBytes.buffer },
    ]);

    expect(importedComplete).toHaveLength(1);
    expect(importedComplete[0].kind).toBe(ASSET_KIND.GLTF);
    expect(importedComplete[0].name).toBe('Complete.gltf');
    expect(importedComplete[0].metadata?.extension).toBe('gltf');
    expect(importedComplete[0].metadata?.runtimeExtension).toBe('glb');
    expect(
      (importedComplete[0].metadata?.compressionBadges as Array<{ label: string }> | undefined)?.map(
        (b) => b.label
      )
    ).toEqual(['GLTF']);

    // Embedded data-URI .gltf gets EMBED badge
    const embeddedJson = {
      asset: { version: '2.0' },
      extensionsUsed: ['KHR_draco_mesh_compression'],
      buffers: [{ uri: 'data:application/octet-stream;base64,AQIDBA==', byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 4 }],
    };
    const importedEmbedded = await importer.importFiles([
      { name: 'DuckEmbedded.gltf', buffer: encodeJson(embeddedJson) },
    ]);
    expect(importedEmbedded).toHaveLength(1);
    expect(importedEmbedded[0].name).toBe('DuckEmbedded.gltf');
    expect(
      (importedEmbedded[0].metadata?.compressionBadges as Array<{ label: string }> | undefined)?.map(
        (b) => b.label
      )
    ).toEqual(['EMBED', 'DRACO']);
  });

  it('preserves EXT_meshopt_compression fallback buffers in buffers[1..] while placing BIN chunk at buffers[0]', () => {
    const compressedBin = new Uint8Array([0xaa, 0xbb, 0xcc, 0xdd]);
    const gltfJson = {
      asset: { version: '2.0' },
      buffers: [
        { byteLength: 1024, extensions: { EXT_meshopt_compression: { fallback: true } } },
        { uri: 'compressed.bin', byteLength: compressedBin.byteLength },
      ],
      bufferViews: [
        {
          buffer: 0,
          byteOffset: 0,
          byteLength: 1024,
          extensions: {
            EXT_meshopt_compression: {
              buffer: 1,
              byteOffset: 0,
              byteLength: compressedBin.byteLength,
            },
          },
        },
      ],
    };

    const result = packGltfPackages([
      { name: 'meshopt.gltf', buffer: encodeJson(gltfJson) },
      { name: 'compressed.bin', buffer: compressedBin.buffer },
    ]);

    expect(result.warnings).toHaveLength(0);
    expect(result.files).toHaveLength(1);
    const { json, bin } = parseGlb(result.files[0].buffer);
    const buffers = json.buffers as Array<{
      byteLength: number;
      extensions?: { EXT_meshopt_compression?: { fallback?: boolean } };
    }>;
    const bvs = json.bufferViews as Array<{
      buffer: number;
      extensions?: { EXT_meshopt_compression?: { buffer: number; byteOffset: number } };
    }>;

    // buffers[0] is the GLB BIN chunk; buffers[1] preserves the fallback buffer
    expect(buffers).toHaveLength(2);
    expect(buffers[0].byteLength).toBe(4);
    expect(buffers[1].byteLength).toBe(1024);
    expect(buffers[1].extensions?.EXT_meshopt_compression?.fallback).toBe(true);
    // bufferView.buffer remapped from old 0 -> new 1 (fallback); meshopt.buffer remapped from old 1 -> new 0 (BIN)
    expect(bvs[0].buffer).toBe(1);
    expect(bvs[0].extensions?.EXT_meshopt_compression?.buffer).toBe(0);
    expect(bin.slice(0, 4)).toEqual(compressedBin);
  });
});
