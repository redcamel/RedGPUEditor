import { describe, expect, it } from 'vitest';
import { AssetBlobStore } from '../../../src/editor/assets/AssetBlobStore';
import { AssetImporter } from '../../../src/editor/assets/AssetImporter';
import { extractZipArchives } from '../../../src/editor/assets/ZipArchiveExtractor';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';

interface ZipEntrySpec {
  path: string;
  data: Uint8Array;
  deflate?: boolean;
}

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const writePromise = (async () => {
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    await writer.write(copy);
    await writer.close();
  })();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (!value) continue;
    chunks.push(value);
    total += value.byteLength;
  }
  await writePromise;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function buildTestZip(entries: ZipEntrySpec[]): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const method = entry.deflate ? 8 : 0;
    const payload = entry.deflate ? await deflateRaw(entry.data) : entry.data;

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lfhView = new DataView(lfh.buffer);
    lfhView.setUint32(0, 0x04034b50, true);
    lfhView.setUint16(4, 20, true);
    lfhView.setUint16(8, method, true);
    lfhView.setUint32(18, payload.byteLength, true);
    lfhView.setUint32(22, entry.data.byteLength, true);
    lfhView.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    localParts.push(lfh, payload);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cdView = new DataView(cd.buffer);
    cdView.setUint32(0, 0x02014b50, true);
    cdView.setUint16(4, 20, true);
    cdView.setUint16(6, 20, true);
    cdView.setUint16(10, method, true);
    cdView.setUint32(20, payload.byteLength, true);
    cdView.setUint32(24, entry.data.byteLength, true);
    cdView.setUint16(28, nameBytes.length, true);
    cdView.setUint32(42, localOffset, true);
    cd.set(nameBytes, 46);
    cdParts.push(cd);

    localOffset += lfh.byteLength + payload.byteLength;
  }

  let cdSize = 0;
  for (const part of cdParts) cdSize += part.byteLength;

  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, localOffset, true);

  const totalSize = localOffset + cdSize + eocd.byteLength;
  const archive = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    archive.set(part, cursor);
    cursor += part.byteLength;
  }
  for (const part of cdParts) {
    archive.set(part, cursor);
    cursor += part.byteLength;
  }
  archive.set(eocd, cursor);
  return archive.buffer;
}

describe('ZipArchiveExtractor', () => {
  it('extracts stored and deflated entries while filtering macOS metadata and path traversal', async () => {
    const encoder = new TextEncoder();
    const zipBuffer = await buildTestZip([
      { path: 'pkg/hello.txt', data: encoder.encode('stored-content'), deflate: false },
      { path: 'pkg/nested/compressed.txt', data: encoder.encode('deflated-content-1234567890'), deflate: true },
      { path: '__MACOSX/pkg/._hello.txt', data: encoder.encode('junk') },
      { path: 'pkg/.DS_Store', data: encoder.encode('junk') },
      { path: '../evil.txt', data: encoder.encode('blocked') },
    ]);

    const result = await extractZipArchives([{ name: 'bundle.zip', buffer: zipBuffer }]);
    expect(result.extractedCount).toBe(2);
    expect(result.files.map((f) => f.relativePath)).toEqual([
      'pkg/hello.txt',
      'pkg/nested/compressed.txt',
    ]);
    const decoder = new TextDecoder();
    expect(decoder.decode(result.files[0].buffer)).toBe('stored-content');
    expect(decoder.decode(result.files[1].buffer)).toBe('deflated-content-1234567890');
    expect(result.warnings.some((w) => w.includes('unsafe ZIP entry'))).toBe(true);
  });

  it('integrates with AssetImporter to auto-pack a zipped separate .gltf package into a GLTF asset', async () => {
    const encoder = new TextEncoder();
    const binBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const gltfJson = JSON.stringify({
      asset: { version: '2.0' },
      buffers: [{ uri: 'mesh.bin', byteLength: binBytes.byteLength }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: binBytes.byteLength }],
      images: [{ uri: 'textures/albedo.png', mimeType: 'image/png' }],
    });

    const zipBuffer = await buildTestZip([
      { path: 'Lamp/Lamp.gltf', data: encoder.encode(gltfJson), deflate: true },
      { path: 'Lamp/mesh.bin', data: binBytes, deflate: true },
      { path: 'Lamp/textures/albedo.png', data: pngBytes, deflate: false },
    ]);

    const registry = new AssetRegistry();
    const blobStore = new AssetBlobStore();
    const eventBus = new EditorEventBus();
    const warnings: string[] = [];
    const importer = new AssetImporter(registry, blobStore, eventBus, {
      generate: async () => null,
    });
    importer.setWarningHandler((msg) => warnings.push(msg));

    const imported = await importer.importFiles([{ name: 'Lamp.zip', buffer: zipBuffer }]);
    expect(warnings).toEqual([]);
    expect(imported).toHaveLength(1);
    expect(imported[0].kind).toBe(ASSET_KIND.GLTF);
    expect(imported[0].name).toBe('Lamp.gltf');
    expect(imported[0].metadata?.extension).toBe('gltf');
    expect(imported[0].metadata?.runtimeExtension).toBe('glb');
  });
});
