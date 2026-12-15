import { describe, expect, it } from 'vitest';
import { extractZipBuffer } from '../../../src/editor/assets/ZipArchiveExtractor';
import { collectReferencedAssetIdsFromSceneJson } from '../../../src/editor/serialization/SceneAssetRefCollector';
import { SCENE_SCHEMA_VERSION } from '../../../src/editor/serialization/SceneSchema';
import {
  buildStandaloneHtmlBlob,
  buildStaticWebBundleZipBlob,
} from '../../../src/editor/serialization/WebProjectExporter';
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
      logoDataUrl: 'data:image/webp;base64,UklGRg==',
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
    expect(html).toContain("if (location.protocol === 'file:' || location.protocol === 'blob:')");
    expect(html).toContain("rawUrl.lastIndexOf('blob:')");
    expect(html).toContain('id="redgpu-loader" class="is-downloading"');
    expect(html).toContain('@keyframes redgpu-shimmer');
    expect(html).toContain('id="redgpu-loader-logo"');
    expect(html).toContain('<link rel="icon" type="image/webp" href="data:image/webp;base64,UklGRg==" />');
    expect(html).toContain('id="redgpu-loader-bar"');
    expect(html).toContain('onProgress:');
    expect(html).toContain('showLoaderError');
    expect(html).toContain('requestAnimationFrame(hideLoader)');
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

  it('builds a zero-build static web hosting ZIP bundle with separate runtime.js, binary scene.redgpu, and logo.webp', async () => {
    const sceneJson = JSON.stringify({
      schemaVersion: SCENE_SCHEMA_VERSION,
      sceneId: 'static-web-1',
      sceneName: 'Hero Showcase',
      nodes: [],
      assets: { geometries: {}, materials: {} },
    });
    const dummyLogo = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

    const zipBlob = await buildStaticWebBundleZipBlob({
      sceneName: 'Hero Showcase',
      sceneJson,
      assets: [],
      standaloneBundleSource: 'export const RedGPU = {}; export function loadRedGPUScene() {}',
      autoPlayAnimation: false,
      logoBuffer: dummyLogo.buffer.slice(0),
    });

    const extracted = await extractZipBuffer('hero-showcase-web.zip', await zipBlob.arrayBuffer());
    const paths = extracted.files.map((f) => f.relativePath ?? f.name);
    expect(paths).toContain('index.html');
    expect(paths).toContain('runtime.js');
    expect(paths).toContain('scene.redgpu');
    expect(paths).toContain('logo.webp');

    const indexEntry = extracted.files.find((f) => (f.relativePath ?? f.name) === 'index.html');
    const indexHtml = new TextDecoder().decode(indexEntry?.buffer);
    expect(indexHtml).toContain("import { RedGPU, loadRedGPUScene } from './runtime.js';");
    expect(indexHtml).toContain("loadRedGPUScene(redGPUContext, './scene.redgpu'");
    expect(indexHtml).toContain('autoPlayAnimation: false');
    expect(indexHtml).toContain('href="./logo.webp"');
    expect(indexHtml).toContain('id="redgpu-loader" class="is-downloading"');
    expect(indexHtml).toContain("if (location.protocol === 'file:')");
    expect(indexHtml).toContain('HTTP/HTTPS server required.\\n\\n');
    expect(indexHtml).toContain('white-space: pre-line;');
    const classicScriptMatch = indexHtml.match(/<script>\s*([\s\S]*?)<\/script>/);
    expect(classicScriptMatch).not.toBeNull();
    expect(() => new Function(classicScriptMatch?.[1] ?? '')).not.toThrow();
  });
});
