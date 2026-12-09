import { ASSET_KIND, type AssetKind } from '../../../editor/core/AssetRegistry';
import { applySnap } from '../../../editor/viewport/gizmo/GizmoMath';
import { GIZMO_SNAP_DEFAULTS } from '../../../editor/viewport/gizmo/GizmoTypes';

export const VIEWPORT_DROP_MODE = Object.freeze({
  NONE: 'none',
  PLACEMENT: 'placement',
  TARGET_VALID: 'target-valid',
  TARGET_INVALID: 'target-invalid',
  ENVIRONMENT: 'environment',
} as const);

export type ViewportDropMode = (typeof VIEWPORT_DROP_MODE)[keyof typeof VIEWPORT_DROP_MODE];
export type ViewportDropHudTone = 'accent' | 'cyan' | 'amber' | 'danger';

export interface GroundPoint3 {
  x: number;
  y: number;
  z: number;
}

export interface ViewportDropResolverInput {
  assetKind: AssetKind | null;
  assetName: string | null;
  assetCount?: number;
  isExternalFiles: boolean;
  isExternalImageHint: boolean;
  hitNodeId: string | null;
  hitNodeName: string | null;
  isHitLocked: boolean;
  isPbrTarget: boolean;
  isSpriteTarget: boolean;
  isParticleTarget?: boolean;
  selectedIds: string[];
  isNodeValidForMaterial?: (nodeId: string) => boolean;
  isNodeValidForTexture?: (nodeId: string) => boolean;
  groundPoint: GroundPoint3 | null;
  snapEnabled: boolean;
  snapStep?: number;
}

export interface ViewportDropPreviewState {
  mode: ViewportDropMode;
  canDrop: boolean;
  highlightNodeIds: string[];
  placementPoint: GroundPoint3 | null;
  snapped: boolean;
  hudTitle: string;
  hudDetail: string;
  hudTone: ViewportDropHudTone;
}

function formatCoord(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0.0' : rounded.toFixed(1);
}

function truncateLabel(text: string, maxLen: number = 24): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function resolveBatchTargets(
  hitNodeId: string,
  selectedIds: string[],
  predicate?: (id: string) => boolean
): string[] {
  if (selectedIds.length > 1 && selectedIds.includes(hitNodeId)) {
    if (!predicate) return selectedIds.slice();
    const filtered: string[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      if (predicate(selectedIds[i])) {
        filtered.push(selectedIds[i]);
      }
    }
    return filtered.length > 0 ? filtered : [hitNodeId];
  }
  return [hitNodeId];
}

export function computeBatchPlacementPoint(
  base: GroundPoint3 | null,
  index: number,
  total: number,
  spacing: number = 1.5
): GroundPoint3 | null {
  if (!base) return null;
  if (total <= 1) {
    return { x: base.x, y: base.y, z: base.z };
  }
  const offset = (index - (total - 1) / 2) * spacing;
  return {
    x: base.x + offset,
    y: base.y,
    z: base.z,
  };
}

export function resolveViewportDropPreview(
  input: ViewportDropResolverInput
): ViewportDropPreviewState {
  const step = input.snapStep ?? GIZMO_SNAP_DEFAULTS.translateStep;
  const label = truncateLabel(input.assetName?.trim() || 'Asset');

  // 1. HDR Environment drop (anywhere on viewport)
  if (input.assetKind === ASSET_KIND.HDR) {
    return {
      mode: VIEWPORT_DROP_MODE.ENVIRONMENT,
      canDrop: true,
      highlightNodeIds: [],
      placementPoint: null,
      snapped: false,
      hudTitle: `Apply Environment HDR`,
      hudDetail: label,
      hudTone: 'amber',
    };
  }

  // 2. Material drop onto PBR-capable mesh
  if (input.assetKind === ASSET_KIND.MATERIAL) {
    if (!input.hitNodeId) {
      return {
        mode: VIEWPORT_DROP_MODE.TARGET_INVALID,
        canDrop: false,
        highlightNodeIds: [],
        placementPoint: null,
        snapped: false,
        hudTitle: `Assign "${label}"`,
        hudDetail: 'Hover a mesh to apply material',
        hudTone: 'danger',
      };
    }
    const targetName = truncateLabel(input.hitNodeName || input.hitNodeId);
    if (input.isHitLocked) {
      return {
        mode: VIEWPORT_DROP_MODE.TARGET_INVALID,
        canDrop: false,
        highlightNodeIds: [],
        placementPoint: null,
        snapped: false,
        hudTitle: `Locked: ${targetName}`,
        hudDetail: 'Unlock object to assign material',
        hudTone: 'danger',
      };
    }
    if (!input.isPbrTarget) {
      return {
        mode: VIEWPORT_DROP_MODE.TARGET_INVALID,
        canDrop: false,
        highlightNodeIds: [],
        placementPoint: null,
        snapped: false,
        hudTitle: `Unsupported: ${targetName}`,
        hudDetail: 'Target does not accept materials',
        hudTone: 'danger',
      };
    }
    const targets = resolveBatchTargets(
      input.hitNodeId,
      input.selectedIds,
      input.isNodeValidForMaterial
    );
    return {
      mode: VIEWPORT_DROP_MODE.TARGET_VALID,
      canDrop: true,
      highlightNodeIds: targets,
      placementPoint: null,
      snapped: false,
      hudTitle: `Assign "${label}"`,
      hudDetail: targets.length > 1 ? `→ ${targets.length} Objects` : `→ ${targetName}`,
      hudTone: 'cyan',
    };
  }

  // 3. Texture drop (internal texture asset OR external OS image over a Sprite/PBR mesh)
  const isTextureDrag =
    input.assetKind === ASSET_KIND.TEXTURE ||
    (input.isExternalFiles && input.isExternalImageHint && input.hitNodeId !== null);

  if (isTextureDrag) {
    if (!input.hitNodeId) {
      return {
        mode: VIEWPORT_DROP_MODE.TARGET_INVALID,
        canDrop: false,
        highlightNodeIds: [],
        placementPoint: null,
        snapped: false,
        hudTitle: `Set Texture "${label}"`,
        hudDetail: 'Hover a Sprite or Mesh',
        hudTone: 'danger',
      };
    }
    const targetName = truncateLabel(input.hitNodeName || input.hitNodeId);
    if (input.isHitLocked) {
      return {
        mode: VIEWPORT_DROP_MODE.TARGET_INVALID,
        canDrop: false,
        highlightNodeIds: [],
        placementPoint: null,
        snapped: false,
        hudTitle: `Locked: ${targetName}`,
        hudDetail: 'Unlock object to assign texture',
        hudTone: 'danger',
      };
    }
    const isParticleTarget = Boolean(input.isParticleTarget);
    if (!input.isSpriteTarget && !input.isPbrTarget && !isParticleTarget) {
      return {
        mode: VIEWPORT_DROP_MODE.TARGET_INVALID,
        canDrop: false,
        highlightNodeIds: [],
        placementPoint: null,
        snapped: false,
        hudTitle: `Unsupported: ${targetName}`,
        hudDetail: 'Target does not accept textures',
        hudTone: 'danger',
      };
    }
    const targets = resolveBatchTargets(
      input.hitNodeId,
      input.selectedIds,
      input.isNodeValidForTexture
    );
    const channelLabel = isParticleTarget
      ? 'Set Particle Texture'
      : input.isSpriteTarget
        ? 'Set Texture'
        : 'Set BaseColor';
    return {
      mode: VIEWPORT_DROP_MODE.TARGET_VALID,
      canDrop: true,
      highlightNodeIds: targets,
      placementPoint: null,
      snapped: false,
      hudTitle: input.isExternalFiles ? `${channelLabel} (Import)` : `${channelLabel} "${label}"`,
      hudDetail: targets.length > 1 ? `→ ${targets.length} Objects` : `→ ${targetName}`,
      hudTone: 'cyan',
    };
  }

  // 4. GLTF Model or external file ground placement
  if (input.assetKind === ASSET_KIND.GLTF || input.isExternalFiles) {
    const batchCount =
      typeof input.assetCount === 'number' && input.assetCount > 1 ? input.assetCount : 1;
    const placementTitle = input.isExternalFiles
      ? 'Import & Place'
      : batchCount > 1
        ? `Place ${batchCount} models`
        : `Place "${label}"`;

    if (!input.groundPoint) {
      return {
        mode: VIEWPORT_DROP_MODE.PLACEMENT,
        canDrop: true,
        highlightNodeIds: [],
        placementPoint: { x: 0, y: 0, z: 0 },
        snapped: false,
        hudTitle: placementTitle,
        hudDetail: 'Aim at ground plane (default 0, 0, 0)',
        hudTone: 'accent',
      };
    }
    const px = applySnap(input.groundPoint.x, step, input.snapEnabled);
    const py = input.groundPoint.y;
    const pz = applySnap(input.groundPoint.z, step, input.snapEnabled);
    const snapTag = input.snapEnabled ? '  [SNAP]' : '';
    return {
      mode: VIEWPORT_DROP_MODE.PLACEMENT,
      canDrop: true,
      highlightNodeIds: [],
      placementPoint: { x: px, y: py, z: pz },
      snapped: input.snapEnabled,
      hudTitle: placementTitle,
      hudDetail: `X: ${formatCoord(px)}  Y: ${formatCoord(py)}  Z: ${formatCoord(pz)}${snapTag}`,
      hudTone: 'accent',
    };
  }

  return {
    mode: VIEWPORT_DROP_MODE.NONE,
    canDrop: false,
    highlightNodeIds: [],
    placementPoint: null,
    snapped: false,
    hudTitle: '',
    hudDetail: '',
    hudTone: 'accent',
  };
}
