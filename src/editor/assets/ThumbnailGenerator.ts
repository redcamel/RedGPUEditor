import { ASSET_KIND, type AssetKind } from '../core/AssetRegistry';
import { renderHdrPreviewDataUrl } from './HdrEquirectConverter';

export interface ThumbnailGenerateParams {
  kind: AssetKind;
  name: string;
  mimeType: string;
  buffer: ArrayBuffer;
}

export interface AssetThumbnailGenerator {
  generate(params: ThumbnailGenerateParams): Promise<string | null>;
}

const THUMB_SIZE = 128;

function encodeSvgBadge(label: string, accentHex: string, sublabel: string): string {
  const safeSub = sublabel.replace(/[<>&"']/g, '').slice(0, 14);
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">',
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="#181c26"/><stop offset="100%" stop-color="#0e1117"/>',
    '</linearGradient></defs>',
    '<rect width="128" height="128" rx="8" fill="url(#g)"/>',
    `<rect x="10" y="10" width="44" height="20" rx="4" fill="${accentHex}"/>`,
    `<text x="32" y="24" text-anchor="middle" font-family="monospace" font-size="11" font-weight="700" fill="#ffffff">${label}</text>`,
    '<path d="M64 42 L90 56 L90 84 L64 98 L38 84 L38 56 Z" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="2"/>',
    `<path d="M64 42 L64 70 M64 70 L90 56 M64 70 L38 56" fill="none" stroke="${accentHex}" stroke-width="2"/>`,
    `<text x="64" y="116" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#94a3b8">${safeSub}</text>`,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function generateTextureThumbnail(buffer: ArrayBuffer, mimeType: string, name: string): Promise<string> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    return encodeSvgBadge('TEX', '#5b8af0', name);
  }
  let bitmap: ImageBitmap | null = null;
  try {
    const blob = new Blob([buffer], { type: mimeType || 'image/png' });
    bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_SIZE;
    canvas.height = THUMB_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return encodeSvgBadge('TEX', '#5b8af0', name);

    const scale = Math.min(THUMB_SIZE / bitmap.width, THUMB_SIZE / bitmap.height);
    const drawW = Math.max(1, Math.round(bitmap.width * scale));
    const drawH = Math.max(1, Math.round(bitmap.height * scale));
    const offsetX = Math.round((THUMB_SIZE - drawW) / 2);
    const offsetY = Math.round((THUMB_SIZE - drawH) / 2);
    ctx.drawImage(bitmap, offsetX, offsetY, drawW, drawH);
    const dataUrl = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  } catch {
    return encodeSvgBadge('TEX', '#5b8af0', name);
  } finally {
    bitmap?.close();
  }
}

function generateHdrThumbnail(buffer: ArrayBuffer, name: string): string {
  return renderHdrPreviewDataUrl(buffer) ?? encodeSvgBadge('HDR', '#f59e0b', name);
}

export class DefaultThumbnailGenerator implements AssetThumbnailGenerator {
  async generate(params: ThumbnailGenerateParams): Promise<string | null> {
    if (params.kind === ASSET_KIND.TEXTURE) {
      return generateTextureThumbnail(params.buffer, params.mimeType, params.name);
    }
    if (params.kind === ASSET_KIND.HDR) {
      return generateHdrThumbnail(params.buffer, params.name);
    }
    if (params.kind === ASSET_KIND.GLTF) {
      return encodeSvgBadge('GLTF', '#e03e52', params.name);
    }
    return null;
  }
}
