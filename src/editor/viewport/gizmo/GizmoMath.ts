const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EPSILON = 1e-6;

// Reusable module-level scratch buffers (Zero-GC hot path)
const scratchNear = new Float32Array(4);
const scratchFar = new Float32Array(4);

function transformVec4ColMajor(
  m: Float32Array | number[],
  x: number,
  y: number,
  z: number,
  w: number,
  out: Float32Array
): void {
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12] * w;
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13] * w;
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14] * w;
  out[3] = m[3] * x + m[7] * y + m[11] * z + m[15] * w;
}

/**
 * Unprojects WebGPU NDC coordinates (ndcX/ndcY in [-1, 1], depth z in [0, 1])
 * into a world-space ray using a column-major inverse ViewProjection matrix.
 */
export function screenToWorldRay(
  ndcX: number,
  ndcY: number,
  invViewProjColMajor: Float32Array | number[],
  outOrigin: Float32Array,
  outDir: Float32Array
): boolean {
  // WebGPU clip-space depth is [0, 1]
  transformVec4ColMajor(invViewProjColMajor, ndcX, ndcY, 0, 1, scratchNear);
  transformVec4ColMajor(invViewProjColMajor, ndcX, ndcY, 1, 1, scratchFar);

  const wNear = scratchNear[3];
  const wFar = scratchFar[3];
  if (Math.abs(wNear) < EPSILON || Math.abs(wFar) < EPSILON) {
    return false;
  }

  const nearX = scratchNear[0] / wNear;
  const nearY = scratchNear[1] / wNear;
  const nearZ = scratchNear[2] / wNear;

  const farX = scratchFar[0] / wFar;
  const farY = scratchFar[1] / wFar;
  const farZ = scratchFar[2] / wFar;

  const dx = farX - nearX;
  const dy = farY - nearY;
  const dz = farZ - nearZ;
  const len = Math.hypot(dx, dy, dz);
  if (len < EPSILON) {
    return false;
  }

  outOrigin[0] = nearX;
  outOrigin[1] = nearY;
  outOrigin[2] = nearZ;

  const invLen = 1 / len;
  outDir[0] = dx * invLen;
  outDir[1] = dy * invLen;
  outDir[2] = dz * invLen;
  return true;
}

/**
 * Computes the parameter `t` along `axisOrigin + t * axisDir` that is closest to the mouse ray.
 * Returns `null` when the ray is nearly parallel to the axis.
 */
export function closestPointParamOnAxis(
  rayOrigin: Float32Array | number[],
  rayDir: Float32Array | number[],
  axisOrigin: Float32Array | number[],
  axisDir: Float32Array | number[]
): number | null {
  const rx = rayDir[0];
  const ry = rayDir[1];
  const rz = rayDir[2];

  const ax = axisDir[0];
  const ay = axisDir[1];
  const az = axisDir[2];

  const wx = axisOrigin[0] - rayOrigin[0];
  const wy = axisOrigin[1] - rayOrigin[1];
  const wz = axisOrigin[2] - rayOrigin[2];

  const a = ax * ax + ay * ay + az * az;
  const b = ax * rx + ay * ry + az * rz;
  const c = rx * rx + ry * ry + rz * rz;
  const d = ax * wx + ay * wy + az * wz;
  const e = rx * wx + ry * wy + rz * wz;

  const denom = a * c - b * b;
  if (Math.abs(denom) < EPSILON) {
    return null;
  }

  return (b * e - c * d) / denom;
}

/**
 * Intersects a world-space ray with a plane defined by (planeOrigin, planeNormal).
 * Writes the hit point into `outHit` and returns `true`, or `false` when parallel.
 */
export function intersectRayPlane(
  rayOrigin: Float32Array | number[],
  rayDir: Float32Array | number[],
  planeOrigin: Float32Array | number[],
  planeNormal: Float32Array | number[],
  outHit: Float32Array
): boolean {
  const denom =
    rayDir[0] * planeNormal[0] +
    rayDir[1] * planeNormal[1] +
    rayDir[2] * planeNormal[2];

  if (Math.abs(denom) < EPSILON) {
    return false;
  }

  const diffX = planeOrigin[0] - rayOrigin[0];
  const diffY = planeOrigin[1] - rayOrigin[1];
  const diffZ = planeOrigin[2] - rayOrigin[2];

  const t =
    (diffX * planeNormal[0] + diffY * planeNormal[1] + diffZ * planeNormal[2]) / denom;

  if (t < 0) {
    return false;
  }

  outHit[0] = rayOrigin[0] + rayDir[0] * t;
  outHit[1] = rayOrigin[1] + rayDir[1] * t;
  outHit[2] = rayOrigin[2] + rayDir[2] * t;
  return true;
}

/**
 * Computes signed rotation angle in degrees around a unit `axis` from `startVec` to `currentVec`
 * in a right-handed coordinate system.
 */
export function computeSignedRotationAngleDeg(
  axis: Float32Array | number[],
  startVec: Float32Array | number[],
  currentVec: Float32Array | number[]
): number {
  const crossX = startVec[1] * currentVec[2] - startVec[2] * currentVec[1];
  const crossY = startVec[2] * currentVec[0] - startVec[0] * currentVec[2];
  const crossZ = startVec[0] * currentVec[1] - startVec[1] * currentVec[0];

  const sinTerm = crossX * axis[0] + crossY * axis[1] + crossZ * axis[2];
  const cosTerm =
    startVec[0] * currentVec[0] +
    startVec[1] * currentVec[1] +
    startVec[2] * currentVec[2];

  if (Math.abs(sinTerm) < EPSILON && Math.abs(cosTerm) < EPSILON) {
    return 0;
  }

  return Math.atan2(sinTerm, cosTerm) * RAD_TO_DEG;
}

/**
 * Quantizes `value` to multiples of `step` when snap is enabled.
 */
export function applySnap(value: number, step: number, enabled: boolean): number {
  if (!enabled || step <= EPSILON || !Number.isFinite(value)) {
    return value;
  }
  const snapped = Math.round(value / step) * step;
  return Math.abs(snapped) < EPSILON ? 0 : snapped;
}

/**
 * Guards against zero or near-zero scale values that cause singular transform matrices.
 */
export function clampScale(value: number, minAbsScale: number = 0.001): number {
  if (!Number.isFinite(value)) return minAbsScale;
  if (Math.abs(value) < minAbsScale) {
    return value < 0 ? -minAbsScale : minAbsScale;
  }
  return value;
}

/**
 * Computes a gizmo uniform scale factor proportional to camera distance so the gizmo
 * maintains a consistent screen-space size regardless of zoom level.
 */
export function computeConstantScreenScale(
  cameraPos: Float32Array | number[],
  gizmoPos: Float32Array | number[],
  fovDeg: number = 60,
  screenFraction: number = 0.16
): number {
  const dx = cameraPos[0] - gizmoPos[0];
  const dy = cameraPos[1] - gizmoPos[1];
  const dz = cameraPos[2] - gizmoPos[2];
  const distance = Math.hypot(dx, dy, dz);
  if (distance < EPSILON) {
    return 0.1;
  }

  const halfFovRad = Math.max(1, Math.min(170, fovDeg)) * 0.5 * DEG_TO_RAD;
  return Math.max(0.05, distance * Math.tan(halfFovRad) * screenFraction);
}

/**
 * Computes the unit local X (0), Y (1), or Z (2) basis vector from Euler angles in degrees (Z * Y * X order).
 */
export function computeLocalAxisFromEulerDeg(
  rotXDeg: number,
  rotYDeg: number,
  rotZDeg: number,
  axisIndex: 0 | 1 | 2,
  outAxis: Float32Array
): void {
  const rx = rotXDeg * DEG_TO_RAD;
  const ry = rotYDeg * DEG_TO_RAD;
  const rz = rotZDeg * DEG_TO_RAD;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // Rotation matrix R = Rz * Ry * Rx (column vectors are local X, Y, Z axes)
  if (axisIndex === 0) {
    outAxis[0] = cy * cz;
    outAxis[1] = cy * sz;
    outAxis[2] = -sy;
  } else if (axisIndex === 1) {
    outAxis[0] = sx * sy * cz - cx * sz;
    outAxis[1] = sx * sy * sz + cx * cz;
    outAxis[2] = sx * cy;
  } else {
    outAxis[0] = cx * sy * cz + sx * sz;
    outAxis[1] = cx * sy * sz - sx * cz;
    outAxis[2] = cx * cy;
  }
}
