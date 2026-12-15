import * as RedGPU from 'redgpu';

// 1x1 white PNG fallback for non-DOM environments (Node unit tests).
export const RUNTIME_FALLBACK_TEXTURE_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

let cachedCheckerDataUrl: string | null = null;
const cachedSpriteSheetUrls = new Map<string, string>();

function buildDefaultUvCheckerDataUrl(): string {
  if (cachedCheckerDataUrl) return cachedCheckerDataUrl;
  if (typeof document === 'undefined') return RUNTIME_FALLBACK_TEXTURE_DATA_URL;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) return RUNTIME_FALLBACK_TEXTURE_DATA_URL;

  const quads: Array<[number, number, string, string]> = [
    [0, 0, '#4f74d8', '#3e5eb8'],
    [128, 0, '#3da88a', '#2e8870'],
    [0, 128, '#c89232', '#a87624'],
    [128, 128, '#9848b8', '#783494'],
  ];
  const cell = 32;
  for (let q = 0; q < quads.length; q += 1) {
    const [ox, oy, c1, c2] = quads[q];
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        ctx2d.fillStyle = (x + y) % 2 === 0 ? c1 : c2;
        ctx2d.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
  }
  cachedCheckerDataUrl = canvas.toDataURL('image/png');
  return cachedCheckerDataUrl;
}

export function buildDefaultSpriteSheetDataUrl(segmentW: number, segmentH: number): string {
  const cols = Math.max(1, Math.min(16, Math.round(segmentW) || 5));
  const rows = Math.max(1, Math.min(16, Math.round(segmentH) || 3));
  const key = `${cols}x${rows}`;
  const existing = cachedSpriteSheetUrls.get(key);
  if (existing) return existing;
  if (typeof document === 'undefined') return RUNTIME_FALLBACK_TEXTURE_DATA_URL;

  const cell = 128;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) return RUNTIME_FALLBACK_TEXTURE_DATA_URL;

  const total = cols * rows;
  ctx2d.clearRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < total; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = col * cell + cell * 0.5;
    const cy = row * cell + cell * 0.5;
    const radius = cell * 0.36;

    // Dark badge background
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx2d.fillStyle = '#111622';
    ctx2d.fill();

    // Base ring
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx2d.lineWidth = 8;
    ctx2d.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx2d.stroke();

    // Progress arc
    const progress = (i + 1) / total;
    const startAngle = -Math.PI * 0.5;
    const endAngle = startAngle + progress * Math.PI * 2;
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, radius, startAngle, endAngle);
    ctx2d.lineWidth = 8;
    ctx2d.lineCap = 'round';
    ctx2d.strokeStyle = '#ef476f';
    ctx2d.stroke();

    // Frame number
    ctx2d.fillStyle = '#ffffff';
    ctx2d.font = '700 44px Inter, sans-serif';
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillText(String(i + 1), cx, cy + 2);
  }

  const url = canvas.toDataURL('image/png');
  cachedSpriteSheetUrls.set(key, url);
  return url;
}

export class RuntimeTextureResolver {
  #ctx: RedGPU.Context.RedGPUContext;
  #assetUrlMap: Map<string, string>;
  #cache: Map<string, RedGPU.Resource.BitmapTexture> = new Map();
  #fallbackTexture: RedGPU.Resource.BitmapTexture | null = null;

  constructor(ctx: RedGPU.Context.RedGPUContext, assetUrlMap: Map<string, string>) {
    this.#ctx = ctx;
    this.#assetUrlMap = assetUrlMap;
  }

  resolveUrl(assetId: string | null | undefined): string | null {
    if (!assetId) return null;
    return this.#assetUrlMap.get(assetId) ?? null;
  }

  acquire(assetId: string | null | undefined): RedGPU.Resource.BitmapTexture | null {
    if (!assetId) return null;
    const cached = this.#cache.get(assetId);
    if (cached) return cached;
    const url = this.#assetUrlMap.get(assetId);
    if (!url) return null;
    const texture = new RedGPU.Resource.BitmapTexture(this.#ctx, url);
    this.#cache.set(assetId, texture);
    return texture;
  }

  getFallbackTexture(): RedGPU.Resource.BitmapTexture {
    if (!this.#fallbackTexture) {
      this.#fallbackTexture = new RedGPU.Resource.BitmapTexture(
        this.#ctx,
        buildDefaultUvCheckerDataUrl()
      );
    }
    return this.#fallbackTexture;
  }

  acquireOrFallback(assetId: string | null | undefined): RedGPU.Resource.BitmapTexture {
    return this.acquire(assetId) ?? this.getFallbackTexture();
  }

  dispose(): void {
    this.#cache.clear();
    this.#fallbackTexture = null;
  }
}
