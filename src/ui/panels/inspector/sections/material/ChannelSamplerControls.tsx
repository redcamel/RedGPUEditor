import { SlidersHorizontal } from 'lucide-react';
import {
  DEFAULT_TEXTURE_SAMPLER_CONFIG,
  SAMPLER_ADDRESS_MODE,
  SAMPLER_FILTER_MODE,
  type PBRMaterialSnapshot,
  type PbrSamplerChannel,
  type PbrSamplerOverrides,
  type SamplerAddressMode,
  type SamplerFilterMode,
  type TextureSamplerConfig,
} from '../../../../../editor/core/LookDevTypes';
import { EditorTooltip } from '../../../../components/overlays/EditorTooltip';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { SelectInput, type SelectOption } from '../../../../components/inputs/SelectInput';
import styles from './InspectorMaterial.module.css';

const SAMPLER_WRAP_OPTIONS: SelectOption<SamplerAddressMode>[] = [
  { value: SAMPLER_ADDRESS_MODE.CLAMP_TO_EDGE, label: 'Clamp to Edge' },
  { value: SAMPLER_ADDRESS_MODE.REPEAT, label: 'Repeat' },
  { value: SAMPLER_ADDRESS_MODE.MIRROR_REPEAT, label: 'Mirror Repeat' },
];

const SAMPLER_FILTER_OPTIONS: SelectOption<SamplerFilterMode>[] = [
  { value: SAMPLER_FILTER_MODE.LINEAR, label: 'Linear' },
  { value: SAMPLER_FILTER_MODE.NEAREST, label: 'Nearest' },
];

const SAMPLER_ANISO_OPTIONS: SelectOption<string>[] = [
  { value: '1', label: '1x (Off)' },
  { value: '2', label: '2x' },
  { value: '4', label: '4x' },
  { value: '8', label: '8x' },
  { value: '16', label: '16x' },
];

function patchChannelSamplerOverrides(
  currentOverrides: PbrSamplerOverrides | undefined,
  channel: PbrSamplerChannel,
  patch: Partial<TextureSamplerConfig>
): PbrSamplerOverrides {
  const current = currentOverrides?.[channel] ?? DEFAULT_TEXTURE_SAMPLER_CONFIG;
  const nextCfg: TextureSamplerConfig = {
    ...current,
    ...patch,
  };
  if (
    nextCfg.filter !== SAMPLER_FILTER_MODE.LINEAR ||
    nextCfg.mipmapFilter !== SAMPLER_FILTER_MODE.LINEAR
  ) {
    nextCfg.maxAnisotropy = 1;
  }
  return {
    ...(currentOverrides ?? {}),
    [channel]: nextCfg,
  };
}

function clearChannelSamplerOverride(
  currentOverrides: PbrSamplerOverrides | undefined,
  channel: PbrSamplerChannel
): PbrSamplerOverrides | undefined {
  if (!currentOverrides?.[channel]) return currentOverrides;
  const nextOverrides: PbrSamplerOverrides = { ...currentOverrides };
  delete nextOverrides[channel];
  return Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined;
}

interface ChannelSamplerButtonProps {
  channel: PbrSamplerChannel;
  label: string;
  isCustom: boolean;
  isOpen: boolean;
  disabled: boolean;
  onToggle: () => void;
}

export function ChannelSamplerButton({
  channel,
  label,
  isCustom,
  isOpen,
  disabled,
  onToggle,
}: ChannelSamplerButtonProps) {
  return (
    <EditorTooltip
      content={
        isCustom
          ? `${label} Sampler: Custom (Click to edit)`
          : `${label} Sampler: Default (Click to edit)`
      }
      disabled={isOpen}
    >
      <button
        type="button"
        className={
          isCustom || isOpen
            ? `${styles.samplerOverrideBtn} ${styles.samplerOverrideBtnActive}`
            : styles.samplerOverrideBtn
        }
        data-testid={`channel-sampler-btn-${channel}`}
        aria-label={`${label} Sampler`}
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={onToggle}
      >
        <SlidersHorizontal size={12} />
      </button>
    </EditorTooltip>
  );
}

interface ChannelSamplerDrawerProps {
  channel: PbrSamplerChannel;
  label: string;
  pbrState: PBRMaterialSnapshot;
  disabled: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}

export function ChannelSamplerDrawer({
  channel,
  label,
  pbrState,
  disabled,
  onUpdatePbr,
}: ChannelSamplerDrawerProps) {
  const override = pbrState.samplerOverrides?.[channel];
  const cfg = override ?? DEFAULT_TEXTURE_SAMPLER_CONFIG;
  const linearAll =
    cfg.filter === SAMPLER_FILTER_MODE.LINEAR &&
    cfg.mipmapFilter === SAMPLER_FILTER_MODE.LINEAR;
  const anisoReason = !linearAll ? 'Requires Linear Filter · Mipmap' : null;

  const update = (patch: Partial<TextureSamplerConfig>) => {
    onUpdatePbr({
      samplerOverrides: patchChannelSamplerOverrides(pbrState.samplerOverrides, channel, patch),
    });
  };

  return (
    <div className={styles.channelSamplerDrawer} data-testid={`channel-sampler-drawer-${channel}`}>
      <div className={styles.channelSamplerHeader}>
        <span className={styles.channelSamplerTitle}>{label} Sampler</span>
        <button
          type="button"
          className={styles.channelSamplerResetBtn}
          disabled={disabled || !override}
          onClick={() =>
            onUpdatePbr({
              samplerOverrides: clearChannelSamplerOverride(pbrState.samplerOverrides, channel),
            })
          }
        >
          Reset
        </button>
      </div>
      <PropertyRow label="Wrap U">
        <SelectInput
          value={cfg.addressModeU}
          options={SAMPLER_WRAP_OPTIONS}
          disabled={disabled}
          ariaLabel={`${label} Sampler Wrap U`}
          onChange={(val) => update({ addressModeU: val })}
        />
      </PropertyRow>
      <PropertyRow label="Wrap V">
        <SelectInput
          value={cfg.addressModeV}
          options={SAMPLER_WRAP_OPTIONS}
          disabled={disabled}
          ariaLabel={`${label} Sampler Wrap V`}
          onChange={(val) => update({ addressModeV: val })}
        />
      </PropertyRow>
      <PropertyRow label="Filter">
        <SelectInput
          value={cfg.filter}
          options={SAMPLER_FILTER_OPTIONS}
          disabled={disabled}
          ariaLabel={`${label} Sampler Filter`}
          onChange={(val) => update({ filter: val })}
        />
      </PropertyRow>
      <PropertyRow label="Mipmap">
        <SelectInput
          value={cfg.mipmapFilter}
          options={SAMPLER_FILTER_OPTIONS}
          disabled={disabled}
          ariaLabel={`${label} Sampler Mipmap`}
          onChange={(val) => update({ mipmapFilter: val })}
        />
      </PropertyRow>
      <PropertyRow label="Anisotropy" disabledReason={anisoReason}>
        <SelectInput
          value={String(cfg.maxAnisotropy)}
          options={SAMPLER_ANISO_OPTIONS}
          disabled={disabled || anisoReason !== null}
          ariaLabel={`${label} Sampler Anisotropy`}
          onChange={(val) => update({ maxAnisotropy: Number(val) })}
        />
      </PropertyRow>
    </div>
  );
}
