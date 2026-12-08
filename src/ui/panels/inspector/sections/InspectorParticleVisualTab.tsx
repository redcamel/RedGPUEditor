import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  PARTICLE_BLEND_MODE,
  PARTICLE_MESH_PRIMITIVE,
  PARTICLE_RENDER_MODE,
  createDefaultParticleEmitterSnapshot,
  type ParticleBlendMode,
  type ParticleEmitterSnapshot,
  type ParticleMeshPrimitive,
  type ParticleRenderMode,
} from '../../../../editor/core/ParticleTypes';
import { AssetSlot } from '../../../components/AssetSlot';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PanelCard } from '../../../components/PanelCard';
import { PropertyDivider } from '../../../components/PropertyDivider';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import { ParticleGradientEditor } from './ParticleGradientEditor';
import styles from './InspectorParticleSection.module.css';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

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

export interface InspectorParticleVisualTabProps {
  targetId: string;
  state: ParticleEmitterSnapshot;
  isLocked: boolean;
  textureAssets: AssetEntry[];
  onChange: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticleVisualTab({
  targetId,
  state,
  isLocked,
  textureAssets,
  onChange,
}: InspectorParticleVisualTabProps) {
  const flipbookEnabled = state.flipbookColumns > 1 || state.flipbookRows > 1;
  const startRotMinDeg = Math.round(state.startRotationMin * RAD_TO_DEG);
  const startRotMaxDeg = Math.round(state.startRotationMax * RAD_TO_DEG);
  const spinMinDeg = Math.round(state.angularVelocityMin * RAD_TO_DEG);
  const spinMaxDeg = Math.round(state.angularVelocityMax * RAD_TO_DEG);

  return (
    <>
      <PanelCard
        storageKey="inspector.particle.renderer"
        title="Appearance"
        defaultOpen
        meta={
          BLEND_MODE_OPTIONS.find((opt) => opt.value === state.blendMode)?.label ?? state.blendMode
        }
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

        <PropertyRow
          label="Texture"
          isModified={state.textureAssetId !== null}
          onReset={() => onChange({ textureAssetId: null })}
        >
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={state.textureAssetId}
            assets={textureAssets}
            placeholder="Default Soft Glow"
            disabled={isLocked}
            onChange={(textureAssetId) => onChange({ textureAssetId })}
          />
        </PropertyRow>

        <PropertyDivider />

        <PropertyRow
          label="Start Size"
          isModified={
            isNumberModified(state.startSizeMin, DEFAULT_PARTICLE.startSizeMin) ||
            isNumberModified(state.startSizeMax, DEFAULT_PARTICLE.startSizeMax)
          }
          onReset={() =>
            onChange({
              startSizeMin: DEFAULT_PARTICLE.startSizeMin,
              startSizeMax: DEFAULT_PARTICLE.startSizeMax,
            })
          }
        >
          <div className={styles.dualRange}>
            <NumberScrubber
              label="Min"
              value={state.startSizeMin}
              step={0.05}
              min={0}
              disabled={isLocked}
              onChange={(startSizeMin, mergeKey) =>
                onChange(
                  { startSizeMin, startSizeMax: Math.max(startSizeMin, state.startSizeMax) },
                  mergeKey
                )
              }
            />
            <NumberScrubber
              label="Max"
              value={state.startSizeMax}
              step={0.05}
              min={0}
              disabled={isLocked}
              onChange={(startSizeMax, mergeKey) =>
                onChange(
                  { startSizeMin: Math.min(state.startSizeMin, startSizeMax), startSizeMax },
                  mergeKey
                )
              }
            />
          </div>
        </PropertyRow>

        <PropertyRow
          label="End Size"
          isModified={
            isNumberModified(state.endSizeMin, DEFAULT_PARTICLE.endSizeMin) ||
            isNumberModified(state.endSizeMax, DEFAULT_PARTICLE.endSizeMax)
          }
          onReset={() =>
            onChange({
              endSizeMin: DEFAULT_PARTICLE.endSizeMin,
              endSizeMax: DEFAULT_PARTICLE.endSizeMax,
            })
          }
        >
          <div className={styles.dualRange}>
            <NumberScrubber
              label="Min"
              value={state.endSizeMin}
              step={0.05}
              min={0}
              disabled={isLocked}
              onChange={(endSizeMin, mergeKey) =>
                onChange(
                  { endSizeMin, endSizeMax: Math.max(endSizeMin, state.endSizeMax) },
                  mergeKey
                )
              }
            />
            <NumberScrubber
              label="Max"
              value={state.endSizeMax}
              step={0.05}
              min={0}
              disabled={isLocked}
              onChange={(endSizeMax, mergeKey) =>
                onChange(
                  { endSizeMin: Math.min(state.endSizeMin, endSizeMax), endSizeMax },
                  mergeKey
                )
              }
            />
          </div>
        </PropertyRow>

        <PropertyRow
          label="Opacity"
          isModified={
            isNumberModified(state.startAlpha, DEFAULT_PARTICLE.startAlpha) ||
            isNumberModified(state.endAlpha, DEFAULT_PARTICLE.endAlpha)
          }
          onReset={() =>
            onChange({
              startAlpha: DEFAULT_PARTICLE.startAlpha,
              endAlpha: DEFAULT_PARTICLE.endAlpha,
            })
          }
        >
          <div className={styles.dualRange}>
            <NumberScrubber
              label="Start"
              accentColor="var(--ed-accent-secondary)"
              value={state.startAlpha}
              step={0.05}
              min={0}
              max={1}
              disabled={isLocked}
              onChange={(startAlpha, mergeKey) => onChange({ startAlpha }, mergeKey)}
            />
            <NumberScrubber
              label="End"
              accentColor="var(--ed-status-warn)"
              value={state.endAlpha}
              step={0.05}
              min={0}
              max={1}
              disabled={isLocked}
              onChange={(endAlpha, mergeKey) => onChange({ endAlpha }, mergeKey)}
            />
          </div>
        </PropertyRow>

        <PropertyDivider />

        <PropertyRow
          label="Start Angle"
          isModified={
            isNumberModified(state.startRotationMin, DEFAULT_PARTICLE.startRotationMin) ||
            isNumberModified(state.startRotationMax, DEFAULT_PARTICLE.startRotationMax)
          }
          onReset={() =>
            onChange({
              startRotationMin: DEFAULT_PARTICLE.startRotationMin,
              startRotationMax: DEFAULT_PARTICLE.startRotationMax,
            })
          }
        >
          <div className={styles.dualRange}>
            <NumberScrubber
              label="Min"
              unit="°"
              value={startRotMinDeg}
              step={5}
              integer
              disabled={isLocked}
              onChange={(deg, mergeKey) => {
                const rad = deg * DEG_TO_RAD;
                onChange(
                  {
                    startRotationMin: rad,
                    startRotationMax: Math.max(rad, state.startRotationMax),
                  },
                  mergeKey
                );
              }}
            />
            <NumberScrubber
              label="Max"
              unit="°"
              value={startRotMaxDeg}
              step={5}
              integer
              disabled={isLocked}
              onChange={(deg, mergeKey) => {
                const rad = deg * DEG_TO_RAD;
                onChange(
                  {
                    startRotationMin: Math.min(state.startRotationMin, rad),
                    startRotationMax: rad,
                  },
                  mergeKey
                );
              }}
            />
          </div>
        </PropertyRow>

        <PropertyRow
          label="Spin Speed"
          isModified={
            isNumberModified(state.angularVelocityMin, DEFAULT_PARTICLE.angularVelocityMin) ||
            isNumberModified(state.angularVelocityMax, DEFAULT_PARTICLE.angularVelocityMax)
          }
          onReset={() =>
            onChange({
              angularVelocityMin: DEFAULT_PARTICLE.angularVelocityMin,
              angularVelocityMax: DEFAULT_PARTICLE.angularVelocityMax,
            })
          }
        >
          <div className={styles.dualRange}>
            <NumberScrubber
              label="Min"
              unit="°/s"
              value={spinMinDeg}
              step={10}
              integer
              disabled={isLocked}
              onChange={(deg, mergeKey) => {
                const rad = deg * DEG_TO_RAD;
                onChange(
                  {
                    angularVelocityMin: rad,
                    angularVelocityMax: Math.max(rad, state.angularVelocityMax),
                  },
                  mergeKey
                );
              }}
            />
            <NumberScrubber
              label="Max"
              unit="°/s"
              value={spinMaxDeg}
              step={10}
              integer
              disabled={isLocked}
              onChange={(deg, mergeKey) => {
                const rad = deg * DEG_TO_RAD;
                onChange(
                  {
                    angularVelocityMin: Math.min(state.angularVelocityMin, rad),
                    angularVelocityMax: rad,
                  },
                  mergeKey
                );
              }}
            />
          </div>
        </PropertyRow>
      </PanelCard>

      <PanelCard
        storageKey="inspector.particle.color"
        title="Color Gradient"
        defaultOpen
        toggleChecked={state.colorOverLifetimeEnabled}
        toggleDisabled={isLocked}
        toggleAriaLabel="Toggle Color Gradient"
        onToggle={(colorOverLifetimeEnabled) => onChange({ colorOverLifetimeEnabled })}
        meta={state.colorOverLifetimeEnabled ? `${state.colorStops.length} stops` : 'Off'}
      >
        <ParticleGradientEditor
          targetId={targetId}
          stops={state.colorStops}
          disabled={isLocked}
          onChange={(colorStops, mergeKey) => onChange({ colorStops }, mergeKey)}
        />
      </PanelCard>

      <PanelCard
        storageKey="inspector.particle.flipbook"
        title="Sprite Flipbook"
        defaultOpen={false}
        toggleChecked={flipbookEnabled}
        toggleDisabled={isLocked}
        toggleAriaLabel="Toggle Sprite Flipbook"
        onToggle={(enabled) =>
          onChange(
            enabled
              ? { flipbookColumns: 4, flipbookRows: 4 }
              : { flipbookColumns: 1, flipbookRows: 1 }
          )
        }
        meta={flipbookEnabled ? `${state.flipbookColumns}×${state.flipbookRows}` : 'Off'}
      >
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
                onChange({ flipbookColumns: Math.max(1, Math.round(flipbookColumns)) }, mergeKey)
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
      </PanelCard>
    </>
  );
}
