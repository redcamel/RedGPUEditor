import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  ANIMATION_PROPERTY_META,
  TANGENT_MODE,
  type AnimationInterpolation,
  type AnimationPropertyPath,
  type AnimationTrack,
  type TangentMode,
} from '../../../editor/core/AnimationTypes';
import type { SelectOption } from '../../components/inputs/SelectInput';

export const TIMELINE_VIEW_MODE = Object.freeze({
  DOPE_SHEET: 'dopeSheet',
  CURVES: 'curves',
} as const);

export type TimelineViewMode = (typeof TIMELINE_VIEW_MODE)[keyof typeof TIMELINE_VIEW_MODE];

export const TRANSFORM_PROPERTIES: AnimationPropertyPath[] = [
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

export const MATERIAL_PROPERTIES: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.MAT_OPACITY,
  ANIMATION_PROPERTY.MAT_ROUGHNESS,
  ANIMATION_PROPERTY.MAT_METALLIC,
  ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH,
];

export const UI2D_PROPERTIES: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.UI2D_X,
  ANIMATION_PROPERTY.UI2D_Y,
  ANIMATION_PROPERTY.UI2D_ROT,
  ANIMATION_PROPERTY.UI2D_SCALE_X,
  ANIMATION_PROPERTY.UI2D_SCALE_Y,
  ANIMATION_PROPERTY.UI2D_OPACITY,
];

export const FPS_OPTIONS: SelectOption[] = [
  { value: '24', label: '24 fps' },
  { value: '30', label: '30 fps' },
  { value: '60', label: '60 fps' },
];

export const INTERPOLATION_OPTIONS: SelectOption<AnimationInterpolation>[] = [
  { value: ANIMATION_INTERPOLATION.BEZIER, label: 'Bezier' },
  { value: ANIMATION_INTERPOLATION.LINEAR, label: 'Linear' },
  { value: ANIMATION_INTERPOLATION.STEP, label: 'Step' },
];

export const TANGENT_MODE_OPTIONS: SelectOption<TangentMode>[] = [
  { value: TANGENT_MODE.AUTO, label: 'Auto' },
  { value: TANGENT_MODE.ALIGNED, label: 'Aligned' },
  { value: TANGENT_MODE.BROKEN, label: 'Broken' },
];

export type KeyAtTimeStatus = 'all' | 'partial' | 'none';

export function resolveTrackSubGroup(property: AnimationPropertyPath): {
  key: string;
  label: string;
  channelLabel: string;
} {
  switch (property) {
    case ANIMATION_PROPERTY.POS_X:
      return { key: 'position', label: 'Position', channelLabel: 'X' };
    case ANIMATION_PROPERTY.POS_Y:
      return { key: 'position', label: 'Position', channelLabel: 'Y' };
    case ANIMATION_PROPERTY.POS_Z:
      return { key: 'position', label: 'Position', channelLabel: 'Z' };
    case ANIMATION_PROPERTY.ROT_X:
      return { key: 'rotation', label: 'Rotation', channelLabel: 'X' };
    case ANIMATION_PROPERTY.ROT_Y:
      return { key: 'rotation', label: 'Rotation', channelLabel: 'Y' };
    case ANIMATION_PROPERTY.ROT_Z:
      return { key: 'rotation', label: 'Rotation', channelLabel: 'Z' };
    case ANIMATION_PROPERTY.SCALE_X:
      return { key: 'scale', label: 'Scale', channelLabel: 'X' };
    case ANIMATION_PROPERTY.SCALE_Y:
      return { key: 'scale', label: 'Scale', channelLabel: 'Y' };
    case ANIMATION_PROPERTY.SCALE_Z:
      return { key: 'scale', label: 'Scale', channelLabel: 'Z' };
    case ANIMATION_PROPERTY.MAT_OPACITY:
    case ANIMATION_PROPERTY.MAT_ROUGHNESS:
    case ANIMATION_PROPERTY.MAT_METALLIC:
    case ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH:
      return {
        key: 'material',
        label: 'Material',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
    case ANIMATION_PROPERTY.LIGHT_INTENSITY:
    case ANIMATION_PROPERTY.LIGHT_ELEVATION:
    case ANIMATION_PROPERTY.LIGHT_AZIMUTH:
      return {
        key: 'light',
        label: 'Light',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
    case ANIMATION_PROPERTY.CAMERA_FOV:
      return {
        key: 'camera',
        label: 'Camera',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
    case ANIMATION_PROPERTY.UI2D_X:
    case ANIMATION_PROPERTY.UI2D_Y:
    case ANIMATION_PROPERTY.UI2D_ROT:
    case ANIMATION_PROPERTY.UI2D_SCALE_X:
    case ANIMATION_PROPERTY.UI2D_SCALE_Y:
    case ANIMATION_PROPERTY.UI2D_OPACITY:
      return {
        key: 'ui2d',
        label: 'UI 2D',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
  }
}

export function getTracksKeyStatus(tracks: AnimationTrack[], time: number): KeyAtTimeStatus {
  if (tracks.length === 0) return 'none';
  let keyedCount = 0;
  for (let i = 0; i < tracks.length; i += 1) {
    const kfs = tracks[i].keyframes;
    for (let k = 0; k < kfs.length; k += 1) {
      if (Math.abs(kfs[k].time - time) <= 1e-4) {
        keyedCount += 1;
        break;
      }
    }
  }
  if (keyedCount === 0) return 'none';
  return keyedCount === tracks.length ? 'all' : 'partial';
}

export function formatKeyTooltip(label: string, status: KeyAtTimeStatus, time: number): string {
  const t = `${time.toFixed(2)}s`;
  if (status === 'all') return `${label} — Keyed at ${t} (Click to update)`;
  if (status === 'partial') return `${label} — Partially keyed at ${t} (Click to key all)`;
  return `${label} — Set keyframe at ${t}`;
}
