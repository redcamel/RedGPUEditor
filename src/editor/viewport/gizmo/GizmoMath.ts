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

/**
 * Inverts a 4x4 column-major matrix into `out` without heap allocations (Zero-GC).
 * Returns `false` if the matrix is singular.
 */
export function invertMat4ColMajor(
  m: Float32Array | number[],
  out: Float32Array
): boolean {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  const det =
    b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < EPSILON) {
    return false;
  }

  const invDet = 1 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * invDet;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * invDet;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * invDet;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * invDet;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * invDet;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * invDet;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * invDet;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * invDet;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * invDet;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * invDet;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * invDet;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * invDet;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * invDet;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * invDet;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * invDet;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * invDet;
  return true;
}

/**
 * Computes the shortest Euclidean distance between a world-space ray (t >= 0)
 * and a 3D line segment [segA, segB] without heap allocations (Zero-GC).
 */
export function distanceRayToSegment(
  rayOrigin: Float32Array | number[],
  rayDir: Float32Array | number[],
  segA: Float32Array | number[],
  segB: Float32Array | number[]
): number {
  const ux = rayDir[0];
  const uy = rayDir[1];
  const uz = rayDir[2];

  const vx = segB[0] - segA[0];
  const vy = segB[1] - segA[1];
  const vz = segB[2] - segA[2];

  const wx = rayOrigin[0] - segA[0];
  const wy = rayOrigin[1] - segA[1];
  const wz = rayOrigin[2] - segA[2];

  const a = ux * ux + uy * uy + uz * uz;
  const b = ux * vx + uy * vy + uz * vz;
  const c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz;
  const e = vx * wx + vy * wy + vz * wz;

  const denom = a * c - b * b;
  let sN: number;
  let sD = denom;
  let tN: number;
  let tD = denom;

  if (denom < EPSILON) {
    sN = 0;
    sD = 1;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) {
      sN = 0;
      tN = e;
      tD = c;
    }
  }

  if (tN < 0) {
    tN = 0;
    if (-d < 0) {
      sN = 0;
    } else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) {
      sN = 0;
    } else {
      sN = -d + b;
      sD = a;
    }
  }

  const sc = Math.abs(sN) < EPSILON ? 0 : sN / sD;
  const tc = Math.abs(tN) < EPSILON ? 0 : tN / tD;

  const dx = wx + sc * ux - tc * vx;
  const dy = wy + sc * uy - tc * vy;
  const dz = wz + sc * uz - tc * vz;
  return Math.hypot(dx, dy, dz);
}

/**
 * Transforms a 3D direction vector (w = 0, ignoring translation) by a column-major 4x4 matrix
 * into `out` without heap allocations (Zero-GC).
 */
export function transformDirectionByMat4ColMajor(
  m: Float32Array | number[],
  dx: number,
  dy: number,
  dz: number,
  out: Float32Array
): void {
  out[0] = m[0] * dx + m[4] * dy + m[8] * dz;
  out[1] = m[1] * dx + m[5] * dy + m[9] * dz;
  out[2] = m[2] * dx + m[6] * dy + m[10] * dz;
}

/**
 * Extracts the normalized world-space X (0), Y (1), or Z (2) basis vector from a
 * column-major 4x4 transform matrix without heap allocations (Zero-GC).
 */
export function extractBasisAxisFromMat4ColMajor(
  m: Float32Array | number[],
  axisIndex: 0 | 1 | 2,
  outAxis: Float32Array
): boolean {
  const offset = axisIndex * 4;
  const x = m[offset];
  const y = m[offset + 1];
  const z = m[offset + 2];
  const len = Math.hypot(x, y, z);
  if (len < EPSILON) {
    outAxis[0] = axisIndex === 0 ? 1 : 0;
    outAxis[1] = axisIndex === 1 ? 1 : 0;
    outAxis[2] = axisIndex === 2 ? 1 : 0;
    return false;
  }
  const invLen = 1 / len;
  outAxis[0] = x * invLen;
  outAxis[1] = y * invLen;
  outAxis[2] = z * invLen;
  return true;
}

/**
 * Decomposes the orthonormalized rotation of a column-major 4x4 matrix into
 * Euler angles in degrees (Z * Y * X order, matching `computeLocalAxisFromEulerDeg`)
 * into `outEulerDeg` [rotXDeg, rotYDeg, rotZDeg] without heap allocations (Zero-GC).
 */
export function extractEulerDegFromMat4ColMajor(
  m: Float32Array | number[],
  outEulerDeg: Float32Array
): boolean {
  const lx = Math.hypot(m[0], m[1], m[2]);
  const ly = Math.hypot(m[4], m[5], m[6]);
  const lz = Math.hypot(m[8], m[9], m[10]);
  if (lx < EPSILON || ly < EPSILON || lz < EPSILON) {
    outEulerDeg[0] = 0;
    outEulerDeg[1] = 0;
    outEulerDeg[2] = 0;
    return false;
  }

  const x0 = m[0] / lx;
  const x1 = m[1] / lx;
  const x2 = m[2] / lx;
  const y0 = m[4] / ly;
  const y1 = m[5] / ly;
  const y2 = m[6] / ly;
  const z2 = m[10] / lz;

  const sinY = Math.max(-1, Math.min(1, -x2));
  const ry = Math.asin(sinY);
  const cosY = Math.cos(ry);

  let rx: number;
  let rz: number;
  if (Math.abs(cosY) > EPSILON) {
    rx = Math.atan2(y2, z2);
    rz = Math.atan2(x1, x0);
  } else {
    rz = 0;
    rx = sinY >= 0 ? Math.atan2(y0, y1) : Math.atan2(-y0, y1);
  }

  outEulerDeg[0] = rx * RAD_TO_DEG;
  outEulerDeg[1] = ry * RAD_TO_DEG;
  outEulerDeg[2] = rz * RAD_TO_DEG;
  return true;
}

/**
 * Computes the shortest Euclidean distance between a world-space ray (t >= 0)
 * and a 3D point without heap allocations (Zero-GC).
 */
export function distanceRayToPoint(
  rayOrigin: Float32Array | number[],
  rayDir: Float32Array | number[],
  point: Float32Array | number[]
): number {
  const vx = point[0] - rayOrigin[0];
  const vy = point[1] - rayOrigin[1];
  const vz = point[2] - rayOrigin[2];

  const t = Math.max(0, vx * rayDir[0] + vy * rayDir[1] + vz * rayDir[2]);
  const dx = vx - rayDir[0] * t;
  const dy = vy - rayDir[1] * t;
  const dz = vz - rayDir[2] * t;
  return Math.hypot(dx, dy, dz);
}
