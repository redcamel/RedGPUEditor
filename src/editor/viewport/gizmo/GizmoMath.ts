import type * as RedGPU from 'redgpu';

export interface GizmoTargetEntry {
  id: string;
  mesh: RedGPU.Display.Mesh;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EPSILON = 1e-6;

// Reusable module-level scratch buffers (Zero-GC hot path)
const scratchNear = new Float32Array(4);
const scratchFar = new Float32Array(4);
const scratchLocalMat4 = new Float32Array(16);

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

function multiplyMat4ColMajor(
  a: Float32Array | number[],
  b: Float32Array | number[],
  out: Float32Array
): void {
  const a00 = a[0], a10 = a[1], a20 = a[2], a30 = a[3];
  const a01 = a[4], a11 = a[5], a21 = a[6], a31 = a[7];
  const a02 = a[8], a12 = a[9], a22 = a[10], a32 = a[11];
  const a03 = a[12], a13 = a[13], a23 = a[14], a33 = a[15];

  for (let col = 0; col < 4; col += 1) {
    const o = col * 4;
    const b0 = b[o];
    const b1 = b[o + 1];
    const b2 = b[o + 2];
    const b3 = b[o + 3];
    out[o] = a00 * b0 + a01 * b1 + a02 * b2 + a03 * b3;
    out[o + 1] = a10 * b0 + a11 * b1 + a12 * b2 + a13 * b3;
    out[o + 2] = a20 * b0 + a21 * b1 + a22 * b2 + a23 * b3;
    out[o + 3] = a30 * b0 + a31 * b1 + a32 * b2 + a33 * b3;
  }
}

/**
 * Computes a View3D's column-major Projection * View matrix into `out` without
 * relying on RedGPU's shared multi-view `noneJitterProjectionViewMatrix` buffer.
 */
export function resolveViewProjectionViewMatrix(
  view: unknown,
  out: Float32Array
): Float32Array | null {
  if (!view || typeof view !== 'object') return null;
  const candidate = view as {
    noneJitterProjectionMatrix?: Float32Array;
    rawCamera?: { viewMatrix?: Float32Array };
    camera?: { viewMatrix?: Float32Array };
    noneJitterProjectionViewMatrix?: Float32Array;
  };
  const proj = candidate.noneJitterProjectionMatrix;
  const viewMat = candidate.rawCamera?.viewMatrix ?? candidate.camera?.viewMatrix;
  if (proj && viewMat && proj.length >= 16 && viewMat.length >= 16) {
    multiplyMat4ColMajor(proj, viewMat, out);
    return out;
  }
  return candidate.noneJitterProjectionViewMatrix ?? null;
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
 * Computes the unit local X (0), Y (1), or Z (2) basis vector from Euler angles in degrees
 * matching RedGPU's intrinsic XYZ (`R = Rx * Ry * Rz`) matrix order.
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

  // Rotation matrix R = Rx * Ry * Rz (column vectors are local X, Y, Z axes)
  if (axisIndex === 0) {
    outAxis[0] = cy * cz;
    outAxis[1] = cx * sz + sx * sy * cz;
    outAxis[2] = sx * sz - cx * sy * cz;
  } else if (axisIndex === 1) {
    outAxis[0] = -cy * sz;
    outAxis[1] = cx * cz - sx * sy * sz;
    outAxis[2] = sx * cz + cx * sy * sz;
  } else {
    outAxis[0] = sy;
    outAxis[1] = -sx * cy;
    outAxis[2] = cx * cy;
  }
}

/**
 * Composes a column-major 3x3 rotation matrix (`R = Rx * Ry * Rz`, matching RedGPU)
 * from Euler angles in degrees without heap allocations (Zero-GC).
 */
export function composeRotationMat3FromEulerDeg(
  rotXDeg: number,
  rotYDeg: number,
  rotZDeg: number,
  outMat3: Float32Array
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

  // Column 0
  outMat3[0] = cy * cz;
  outMat3[1] = cx * sz + sx * sy * cz;
  outMat3[2] = sx * sz - cx * sy * cz;
  // Column 1
  outMat3[3] = -cy * sz;
  outMat3[4] = cx * cz - sx * sy * sz;
  outMat3[5] = sx * cz + cx * sy * sz;
  // Column 2
  outMat3[6] = sy;
  outMat3[7] = -sx * cy;
  outMat3[8] = cx * cy;
}

/**
 * Composes a column-major 3x3 right-handed rotation matrix around `axis` by `angleDeg`
 * using Rodrigues' rotation formula without heap allocations (Zero-GC).
 */
export function composeAxisAngleMat3Deg(
  axis: Float32Array | number[],
  angleDeg: number,
  outMat3: Float32Array
): void {
  const len = Math.hypot(axis[0], axis[1], axis[2]);
  if (len < EPSILON || Math.abs(angleDeg) < EPSILON) {
    outMat3[0] = 1; outMat3[1] = 0; outMat3[2] = 0;
    outMat3[3] = 0; outMat3[4] = 1; outMat3[5] = 0;
    outMat3[6] = 0; outMat3[7] = 0; outMat3[8] = 1;
    return;
  }

  const invLen = 1 / len;
  const ux = axis[0] * invLen;
  const uy = axis[1] * invLen;
  const uz = axis[2] * invLen;

  const rad = angleDeg * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const t = 1 - c;

  // Column 0
  outMat3[0] = t * ux * ux + c;
  outMat3[1] = t * ux * uy + s * uz;
  outMat3[2] = t * ux * uz - s * uy;
  // Column 1
  outMat3[3] = t * ux * uy - s * uz;
  outMat3[4] = t * uy * uy + c;
  outMat3[5] = t * uy * uz + s * ux;
  // Column 2
  outMat3[6] = t * ux * uz + s * uy;
  outMat3[7] = t * uy * uz - s * ux;
  outMat3[8] = t * uz * uz + c;
}

/**
 * Multiplies two column-major 3x3 matrices (`out = a * b`) without heap allocations (Zero-GC).
 */
export function multiplyMat3ColMajor(
  a: Float32Array | number[],
  b: Float32Array | number[],
  outMat3: Float32Array
): void {
  const a00 = a[0], a10 = a[1], a20 = a[2];
  const a01 = a[3], a11 = a[4], a21 = a[5];
  const a02 = a[6], a12 = a[7], a22 = a[8];

  const b00 = b[0], b10 = b[1], b20 = b[2];
  const b01 = b[3], b11 = b[4], b21 = b[5];
  const b02 = b[6], b12 = b[7], b22 = b[8];

  outMat3[0] = a00 * b00 + a01 * b10 + a02 * b20;
  outMat3[1] = a10 * b00 + a11 * b10 + a12 * b20;
  outMat3[2] = a20 * b00 + a21 * b10 + a22 * b20;

  outMat3[3] = a00 * b01 + a01 * b11 + a02 * b21;
  outMat3[4] = a10 * b01 + a11 * b11 + a12 * b21;
  outMat3[5] = a20 * b01 + a21 * b11 + a22 * b21;

  outMat3[6] = a00 * b02 + a01 * b12 + a02 * b22;
  outMat3[7] = a10 * b02 + a11 * b12 + a12 * b22;
  outMat3[8] = a20 * b02 + a21 * b12 + a22 * b22;
}

/**
 * Extracts the orthonormalized 3x3 rotation matrix from a column-major 4x4 transform matrix (Zero-GC).
 */
export function extractOrthonormalMat3FromMat4ColMajor(
  m: Float32Array | number[],
  outMat3: Float32Array
): boolean {
  const lx = Math.hypot(m[0], m[1], m[2]);
  const ly = Math.hypot(m[4], m[5], m[6]);
  const lz = Math.hypot(m[8], m[9], m[10]);
  if (lx < EPSILON || ly < EPSILON || lz < EPSILON) {
    outMat3[0] = 1; outMat3[1] = 0; outMat3[2] = 0;
    outMat3[3] = 0; outMat3[4] = 1; outMat3[5] = 0;
    outMat3[6] = 0; outMat3[7] = 0; outMat3[8] = 1;
    return false;
  }

  outMat3[0] = m[0] / lx;
  outMat3[1] = m[1] / lx;
  outMat3[2] = m[2] / lx;

  outMat3[3] = m[4] / ly;
  outMat3[4] = m[5] / ly;
  outMat3[5] = m[6] / ly;

  outMat3[6] = m[8] / lz;
  outMat3[7] = m[9] / lz;
  outMat3[8] = m[10] / lz;
  return true;
}

/**
 * Transposes a 3x3 matrix (`out = transpose(m)`) without heap allocations (Zero-GC).
 * For orthonormal rotation matrices, transpose equals the exact inverse.
 */
export function transposeMat3ColMajor(
  m: Float32Array | number[],
  outMat3: Float32Array
): void {
  const m00 = m[0], m10 = m[1], m20 = m[2];
  const m01 = m[3], m11 = m[4], m21 = m[5];
  const m02 = m[6], m12 = m[7], m22 = m[8];

  outMat3[0] = m00; outMat3[1] = m01; outMat3[2] = m02;
  outMat3[3] = m10; outMat3[4] = m11; outMat3[5] = m12;
  outMat3[6] = m20; outMat3[7] = m21; outMat3[8] = m22;
}

/**
 * Decomposes a column-major orthonormal 3x3 rotation matrix into Euler angles in degrees
 * (`R = Rx * Ry * Rz`, matching RedGPU) into `outEulerDeg` [rotXDeg, rotYDeg, rotZDeg] (Zero-GC).
 */
export function extractEulerDegFromMat3ColMajor(
  r: Float32Array | number[],
  outEulerDeg: Float32Array
): void {
  const x0 = r[0];
  const y0 = r[3];
  const y1 = r[4];
  const y2 = r[5];
  const z0 = r[6];
  const z1 = r[7];
  const z2 = r[8];

  const sinY = Math.max(-1, Math.min(1, z0));
  const ry = Math.asin(sinY);
  const cosY = Math.cos(ry);

  let rx: number;
  let rz: number;
  if (Math.abs(cosY) > 1e-5) {
    rx = Math.atan2(-z1, z2);
    rz = Math.atan2(-y0, x0);
  } else {
    rz = 0;
    rx = Math.atan2(y2, y1);
  }

  outEulerDeg[0] = rx * RAD_TO_DEG;
  outEulerDeg[1] = ry * RAD_TO_DEG;
  outEulerDeg[2] = rz * RAD_TO_DEG;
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
 * Euler angles in degrees (`R = Rx * Ry * Rz`, matching RedGPU)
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
  const y0 = m[4] / ly;
  const y1 = m[5] / ly;
  const y2 = m[6] / ly;
  const z0 = m[8] / lz;
  const z1 = m[9] / lz;
  const z2 = m[10] / lz;

  const sinY = Math.max(-1, Math.min(1, z0));
  const ry = Math.asin(sinY);
  const cosY = Math.cos(ry);

  let rx: number;
  let rz: number;
  if (Math.abs(cosY) > 1e-5) {
    rx = Math.atan2(-z1, z2);
    rz = Math.atan2(-y0, x0);
  } else {
    rz = 0;
    rx = Math.atan2(y2, y1);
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

/**
 * Computes the world-space translation delta (`R_delta * (initialPos - pivot) - (initialPos - pivot)`)
 * required to orbit an object around `pivotPos` by a column-major 3x3 rotation matrix `rotDeltaMat3`
 * without heap allocations (Zero-GC).
 */
export function computeOrbitWorldDelta(
  rotDeltaMat3: Float32Array | number[],
  initialWorldPos: Float32Array | number[],
  pivotPos: Float32Array | number[],
  outWorldDelta: Float32Array
): void {
  const relX = initialWorldPos[0] - pivotPos[0];
  const relY = initialWorldPos[1] - pivotPos[1];
  const relZ = initialWorldPos[2] - pivotPos[2];

  const rotX = rotDeltaMat3[0] * relX + rotDeltaMat3[3] * relY + rotDeltaMat3[6] * relZ;
  const rotY = rotDeltaMat3[1] * relX + rotDeltaMat3[4] * relY + rotDeltaMat3[7] * relZ;
  const rotZ = rotDeltaMat3[2] * relX + rotDeltaMat3[5] * relY + rotDeltaMat3[8] * relZ;

  outWorldDelta[0] = rotX - relX;
  outWorldDelta[1] = rotY - relY;
  outWorldDelta[2] = rotZ - relZ;
}

/**
 * Composes a live column-major 4x4 world transform matrix (`parentMat4 * T * Rx * Ry * Rz * S`,
 * matching RedGPU) directly from a mesh's current local properties without waiting for RedGPU's
 * deferred `modelMatrix` update (Zero-GC, 0-frame lag).
 */
export function composeLiveWorldMat4ColMajor(
  parentMat4: Float32Array | number[] | null,
  x: number,
  y: number,
  z: number,
  rotXDeg: number,
  rotYDeg: number,
  rotZDeg: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  outMat4: Float32Array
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

  const target = parentMat4 ? scratchLocalMat4 : outMat4;

  // Column 0 (local X * scaleX)
  target[0] = cy * cz * scaleX;
  target[1] = (cx * sz + sx * sy * cz) * scaleX;
  target[2] = (sx * sz - cx * sy * cz) * scaleX;
  target[3] = 0;

  // Column 1 (local Y * scaleY)
  target[4] = -cy * sz * scaleY;
  target[5] = (cx * cz - sx * sy * sz) * scaleY;
  target[6] = (sx * cz + cx * sy * sz) * scaleY;
  target[7] = 0;

  // Column 2 (local Z * scaleZ)
  target[8] = sy * scaleZ;
  target[9] = -sx * cy * scaleZ;
  target[10] = cx * cy * scaleZ;
  target[11] = 0;

  // Column 3 (translation)
  target[12] = x;
  target[13] = y;
  target[14] = z;
  target[15] = 1;

  if (parentMat4) {
    multiplyMat4ColMajor(parentMat4, scratchLocalMat4, outMat4);
  }
}
