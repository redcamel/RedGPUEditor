import {
  ANIMATION_INTERPOLATION,
  type AnimationKeyframe,
  type AnimationTrack,
} from './AnimationTypes';

/**
 * Solves 1D Cubic Bezier B_x(u) = targetX for u in [0, 1] using 4 Newton-Raphson iterations
 * with bisection fallback, then returns B_y(u). Zero heap allocation (pure scalars).
 */
export function evaluateCubicBezierSegment(
  x0: number,
  y0: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x3: number,
  y3: number,
  targetX: number
): number {
  const span = x3 - x0;
  if (span <= 1e-6) return y0;
  if (targetX <= x0) return y0;
  if (targetX >= x3) return y3;

  // Clamp control point X values into [x0, x3] to guarantee monotonic single-valued X(u)
  const p1x = cx1 < x0 ? x0 : cx1 > x3 ? x3 : cx1;
  const p2x = cx2 < x0 ? x0 : cx2 > x3 ? x3 : cx2;

  const ax = -x0 + 3 * p1x - 3 * p2x + x3;
  const bx = 3 * x0 - 6 * p1x + 3 * p2x;
  const cx = -3 * x0 + 3 * p1x;
  const dx = x0 - targetX;

  let u = (targetX - x0) / span;
  let lo = 0;
  let hi = 1;

  for (let iter = 0; iter < 5; iter += 1) {
    const fx = ((ax * u + bx) * u + cx) * u + dx;
    if (fx > -1e-6 && fx < 1e-6) break;
    if (fx < 0) {
      lo = u;
    } else {
      hi = u;
    }
    const dfx = (3 * ax * u + 2 * bx) * u + cx;
    if (dfx > 1e-6) {
      const nextU = u - fx / dfx;
      u = nextU > lo && nextU < hi ? nextU : 0.5 * (lo + hi);
    } else {
      u = 0.5 * (lo + hi);
    }
  }

  const inv = 1 - u;
  const inv2 = inv * inv;
  const u2 = u * u;
  return inv2 * inv * y0 + 3 * inv2 * u * cy1 + 3 * inv * u2 * cy2 + u2 * u * y3;
}

/**
 * Evaluates a sorted keyframe array at `time` with zero heap allocations.
 * Returns `NaN` when the array is empty.
 */
export function evaluateKeyframesAtTime(keyframes: AnimationKeyframe[], time: number): number {
  const len = keyframes.length;
  if (len === 0) return Number.NaN;
  if (len === 1 || time <= keyframes[0].time) return keyframes[0].value;
  if (time >= keyframes[len - 1].time) return keyframes[len - 1].value;

  // Binary search for segment [lo, lo + 1] where keyframes[lo].time <= time < keyframes[lo + 1].time
  let lo = 0;
  let hi = len - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (keyframes[mid].time <= time) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const k0 = keyframes[lo];
  const k1 = keyframes[lo + 1];
  const dt = k1.time - k0.time;
  if (dt <= 1e-6) return k0.value;

  if (k0.interpolation === ANIMATION_INTERPOLATION.STEP) {
    return k0.value;
  }

  if (k0.interpolation === ANIMATION_INTERPOLATION.LINEAR) {
    const t = (time - k0.time) / dt;
    return k0.value + (k1.value - k0.value) * t;
  }

  // Cubic Bezier segment using k0.outTangent and k1.inTangent
  const outDt = k0.outTangent[0] < 0 ? 0 : k0.outTangent[0] > dt ? dt : k0.outTangent[0];
  const inDt = k1.inTangent[0] > 0 ? 0 : k1.inTangent[0] < -dt ? -dt : k1.inTangent[0];

  return evaluateCubicBezierSegment(
    k0.time,
    k0.value,
    k0.time + outDt,
    k0.value + k0.outTangent[1],
    k1.time + inDt,
    k1.value + k1.inTangent[1],
    k1.time,
    k1.value,
    time
  );
}

export function evaluateTrackAtTime(track: AnimationTrack, time: number): number {
  if (!track.enabled || track.keyframes.length === 0) return Number.NaN;
  return evaluateKeyframesAtTime(track.keyframes, time);
}
