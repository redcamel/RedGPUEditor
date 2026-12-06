import { ASSET_KIND, type AssetKind } from '../../editor/core/AssetRegistry';

export const ASSET_DRAG_MIME = 'application/x-redgpu-asset';

export interface DraggedAssetPayload {
  id: string;
  kind: AssetKind;
}

const VALID_ASSET_KINDS: Set<string> = new Set(Object.values(ASSET_KIND));

export function getAssetKindDragMime(kind: AssetKind): string {
  return `${ASSET_DRAG_MIME}-${kind}`;
}

export function writeDraggedAsset(dt: DataTransfer, id: string, kind: AssetKind): void {
  dt.effectAllowed = 'copy';
  dt.setData(ASSET_DRAG_MIME, JSON.stringify({ id, kind }));
  dt.setData(getAssetKindDragMime(kind), id);
}

export function hasDraggedAssetKind(dt: Pick<DataTransfer, 'types'>, kind: AssetKind): boolean {
  return Array.from(dt.types).includes(getAssetKindDragMime(kind));
}

export function isExternalFileDrag(dt: Pick<DataTransfer, 'types'>): boolean {
  const types = Array.from(dt.types);
  return types.includes('Files') && !types.includes(ASSET_DRAG_MIME);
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
