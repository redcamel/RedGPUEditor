export interface WorldAABB {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface AABBLike {
  minX?: number;
  minY?: number;
  minZ?: number;
  maxX?: number;
  maxY?: number;
  maxZ?: number;
}

export interface FocusTargetLike {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  modelMatrix?: ArrayLike<number> | null;
  combinedBoundingAABB?: AABBLike | null;
  boundingAABB?: AABBLike | null;
}

export interface CameraFocusOptions {
  fovDeg?: number;
  aspect?: number;
  padding?: number;
  minDistance?: number;
  maxDistance?: number;
  minOrthoHalfHeight?: number;
}

export interface CameraFocusResult {
  centerX: number;
  centerY: number;
  centerZ: number;
  radius: number;
  distance: number;
  orthoHalfHeight: number;
}

const DEG_TO_RAD = Math.PI / 180;
const DEFAULT_FOV_DEG = 60;
const DEFAULT_PADDING = 1.25;
const DEFAULT_MIN_DISTANCE = 0.08;
const DEFAULT_MAX_DISTANCE = 4500;
const DEFAULT_MIN_ORTHO_HALF_HEIGHT = 0.15;

function isValidAABB(aabb: AABBLike | null | undefined): aabb is WorldAABB {
  if (!aabb) return false;
  const { minX, minY, minZ, maxX, maxY, maxZ } = aabb;
  if (
    typeof minX !== 'number' ||
    typeof minY !== 'number' ||
    typeof minZ !== 'number' ||
    typeof maxX !== 'number' ||
    typeof maxY !== 'number' ||
    typeof maxZ !== 'number'
  ) {
    return false;
  }
  if (
    !Number.isFinite(minX) ||
    !Number.isFinite(minY) ||
    !Number.isFinite(minZ) ||
    !Number.isFinite(maxX) ||
    !Number.isFinite(maxY) ||
    !Number.isFinite(maxZ)
  ) {
    return false;
  }
  if (maxX < minX || maxY < minY || maxZ < minZ) return false;
  const extentSum = maxX - minX + (maxY - minY) + (maxZ - minZ);
  return extentSum > 1e-5;
}

export function extractTargetWorldAABB(target: FocusTargetLike): WorldAABB {
  if (isValidAABB(target.combinedBoundingAABB)) {
    const b = target.combinedBoundingAABB;
    return {
      minX: b.minX,
      minY: b.minY,
      minZ: b.minZ,
      maxX: b.maxX,
      maxY: b.maxY,
      maxZ: b.maxZ,
    };
  }
  if (isValidAABB(target.boundingAABB)) {
    const b = target.boundingAABB;
    return {
      minX: b.minX,
      minY: b.minY,
      minZ: b.minZ,
      maxX: b.maxX,
      maxY: b.maxY,
      maxZ: b.maxZ,
    };
  }

  const mm = target.modelMatrix;
  const hasWorldMatrix =
    mm != null &&
    typeof mm.length === 'number' &&
    mm.length >= 16 &&
    Number.isFinite(mm[12]) &&
    Number.isFinite(mm[13]) &&
    Number.isFinite(mm[14]);
  const worldX = hasWorldMatrix ? mm[12] : target.x;
  const worldY = hasWorldMatrix ? mm[13] : target.y;
  const worldZ = hasWorldMatrix ? mm[14] : target.z;
  const halfX = Math.max(0.5, Math.abs(target.scaleX) * 0.75);
  const halfY = Math.max(0.5, Math.abs(target.scaleY) * 0.75);
  const halfZ = Math.max(0.5, Math.abs(target.scaleZ) * 0.75);
  return {
    minX: worldX - halfX,
    minY: worldY - halfY,
    minZ: worldZ - halfZ,
    maxX: worldX + halfX,
    maxY: worldY + halfY,
    maxZ: worldZ + halfZ,
  };
}

export function mergeWorldAABBs(targets: FocusTargetLike[]): WorldAABB | null {
  if (targets.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < targets.length; i += 1) {
    const box = extractTargetWorldAABB(targets[i]);
    if (box.minX < minX) minX = box.minX;
    if (box.minY < minY) minY = box.minY;
    if (box.minZ < minZ) minZ = box.minZ;
    if (box.maxX > maxX) maxX = box.maxX;
    if (box.maxY > maxY) maxY = box.maxY;
    if (box.maxZ > maxZ) maxZ = box.maxZ;
  }

  if (!Number.isFinite(minX)) return null;
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

export function computeCameraFocusPose(
  bounds: WorldAABB,
  options?: CameraFocusOptions
): CameraFocusResult {
  const centerX = (bounds.minX + bounds.maxX) * 0.5;
  const centerY = (bounds.minY + bounds.maxY) * 0.5;
  const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;

  const halfX = Math.max(0, (bounds.maxX - bounds.minX) * 0.5);
  const halfY = Math.max(0, (bounds.maxY - bounds.minY) * 0.5);
  const halfZ = Math.max(0, (bounds.maxZ - bounds.minZ) * 0.5);
  const radius = Math.max(1e-3, Math.hypot(halfX, halfY, halfZ));

  const rawFov = options?.fovDeg ?? DEFAULT_FOV_DEG;
  const safeFovDeg = Number.isFinite(rawFov) ? Math.max(10, Math.min(140, rawFov)) : DEFAULT_FOV_DEG;
  const rawAspect = options?.aspect ?? 16 / 9;
  const safeAspect = Number.isFinite(rawAspect) && rawAspect > 0.1 ? rawAspect : 1;
  const padding = options?.padding ?? DEFAULT_PADDING;
  const minDistance = options?.minDistance ?? DEFAULT_MIN_DISTANCE;
  const maxDistance = options?.maxDistance ?? DEFAULT_MAX_DISTANCE;
  const minOrthoHalfHeight = options?.minOrthoHalfHeight ?? DEFAULT_MIN_ORTHO_HALF_HEIGHT;

  const vFovRad = safeFovDeg * DEG_TO_RAD;
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * safeAspect);
  const limitingHalfFov = Math.min(vFovRad, hFovRad) * 0.5;
  const sinHalf = Math.max(0.05, Math.sin(limitingHalfFov));

  const rawDistance = (radius / sinHalf) * padding;
  const distance = Math.max(minDistance, Math.min(maxDistance, rawDistance));

  const orthoExtent = Math.max(halfY, halfX / safeAspect, halfZ);
  const orthoHalfHeight = Math.max(minOrthoHalfHeight, orthoExtent * 1.35);

  return {
    centerX,
    centerY,
    centerZ,
    radius,
    distance,
    orthoHalfHeight,
  };
}
