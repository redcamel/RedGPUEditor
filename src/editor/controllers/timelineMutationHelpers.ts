import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  EASING_PRESET,
  TANGENT_MODE,
  createAnimationUid,
  createDefaultKeyframe,
  recomputeAutoTangents,
  sortKeyframes,
  type AnimationClip,
  type AnimationInterpolation,
  type AnimationKeyframe,
  type AnimationPropertyPath,
  type AnimationTrack,
  type EasingPreset,
} from '../core/AnimationTypes';

export const TIME_EPSILON = 1e-4;

export interface KeyframeRef {
  trackId: string;
  keyframeId: string;
}

export interface BatchKeyframeInput {
  nodeId: string;
  property: AnimationPropertyPath;
  time: number;
  value?: number;
  interpolation?: AnimationInterpolation;
  easingPreset?: EasingPreset;
}

export interface BatchKeyframeResult {
  trackId: string;
  keyframeId: string;
  nodeId: string;
  property: AnimationPropertyPath;
  time: number;
  value: number;
}

export interface ResolvedBatchKeyframeEntry {
  nodeId: string;
  property: AnimationPropertyPath;
  time: number;
  value: number;
  interpolation?: AnimationInterpolation;
  easingPreset?: EasingPreset;
}

const AUTO_KEY_TRANSFORM_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.POS_X,
  ANIMATION_PROPERTY.POS_Y,
  ANIMATION_PROPERTY.POS_Z,
  ANIMATION_PROPERTY.ROT_X,
  ANIMATION_PROPERTY.ROT_Y,
  ANIMATION_PROPERTY.ROT_Z,
  ANIMATION_PROPERTY.SCALE_X,
  ANIMATION_PROPERTY.SCALE_Y,
  ANIMATION_PROPERTY.SCALE_Z,
];

const AUTO_KEY_POSITION: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.POS_X,
  ANIMATION_PROPERTY.POS_Y,
  ANIMATION_PROPERTY.POS_Z,
];

const AUTO_KEY_ROTATION: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.ROT_X,
  ANIMATION_PROPERTY.ROT_Y,
  ANIMATION_PROPERTY.ROT_Z,
];

const AUTO_KEY_SCALE: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.SCALE_X,
  ANIMATION_PROPERTY.SCALE_Y,
  ANIMATION_PROPERTY.SCALE_Z,
];

const AUTO_KEY_MATERIAL_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.MAT_OPACITY,
  ANIMATION_PROPERTY.MAT_ROUGHNESS,
  ANIMATION_PROPERTY.MAT_METALLIC,
  ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH,
];

const AUTO_KEY_LIGHT_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.LIGHT_INTENSITY,
  ANIMATION_PROPERTY.LIGHT_ELEVATION,
  ANIMATION_PROPERTY.LIGHT_AZIMUTH,
];

const AUTO_KEY_CAMERA_ALL: AnimationPropertyPath[] = [ANIMATION_PROPERTY.CAMERA_FOV];

const AUTO_KEY_UI2D_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.UI2D_X,
  ANIMATION_PROPERTY.UI2D_Y,
  ANIMATION_PROPERTY.UI2D_ROT,
  ANIMATION_PROPERTY.UI2D_SCALE_X,
  ANIMATION_PROPERTY.UI2D_SCALE_Y,
  ANIMATION_PROPERTY.UI2D_OPACITY,
];

const AUTO_KEY_EMPTY: AnimationPropertyPath[] = [];

export function resolveAutoKeyCandidates(property: string): AnimationPropertyPath[] {
  if (property === 'transform') return AUTO_KEY_TRANSFORM_ALL;
  if (property === 'position') return AUTO_KEY_POSITION;
  if (property === 'rotation') return AUTO_KEY_ROTATION;
  if (property === 'scale') return AUTO_KEY_SCALE;
  if (property === 'material') return AUTO_KEY_MATERIAL_ALL;
  if (property === 'light') return AUTO_KEY_LIGHT_ALL;
  if (property === 'camera') return AUTO_KEY_CAMERA_ALL;
  const lower = property.toLowerCase();
  if (lower === 'transform2d' || lower === 'ui2d' || lower === 'sprite2d') return AUTO_KEY_UI2D_ALL;
  return AUTO_KEY_EMPTY;
}

export function upsertTrackKeyframeInPlace(
  clip: AnimationClip,
  nodeId: string,
  property: AnimationPropertyPath,
  safeTime: number,
  value: number,
  interpolation?: AnimationInterpolation
): AnimationTrack {
  let track = clip.tracks.find((t) => t.nodeId === nodeId && t.property === property);
  if (!track) {
    track = {
      id: createAnimationUid('trk'),
      nodeId,
      property,
      enabled: true,
      keyframes: [],
    };
    clip.tracks.push(track);
  }
  const existing = track.keyframes.find((kf) => Math.abs(kf.time - safeTime) <= TIME_EPSILON);
  if (existing) {
    existing.value = value;
    if (interpolation) {
      existing.interpolation = interpolation;
    }
  } else {
    track.keyframes.push(
      createDefaultKeyframe(safeTime, value, interpolation ? { interpolation } : undefined)
    );
    sortKeyframes(track.keyframes);
  }
  recomputeAutoTangents(track.keyframes);
  return track;
}

export function dedupeTrackKeyframesInPlace(
  track: AnimationTrack,
  priorityIds?: Set<string>,
  priorityId?: string
): boolean {
  const deduped: AnimationKeyframe[] = [];
  let removedAny = false;
  for (let i = 0; i < track.keyframes.length; i += 1) {
    const cur = track.keyframes[i];
    const prev = deduped.length > 0 ? deduped[deduped.length - 1] : null;
    if (prev && Math.abs(cur.time - prev.time) <= TIME_EPSILON) {
      removedAny = true;
      if ((priorityIds && priorityIds.has(cur.id)) || (priorityId !== undefined && cur.id === priorityId)) {
        deduped[deduped.length - 1] = cur;
      }
    } else {
      deduped.push(cur);
    }
  }
  if (removedAny) {
    track.keyframes = deduped;
  }
  return removedAny;
}

export function applyEasingPresetToTrack(
  track: AnimationTrack,
  keyframeId: string,
  preset: EasingPreset
): boolean {
  const idx = track.keyframes.findIndex((k) => k.id === keyframeId);
  if (idx === -1) return false;
  const kf = track.keyframes[idx];
  const prevKf = idx > 0 ? track.keyframes[idx - 1] : null;
  const nextKf = idx < track.keyframes.length - 1 ? track.keyframes[idx + 1] : null;
  const startKf = nextKf ? kf : (prevKf ?? kf);
  const endKf = nextKf ?? (prevKf ? kf : null);
  const dt = endKf ? Math.max(0.05, endKf.time - startKf.time) : 0.3;

  if (preset === EASING_PRESET.STEP) {
    startKf.interpolation = ANIMATION_INTERPOLATION.STEP;
  } else if (preset === EASING_PRESET.LINEAR) {
    startKf.interpolation = ANIMATION_INTERPOLATION.LINEAR;
  } else if (preset === EASING_PRESET.EASE_IN) {
    startKf.interpolation = ANIMATION_INTERPOLATION.BEZIER;
    startKf.tangentMode = TANGENT_MODE.BROKEN;
    startKf.outTangent = [dt * 0.42, 0];
    if (endKf) {
      endKf.tangentMode = TANGENT_MODE.BROKEN;
      endKf.inTangent = [0, 0];
    }
  } else if (preset === EASING_PRESET.EASE_OUT) {
    startKf.interpolation = ANIMATION_INTERPOLATION.BEZIER;
    startKf.tangentMode = TANGENT_MODE.BROKEN;
    startKf.outTangent = [0, 0];
    if (endKf) {
      endKf.tangentMode = TANGENT_MODE.BROKEN;
      endKf.inTangent = [-dt * 0.42, 0];
    }
  } else if (preset === EASING_PRESET.EASE_IN_OUT) {
    startKf.interpolation = ANIMATION_INTERPOLATION.BEZIER;
    startKf.tangentMode = TANGENT_MODE.BROKEN;
    startKf.outTangent = [dt * 0.42, 0];
    if (endKf) {
      endKf.tangentMode = TANGENT_MODE.BROKEN;
      endKf.inTangent = [-dt * 0.42, 0];
    }
  }
  return true;
}

export function applyBatchKeyframesInPlace(
  clip: AnimationClip,
  resolved: ResolvedBatchKeyframeEntry[],
  outResults: BatchKeyframeResult[]
): boolean {
  let maxTime = clip.duration;
  const pendingEasing: Array<{ track: AnimationTrack; keyframeId: string; preset: EasingPreset }> = [];

  // Pass 1: Insert/update all keyframes and sort tracks
  for (let i = 0; i < resolved.length; i += 1) {
    const item = resolved[i];
    const track = upsertTrackKeyframeInPlace(
      clip,
      item.nodeId,
      item.property,
      item.time,
      item.value,
      item.interpolation
    );
    if (item.time > maxTime) maxTime = item.time;
    const kf = track.keyframes.find((k) => Math.abs(k.time - item.time) <= TIME_EPSILON);
    if (kf) {
      outResults.push({
        trackId: track.id,
        keyframeId: kf.id,
        nodeId: item.nodeId,
        property: item.property,
        time: kf.time,
        value: kf.value,
      });
      if (item.easingPreset) {
        pendingEasing.push({ track, keyframeId: kf.id, preset: item.easingPreset });
      }
    }
  }

  // Pass 2: Apply easing presets after all keyframes exist & are sorted
  for (let i = 0; i < pendingEasing.length; i += 1) {
    const e = pendingEasing[i];
    applyEasingPresetToTrack(e.track, e.keyframeId, e.preset);
  }

  if (maxTime > clip.duration) {
    clip.duration = Math.min(600, Math.ceil(maxTime));
  }
  return outResults.length > 0;
}

export function duplicateTrackKeyframesInPlace(
  clip: AnimationClip,
  refs: KeyframeRef[],
  timeOffset: number,
  outCreatedRefs: KeyframeRef[]
): boolean {
  const touched = new Set<AnimationTrack>();
  for (let i = 0; i < refs.length; i += 1) {
    const ref = refs[i];
    const track = clip.tracks.find((t) => t.id === ref.trackId);
    const orig = track?.keyframes.find((k) => k.id === ref.keyframeId);
    if (!track || !orig) continue;
    const nextTime = Math.max(0, Math.min(clip.duration, orig.time + timeOffset));
    const copy: AnimationKeyframe = {
      id: createAnimationUid('kf'),
      time: nextTime,
      value: orig.value,
      interpolation: orig.interpolation,
      inTangent: [orig.inTangent[0], orig.inTangent[1]],
      outTangent: [orig.outTangent[0], orig.outTangent[1]],
      tangentMode: orig.tangentMode,
    };
    track.keyframes.push(copy);
    outCreatedRefs.push({ trackId: track.id, keyframeId: copy.id });
    touched.add(track);
  }
  for (const track of touched) {
    sortKeyframes(track.keyframes);
    recomputeAutoTangents(track.keyframes);
  }
  return outCreatedRefs.length > 0;
}
