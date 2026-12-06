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
const GLB_MAGIC = 0x46546c67; // 'glTF'
const GLB_CHUNK_JSON = 0x4e4f534a; // 'JSON'

export interface GltfCompressionBadge {
  label: string;
  color: string;
}

const GLTF_COMPRESSION_MAP: Array<{ ext: string; label: string; color: string }> = [
  { ext: 'KHR_draco_mesh_compression', label: 'DRACO', color: '#d97706' },
  { ext: 'EXT_meshopt_compression', label: 'MESHOPT', color: '#059669' },
  { ext: 'KHR_texture_basisu', label: 'KTX2', color: '#4f46e5' },
  { ext: 'EXT_texture_webp', label: 'WEBP', color: '#0284c7' },
  { ext: 'KHR_mesh_quantization', label: 'QUANT', color: '#9333ea' },
];

export function detectGltfCompressionBadges(buffer: ArrayBuffer): GltfCompressionBadge[] {
  if (!buffer || buffer.byteLength < 2) return [];
  let jsonText: string | null = null;

  try {
    if (buffer.byteLength >= 20) {
      const view = new DataView(buffer);
      if (view.getUint32(0, true) === GLB_MAGIC) {
        const chunkLength = view.getUint32(12, true);
        const chunkType = view.getUint32(16, true);
        if (chunkType === GLB_CHUNK_JSON && 20 + chunkLength <= buffer.byteLength) {
          jsonText = new TextDecoder('utf-8').decode(new Uint8Array(buffer, 20, chunkLength));
        }
      }
    }

    if (jsonText === null) {
      const firstByte = new Uint8Array(buffer, 0, 1)[0];
      if (firstByte === 0x7b || firstByte === 0x20 || firstByte === 0x0a || firstByte === 0x0d || firstByte === 0x09) {
        jsonText = new TextDecoder('utf-8').decode(new Uint8Array(buffer));
      }
    }

    if (!jsonText) return [];
    const parsed = JSON.parse(jsonText) as {
      extensionsUsed?: unknown;
      extensionsRequired?: unknown;
    };
    const extSet = new Set<string>();
    if (Array.isArray(parsed.extensionsUsed)) {
      for (let i = 0; i < parsed.extensionsUsed.length; i += 1) {
        if (typeof parsed.extensionsUsed[i] === 'string') {
          extSet.add(parsed.extensionsUsed[i]);
        }
      }
    }
    if (Array.isArray(parsed.extensionsRequired)) {
      for (let i = 0; i < parsed.extensionsRequired.length; i += 1) {
        if (typeof parsed.extensionsRequired[i] === 'string') {
          extSet.add(parsed.extensionsRequired[i]);
        }
      }
    }
    if (extSet.size === 0) return [];

    const badges: GltfCompressionBadge[] = [];
    for (let i = 0; i < GLTF_COMPRESSION_MAP.length; i += 1) {
      const entry = GLTF_COMPRESSION_MAP[i];
      if (extSet.has(entry.ext)) {
        badges.push({ label: entry.label, color: entry.color });
      }
    }
    return badges;
  } catch {
    return [];
  }
}

function encodeGltfSvgThumbnail(badges: GltfCompressionBadge[]): string {
  const badgeNodes: string[] = [];
  let cursorX = 8;
  const maxBadges = Math.min(badges.length, 2);
  for (let i = 0; i < maxBadges; i += 1) {
    const b = badges[i];
    const width = Math.max(40, b.label.length * 7 + 12);
    badgeNodes.push(
      `<rect x="${cursorX}" y="8" width="${width}" height="18" rx="4" fill="${b.color}"/>`,
      `<text x="${cursorX + width / 2}" y="20" text-anchor="middle" font-family="sans-serif" font-size="9.5" font-weight="700" letter-spacing="0.4" fill="#ffffff">${b.label}</text>`
    );
    cursorX += width + 4;
  }

  const cubeOffsetY = maxBadges > 0 ? 7 : 0;
  const topY = 34 + cubeOffsetY;
  const midY = 50 + cubeOffsetY;
  const centerY = 66 + cubeOffsetY;
  const lowY = 82 + cubeOffsetY;
  const botY = 98 + cubeOffsetY;

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">',
    '<defs>',
    '<radialGradient id="bg" cx="50%" cy="42%" r="68%">',
    '<stop offset="0%" stop-color="#1d2332"/>',
    '<stop offset="100%" stop-color="#0d1017"/>',
    '</radialGradient>',
    '</defs>',
    '<rect width="128" height="128" fill="url(#bg)"/>',
    `<polygon points="64,${topY} 92,${midY} 64,${centerY} 36,${midY}" fill="rgba(99,141,245,0.16)"/>`,
    `<polygon points="36,${midY} 64,${centerY} 64,${botY} 36,${lowY}" fill="rgba(255,255,255,0.04)"/>`,
    `<polygon points="92,${midY} 64,${centerY} 64,${botY} 92,${lowY}" fill="rgba(0,0,0,0.2)"/>`,
    `<path d="M64 ${topY} L92 ${midY} L92 ${lowY} L64 ${botY} L36 ${lowY} L36 ${midY} Z" fill="none" stroke="rgba(148,163,184,0.55)" stroke-width="1.8" stroke-linejoin="round"/>`,
    `<path d="M64 ${centerY} L64 ${botY} M64 ${centerY} L92 ${midY} M64 ${centerY} L36 ${midY}" fill="none" stroke="#638df5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    ...badgeNodes,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function encodeSvgBadge(label: string, accentHex: string, sublabel: string): string {
  const safeSub = sublabel.replace(/[<>&"']/g, '').slice(0, 14);
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">',
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="#181c26"/><stop offset="100%" stop-color="#0e1117"/>',
    '</linearGradient></defs>',
    '<rect width="128" height="128" rx="8" fill="url(#g)"/>',
    `<rect x="10" y="10" width="44" height="20" rx="4" fill="${accentHex}"/>`,
    `<text x="32" y="24" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="700" fill="#ffffff">${label}</text>`,
    `<text x="64" y="114" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#94a3b8">${safeSub}</text>`,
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
      const compressionBadges = detectGltfCompressionBadges(params.buffer);
      return encodeGltfSvgThumbnail(compressionBadges);
    }
    return null;
  }
}
