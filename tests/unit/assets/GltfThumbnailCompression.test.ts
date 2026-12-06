import { describe, expect, it } from 'vitest';
import { ASSET_KIND } from '../../../src/editor/core/AssetRegistry';
import {
  DefaultThumbnailGenerator,
  detectGltfCompressionBadges,
} from '../../../src/editor/assets/ThumbnailGenerator';

function buildGlbBuffer(jsonObj: object): ArrayBuffer {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(jsonObj));
  const paddedLen = Math.ceil(jsonBytes.byteLength / 4) * 4;
  const totalLen = 12 + 8 + paddedLen;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, totalLen, true);
  view.setUint32(12, paddedLen, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  const out = new Uint8Array(buf, 20, paddedLen);
  out.fill(0x20);
  out.set(jsonBytes);
  return buf;
}

describe('GLTF Thumbnail & Compression Detection', () => {
  it('returns empty compression badges for uncompressed GLB and omits GLTF badge from SVG', async () => {
    const glb = buildGlbBuffer({ asset: { version: '2.0' } });
    expect(detectGltfCompressionBadges(glb)).toEqual([]);

    const gen = new DefaultThumbnailGenerator();
    const url = await gen.generate({
      kind: ASSET_KIND.GLTF,
      name: 'Duck.glb',
      mimeType: 'model/gltf-binary',
      buffer: glb,
    });
    expect(url).toBeTruthy();
    const decoded = decodeURIComponent(url ?? '');
    expect(decoded).not.toContain('>GLTF<');
    expect(decoded).not.toContain('Duck.glb');
  });

  it('detects Draco, Meshopt, and KTX2 compression extensions in GLB and GLTF JSON', async () => {
    const glb = buildGlbBuffer({
      asset: { version: '2.0' },
      extensionsUsed: ['KHR_draco_mesh_compression', 'KHR_texture_basisu'],
    });
    const badges = detectGltfCompressionBadges(glb);
    expect(badges.map((b) => b.label)).toEqual(['DRACO', 'KTX2']);

    const gen = new DefaultThumbnailGenerator();
    const url = await gen.generate({
      kind: ASSET_KIND.GLTF,
      name: 'Compressed.glb',
      mimeType: 'model/gltf-binary',
      buffer: glb,
    });
    const decoded = decodeURIComponent(url ?? '');
    expect(decoded).toContain('>DRACO<');
    expect(decoded).toContain('>KTX2<');

    const gltfJson = new TextEncoder().encode(
      JSON.stringify({
        asset: { version: '2.0' },
        extensionsRequired: ['EXT_meshopt_compression', 'EXT_texture_webp'],
      })
    ).buffer;
    expect(detectGltfCompressionBadges(gltfJson).map((b) => b.label)).toEqual(['MESHOPT', 'WEBP']);
  });
});
