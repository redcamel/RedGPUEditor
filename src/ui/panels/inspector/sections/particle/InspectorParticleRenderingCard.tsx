import { useMemo } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../../../editor/core/AssetRegistry';
import {
  PARTICLE_BLEND_MODE,
  PARTICLE_BUILTIN_TEXTURE,
  PARTICLE_MESH_PRIMITIVE,
  PARTICLE_RENDER_MODE,
  createDefaultParticleEmitterSnapshot,
  type ParticleBlendMode,
  type ParticleBuiltinTexture,
  type ParticleEmitterSnapshot,
  type ParticleMeshPrimitive,
  type ParticleRenderMode,
} from '../../../../../editor/core/ParticleTypes';
import { getBuiltinParticleTexturePreviewUrl } from '../../../../../editor/viewport/ParticleBuiltinTextureFactory';
import { AssetSlot, type AssetSlotBuiltinOption } from '../../../../components/inputs/AssetSlot';
import { NumberScrubber } from '../../../../components/inputs/NumberScrubber';
import { PanelCard } from '../../../../components/inputs/PanelCard';
import { PropertyDivider } from '../../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../../components/inputs/SelectInput';
import { SliderInput } from '../../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../../components/inputs/ToggleInput';
import styles from './InspectorParticleSection.module.css';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());

const RENDER_MODE_OPTIONS: SelectOption<ParticleRenderMode>[] = [
  { value: PARTICLE_RENDER_MODE.BILLBOARD, label: 'Billboard' },
  { value: PARTICLE_RENDER_MODE.STRETCHED_BILLBOARD, label: 'Stretched Billboard' },
  { value: PARTICLE_RENDER_MODE.MESH, label: '3D Mesh' },
];

const BLEND_MODE_OPTIONS: SelectOption<ParticleBlendMode>[] = [
  { value: PARTICLE_BLEND_MODE.ADDITIVE, label: 'Additive' },
  { value: PARTICLE_BLEND_MODE.ALPHA, label: 'Alpha' },
  { value: PARTICLE_BLEND_MODE.PREMULTIPLIED, label: 'Premultiplied' },
];

export const MESH_PRIMITIVE_OPTIONS: SelectOption<ParticleMeshPrimitive>[] = [
  { value: PARTICLE_MESH_PRIMITIVE.BOX, label: 'Box' },
  { value: PARTICLE_MESH_PRIMITIVE.SPHERE, label: 'Sphere' },
  { value: PARTICLE_MESH_PRIMITIVE.CYLINDER, label: 'Cylinder' },
  { value: PARTICLE_MESH_PRIMITIVE.TORUS, label: 'Torus' },
];

const BUILTIN_TEXTURE_META: Array<{
  value: ParticleBuiltinTexture;
  label: string;
}> = [
  { value: PARTICLE_BUILTIN_TEXTURE.SOFT_GLOW, label: 'Soft Glow' },
  { value: PARTICLE_BUILTIN_TEXTURE.SMOKE_PUFF, label: 'Smoke Puff' },
  { value: PARTICLE_BUILTIN_TEXTURE.SPARK_CORE, label: 'Spark Core' },
  { value: PARTICLE_BUILTIN_TEXTURE.DROPLET, label: 'Droplet' },
  { value: PARTICLE_BUILTIN_TEXTURE.SNOWFLAKE, label: 'Snowflake' },
  { value: PARTICLE_BUILTIN_TEXTURE.RING_GLOW, label: 'Ring Glow' },
];

export interface InspectorParticleRenderingCardProps {
  targetId: string;
  state: ParticleEmitterSnapshot;
  isLocked: boolean;
  textureAssets: AssetEntry[];
  onChange: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticleRenderingCard({
  targetId,
  state,
  isLocked,
  textureAssets,
  onChange,
}: InspectorParticleRenderingCardProps) {
  const builtinTextureOptions = useMemo<AssetSlotBuiltinOption[]>(
    () =>
      BUILTIN_TEXTURE_META.map((item) => ({
        id: item.value,
        label: item.label,
        thumbnailUrl: getBuiltinParticleTexturePreviewUrl(item.value) || undefined,
      })),
    []
  );

  const renderLabel =
    RENDER_MODE_OPTIONS.find((opt) => opt.value === state.renderMode)?.label ?? state.renderMode;
  const blendLabel =
    BLEND_MODE_OPTIONS.find((opt) => opt.value === state.blendMode)?.label ?? state.blendMode;
  const flipbookEnabled = state.flipbookColumns > 1 || state.flipbookRows > 1;

  return (
    <PanelCard
      storageKey="inspector.particle.renderState"
      title="Rendering"
      defaultOpen
      meta={`${renderLabel} · ${blendLabel}`}
    >
      <PropertyRow
        label="Render Mode"
        isModified={state.renderMode !== DEFAULT_PARTICLE.renderMode}
        onReset={() => onChange({ renderMode: DEFAULT_PARTICLE.renderMode })}
      >
        <SelectInput
          value={state.renderMode}
          options={RENDER_MODE_OPTIONS}
          ariaLabel="Render mode"
          disabled={isLocked}
          onChange={(renderMode) => onChange({ renderMode })}
        />
      </PropertyRow>

      {state.renderMode === PARTICLE_RENDER_MODE.MESH && (
        <PropertyRow
          label="Mesh Primitive"
          isModified={state.meshPrimitive !== DEFAULT_PARTICLE.meshPrimitive}
          onReset={() => onChange({ meshPrimitive: DEFAULT_PARTICLE.meshPrimitive })}
        >
          <SelectInput
            value={state.meshPrimitive}
            options={MESH_PRIMITIVE_OPTIONS}
            ariaLabel="Mesh primitive"
            disabled={isLocked}
            onChange={(meshPrimitive) => onChange({ meshPrimitive })}
          />
        </PropertyRow>
      )}

      {state.renderMode === PARTICLE_RENDER_MODE.STRETCHED_BILLBOARD && (
        <>
          <PropertyRow
            label="Stretch Length"
            isModified={isNumberModified(
              state.stretchLengthScale,
              DEFAULT_PARTICLE.stretchLengthScale
            )}
            onReset={() => onChange({ stretchLengthScale: DEFAULT_PARTICLE.stretchLengthScale })}
          >
            <SliderInput
              value={state.stretchLengthScale}
              min={0}
              max={5}
              hardMax={20}
              step={0.05}
              precision={2}
              disabled={isLocked}
              mergeKeyPrefix={`particle:${targetId}:stretchLen`}
              onChange={(stretchLengthScale, mergeKey) =>
                onChange({ stretchLengthScale }, mergeKey)
              }
            />
          </PropertyRow>
          <PropertyRow
            label="Stretch Speed"
            isModified={isNumberModified(
              state.stretchSpeedScale,
              DEFAULT_PARTICLE.stretchSpeedScale
            )}
            onReset={() => onChange({ stretchSpeedScale: DEFAULT_PARTICLE.stretchSpeedScale })}
          >
            <SliderInput
              value={state.stretchSpeedScale}
              min={0}
              max={2}
              hardMax={10}
              step={0.05}
              precision={2}
              disabled={isLocked}
              mergeKeyPrefix={`particle:${targetId}:stretchSpd`}
              onChange={(stretchSpeedScale, mergeKey) =>
                onChange({ stretchSpeedScale }, mergeKey)
              }
            />
          </PropertyRow>
        </>
      )}

      <PropertyRow
        label="Blend Mode"
        isModified={state.blendMode !== DEFAULT_PARTICLE.blendMode}
        onReset={() => onChange({ blendMode: DEFAULT_PARTICLE.blendMode })}
      >
        <SelectInput
          value={state.blendMode}
          options={BLEND_MODE_OPTIONS}
          ariaLabel="Blend mode"
          disabled={isLocked}
          onChange={(blendMode) => onChange({ blendMode })}
        />
      </PropertyRow>

      <PropertyDivider />

      <PropertyRow
        label="Texture"
        isModified={
          state.textureAssetId !== null || state.builtinTexture !== DEFAULT_PARTICLE.builtinTexture
        }
        onReset={() =>
          onChange({
            textureAssetId: null,
            builtinTexture: DEFAULT_PARTICLE.builtinTexture,
          })
        }
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={state.textureAssetId}
          builtinOptions={builtinTextureOptions}
          activeBuiltinId={state.builtinTexture}
          onSelectBuiltin={(builtinId) =>
            onChange({
              textureAssetId: null,
              builtinTexture: builtinId as ParticleBuiltinTexture,
            })
          }
          assets={textureAssets}
          placeholder="Select Texture"
          disabled={isLocked}
          onChange={(textureAssetId) => onChange({ textureAssetId })}
        />
      </PropertyRow>

      <PropertyRow
        label="Soft Edge"
        isModified={isNumberModified(
          state.softParticleDistance,
          DEFAULT_PARTICLE.softParticleDistance
        )}
        onReset={() => onChange({ softParticleDistance: DEFAULT_PARTICLE.softParticleDistance })}
      >
        <SliderInput
          value={state.softParticleDistance}
          min={0}
          max={5}
          hardMax={50}
          step={0.05}
          precision={2}
          unit="m"
          disabled={isLocked}
          mergeKeyPrefix={`particle:${targetId}:softDist`}
          onChange={(softParticleDistance, mergeKey) =>
            onChange({ softParticleDistance }, mergeKey)
          }
        />
      </PropertyRow>

      <PropertyDivider />

      <PropertyRow
        label="Sprite Flipbook"
        isModified={flipbookEnabled}
        onReset={() => onChange({ flipbookColumns: 1, flipbookRows: 1 })}
      >
        <ToggleInput
          checked={flipbookEnabled}
          label={flipbookEnabled ? `${state.flipbookColumns}×${state.flipbookRows}` : undefined}
          ariaLabel="Toggle Sprite Flipbook"
          disabled={isLocked}
          onChange={(enabled) =>
            onChange(
              enabled
                ? { flipbookColumns: 4, flipbookRows: 4 }
                : { flipbookColumns: 1, flipbookRows: 1 }
            )
          }
        />
      </PropertyRow>

      {flipbookEnabled ? (
        <>
          <PropertyRow
            label="Grid"
            isModified={
              state.flipbookColumns !== DEFAULT_PARTICLE.flipbookColumns ||
              state.flipbookRows !== DEFAULT_PARTICLE.flipbookRows
            }
            onReset={() =>
              onChange({
                flipbookColumns: DEFAULT_PARTICLE.flipbookColumns,
                flipbookRows: DEFAULT_PARTICLE.flipbookRows,
              })
            }
          >
            <div className={styles.dualRange}>
              <NumberScrubber
                label="W"
                value={state.flipbookColumns}
                step={1}
                min={1}
                max={64}
                integer
                disabled={isLocked}
                onChange={(flipbookColumns, mergeKey) =>
                  onChange(
                    { flipbookColumns: Math.max(1, Math.round(flipbookColumns)) },
                    mergeKey
                  )
                }
              />
              <NumberScrubber
                label="H"
                value={state.flipbookRows}
                step={1}
                min={1}
                max={64}
                integer
                disabled={isLocked}
                onChange={(flipbookRows, mergeKey) =>
                  onChange({ flipbookRows: Math.max(1, Math.round(flipbookRows)) }, mergeKey)
                }
              />
            </div>
          </PropertyRow>
          <PropertyRow
            label="Cycles"
            isModified={isNumberModified(state.flipbookCycles, DEFAULT_PARTICLE.flipbookCycles)}
            onReset={() => onChange({ flipbookCycles: DEFAULT_PARTICLE.flipbookCycles })}
          >
            <SliderInput
              value={state.flipbookCycles}
              min={0.1}
              max={8}
              hardMin={0.01}
              hardMax={32}
              step={0.1}
              precision={1}
              disabled={isLocked}
              mergeKeyPrefix={`particle:${targetId}:fbCyc`}
              onChange={(flipbookCycles, mergeKey) => onChange({ flipbookCycles }, mergeKey)}
            />
          </PropertyRow>
          <PropertyRow
            label="Frame Blend"
            isModified={state.flipbookUseFrameBlend !== DEFAULT_PARTICLE.flipbookUseFrameBlend}
            onReset={() =>
              onChange({ flipbookUseFrameBlend: DEFAULT_PARTICLE.flipbookUseFrameBlend })
            }
          >
            <ToggleInput
              checked={state.flipbookUseFrameBlend}
              disabled={isLocked}
              onChange={(flipbookUseFrameBlend) => onChange({ flipbookUseFrameBlend })}
            />
          </PropertyRow>
        </>
      ) : null}
    </PanelCard>
  );
}
