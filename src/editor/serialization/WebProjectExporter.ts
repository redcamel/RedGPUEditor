import { packZipStoreBlob, type ZipStoreEntry } from '../assets/ZipArchivePacker';
import { sanitizeSceneFilename } from '../core/SceneTemplateCatalog';
import {
  EXPORT_LANGUAGE,
  generateRuntimeCodeSnippet,
  type ExportLanguage,
} from './CodeSnippetGenerator';
import type { PackableProjectAsset } from './RedgpuProjectPackage';

const textEncoder = new TextEncoder();

export interface WebProjectExportOptions {
  sceneName: string;
  sceneJson: string;
  assets: PackableProjectAsset[];
  runtimeLoaderSource: string;
  language?: ExportLanguage;
  autoPlayAnimation?: boolean;
}

function sanitizeAssetName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f\s]+/g, '_')
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : 'asset.bin';
}

export function buildWebProjectZipBlob(options: WebProjectExportOptions): Blob {
  const lang = options.language ?? EXPORT_LANGUAGE.JS;
  const autoPlay = options.autoPlayAnimation ?? true;
  const slug = sanitizeSceneFilename(options.sceneName).toLowerCase().replace(/_/g, '-') || 'redgpu-scene';
  const entryFile = lang === EXPORT_LANGUAGE.TS ? 'src/main.ts' : 'src/main.js';

  const indexHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${options.sceneName} — RedGPU</title>
    <style>
      html, body, #redgpu-canvas {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #0b0d12;
        display: block;
      }
    </style>
  </head>
  <body>
    <canvas id="redgpu-canvas"></canvas>
    <script type="module" src="/${entryFile}"></script>
  </body>
</html>
`;

  const pkgJson = JSON.stringify(
    {
      name: slug,
      version: '0.1.0',
      private: true,
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'vite build',
        preview: 'vite preview',
      },
      dependencies: {
        redgpu: 'latest',
      },
      devDependencies: {
        vite: '^8.0.0',
        ...(lang === EXPORT_LANGUAGE.TS ? { typescript: '^5.8.0' } : {}),
      },
    },
    null,
    2
  );

  const mainCode = generateRuntimeCodeSnippet({
    language: lang,
    sceneFilePath: './scene.redgpu.json',
    assetBaseUrl: './assets/',
    autoPlayAnimation: autoPlay,
  });

  const readmeMd = `# ${options.sceneName}

Exported from **RedGPU Editor**.

## Quick Start

\`\`\`bash
npm install
npm run dev
\`\`\`

## Build for Production

\`\`\`bash
npm run build
npm run preview
\`\`\`
`;

  const entries: ZipStoreEntry[] = [
    { path: 'index.html', data: textEncoder.encode(indexHtml) },
    { path: 'package.json', data: textEncoder.encode(pkgJson) },
    { path: 'README.md', data: textEncoder.encode(readmeMd) },
    { path: entryFile, data: textEncoder.encode(mainCode) },
    { path: 'src/redgpu-scene-loader.js', data: textEncoder.encode(options.runtimeLoaderSource) },
    { path: 'public/scene.redgpu.json', data: textEncoder.encode(options.sceneJson) },
  ];

  for (let i = 0; i < options.assets.length; i += 1) {
    const asset = options.assets[i];
    const safeName = sanitizeAssetName(asset.name);
    entries.push({
      path: `public/assets/${asset.assetId}_${safeName}`,
      data: new Uint8Array(asset.buffer),
    });
  }

  return packZipStoreBlob(entries);
}

export interface StandaloneHtmlExportOptions {
  sceneName: string;
  sceneJson: string;
  assets: PackableProjectAsset[];
  standaloneBundleSource: string;
  autoPlayAnimation?: boolean;
}

function escapeScriptTagContent(raw: string): string {
  return raw.replace(/<\/script/gi, '<\\/script');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

function rewriteStandaloneBundleForInlineModule(source: string): string {
  const trimmed = source.trim();
  const exportMatch = trimmed.match(/export\s*\{([^}]+)\}\s*;?\s*$/);
  if (!exportMatch) {
    return `${trimmed}\nconst __RedGPU = RedGPU;\nconst __loadRedGPUScene = loadRedGPUScene;`;
  }
  const specifiers = exportMatch[1].split(',').map((s) => s.trim());
  let redgpuLocalName = 'RedGPU';
  let loaderLocalName = 'loadRedGPUScene';
  for (let i = 0; i < specifiers.length; i += 1) {
    const rgMatch = specifiers[i].match(/^(\S+)\s+as\s+RedGPU$/);
    if (rgMatch) redgpuLocalName = rgMatch[1];
    const ldMatch = specifiers[i].match(/^(\S+)\s+as\s+loadRedGPUScene$/);
    if (ldMatch) loaderLocalName = ldMatch[1];
  }
  const withoutExport = trimmed.slice(0, exportMatch.index).trimEnd();
  return `${withoutExport}\nconst __RedGPU = ${redgpuLocalName};\nconst __loadRedGPUScene = ${loaderLocalName};`;
}

export function buildStandaloneHtmlBlob(options: StandaloneHtmlExportOptions): Blob {
  const autoPlay = options.autoPlayAnimation ?? true;
  const safeTitle = options.sceneName.replace(/[<>&"]/g, '');

  const assetDataUrls: Record<string, string> = {};
  for (let i = 0; i < options.assets.length; i += 1) {
    const asset = options.assets[i];
    const mime = asset.mimeType || 'application/octet-stream';
    assetDataUrls[asset.assetId] = `data:${mime};base64,${arrayBufferToBase64(asset.buffer)}`;
  }

  const inlineBundle = escapeScriptTagContent(
    rewriteStandaloneBundleForInlineModule(options.standaloneBundleSource)
  );
  const inlineSceneJson = escapeScriptTagContent(options.sceneJson);
  const inlineAssetMapJson = escapeScriptTagContent(JSON.stringify(assetDataUrls));

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle} — RedGPU</title>
    <style>
      html, body, #redgpu-canvas {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #0b0d12;
        display: block;
      }
    </style>
  </head>
  <body>
    <canvas id="redgpu-canvas"></canvas>
    <script id="redgpu-scene-data" type="application/json">${inlineSceneJson}</script>
    <script id="redgpu-asset-urls" type="application/json">${inlineAssetMapJson}</script>
    <script type="module">
if (location.protocol === 'file:') {
  const __blobStore = new Map();
  const __origCreateObjectURL = URL.createObjectURL.bind(URL);
  const __origRevokeObjectURL = URL.revokeObjectURL.bind(URL);
  const __origFetch = globalThis.fetch.bind(globalThis);
  URL.createObjectURL = (obj) => {
    const url = __origCreateObjectURL(obj);
    if (obj instanceof Blob) __blobStore.set(url, obj);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    if (typeof url === 'string') __blobStore.delete(url.split('#')[0]);
    __origRevokeObjectURL(url);
  };
  globalThis.fetch = (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
    if (typeof rawUrl === 'string') {
      const lastBlobIdx = rawUrl.lastIndexOf('blob:');
      if (lastBlobIdx >= 0) {
        const stored = __blobStore.get(rawUrl.slice(lastBlobIdx).split('#')[0].split('?')[0]);
        if (stored) {
          return Promise.resolve(
            new Response(stored, {
              status: 200,
              headers: {
                'content-type': stored.type || 'application/octet-stream',
                'content-length': String(stored.size),
              },
            })
          );
        }
      }
    }
    return __origFetch(input, init);
  };
}

${inlineBundle}

const canvas = document.getElementById('redgpu-canvas');
const sceneData = JSON.parse(document.getElementById('redgpu-scene-data').textContent || '{}');
const assetUrlOverrides = JSON.parse(document.getElementById('redgpu-asset-urls').textContent || '{}');

__RedGPU.init(
  canvas,
  async (redGPUContext) => {
    const handle = await __loadRedGPUScene(redGPUContext, sceneData, {
      assetUrlOverrides,
      autoPlayAnimation: ${autoPlay},
    });
    const renderer = new __RedGPU.Renderer();
    let lastTime = performance.now();
    renderer.start(redGPUContext, (now) => {
      const dt = (now - lastTime) * 0.001;
      lastTime = now;
      handle.animation.tick(dt);
    });
  },
  (failReason) => {
    console.error('RedGPU initialization failed:', failReason);
  }
);
    </script>
  </body>
</html>
`;

  return new Blob([html], { type: 'text/html;charset=utf-8' });
}
