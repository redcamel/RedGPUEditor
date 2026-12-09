import { ASSET_KIND, type AssetKind } from '../../editor/core/AssetRegistry';

export const ASSET_DRAG_MIME = 'application/x-redgpu-asset';
export const ASSET_MULTI_DRAG_MIME = 'application/x-redgpu-asset-list';
export const ASSET_FOLDER_DRAG_MIME = 'application/x-redgpu-asset-folder';

export interface DraggedAssetPayload {
  id: string;
  kind: AssetKind;
}

export interface ActiveDraggedAsset extends DraggedAssetPayload {
  name: string;
  ids: string[];
}

const VALID_ASSET_KINDS: Set<string> = new Set(Object.values(ASSET_KIND));

let activeDraggedAsset: ActiveDraggedAsset | null = null;
let dragGhostCanvas: HTMLCanvasElement | null = null;

const GHOST_KIND_BADGE: Record<AssetKind, { label: string; color: string }> = {
  [ASSET_KIND.GLTF]: { label: 'GLB', color: '#60a5fa' },
  [ASSET_KIND.MATERIAL]: { label: 'MAT', color: '#38bdf8' },
  [ASSET_KIND.TEXTURE]: { label: 'TEX', color: '#34d399' },
  [ASSET_KIND.HDR]: { label: 'HDR', color: '#fbbf24' },
  [ASSET_KIND.GEOMETRY]: { label: 'GEO', color: '#a78bfa' },
};

function attachCompactDragGhost(dt: DataTransfer, kind: AssetKind, name: string): void {
  if (typeof document === 'undefined' || typeof dt.setDragImage !== 'function') return;
  if (!dragGhostCanvas) {
    const canvas = document.createElement('canvas');
    canvas.style.position = 'fixed';
    canvas.style.left = '-9999px';
    canvas.style.top = '-9999px';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '-1';
    document.body.appendChild(canvas);
    dragGhostCanvas = canvas;
  }

  const ctx = dragGhostCanvas.getContext('2d');
  if (!ctx) return;

  const badge = GHOST_KIND_BADGE[kind];
  const displayName = name.length > 22 ? `${name.slice(0, 21)}…` : name;
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const height = 26;

  ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
  const nameWidth = Math.ceil(ctx.measureText(displayName).width);
  const badgeWidth = 34;
  const width = Math.min(240, 8 + badgeWidth + 8 + nameWidth + 12);

  dragGhostCanvas.width = Math.ceil(width * dpr);
  dragGhostCanvas.height = Math.ceil(height * dpr);
  dragGhostCanvas.style.width = `${width}px`;
  dragGhostCanvas.style.height = `${height}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // Pill background
  const r = 6;
  ctx.beginPath();
  ctx.moveTo(r, 0.5);
  ctx.lineTo(width - r, 0.5);
  ctx.quadraticCurveTo(width - 0.5, 0.5, width - 0.5, r);
  ctx.lineTo(width - 0.5, height - r);
  ctx.quadraticCurveTo(width - 0.5, height - 0.5, width - r, height - 0.5);
  ctx.lineTo(r, height - 0.5);
  ctx.quadraticCurveTo(0.5, height - 0.5, 0.5, height - r);
  ctx.lineTo(0.5, r);
  ctx.quadraticCurveTo(0.5, 0.5, r, 0.5);
  ctx.closePath();
  ctx.fillStyle = 'rgba(18, 22, 31, 0.94)';
  ctx.fill();
  ctx.strokeStyle = badge.color;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Kind tag pill
  ctx.fillStyle = badge.color;
  ctx.font = '700 10px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.label, 8, height / 2 + 0.5);

  // Asset name
  ctx.fillStyle = '#e5e7eb';
  ctx.font = '500 11px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(displayName, 8 + badgeWidth + 4, height / 2 + 0.5, width - (8 + badgeWidth + 14));

  // Position ghost ABOVE the cursor (yOffset > height) so it never covers the 3D reticle or below-cursor HUD.
  dt.setDragImage(dragGhostCanvas, 12, height + 8);
}

export function getAssetKindDragMime(kind: AssetKind): string {
  return `${ASSET_DRAG_MIME}-${kind}`;
}

export function setActiveDraggedAsset(asset: ActiveDraggedAsset | null): void {
  activeDraggedAsset = asset;
}

export function getActiveDraggedAsset(): ActiveDraggedAsset | null {
  return activeDraggedAsset;
}

export function clearActiveDraggedAsset(): void {
  activeDraggedAsset = null;
}

export function writeDraggedAsset(
  dt: DataTransfer,
  id: string,
  kind: AssetKind,
  name: string = id,
  allIds?: string[]
): void {
  dt.effectAllowed = 'copy';
  dt.setData(ASSET_DRAG_MIME, JSON.stringify({ id, kind }));
  dt.setData(getAssetKindDragMime(kind), id);
  const uniqueIds =
    allIds && allIds.length > 1 && allIds.includes(id) ? Array.from(new Set(allIds)) : [id];
  dt.setData(ASSET_MULTI_DRAG_MIME, JSON.stringify(uniqueIds));
  activeDraggedAsset = { id, kind, name, ids: uniqueIds };
  const ghostLabel = uniqueIds.length > 1 ? `${name} (+${uniqueIds.length - 1})` : name;
  attachCompactDragGhost(dt, kind, ghostLabel);
}

export function writeDraggedAssetFolder(dt: DataTransfer, folderId: string): void {
  dt.effectAllowed = 'move';
  dt.setData(ASSET_FOLDER_DRAG_MIME, folderId);
}

export function hasDraggedAssetFolder(dt: Pick<DataTransfer, 'types'>): boolean {
  return Array.from(dt.types).includes(ASSET_FOLDER_DRAG_MIME);
}

export function readDraggedAssetFolder(dt: Pick<DataTransfer, 'getData'>): string | null {
  const id = dt.getData(ASSET_FOLDER_DRAG_MIME);
  return id && id.length > 0 ? id : null;
}

export function hasDraggedAssetKind(dt: Pick<DataTransfer, 'types'>, kind: AssetKind): boolean {
  return Array.from(dt.types).includes(getAssetKindDragMime(kind));
}

export function isExternalFileDrag(dt: Pick<DataTransfer, 'types'>): boolean {
  const types = Array.from(dt.types);
  return (
    types.includes('Files') &&
    !types.includes(ASSET_DRAG_MIME) &&
    !types.includes(ASSET_FOLDER_DRAG_MIME)
  );
}

export function hasExternalImageDragItem(
  dt: Pick<DataTransfer, 'items'> | null | undefined
): boolean {
  const items = dt?.items;
  if (!items || items.length === 0) return false;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item && item.kind === 'file' && typeof item.type === 'string' && item.type.startsWith('image/')) {
      return true;
    }
  }
  return false;
}

export function readDraggedAsset(dt: Pick<DataTransfer, 'getData'>): DraggedAssetPayload | null {
  const raw = dt.getData(ASSET_DRAG_MIME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { id?: unknown; kind?: unknown };
    if (
      typeof parsed.id === 'string' &&
      parsed.id.length > 0 &&
      typeof parsed.kind === 'string' &&
      VALID_ASSET_KINDS.has(parsed.kind)
    ) {
      return {
        id: parsed.id,
        kind: parsed.kind as AssetKind,
      };
    }
  } catch {
    // Ignore malformed drag payload.
  }
  return null;
}

export function readDraggedAssetIds(dt: Pick<DataTransfer, 'getData'>): string[] {
  const rawList = dt.getData(ASSET_MULTI_DRAG_MIME);
  if (rawList) {
    try {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
        if (valid.length > 0) return valid;
      }
    } catch {
      // Fall back to single asset payload
    }
  }
  const single = readDraggedAsset(dt);
  return single ? [single.id] : [];
}
