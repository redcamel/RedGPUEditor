import {
  ANIMATION_INTERPOLATION,
  type AnimationTrack,
} from '../../../editor/core/AnimationTypes';

export interface CurveViewportTransform {
  pixelsPerSecond: number;
  scrollTime: number;
  minValue: number;
  maxValue: number;
  heightPx: number;
  paddingTop: number;
  paddingBottom: number;
}

export function computeCurveValueRange(tracks: AnimationTrack[]): {
  minValue: number;
  maxValue: number;
} {
  let minVal = Number.POSITIVE_INFINITY;
  let maxVal = Number.NEGATIVE_INFINITY;

  for (let t = 0; t < tracks.length; t += 1) {
    const kfs = tracks[t].keyframes;
    for (let k = 0; k < kfs.length; k += 1) {
      const v = kfs[k].value;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
      const inY = v + kfs[k].inTangent[1];
      const outY = v + kfs[k].outTangent[1];
      if (inY < minVal) minVal = inY;
      if (inY > maxVal) maxVal = inY;
      if (outY < minVal) minVal = outY;
      if (outY > maxVal) maxVal = outY;
    }
  }

  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
    return { minValue: -1, maxValue: 1 };
  }

  const span = maxVal - minVal;
  if (span < 1e-4) {
    return { minValue: minVal - 1, maxValue: maxVal + 1 };
  }

  const pad = span * 0.16;
  return { minValue: minVal - pad, maxValue: maxVal + pad };
}

export function timeToCurveX(time: number, view: CurveViewportTransform): number {
  return (time - view.scrollTime) * view.pixelsPerSecond;
}

export function valueToCurveY(value: number, view: CurveViewportTransform): number {
  const usable = Math.max(20, view.heightPx - view.paddingTop - view.paddingBottom);
  const span = Math.max(1e-5, view.maxValue - view.minValue);
  const norm = (value - view.minValue) / span;
  return view.paddingTop + (1 - norm) * usable;
}

export function curveYToValue(py: number, view: CurveViewportTransform): number {
  const usable = Math.max(20, view.heightPx - view.paddingTop - view.paddingBottom);
  const span = Math.max(1e-5, view.maxValue - view.minValue);
  const norm = 1 - (py - view.paddingTop) / usable;
  return view.minValue + norm * span;
}

export function buildTrackCurveSvgPath(
  track: AnimationTrack,
  view: CurveViewportTransform
): string {
  const kfs = track.keyframes;
  if (kfs.length === 0) return '';
  const x0 = timeToCurveX(kfs[0].time, view);
  const y0 = valueToCurveY(kfs[0].value, view);
  if (kfs.length === 1) {
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)}`;
  }

  let d = `M ${x0.toFixed(2)} ${y0.toFixed(2)}`;
  for (let i = 0; i < kfs.length - 1; i += 1) {
    const a = kfs[i];
    const b = kfs[i + 1];
    const dt = Math.max(0, b.time - a.time);
    const bx = timeToCurveX(b.time, view);
    const by = valueToCurveY(b.value, view);

    if (a.interpolation === ANIMATION_INTERPOLATION.STEP) {
      const ay = valueToCurveY(a.value, view);
      d += ` L ${bx.toFixed(2)} ${ay.toFixed(2)} L ${bx.toFixed(2)} ${by.toFixed(2)}`;
    } else if (a.interpolation === ANIMATION_INTERPOLATION.LINEAR || dt <= 1e-6) {
      d += ` L ${bx.toFixed(2)} ${by.toFixed(2)}`;
    } else {
      const outDt = Math.max(0, Math.min(dt, a.outTangent[0]));
      const inDt = Math.min(0, Math.max(-dt, b.inTangent[0]));
      const c1x = timeToCurveX(a.time + outDt, view);
      const c1y = valueToCurveY(a.value + a.outTangent[1], view);
      const c2x = timeToCurveX(b.time + inDt, view);
      const c2y = valueToCurveY(b.value + b.inTangent[1], view);
      d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${bx.toFixed(2)} ${by.toFixed(2)}`;
    }
  }
  return d;
}

export function computeAlignedOppositeTangent(
  draggedDt: number,
  draggedDv: number,
  existingOpposite: [number, number],
  oppositeSign: -1 | 1
): [number, number] {
  const oppLen = Math.hypot(existingOpposite[0], existingOpposite[1]);
  const dragLen = Math.hypot(draggedDt, draggedDv);
  if (dragLen <= 1e-6) {
    return [oppositeSign * Math.max(0.05, oppLen), 0];
  }
  const dirX = -draggedDt / dragLen;
  const dirY = -draggedDv / dragLen;
  const targetLen = oppLen > 1e-4 ? oppLen : dragLen;
  const nextDt =
    oppositeSign < 0
      ? Math.min(0, dirX * targetLen)
      : Math.max(0, dirX * targetLen);
  return [nextDt, dirY * targetLen];
}
