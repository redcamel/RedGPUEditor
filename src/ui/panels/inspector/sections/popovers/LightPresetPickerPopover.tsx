import { memo, useMemo } from 'react';
import type {
  PointLightPresetDefinition,
  SpotLightPresetDefinition,
} from '../../../../../editor/core/PresetTypes';
import {
  POINT_LIGHT_PRESETS,
  SPOT_LIGHT_PRESETS,
} from '../../../../components/lighting/lightDiagramMath';
import { PresetPickerPopover, presetPickerStyles } from '../../../../components/overlays/PresetPickerPopover';
import { usePresetRevision } from '../../../../hooks/usePresetRevision';

export interface LightPresetPickerPopoverProps {
  kind: 'pointLight' | 'spotLight';
  matchedPresetId: string;
  disabled?: boolean;
  onSelectPreset: (presetId: string) => void;
}

type LightPresetEntry = PointLightPresetDefinition | SpotLightPresetDefinition;

const SPOT_ORIGIN_X = 60;
const SPOT_ORIGIN_Y = 18;
const SPOT_OUTER_R = 64;
const DEG_TO_RAD = Math.PI / 180;

function computeSpotPoint(deg: number, sign: -1 | 1): { x: number; y: number } {
  const rad = deg * DEG_TO_RAD;
  return {
    x: SPOT_ORIGIN_X + sign * Math.sin(rad) * SPOT_OUTER_R,
    y: SPOT_ORIGIN_Y + Math.cos(rad) * SPOT_OUTER_R,
  };
}

function buildSpotSectorPath(deg: number): string {
  const left = computeSpotPoint(deg, -1);
  const right = computeSpotPoint(deg, 1);
  return `M ${SPOT_ORIGIN_X} ${SPOT_ORIGIN_Y} L ${left.x.toFixed(2)} ${left.y.toFixed(2)} A ${SPOT_OUTER_R} ${SPOT_OUTER_R} 0 0 0 ${right.x.toFixed(2)} ${right.y.toFixed(2)} Z`;
}

const SPOT_GUIDE_LEFT = computeSpotPoint(78, -1);
const SPOT_GUIDE_RIGHT = computeSpotPoint(78, 1);
const SPOT_GUIDE_ARC_PATH = `M ${SPOT_GUIDE_LEFT.x.toFixed(2)} ${SPOT_GUIDE_LEFT.y.toFixed(2)} A ${SPOT_OUTER_R} ${SPOT_OUTER_R} 0 0 0 ${SPOT_GUIDE_RIGHT.x.toFixed(2)} ${SPOT_GUIDE_RIGHT.y.toFixed(2)}`;

function renderSpotThumbSvg(preset: SpotLightPresetDefinition) {
  const { colorHex, innerCutoff, outerCutoff } = preset.patch;
  const outerGradId = `light-thumb-og-${preset.id}`;
  const innerGradId = `light-thumb-ig-${preset.id}`;
  const oL = computeSpotPoint(outerCutoff, -1);
  const oR = computeSpotPoint(outerCutoff, 1);
  const iL = computeSpotPoint(innerCutoff, -1);
  const iR = computeSpotPoint(innerCutoff, 1);

  return (
    <svg
      viewBox="0 0 120 96"
      className={presetPickerStyles.cardThumbImg}
      aria-hidden="true"
    >
      <defs>
        <radialGradient
          id={outerGradId}
          cx={SPOT_ORIGIN_X}
          cy={SPOT_ORIGIN_Y}
          r={SPOT_OUTER_R}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={colorHex} stopOpacity="0.46" />
          <stop offset="70%" stopColor={colorHex} stopOpacity="0.18" />
          <stop offset="100%" stopColor={colorHex} stopOpacity="0.03" />
        </radialGradient>
        <radialGradient
          id={innerGradId}
          cx={SPOT_ORIGIN_X}
          cy={SPOT_ORIGIN_Y}
          r={SPOT_OUTER_R}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={colorHex} stopOpacity="0.82" />
          <stop offset="65%" stopColor={colorHex} stopOpacity="0.36" />
          <stop offset="100%" stopColor={colorHex} stopOpacity="0.08" />
        </radialGradient>
      </defs>
      <rect width="120" height="96" fill="var(--ed-bg-0)" />
      <path
        d={SPOT_GUIDE_ARC_PATH}
        fill="none"
        stroke="var(--ed-border-subtle)"
        strokeWidth="1"
        strokeDasharray="2 3"
      />
      <line
        x1={SPOT_ORIGIN_X}
        y1={SPOT_ORIGIN_Y}
        x2={SPOT_ORIGIN_X}
        y2={SPOT_ORIGIN_Y + SPOT_OUTER_R}
        stroke="var(--ed-border-subtle)"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      <path d={buildSpotSectorPath(outerCutoff)} fill={`url(#${outerGradId})`} />
      <path d={buildSpotSectorPath(innerCutoff)} fill={`url(#${innerGradId})`} />
      <line
        x1={SPOT_ORIGIN_X}
        y1={SPOT_ORIGIN_Y}
        x2={oL.x}
        y2={oL.y}
        stroke={colorHex}
        strokeOpacity="0.55"
        strokeWidth="1.1"
        strokeDasharray="3 2"
      />
      <line
        x1={SPOT_ORIGIN_X}
        y1={SPOT_ORIGIN_Y}
        x2={oR.x}
        y2={oR.y}
        stroke={colorHex}
        strokeOpacity="0.55"
        strokeWidth="1.1"
        strokeDasharray="3 2"
      />
      <line
        x1={SPOT_ORIGIN_X}
        y1={SPOT_ORIGIN_Y}
        x2={iL.x}
        y2={iL.y}
        stroke={colorHex}
        strokeOpacity="0.9"
        strokeWidth="1.3"
      />
      <line
        x1={SPOT_ORIGIN_X}
        y1={SPOT_ORIGIN_Y}
        x2={iR.x}
        y2={iR.y}
        stroke={colorHex}
        strokeOpacity="0.9"
        strokeWidth="1.3"
      />
      <circle
        cx={SPOT_ORIGIN_X}
        cy={SPOT_ORIGIN_Y}
        r="6.5"
        fill="none"
        stroke={colorHex}
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />
      <circle cx={SPOT_ORIGIN_X} cy={SPOT_ORIGIN_Y} r="3.6" fill={colorHex} />
    </svg>
  );
}

function renderPointThumbSvg(preset: PointLightPresetDefinition) {
  const { colorHex, intensity, radius } = preset.patch;
  const gradId = `light-thumb-pg-${preset.id}`;
  const visR = 11 + Math.min(1, radius / 18) * 24;
  const strength = Math.min(1, 0.58 + (intensity / 3200) * 0.42);

  return (
    <svg
      viewBox="0 0 120 96"
      className={presetPickerStyles.cardThumbImg}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colorHex} stopOpacity={(0.9 * strength).toFixed(2)} />
          <stop offset="45%" stopColor={colorHex} stopOpacity={(0.38 * strength).toFixed(2)} />
          <stop offset="100%" stopColor={colorHex} stopOpacity="0.02" />
        </radialGradient>
      </defs>
      <rect width="120" height="96" fill="var(--ed-bg-0)" />
      <circle
        cx="60"
        cy="48"
        r="36"
        fill="none"
        stroke="var(--ed-border-subtle)"
        strokeWidth="1"
        strokeDasharray="2 3"
      />
      <circle
        cx="60"
        cy="48"
        r={visR}
        fill={`url(#${gradId})`}
        stroke={colorHex}
        strokeOpacity="0.58"
        strokeWidth="1.2"
        strokeDasharray="3 2"
      />
      <circle
        cx="60"
        cy="48"
        r="6.5"
        fill="none"
        stroke={colorHex}
        strokeOpacity="0.38"
        strokeWidth="1.2"
      />
      <circle cx="60" cy="48" r="3.8" fill={colorHex} />
    </svg>
  );
}

export const LightPresetPickerPopover = memo(function LightPresetPickerPopover({
  kind,
  matchedPresetId,
  disabled = false,
  onSelectPreset,
}: LightPresetPickerPopoverProps) {
  const presetRevision = usePresetRevision();
  const isSpot = kind === 'spotLight';

  const items: LightPresetEntry[] = isSpot ? SPOT_LIGHT_PRESETS : POINT_LIGHT_PRESETS;

  const triggerLabel = useMemo(() => {
    void presetRevision;
    if (matchedPresetId) {
      const found = items.find((item) => item.id === matchedPresetId);
      if (found) return found.label;
    }
    return isSpot ? 'Spot Light Preset...' : 'Point Light Preset...';
  }, [items, isSpot, matchedPresetId, presetRevision]);

  return (
    <PresetPickerPopover
      items={items}
      revision={presetRevision}
      disabled={disabled}
      columns={3}
      triggerLabel={triggerLabel}
      triggerAriaLabel={isSpot ? 'Select spot light preset' : 'Select point light preset'}
      triggerTestId="light-preset-select"
      searchPlaceholder={isSpot ? 'Search spot presets...' : 'Search point presets...'}
      searchAriaLabel={isSpot ? 'Search spot light presets' : 'Search point light presets'}
      tabsAriaLabel={isSpot ? 'Spot Light Preset Categories' : 'Point Light Preset Categories'}
      listboxAriaLabel={isSpot ? 'Spot Light Presets' : 'Point Light Presets'}
      getCardTestId={(preset) => `light-preset-${preset.id}`}
      onSelectPreset={onSelectPreset}
      renderThumb={(preset) =>
        isSpot
          ? renderSpotThumbSvg(preset as SpotLightPresetDefinition)
          : renderPointThumbSvg(preset as PointLightPresetDefinition)
      }
    />
  );
});
