import { packZipStoreBlob, type ZipStoreEntry } from '../assets/ZipArchivePacker';
import { packRedgpuProjectPackage, type PackableProjectAsset } from './RedgpuProjectPackage';

const textEncoder = new TextEncoder();

export interface StandaloneHtmlExportOptions {
  sceneName: string;
  sceneJson: string;
  assets: PackableProjectAsset[];
  standaloneBundleSource: string;
  autoPlayAnimation?: boolean;
  logoDataUrl?: string;
}

export interface StaticWebBundleExportOptions {
  sceneName: string;
  sceneJson: string;
  assets: PackableProjectAsset[];
  standaloneBundleSource: string;
  autoPlayAnimation?: boolean;
  logoBuffer?: ArrayBuffer | null;
}

const LOADER_OVERLAY_STYLES = `      html, body, #redgpu-canvas {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #0b0d12;
        display: block;
      }
      #redgpu-loader {
        position: fixed;
        inset: 0;
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #0b0d12;
        color: #f0f2f7;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        transition: opacity 260ms ease;
      }
      #redgpu-loader.is-hidden {
        opacity: 0;
        pointer-events: none;
      }
      #redgpu-loader-box {
        width: min(300px, 76vw);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      #redgpu-loader-logo {
        width: 44px;
        height: 44px;
        margin: 0 auto 2px;
        display: block;
        object-fit: contain;
        filter: drop-shadow(0 6px 18px rgba(0, 0, 0, 0.45));
      }
      #redgpu-loader-title {
        font-size: 14px;
        font-weight: 600;
        letter-spacing: -0.01em;
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #redgpu-loader-track {
        width: 100%;
        height: 3px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.12);
        overflow: hidden;
      }
      #redgpu-loader-bar {
        width: 0%;
        height: 100%;
        border-radius: 999px;
        background: #e14d56;
        transition: width 140ms ease-out;
      }
      @keyframes redgpu-shimmer {
        0% { transform: translateX(-100%); }
        100% { transform: translateX(300%); }
      }
      #redgpu-loader.is-downloading #redgpu-loader-bar {
        width: 34%;
        transition: none;
        animation: redgpu-shimmer 1.15s ease-in-out infinite;
      }
      #redgpu-loader.is-downloading #redgpu-loader-percent {
        display: none;
      }
      #redgpu-loader-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 11px;
        color: rgba(240, 242, 247, 0.62);
      }
      #redgpu-loader-status {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #redgpu-loader-percent {
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
        color: rgba(240, 242, 247, 0.85);
      }
      #redgpu-loader.is-error #redgpu-loader-track,
      #redgpu-loader.is-error #redgpu-loader-percent {
        display: none;
      }
      #redgpu-loader.is-error #redgpu-loader-status {
        white-space: pre-line;
        color: #f87171;
        line-height: 1.6;
      }`;

const LOADER_CONTROLLER_SCRIPT = `const loaderEl = document.getElementById('redgpu-loader');
const loaderBarEl = document.getElementById('redgpu-loader-bar');
const loaderStatusEl = document.getElementById('redgpu-loader-status');
const loaderPercentEl = document.getElementById('redgpu-loader-percent');
let loaderPercent = 0;
const setLoaderProgress = (percent, label) => {
  if (loaderEl) loaderEl.classList.remove('is-downloading');
  const clamped = Math.max(loaderPercent, Math.min(100, Math.round(percent)));
  loaderPercent = clamped;
  if (loaderBarEl) loaderBarEl.style.width = clamped + '%';
  if (loaderPercentEl) loaderPercentEl.textContent = clamped + '%';
  if (label && loaderStatusEl) loaderStatusEl.textContent = label;
};
const hideLoader = () => {
  setLoaderProgress(100, 'Ready');
  if (!loaderEl) return;
  loaderEl.classList.add('is-hidden');
  setTimeout(() => loaderEl.remove(), 280);
};
const showLoaderError = (reason) => {
  if (!loaderEl) return;
  loaderEl.classList.remove('is-downloading');
  loaderEl.classList.add('is-error');
  if (loaderStatusEl) {
    loaderStatusEl.textContent = 'Failed to load scene: ' + String(reason instanceof Error ? reason.message : reason);
  }
};`;

function buildLoaderOverlayMarkup(safeTitle: string, logoHref: string, initialStatus: string): string {
  const logoTag = logoHref
    ? `\n        <img id="redgpu-loader-logo" src="${logoHref}" alt="RedGPU" width="44" height="44" />`
    : '';
  return `    <div id="redgpu-loader" class="is-downloading" role="status" aria-live="polite">
      <div id="redgpu-loader-box">${logoTag}
        <div id="redgpu-loader-title">${safeTitle}</div>
        <div id="redgpu-loader-track">
          <div id="redgpu-loader-bar"></div>
        </div>
        <div id="redgpu-loader-meta">
          <span id="redgpu-loader-status">${initialStatus}</span>
          <span id="redgpu-loader-percent">0%</span>
        </div>
      </div>
    </div>`;
}

function escapeScriptTagContent(raw: string): string {
  return raw.replace(/<\/script/gi, '<\\/script');
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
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
  const safeLogoDataUrl =
    options.logoDataUrl && options.logoDataUrl.startsWith('data:image/')
      ? options.logoDataUrl.replace(/["<>]/g, '')
      : '';
  const faviconTag = safeLogoDataUrl
    ? `\n    <link rel="icon" type="image/webp" href="${safeLogoDataUrl}" />`
    : '';
  const loaderMarkup = buildLoaderOverlayMarkup(safeTitle, safeLogoDataUrl, 'Loading bundle...');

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
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />${faviconTag}
    <title>${safeTitle} — RedGPU</title>
    <style>
${LOADER_OVERLAY_STYLES}
    </style>
  </head>
  <body>
    <canvas id="redgpu-canvas"></canvas>
${loaderMarkup}
    <script id="redgpu-scene-data" type="application/json">${inlineSceneJson}</script>
    <script id="redgpu-asset-urls" type="application/json">${inlineAssetMapJson}</script>
    <script type="module">
${LOADER_CONTROLLER_SCRIPT}

if (location.protocol === 'file:' || location.protocol === 'blob:') {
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
setLoaderProgress(8, 'Initializing WebGPU...');

__RedGPU.init(
  canvas,
  async (redGPUContext) => {
    try {
      setLoaderProgress(12, 'Loading scene...');
      const handle = await __loadRedGPUScene(redGPUContext, sceneData, {
        assetUrlOverrides,
        autoPlayAnimation: ${autoPlay},
        onProgress: ({ percent, label }) => {
          setLoaderProgress(12 + percent * 0.86, label);
        },
      });
      const renderer = new __RedGPU.Renderer();
      let lastTime = performance.now();
      let firstFrameRendered = false;
      renderer.start(redGPUContext, (now) => {
        const dt = (now - lastTime) * 0.001;
        lastTime = now;
        handle.animation.tick(dt);
        if (!firstFrameRendered) {
          firstFrameRendered = true;
          requestAnimationFrame(hideLoader);
        }
      });
    } catch (err) {
      console.error('RedGPU scene load failed:', err);
      showLoaderError(err);
    }
  },
  (failReason) => {
    console.error('RedGPU initialization failed:', failReason);
    showLoaderError(failReason);
  }
);
    </script>
  </body>
</html>
`;

  return new Blob([html], { type: 'text/html;charset=utf-8' });
}

export async function buildStaticWebBundleZipBlob(
  options: StaticWebBundleExportOptions
): Promise<Blob> {
  const autoPlay = options.autoPlayAnimation ?? true;
  const safeTitle = options.sceneName.replace(/[<>&"]/g, '');
  const hasLogo = Boolean(options.logoBuffer && options.logoBuffer.byteLength > 0);
  const faviconTag = hasLogo
    ? `\n    <link rel="icon" type="image/webp" href="./logo.webp" />`
    : '';
  const loaderMarkup = buildLoaderOverlayMarkup(
    safeTitle,
    hasLogo ? './logo.webp' : '',
    'Loading runtime...'
  );

  const indexHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />${faviconTag}
    <title>${safeTitle} — RedGPU</title>
    <style>
${LOADER_OVERLAY_STYLES}
    </style>
  </head>
  <body>
    <canvas id="redgpu-canvas"></canvas>
${loaderMarkup}
    <script>
if (location.protocol === 'file:') {
  var __el = document.getElementById('redgpu-loader');
  var __st = document.getElementById('redgpu-loader-status');
  if (__el) {
    __el.classList.remove('is-downloading');
    __el.classList.add('is-error');
  }
  if (__st) {
    __st.textContent =
      'HTTP/HTTPS server required.\\n\\n• Local preview: run "npx serve ." in this folder\\n• Direct file:// open: export as Standalone HTML (.html)';
  }
}
    </script>
    <script type="module">
import { RedGPU, loadRedGPUScene } from './runtime.js';

${LOADER_CONTROLLER_SCRIPT}

const canvas = document.getElementById('redgpu-canvas');
setLoaderProgress(5, 'Initializing WebGPU...');

RedGPU.init(
  canvas,
  async (redGPUContext) => {
    try {
      const handle = await loadRedGPUScene(redGPUContext, './scene.redgpu', {
        autoPlayAnimation: ${autoPlay},
        onProgress: ({ percent, label }) => {
          setLoaderProgress(5 + percent * 0.93, label);
        },
      });
      const renderer = new RedGPU.Renderer();
      let lastTime = performance.now();
      let firstFrameRendered = false;
      renderer.start(redGPUContext, (now) => {
        const dt = (now - lastTime) * 0.001;
        lastTime = now;
        handle.animation.tick(dt);
        if (!firstFrameRendered) {
          firstFrameRendered = true;
          requestAnimationFrame(hideLoader);
        }
      });
    } catch (err) {
      console.error('RedGPU scene load failed:', err);
      showLoaderError(err);
    }
  },
  (failReason) => {
    console.error('RedGPU initialization failed:', failReason);
    showLoaderError(failReason);
  }
);
    </script>
  </body>
</html>
`;

  const scenePackageBlob = packRedgpuProjectPackage(options.sceneJson, options.assets);
  const scenePackageBytes = new Uint8Array(await scenePackageBlob.arrayBuffer());

  const entries: ZipStoreEntry[] = [
    { path: 'index.html', data: textEncoder.encode(indexHtml) },
    { path: 'runtime.js', data: textEncoder.encode(options.standaloneBundleSource) },
    { path: 'scene.redgpu', data: scenePackageBytes },
  ];
  if (hasLogo && options.logoBuffer) {
    entries.push({ path: 'logo.webp', data: new Uint8Array(options.logoBuffer) });
  }

  return packZipStoreBlob(entries);
}
