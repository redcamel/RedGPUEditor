import type { GizmoMode } from '../../core/EditorEventBus';
import { GIZMO_MODE } from '../../core/EditorState';
import {
  distanceRayToPoint,
  distanceRayToSegment,
  intersectRayPlane,
} from './GizmoMath';
import { GIZMO_AXIS, GIZMO_AXIS_MASK, type GizmoAxis } from './GizmoTypes';

export class GizmoHitTester {
  #hitSegA: Float32Array = new Float32Array(3);
  #hitSegB: Float32Array = new Float32Array(3);
  #hitPlanePoint: Float32Array = new Float32Array(3);
  #hitPlanes: Array<{
    axis: GizmoAxis;
    mask: number;
    normal: Float32Array;
    u: Float32Array;
    v: Float32Array;
  }>;
  #hitRings: Array<{ axis: GizmoAxis; mask: number; normal: Float32Array }>;
  #hitLinearAxes: Array<{ axis: GizmoAxis; mask: number; dir: Float32Array }>;

  constructor(axisX: Float32Array, axisY: Float32Array, axisZ: Float32Array) {
    this.#hitPlanes = [
      {
        axis: GIZMO_AXIS.XY,
        mask: GIZMO_AXIS_MASK.X | GIZMO_AXIS_MASK.Y,
        normal: axisZ,
        u: axisX,
        v: axisY,
      },
      {
        axis: GIZMO_AXIS.YZ,
        mask: GIZMO_AXIS_MASK.Y | GIZMO_AXIS_MASK.Z,
        normal: axisX,
        u: axisY,
        v: axisZ,
      },
      {
        axis: GIZMO_AXIS.XZ,
        mask: GIZMO_AXIS_MASK.X | GIZMO_AXIS_MASK.Z,
        normal: axisY,
        u: axisX,
        v: axisZ,
      },
    ];
    this.#hitRings = [
      { axis: GIZMO_AXIS.X, mask: GIZMO_AXIS_MASK.X, normal: axisX },
      { axis: GIZMO_AXIS.Y, mask: GIZMO_AXIS_MASK.Y, normal: axisY },
      { axis: GIZMO_AXIS.Z, mask: GIZMO_AXIS_MASK.Z, normal: axisZ },
    ];
    this.#hitLinearAxes = [
      { axis: GIZMO_AXIS.X, mask: GIZMO_AXIS_MASK.X, dir: axisX },
      { axis: GIZMO_AXIS.Y, mask: GIZMO_AXIS_MASK.Y, dir: axisY },
      { axis: GIZMO_AXIS.Z, mask: GIZMO_AXIS_MASK.Z, dir: axisZ },
    ];
  }

  hitTest(
    mode: GizmoMode,
    rayOrigin: Float32Array,
    rayDir: Float32Array,
    pivotPos: Float32Array,
    cameraPos: Float32Array,
    screenScale: number,
    axisMask: number = GIZMO_AXIS_MASK.ALL
  ): GizmoAxis {
    if (mode === GIZMO_MODE.SELECT || axisMask === GIZMO_AXIS_MASK.NONE) return GIZMO_AXIS.NONE;
    const s = screenScale;
    const px = pivotPos[0];
    const py = pivotPos[1];
    const pz = pivotPos[2];

    if (mode === GIZMO_MODE.TRANSLATE) {
      // 1. Planar handles (XY, YZ, XZ)
      const planeMin = 0.16 * s;
      const planeMax = 0.54 * s;
      for (let i = 0; i < this.#hitPlanes.length; i += 1) {
        const p = this.#hitPlanes[i];
        if ((axisMask & p.mask) !== p.mask) continue;
        if (intersectRayPlane(rayOrigin, rayDir, pivotPos, p.normal, this.#hitPlanePoint)) {
          const dx = this.#hitPlanePoint[0] - px;
          const dy = this.#hitPlanePoint[1] - py;
          const dz = this.#hitPlanePoint[2] - pz;
          const uCoord = dx * p.u[0] + dy * p.u[1] + dz * p.u[2];
          const vCoord = dx * p.v[0] + dy * p.v[1] + dz * p.v[2];
          if (uCoord >= planeMin && uCoord <= planeMax && vCoord >= planeMin && vCoord <= planeMax) {
            return p.axis;
          }
        }
      }

      // 2. Axis arrows (X, Y, Z)
      return this.#hitTestLinearAxes(
        rayOrigin,
        rayDir,
        pivotPos,
        0.08 * s,
        1.28 * s,
        0.16 * s,
        axisMask
      );
    }

    if (mode === GIZMO_MODE.ROTATE) {
      const ringRadius = 1.0 * s;
      const ringThreshold = 0.18 * s;
      const camDx = cameraPos[0] - px;
      const camDy = cameraPos[1] - py;
      const camDz = cameraPos[2] - pz;
      const camLen = Math.hypot(camDx, camDy, camDz);
      const invCamLen = camLen > 1e-6 ? 1 / camLen : 0;
      const toCamX = camDx * invCamLen;
      const toCamY = camDy * invCamLen;
      const toCamZ = camDz * invCamLen;
      const frontMargin = -0.22 * s;

      // Closest point on ray to pivot (fallback projection for grazing/edge-on ring views)
      const toPivotX = px - rayOrigin[0];
      const toPivotY = py - rayOrigin[1];
      const toPivotZ = pz - rayOrigin[2];
      const tPivot = Math.max(
        0,
        toPivotX * rayDir[0] + toPivotY * rayDir[1] + toPivotZ * rayDir[2]
      );
      const nearX = rayOrigin[0] + rayDir[0] * tPivot - px;
      const nearY = rayOrigin[1] + rayDir[1] * tPivot - py;
      const nearZ = rayOrigin[2] + rayDir[2] * tPivot - pz;

      let bestAxis: GizmoAxis = GIZMO_AXIS.NONE;
      let bestDist = ringThreshold;

      for (let i = 0; i < this.#hitRings.length; i += 1) {
        const r = this.#hitRings[i];
        if ((axisMask & r.mask) === 0) continue;
        const nx = r.normal[0];
        const ny = r.normal[1];
        const nz = r.normal[2];
        const rayDotN = Math.abs(rayDir[0] * nx + rayDir[1] * ny + rayDir[2] * nz);

        let hx = 0;
        let hy = 0;
        let hz = 0;
        let hasCandidate = false;

        if (
          rayDotN > 0.15 &&
          intersectRayPlane(rayOrigin, rayDir, pivotPos, r.normal, this.#hitPlanePoint)
        ) {
          hx = this.#hitPlanePoint[0] - px;
          hy = this.#hitPlanePoint[1] - py;
          hz = this.#hitPlanePoint[2] - pz;
          hasCandidate = true;
        } else {
          // Grazing angle: project ray's closest point to pivot onto the ring plane
          const projDot = nearX * nx + nearY * ny + nearZ * nz;
          hx = nearX - projDot * nx;
          hy = nearY - projDot * ny;
          hz = nearZ - projDot * nz;
          hasCandidate = true;
        }

        if (!hasCandidate) continue;
        const hLen = Math.hypot(hx, hy, hz);
        if (hLen < 1e-5) continue;

        const scaleToRing = ringRadius / hLen;
        const rx = hx * scaleToRing;
        const ry = hy * scaleToRing;
        const rz = hz * scaleToRing;

        // Ignore clicks on the hidden back hemisphere of the rotate rings
        if (invCamLen > 0 && rx * toCamX + ry * toCamY + rz * toCamZ < frontMargin) {
          continue;
        }

        this.#hitPlanePoint[0] = px + rx;
        this.#hitPlanePoint[1] = py + ry;
        this.#hitPlanePoint[2] = pz + rz;
        const rayDist = distanceRayToPoint(rayOrigin, rayDir, this.#hitPlanePoint);
        if (rayDist < bestDist) {
          bestDist = rayDist;
          bestAxis = r.axis;
        }
      }
      return bestAxis;
    }

    // Scale mode: center uniform cube first, then X/Y/Z handles
    if (axisMask === GIZMO_AXIS_MASK.ALL && distanceRayToPoint(rayOrigin, rayDir, pivotPos) <= 0.24 * s) {
      return GIZMO_AXIS.XYZ;
    }
    return this.#hitTestLinearAxes(
      rayOrigin,
      rayDir,
      pivotPos,
      0.12 * s,
      1.18 * s,
      0.16 * s,
      axisMask
    );
  }

  #hitTestLinearAxes(
    rayOrigin: Float32Array,
    rayDir: Float32Array,
    pivotPos: Float32Array,
    startOffset: number,
    endOffset: number,
    threshold: number,
    axisMask: number
  ): GizmoAxis {
    const px = pivotPos[0];
    const py = pivotPos[1];
    const pz = pivotPos[2];
    let bestAxis: GizmoAxis = GIZMO_AXIS.NONE;
    let bestDist = threshold;

    for (let i = 0; i < this.#hitLinearAxes.length; i += 1) {
      const a = this.#hitLinearAxes[i];
      if ((axisMask & a.mask) === 0) continue;
      this.#hitSegA[0] = px + a.dir[0] * startOffset;
      this.#hitSegA[1] = py + a.dir[1] * startOffset;
      this.#hitSegA[2] = pz + a.dir[2] * startOffset;
      this.#hitSegB[0] = px + a.dir[0] * endOffset;
      this.#hitSegB[1] = py + a.dir[1] * endOffset;
      this.#hitSegB[2] = pz + a.dir[2] * endOffset;

      const dist = distanceRayToSegment(rayOrigin, rayDir, this.#hitSegA, this.#hitSegB);
      if (dist < bestDist) {
        bestDist = dist;
        bestAxis = a.axis;
      }
    }
    return bestAxis;
  }
}
