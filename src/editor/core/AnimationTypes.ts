export const ANIMATION_INTERPOLATION = Object.freeze({
  BEZIER: 'bezier',
  LINEAR: 'linear',
  STEP: 'step',
} as const);

export type AnimationInterpolation =
  (typeof ANIMATION_INTERPOLATION)[keyof typeof ANIMATION_INTERPOLATION];

export const TANGENT_MODE = Object.freeze({
  AUTO: 'auto',
  ALIGNED: 'aligned',
  BROKEN: 'broken',
} as const);

export type TangentMode = (typeof TANGENT_MODE)[keyof typeof TANGENT_MODE];

export const ANIMATION_PROPERTY = Object.freeze({
  POS_X: 'transform.x',
  POS_Y: 'transform.y',
  POS_Z: 'transform.z',
  ROT_X: 'transform.rotationX',
  ROT_Y: 'transform.rotationY',
  ROT_Z: 'transform.rotationZ',
  SCALE_X: 'transform.scaleX',
  SCALE_Y: 'transform.scaleY',
  SCALE_Z: 'transform.scaleZ',
  MAT_OPACITY: 'material.opacity',
  MAT_ROUGHNESS: 'material.roughness',
  MAT_METALLIC: 'material.metallic',
  MAT_EMISSIVE_STRENGTH: 'material.emissiveStrength',
  LIGHT_INTENSITY: 'light.intensity',
  LIGHT_ELEVATION: 'light.elevation',
  LIGHT_AZIMUTH: 'light.azimuth',
  CAMERA_FOV: 'camera.fov',
  UI2D_X: 'transform2D.x',
  UI2D_Y: 'transform2D.y',
  UI2D_ROT: 'transform2D.rotation',
  UI2D_SCALE_X: 'transform2D.scaleX',
  UI2D_SCALE_Y: 'transform2D.scaleY',
  UI2D_OPACITY: 'transform2D.opacity',
} as const);

export type AnimationPropertyPath =
  (typeof ANIMATION_PROPERTY)[keyof typeof ANIMATION_PROPERTY];

export const ANIMATION_PROPERTY_META: Record<
  AnimationPropertyPath,
  { label: string; shortLabel: string; channelColor: string; group: string }
> = Object.freeze({
  [ANIMATION_PROPERTY.POS_X]: {
    label: 'Position X',
    shortLabel: 'Pos X',
    channelColor: '#f87171',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.POS_Y]: {
    label: 'Position Y',
    shortLabel: 'Pos Y',
    channelColor: '#4ade80',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.POS_Z]: {
    label: 'Position Z',
    shortLabel: 'Pos Z',
    channelColor: '#60a5fa',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.ROT_X]: {
    label: 'Rotation X',
    shortLabel: 'Rot X',
    channelColor: '#f87171',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.ROT_Y]: {
    label: 'Rotation Y',
    shortLabel: 'Rot Y',
    channelColor: '#4ade80',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.ROT_Z]: {
    label: 'Rotation Z',
    shortLabel: 'Rot Z',
    channelColor: '#60a5fa',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.SCALE_X]: {
    label: 'Scale X',
    shortLabel: 'Scale X',
    channelColor: '#f87171',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.SCALE_Y]: {
    label: 'Scale Y',
    shortLabel: 'Scale Y',
    channelColor: '#4ade80',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.SCALE_Z]: {
    label: 'Scale Z',
    shortLabel: 'Scale Z',
    channelColor: '#60a5fa',
    group: 'Transform',
  },
  [ANIMATION_PROPERTY.MAT_OPACITY]: {
    label: 'Material Opacity',
    shortLabel: 'Opacity',
    channelColor: '#c084fc',
    group: 'Material',
  },
  [ANIMATION_PROPERTY.MAT_ROUGHNESS]: {
    label: 'Material Roughness',
    shortLabel: 'Roughness',
    channelColor: '#a78bfa',
    group: 'Material',
  },
  [ANIMATION_PROPERTY.MAT_METALLIC]: {
    label: 'Material Metallic',
    shortLabel: 'Metallic',
    channelColor: '#818cf8',
    group: 'Material',
  },
  [ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH]: {
    label: 'Emissive Strength',
    shortLabel: 'Emissive',
    channelColor: '#f472b6',
    group: 'Material',
  },
  [ANIMATION_PROPERTY.LIGHT_INTENSITY]: {
    label: 'Light Intensity',
    shortLabel: 'Intensity',
    channelColor: '#fbbf24',
    group: 'Light',
  },
  [ANIMATION_PROPERTY.LIGHT_ELEVATION]: {
    label: 'Sun Elevation',
    shortLabel: 'Elevation',
    channelColor: '#f59e0b',
    group: 'Light',
  },
  [ANIMATION_PROPERTY.LIGHT_AZIMUTH]: {
    label: 'Sun Azimuth',
    shortLabel: 'Azimuth',
    channelColor: '#fcd34d',
    group: 'Light',
  },
  [ANIMATION_PROPERTY.CAMERA_FOV]: {
    label: 'Camera FOV',
    shortLabel: 'FOV',
    channelColor: '#38bdf8',
    group: 'Camera',
  },
  [ANIMATION_PROPERTY.UI2D_X]: {
    label: '2D Position X',
    shortLabel: '2D X',
    channelColor: '#f87171',
    group: 'UI 2D',
  },
  [ANIMATION_PROPERTY.UI2D_Y]: {
    label: '2D Position Y',
    shortLabel: '2D Y',
    channelColor: '#4ade80',
    group: 'UI 2D',
  },
  [ANIMATION_PROPERTY.UI2D_ROT]: {
    label: '2D Rotation',
    shortLabel: '2D Rot',
    channelColor: '#60a5fa',
    group: 'UI 2D',
  },
  [ANIMATION_PROPERTY.UI2D_SCALE_X]: {
    label: '2D Scale X',
    shortLabel: '2D Sx',
    channelColor: '#f87171',
    group: 'UI 2D',
  },
  [ANIMATION_PROPERTY.UI2D_SCALE_Y]: {
    label: '2D Scale Y',
    shortLabel: '2D Sy',
    channelColor: '#4ade80',
    group: 'UI 2D',
  },
  [ANIMATION_PROPERTY.UI2D_OPACITY]: {
    label: '2D Opacity',
    shortLabel: '2D Opacity',
    channelColor: '#c084fc',
    group: 'UI 2D',
  },
});

export const EASING_PRESET = Object.freeze({
  LINEAR: 'linear',
  EASE_IN: 'easeIn',
  EASE_OUT: 'easeOut',
  EASE_IN_OUT: 'easeInOut',
  STEP: 'step',
} as const);

export type EasingPreset = (typeof EASING_PRESET)[keyof typeof EASING_PRESET];

export interface AnimationKeyframe {
  id: string;
  time: number;
  value: number;
  interpolation: AnimationInterpolation;
  inTangent: [number, number];
  outTangent: [number, number];
  tangentMode: TangentMode;
}

export interface AnimationTrack {
  id: string;
  nodeId: string;
  property: AnimationPropertyPath;
  enabled: boolean;
  keyframes: AnimationKeyframe[];
}

export interface AnimationClip {
  id: string;
  name: string;
  duration: number;
  fps: number;
  loop: boolean;
  tracks: AnimationTrack[];
}

let keyframeUidCounter = 0;

export function createAnimationUid(prefix: string): string {
  keyframeUidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${keyframeUidCounter.toString(36)}`;
}

export function isValidAnimationProperty(value: unknown): value is AnimationPropertyPath {
  return typeof value === 'string' && value in ANIMATION_PROPERTY_META;
}

export function createDefaultKeyframe(
  time: number,
  value: number,
  options?: {
    id?: string;
    interpolation?: AnimationInterpolation;
    tangentMode?: TangentMode;
    inTangent?: [number, number];
    outTangent?: [number, number];
  }
): AnimationKeyframe {
  const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;
  const safeValue = Number.isFinite(value) ? value : 0;
  return {
    id: options?.id ?? createAnimationUid('kf'),
    time: safeTime,
    value: safeValue,
    interpolation: options?.interpolation ?? ANIMATION_INTERPOLATION.BEZIER,
    inTangent: options?.inTangent ? [options.inTangent[0], options.inTangent[1]] : [-0.15, 0],
    outTangent: options?.outTangent ? [options.outTangent[0], options.outTangent[1]] : [0.15, 0],
    tangentMode: options?.tangentMode ?? TANGENT_MODE.AUTO,
  };
}

export function createDefaultAnimationClip(name = 'Main Sequence', id?: string): AnimationClip {
  return {
    id: id ?? createAnimationUid('clip'),
    name,
    duration: 5,
    fps: 30,
    loop: true,
    tracks: [],
  };
}

export function cloneAnimationKeyframe(kf: AnimationKeyframe): AnimationKeyframe {
  return {
    id: kf.id,
    time: kf.time,
    value: kf.value,
    interpolation: kf.interpolation,
    inTangent: [kf.inTangent[0], kf.inTangent[1]],
    outTangent: [kf.outTangent[0], kf.outTangent[1]],
    tangentMode: kf.tangentMode,
  };
}

export function cloneAnimationTrack(track: AnimationTrack): AnimationTrack {
  return {
    id: track.id,
    nodeId: track.nodeId,
    property: track.property,
    enabled: track.enabled,
    keyframes: track.keyframes.map(cloneAnimationKeyframe),
  };
}

export function cloneAnimationClip(clip: AnimationClip): AnimationClip {
  return {
    id: clip.id,
    name: clip.name,
    duration: clip.duration,
    fps: clip.fps,
    loop: clip.loop,
    tracks: clip.tracks.map(cloneAnimationTrack),
  };
}

export function sortAndDedupeKeyframes(keyframes: AnimationKeyframe[]): void {
  keyframes.sort((a, b) => a.time - b.time);
}

export function recomputeAutoTangents(keyframes: AnimationKeyframe[]): void {
  const n = keyframes.length;
  if (n < 2) return;
  for (let i = 0; i < n; i += 1) {
    const cur = keyframes[i];
    if (cur.tangentMode !== TANGENT_MODE.AUTO) continue;
    const prev = i > 0 ? keyframes[i - 1] : null;
    const next = i < n - 1 ? keyframes[i + 1] : null;

    if (!prev && next) {
      const dt = Math.max(0, next.time - cur.time);
      cur.outTangent[0] = dt / 3;
      cur.outTangent[1] = 0;
      cur.inTangent[0] = -dt / 3;
      cur.inTangent[1] = 0;
    } else if (prev && !next) {
      const dt = Math.max(0, cur.time - prev.time);
      cur.inTangent[0] = -dt / 3;
      cur.inTangent[1] = 0;
      cur.outTangent[0] = dt / 3;
      cur.outTangent[1] = 0;
    } else if (prev && next) {
      const dtPrev = Math.max(0, cur.time - prev.time);
      const dtNext = Math.max(0, next.time - cur.time);
      const span = next.time - prev.time;
      // Flat tangent at local extrema to prevent overshoot (Unity/UE5 Auto Clamped style)
      const isExtremum =
        (cur.value >= prev.value && cur.value >= next.value) ||
        (cur.value <= prev.value && cur.value <= next.value);
      const slope = isExtremum || span <= 1e-6 ? 0 : (next.value - prev.value) / span;
      cur.inTangent[0] = -dtPrev / 3;
      cur.inTangent[1] = -slope * (dtPrev / 3);
      cur.outTangent[0] = dtNext / 3;
      cur.outTangent[1] = slope * (dtNext / 3);
    }
  }
}

export function normalizeAnimationClip(raw: unknown): AnimationClip | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<AnimationClip>;
  const id = typeof src.id === 'string' && src.id.trim().length > 0 ? src.id.trim() : createAnimationUid('clip');
  const name = typeof src.name === 'string' && src.name.trim().length > 0 ? src.name.trim() : 'Main Sequence';
  const duration =
    typeof src.duration === 'number' && Number.isFinite(src.duration)
      ? Math.max(0.1, Math.min(600, src.duration))
      : 5;
  const fps =
    typeof src.fps === 'number' && Number.isFinite(src.fps)
      ? Math.max(1, Math.min(120, Math.round(src.fps)))
      : 30;
  const loop = typeof src.loop === 'boolean' ? src.loop : true;

  const tracks: AnimationTrack[] = [];
  if (Array.isArray(src.tracks)) {
    for (let i = 0; i < src.tracks.length; i += 1) {
      const tr = src.tracks[i] as Partial<AnimationTrack> | null;
      if (!tr || typeof tr.nodeId !== 'string' || !tr.nodeId || !isValidAnimationProperty(tr.property)) {
        continue;
      }
      const keyframes: AnimationKeyframe[] = [];
      if (Array.isArray(tr.keyframes)) {
        for (let k = 0; k < tr.keyframes.length; k += 1) {
          const kf = tr.keyframes[k] as Partial<AnimationKeyframe> | null;
          if (!kf || typeof kf.time !== 'number' || typeof kf.value !== 'number') continue;
          const interp: AnimationInterpolation =
            kf.interpolation === ANIMATION_INTERPOLATION.LINEAR ||
            kf.interpolation === ANIMATION_INTERPOLATION.STEP ||
            kf.interpolation === ANIMATION_INTERPOLATION.BEZIER
              ? kf.interpolation
              : ANIMATION_INTERPOLATION.BEZIER;
          const tMode: TangentMode =
            kf.tangentMode === TANGENT_MODE.AUTO ||
            kf.tangentMode === TANGENT_MODE.ALIGNED ||
            kf.tangentMode === TANGENT_MODE.BROKEN
              ? kf.tangentMode
              : TANGENT_MODE.AUTO;
          const inT: [number, number] =
            Array.isArray(kf.inTangent) &&
            kf.inTangent.length >= 2 &&
            Number.isFinite(kf.inTangent[0]) &&
            Number.isFinite(kf.inTangent[1])
              ? [kf.inTangent[0], kf.inTangent[1]]
              : [-0.15, 0];
          const outT: [number, number] =
            Array.isArray(kf.outTangent) &&
            kf.outTangent.length >= 2 &&
            Number.isFinite(kf.outTangent[0]) &&
            Number.isFinite(kf.outTangent[1])
              ? [kf.outTangent[0], kf.outTangent[1]]
              : [0.15, 0];
          keyframes.push({
            id: typeof kf.id === 'string' && kf.id ? kf.id : createAnimationUid('kf'),
            time: Math.max(0, kf.time),
            value: Number.isFinite(kf.value) ? kf.value : 0,
            interpolation: interp,
            inTangent: inT,
            outTangent: outT,
            tangentMode: tMode,
          });
        }
      }
      sortAndDedupeKeyframes(keyframes);
      tracks.push({
        id: typeof tr.id === 'string' && tr.id ? tr.id : createAnimationUid('trk'),
        nodeId: tr.nodeId,
        property: tr.property,
        enabled: typeof tr.enabled === 'boolean' ? tr.enabled : true,
        keyframes,
      });
    }
  }

  return { id, name, duration, fps, loop, tracks };
}
