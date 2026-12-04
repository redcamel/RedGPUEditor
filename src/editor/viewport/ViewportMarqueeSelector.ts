export const MARQUEE_MODE = Object.freeze({
  REPLACE: 'replace',
  ADD: 'add',
  TOGGLE: 'toggle',
} as const);

export type MarqueeMode = (typeof MARQUEE_MODE)[keyof typeof MARQUEE_MODE];

export interface MarqueeRectSnapshot {
  active: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIN_W_CLIP = 1e-4;

/**
 * Projects a world-space AABB (8 corners) onto a pane's local 2D screen space
 * using a column-major WebGPU ProjectionView matrix.
 * Writes [minX, minY, maxX, maxY] into `outRect` (length >= 4).
 * Returns false if all 8 corners lie behind the camera.
 */
export function projectWorldAabbToScreenRect(
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  projView: Float32Array | number[],
  paneWidth: number,
  paneHeight: number,
  outRect: Float32Array
): boolean {
  if (paneWidth <= 0 || paneHeight <= 0 || projView.length < 16) return false;

  const m0 = projView[0],
    m1 = projView[1],
    m3 = projView[3];
  const m4 = projView[4],
    m5 = projView[5],
    m7 = projView[7];
  const m8 = projView[8],
    m9 = projView[9],
    m11 = projView[11];
  const m12 = projView[12],
    m13 = projView[13],
    m15 = projView[15];

  let outMinX = Infinity;
  let outMinY = Infinity;
  let outMaxX = -Infinity;
  let outMaxY = -Infinity;
  let visibleCount = 0;

  for (let i = 0; i < 8; i += 1) {
    const x = (i & 1) === 0 ? minX : maxX;
    const y = (i & 2) === 0 ? minY : maxY;
    const z = (i & 4) === 0 ? minZ : maxZ;

    const cw = m3 * x + m7 * y + m11 * z + m15;
    if (cw <= MIN_W_CLIP) continue;

    const invW = 1 / cw;
    const ndcX = (m0 * x + m4 * y + m8 * z + m12) * invW;
    const ndcY = (m1 * x + m5 * y + m9 * z + m13) * invW;

    const sx = (ndcX * 0.5 + 0.5) * paneWidth;
    const sy = (0.5 - ndcY * 0.5) * paneHeight;

    if (sx < outMinX) outMinX = sx;
    if (sy < outMinY) outMinY = sy;
    if (sx > outMaxX) outMaxX = sx;
    if (sy > outMaxY) outMaxY = sy;
    visibleCount += 1;
  }

  if (visibleCount === 0) return false;

  outRect[0] = outMinX;
  outRect[1] = outMinY;
  outRect[2] = outMaxX;
  outRect[3] = outMaxY;
  return true;
}

export function doesScreenRectIntersect(
  projectedRect: Float32Array,
  left: number,
  top: number,
  right: number,
  bottom: number
): boolean {
  return (
    projectedRect[2] >= left &&
    projectedRect[0] <= right &&
    projectedRect[3] >= top &&
    projectedRect[1] <= bottom
  );
}

/**
 * Resolves a scene node's world-space AABB into `outBounds` [minX, minY, minZ, maxX, maxY, maxZ].
 * Prefers RedGPU's `combinedBoundingAABB` / `boundingAABB` when finite, otherwise falls back to
 * world transform center + scale extent.
 */
export function resolveNodeWorldBounds(node: object, outBounds: Float32Array): boolean {
  const candidate = node as {
    combinedBoundingAABB?: {
      minX?: number;
      minY?: number;
      minZ?: number;
      maxX?: number;
      maxY?: number;
      maxZ?: number;
    };
    boundingAABB?: {
      minX?: number;
      minY?: number;
      minZ?: number;
      maxX?: number;
      maxY?: number;
      maxZ?: number;
    };
    modelMatrix?: ArrayLike<number>;
    x?: number;
    y?: number;
    z?: number;
    scaleX?: number;
    scaleY?: number;
    scaleZ?: number;
  };

  const aabb = candidate.combinedBoundingAABB ?? candidate.boundingAABB;
  if (
    aabb &&
    typeof aabb.minX === 'number' &&
    typeof aabb.minY === 'number' &&
    typeof aabb.minZ === 'number' &&
    typeof aabb.maxX === 'number' &&
    typeof aabb.maxY === 'number' &&
    typeof aabb.maxZ === 'number' &&
    Number.isFinite(aabb.minX) &&
    Number.isFinite(aabb.minY) &&
    Number.isFinite(aabb.minZ) &&
    Number.isFinite(aabb.maxX) &&
    Number.isFinite(aabb.maxY) &&
    Number.isFinite(aabb.maxZ) &&
    aabb.maxX >= aabb.minX &&
    aabb.maxY >= aabb.minY &&
    aabb.maxZ >= aabb.minZ
  ) {
    outBounds[0] = aabb.minX;
    outBounds[1] = aabb.minY;
    outBounds[2] = aabb.minZ;
    outBounds[3] = aabb.maxX;
    outBounds[4] = aabb.maxY;
    outBounds[5] = aabb.maxZ;
    return true;
  }

  const mm = candidate.modelMatrix;
  const hasWorldMat =
    mm &&
    typeof mm.length === 'number' &&
    mm.length >= 16 &&
    Number.isFinite(mm[12]) &&
    Number.isFinite(mm[13]) &&
    Number.isFinite(mm[14]);

  const cx = hasWorldMat ? mm[12] : (candidate.x ?? 0);
  const cy = hasWorldMat ? mm[13] : (candidate.y ?? 0);
  const cz = hasWorldMat ? mm[14] : (candidate.z ?? 0);

  const halfX = Math.max(0.25, Math.abs(candidate.scaleX ?? 1) * 0.5);
  const halfY = Math.max(0.25, Math.abs(candidate.scaleY ?? 1) * 0.5);
  const halfZ = Math.max(0.25, Math.abs(candidate.scaleZ ?? 1) * 0.5);

  outBounds[0] = cx - halfX;
  outBounds[1] = cy - halfY;
  outBounds[2] = cz - halfZ;
  outBounds[3] = cx + halfX;
  outBounds[4] = cy + halfY;
  outBounds[5] = cz + halfZ;
  return true;
}

export function computeMarqueeSelection(
  currentIds: string[],
  hitIds: string[],
  mode: MarqueeMode
): string[] {
  const uniqueHits: string[] = [];
  const hitSet = new Set<string>();
  for (let i = 0; i < hitIds.length; i += 1) {
    const id = hitIds[i];
    if (!hitSet.has(id)) {
      hitSet.add(id);
      uniqueHits.push(id);
    }
  }

  if (mode === MARQUEE_MODE.REPLACE) {
    return uniqueHits;
  }

  if (mode === MARQUEE_MODE.ADD) {
    const result = [...currentIds];
    const existing = new Set(currentIds);
    for (let i = 0; i < uniqueHits.length; i += 1) {
      const id = uniqueHits[i];
      if (!existing.has(id)) {
        existing.add(id);
        result.push(id);
      }
    }
    return result;
  }

  // TOGGLE: symmetric difference
  const currentSet = new Set(currentIds);
  const result: string[] = [];
  for (let i = 0; i < currentIds.length; i += 1) {
    const id = currentIds[i];
    if (!hitSet.has(id)) {
      result.push(id);
    }
  }
  for (let i = 0; i < uniqueHits.length; i += 1) {
    const id = uniqueHits[i];
    if (!currentSet.has(id)) {
      result.push(id);
    }
  }
  return result;
}
