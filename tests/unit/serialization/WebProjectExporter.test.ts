import { describe, expect, it } from 'vitest';
import { collectReferencedAssetIdsFromSceneJson } from '../../../src/editor/serialization/SceneAssetRefCollector';
import { SCENE_SCHEMA_VERSION } from '../../../src/editor/serialization/SceneSchema';
import { buildStandaloneHtmlBlob } from '../../../src/editor/serialization/WebProjectExporter';
import {
  dataUrlToBlob,
  detectGltfBinaryExtension,
  ensureGltfExtensionUrl,
  extractFileExtension,
} from '../../../src/runtime/RuntimeAssetUrlUtils';

describe('Standalone HTML Exporter & Runtime Asset URL Utils', () => {
  it('builds a 100% offline self-contained single HTML file with zero CDN dependencies', async () => {
    const sceneJson = JSON.stringify({
      schemaVersion: SCENE_SCHEMA_VERSION,
      sceneId: 'standalone-1',
      sceneName: 'Instant Preview',
      nodes: [],
      assets: { geometries: {}, materials: {} },
    });
    const dummyTex = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

    const htmlBlob = buildStandaloneHtmlBlob({
      sceneName: 'Instant Preview',
      sceneJson,
      standaloneBundleSource: 'const t={};function Q(){} export { t as RedGPU, Q as loadRedGPUScene };',
      autoPlayAnimation: true,
      assets: [
        {
          assetId: 'tex-inline',
          kind: 'texture',
          name: 'logo.png',
          extension: 'png',
          mimeType: 'image/png',
          byteLength: 4,
          contentKey: 'sha-logo',
          thumbnailDataUrl: null,
          createdAt: 1,
          buffer: dummyTex.buffer.slice(0),
        },
      ],
    });

    const html = await htmlBlob.text();
    expect(html).not.toContain('esm.sh');
    expect(html).not.toContain('<script type="importmap">');
    expect(html).toContain('const __RedGPU = t;');
    expect(html).toContain('const __loadRedGPUScene = Q;');
    expect(html).not.toContain('export { t as RedGPU, Q as loadRedGPUScene }');
    expect(html).toContain('"sceneName":"Instant Preview"');
    expect(html).toContain('data:image/png;base64,iVBORw==');
    expect(html).toContain("if (location.protocol === 'file:')");
    expect(html).toContain("rawUrl.lastIndexOf('blob:')");
  });

  it('appends #.glb or #.gltf fragment extension tags for extensionless blob/data URLs', () => {
    expect(ensureGltfExtensionUrl('blob:null/abc-123', 'CesiumMilkTruck.glb')).toBe(
      'blob:null/abc-123#.glb'
    );
    expect(ensureGltfExtensionUrl('blob:null/abc-123', 'DamagedHelmet.gltf')).toBe(
      'blob:null/abc-123#.gltf'
    );
    expect(ensureGltfExtensionUrl('blob:null/abc-123#.glb', 'CesiumMilkTruck.glb')).toBe(
      'blob:null/abc-123#.glb'
    );
    expect(ensureGltfExtensionUrl('./assets/model.glb', 'model.glb')).toBe('./assets/model.glb');
    expect(ensureGltfExtensionUrl('blob:null/no-meta')).toBe('blob:null/no-meta#.glb');

    expect(extractFileExtension('assets/CesiumMilkTruck.glb')).toBe('glb');
    expect(extractFileExtension(undefined, 'model/gltf-binary')).toBe('glb');
    expect(extractFileExtension(undefined, 'model/gltf+json')).toBe('gltf');

    const decoded = dataUrlToBlob('data:model/gltf-binary;base64,Z2xURg==');
    expect(decoded).not.toBeNull();
    expect(decoded?.mimeType).toBe('model/gltf-binary');
    expect(decoded?.blob.size).toBe(4);
    expect(decoded ? detectGltfBinaryExtension(decoded.bytes) : '').toBe('glb');
    expect(detectGltfBinaryExtension(new Uint8Array([0x7b, 0x22, 0x61, 0x73]))).toBe('');
  });

  it('collects referenced asset IDs across ui2d, hdrEnvironments, and node customShader uniforms', () => {
    const sceneJson = JSON.stringify({
      schemaVersion: SCENE_SCHEMA_VERSION,
      sceneId: 'ref-collector-1',
      environmentAssetId: 'hdr-main',
      assets: {
        geometries: {},
        materials: {},
        hdrEnvironments: { 'hdr-alt': { id: 'hdr-alt', kind: 'hdr', name: 'alt.hdr' } },
      },
      nodes: [
        {
          id: 'shader-node',
          name: 'ShaderBox',
          type: 'mesh',
          transform: { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1 },
          customShader: {
            uniforms: [{ name: 'uTex', kind: 'texture', value: 'tex-shader-01' }],
          },
          children: [],
        },
      ],
      ui2d: [
        {
          id: 'hud-1',
          name: 'Logo',
          nodeKind: 'sprite2d',
          transform2D: { anchor: 'top-left', offsetX: 0, offsetY: 0, rotation: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0 },
          sprite2D: { textureAssetId: 'tex-ui2d-01' },
          children: [],
        },
      ],
    });

    const ids = collectReferencedAssetIdsFromSceneJson(sceneJson);
    expect(ids).toContain('hdr-main');
    expect(ids).toContain('hdr-alt');
    expect(ids).toContain('tex-shader-01');
    expect(ids).toContain('tex-ui2d-01');
  });
});
