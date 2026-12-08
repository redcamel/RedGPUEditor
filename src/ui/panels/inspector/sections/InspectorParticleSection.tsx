import {
  Box,
  CircleDot,
  Cone,
  Cylinder,
  Disc,
  Globe,
  Pause,
  Play,
  Pyramid,
  Repeat,
  Square,
  Zap,
} from 'lucide-react';
import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  PARTICLE_BLEND_MODE,
  PARTICLE_MESH_PRIMITIVE,
  PARTICLE_RENDER_MODE,
  PARTICLE_SHAPE_TYPE,
  PARTICLE_SIMULATION_SPACE,
  createDefaultParticleEmitterSnapshot,
  type ParticleBlendMode,
  type ParticleEmitterSnapshot,
  type ParticleMeshPrimitive,
  type ParticleRenderMode,
  type ParticleShapeType,
  type ParticleSimulationSpace,
} from '../../../../editor/core/ParticleTypes';
import type { ParticlePlaybackAction } from '../../../../editor/viewport/ViewportParticleNodeHelper';
import { AssetSlot } from '../../../components/AssetSlot';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { EditorTooltip } from '../../../components/EditorTooltip';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PanelCard } from '../../../components/PanelCard';
import { ParticleIcon } from '../../../components/ParticleIcon';
import { PropertyDivider } from '../../../components/PropertyDivider';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/SegmentedControl';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import { InspectorParticlePhysicsTab } from './InspectorParticlePhysicsTab';
import styles from './InspectorParticleSection.module.css';
import {
  InspectorParticleFlipbookCard,
  InspectorParticleVisualTab,
} from './InspectorParticleVisualTab';
import { ParticlePresetPickerPopover } from './ParticlePresetPickerPopover';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());

const SIM_SPACE_OPTIONS: SegmentedOption<ParticleSimulationSpace>[] = [
  { value: PARTICLE_SIMULATION_SPACE.WORLD, label: 'World' },
  { value: PARTICLE_SIMULATION_SPACE.LOCAL, label: 'Local' },
];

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

const MESH_PRIMITIVE_OPTIONS: SelectOption<ParticleMeshPrimitive>[] = [
  { value: PARTICLE_MESH_PRIMITIVE.BOX, label: 'Box' },
  { value: PARTICLE_MESH_PRIMITIVE.SPHERE, label: 'Sphere' },
  { value: PARTICLE_MESH_PRIMITIVE.CYLINDER, label: 'Cylinder' },
  { value: PARTICLE_MESH_PRIMITIVE.TORUS, label: 'Torus' },
];

const HEMISPHERE_ICON = (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 16a9 9 0 0 1 18 0" />
    <ellipse cx="12" cy="16" rx="9" ry="3.2" />
  </svg>
);

const SHAPE_TYPE_OPTIONS: SelectOption<ParticleShapeType>[] = [
  { value: PARTICLE_SHAPE_TYPE.POINT, label: 'Point', icon: <CircleDot size={13} /> },
  { value: PARTICLE_SHAPE_TYPE.BOX, label: 'Box', icon: <Box size={13} /> },
  { value: PARTICLE_SHAPE_TYPE.SPHERE, label: 'Sphere', icon: <Globe size={13} /> },
  { value: PARTICLE_SHAPE_TYPE.HEMISPHERE, label: 'Hemisphere', icon: HEMISPHERE_ICON },
  { value: PARTICLE_SHAPE_TYPE.CONE, label: 'Cone', icon: <Cone size={13} /> },
  { value: PARTICLE_SHAPE_TYPE.CIRCLE, label: 'Circle / Ring', icon: <Disc size={13} /> },
  { value: PARTICLE_SHAPE_TYPE.CYLINDER, label: 'Cylinder', icon: <Cylinder size={13} /> },
  { value: PARTICLE_SHAPE_TYPE.MESH, label: 'Mesh Surface', icon: <Pyramid size={13} /> },
];

export interface InspectorParticleSectionProps {
  targetId: string;
  state: ParticleEmitterSnapshot;
  isPlaying: boolean;
  isLocked: boolean;
  textureAssets: AssetEntry[];
  onChange: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
  onApplyPreset: (presetId: string) => void;
  onPlayback: (action: ParticlePlaybackAction) => void;
  onBurst: (count: number) => void;
}

export function InspectorParticleSection({
  targetId,
  state,
  isPlaying,
  isLocked,
  textureAssets,
  onChange,
  onApplyPreset,
  onPlayback,
  onBurst,
}: InspectorParticleSectionProps) {
  const showRadius =
    state.shapeType === PARTICLE_SHAPE_TYPE.SPHERE ||
    state.shapeType === PARTICLE_SHAPE_TYPE.HEMISPHERE ||
    state.shapeType === PARTICLE_SHAPE_TYPE.CONE ||
    state.shapeType === PARTICLE_SHAPE_TYPE.CIRCLE ||
    state.shapeType === PARTICLE_SHAPE_TYPE.CYLINDER;

  const showHeight =
    state.shapeType === PARTICLE_SHAPE_TYPE.CONE ||
    state.shapeType === PARTICLE_SHAPE_TYPE.CYLINDER;

  const showShell =
    state.shapeType === PARTICLE_SHAPE_TYPE.SPHERE ||
    state.shapeType === PARTICLE_SHAPE_TYPE.HEMISPHERE ||
    state.shapeType === PARTICLE_SHAPE_TYPE.CYLINDER;

  return (
    <div data-testid="inspector-particle-section">
      {/* Always-visible header control & 3-tab switcher */}
      <CollapsibleSection
        storageKey="inspector.particle.controls"
        title="Particle System"
        defaultOpen
        badge={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ParticleIcon size={12} />
            {state.maxParticles.toLocaleString()}
          </span>
        }
      >
        <PropertyRow label="VFX Preset">
          <ParticlePresetPickerPopover disabled={isLocked} onSelectPreset={onApplyPreset} />
        </PropertyRow>

        <PropertyRow
          label="Playback"
          isModified={state.loop !== DEFAULT_PARTICLE.loop}
          resetDisabled={isLocked}
          onReset={() => onChange({ loop: DEFAULT_PARTICLE.loop })}
        >
          <div className={styles.playbackRow}>
            <div className={styles.transportGroup} role="group" aria-label="Particle Playback">
              <EditorTooltip content={isPlaying ? 'Pause' : 'Play'}>
                <button
                  type="button"
                  className={
                    isPlaying ? `${styles.iconBtn} ${styles.iconBtnActive}` : styles.iconBtn
                  }
                  disabled={isLocked}
                  data-testid={isPlaying ? 'particle-pause' : 'particle-play'}
                  aria-label={isPlaying ? 'Pause emission' : 'Play emission'}
                  aria-pressed={isPlaying}
                  onClick={() => onPlayback(isPlaying ? 'pause' : 'play')}
                >
                  {isPlaying ? (
                    <Pause size={11} fill="currentColor" />
                  ) : (
                    <Play size={11} fill="currentColor" />
                  )}
                </button>
              </EditorTooltip>
              <EditorTooltip content="Stop & Clear">
                <button
                  type="button"
                  className={styles.iconBtn}
                  disabled={isLocked}
                  data-testid="particle-clear"
                  aria-label="Stop and clear active particles"
                  onClick={() => onPlayback('clear')}
                >
                  <Square size={10} fill="currentColor" />
                </button>
              </EditorTooltip>
            </div>
            <EditorTooltip content={state.loop ? 'Loop: On' : 'Loop: Off'}>
              <button
                type="button"
                className={
                  state.loop
                    ? `${styles.loopToggleBtn} ${styles.loopToggleBtnActive}`
                    : styles.loopToggleBtn
                }
                aria-label="Particle Loop"
                aria-pressed={state.loop}
                disabled={isLocked}
                onClick={() => onChange({ loop: !state.loop })}
              >
                <Repeat size={12} />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Emit an instant particle burst">
              <button
                type="button"
                className={styles.burstBtn}
                disabled={isLocked}
                data-testid="particle-burst"
                onClick={() =>
                  onBurst(Math.min(100, Math.max(20, Math.round(state.maxParticles * 0.05))))
                }
              >
                <Zap size={11} />
                <span>Burst</span>
              </button>
            </EditorTooltip>
            <EditorTooltip content="Restart emission from beginning">
              <button
                type="button"
                className={styles.burstBtn}
                disabled={isLocked}
                data-testid="particle-reset"
                onClick={() => onPlayback('reset')}
              >
                <span>Restart</span>
              </button>
            </EditorTooltip>
          </div>
        </PropertyRow>

        <PropertyRow
          label="Space"
          isModified={state.simulationSpace !== DEFAULT_PARTICLE.simulationSpace}
          onReset={() => onChange({ simulationSpace: DEFAULT_PARTICLE.simulationSpace })}
        >
          <SegmentedControl
            value={state.simulationSpace}
            options={SIM_SPACE_OPTIONS}
            ariaLabel="Simulation space"
            disabled={isLocked}
            onChange={(simulationSpace) => onChange({ simulationSpace })}
          />
        </PropertyRow>

        <div className={styles.moduleStack}>
          <PanelCard
            storageKey="inspector.particle.renderState"
            title="Rendering"
            defaultOpen
            meta={`${
              RENDER_MODE_OPTIONS.find((opt) => opt.value === state.renderMode)?.label ??
              state.renderMode
            } · ${
              BLEND_MODE_OPTIONS.find((opt) => opt.value === state.blendMode)?.label ??
              state.blendMode
            }`}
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
                  onReset={() =>
                    onChange({ stretchLengthScale: DEFAULT_PARTICLE.stretchLengthScale })
                  }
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
                  onReset={() =>
                    onChange({ stretchSpeedScale: DEFAULT_PARTICLE.stretchSpeedScale })
                  }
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

            <PropertyRow
              label="Soft Edge"
              isModified={isNumberModified(
                state.softParticleDistance,
                DEFAULT_PARTICLE.softParticleDistance
              )}
              onReset={() =>
                onChange({ softParticleDistance: DEFAULT_PARTICLE.softParticleDistance })
              }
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
          </PanelCard>
          <PanelCard
            storageKey="inspector.particle.emission"
            title="Emission"
            defaultOpen
            meta={`${Math.round(state.rate)}/s`}
          >
                <PropertyRow
                  label="Max Count"
                  isModified={state.maxParticles !== DEFAULT_PARTICLE.maxParticles}
                  onReset={() => onChange({ maxParticles: DEFAULT_PARTICLE.maxParticles })}
                >
                  <SliderInput
                    value={state.maxParticles}
                    min={50}
                    max={20000}
                    hardMin={1}
                    hardMax={500000}
                    step={50}
                    precision={0}
                    commitOnRelease
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:maxParticles`}
                    ariaLabel="Max particles"
                    onChange={(next) => onChange({ maxParticles: Math.round(next) })}
                  />
                </PropertyRow>

                <PropertyRow
                  label="Rate"
                  isModified={isNumberModified(state.rate, DEFAULT_PARTICLE.rate)}
                  onReset={() => onChange({ rate: DEFAULT_PARTICLE.rate })}
                >
                  <SliderInput
                    value={state.rate}
                    min={0}
                    max={1000}
                    hardMax={50000}
                    step={5}
                    precision={0}
                    unit="/s"
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:rate`}
                    onChange={(rate, mergeKey) => onChange({ rate }, mergeKey)}
                  />
                </PropertyRow>

                <PropertyRow
                  label="Lifetime"
                  isModified={
                    isNumberModified(state.lifetimeMin, DEFAULT_PARTICLE.lifetimeMin) ||
                    isNumberModified(state.lifetimeMax, DEFAULT_PARTICLE.lifetimeMax)
                  }
                  onReset={() =>
                    onChange({
                      lifetimeMin: DEFAULT_PARTICLE.lifetimeMin,
                      lifetimeMax: DEFAULT_PARTICLE.lifetimeMax,
                    })
                  }
                >
                  <div className={styles.dualRange}>
                    <NumberScrubber
                      label="Min"
                      unit="s"
                      value={state.lifetimeMin}
                      step={0.05}
                      min={0.01}
                      disabled={isLocked}
                      onChange={(lifetimeMin, mergeKey) =>
                        onChange(
                          { lifetimeMin, lifetimeMax: Math.max(lifetimeMin, state.lifetimeMax) },
                          mergeKey
                        )
                      }
                    />
                    <NumberScrubber
                      label="Max"
                      unit="s"
                      value={state.lifetimeMax}
                      step={0.05}
                      min={0.01}
                      disabled={isLocked}
                      onChange={(lifetimeMax, mergeKey) =>
                        onChange(
                          { lifetimeMin: Math.min(state.lifetimeMin, lifetimeMax), lifetimeMax },
                          mergeKey
                        )
                      }
                    />
                  </div>
                </PropertyRow>

                <PropertyRow
                  label="Speed"
                  isModified={
                    isNumberModified(state.speedMin, DEFAULT_PARTICLE.speedMin) ||
                    isNumberModified(state.speedMax, DEFAULT_PARTICLE.speedMax)
                  }
                  onReset={() =>
                    onChange({
                      speedMin: DEFAULT_PARTICLE.speedMin,
                      speedMax: DEFAULT_PARTICLE.speedMax,
                    })
                  }
                >
                  <div className={styles.dualRange}>
                    <NumberScrubber
                      label="Min"
                      unit="m/s"
                      value={state.speedMin}
                      step={0.1}
                      min={0}
                      disabled={isLocked}
                      onChange={(speedMin, mergeKey) =>
                        onChange(
                          { speedMin, speedMax: Math.max(speedMin, state.speedMax) },
                          mergeKey
                        )
                      }
                    />
                    <NumberScrubber
                      label="Max"
                      unit="m/s"
                      value={state.speedMax}
                      step={0.1}
                      min={0}
                      disabled={isLocked}
                      onChange={(speedMax, mergeKey) =>
                        onChange(
                          { speedMin: Math.min(state.speedMin, speedMax), speedMax },
                          mergeKey
                        )
                      }
                    />
                  </div>
                </PropertyRow>

                <PropertyDivider />

                <PropertyRow
                  label="Duration"
                  isModified={isNumberModified(state.duration, DEFAULT_PARTICLE.duration)}
                  onReset={() => onChange({ duration: DEFAULT_PARTICLE.duration })}
                >
                  <SliderInput
                    value={state.duration}
                    min={0.1}
                    max={30}
                    hardMin={0.01}
                    hardMax={300}
                    step={0.1}
                    precision={1}
                    unit="s"
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:duration`}
                    onChange={(duration, mergeKey) => onChange({ duration }, mergeKey)}
                  />
                </PropertyRow>

                <PropertyDivider />

                <PropertyRow
                  label="Gravity"
                  isModified={
                    isNumberModified(state.gravityX, DEFAULT_PARTICLE.gravityX) ||
                    isNumberModified(state.gravityY, DEFAULT_PARTICLE.gravityY) ||
                    isNumberModified(state.gravityZ, DEFAULT_PARTICLE.gravityZ)
                  }
                  onReset={() =>
                    onChange({
                      gravityX: DEFAULT_PARTICLE.gravityX,
                      gravityY: DEFAULT_PARTICLE.gravityY,
                      gravityZ: DEFAULT_PARTICLE.gravityZ,
                    })
                  }
                >
                  <div className={styles.vec3Grid}>
                    <NumberScrubber
                      label="X"
                      value={state.gravityX}
                      step={0.1}
                      accentColor="var(--ed-axis-x)"
                      disabled={isLocked}
                      onChange={(gravityX, mergeKey) => onChange({ gravityX }, mergeKey)}
                    />
                    <NumberScrubber
                      label="Y"
                      value={state.gravityY}
                      step={0.1}
                      accentColor="var(--ed-axis-y)"
                      disabled={isLocked}
                      onChange={(gravityY, mergeKey) => onChange({ gravityY }, mergeKey)}
                    />
                    <NumberScrubber
                      label="Z"
                      value={state.gravityZ}
                      step={0.1}
                      accentColor="var(--ed-axis-z)"
                      disabled={isLocked}
                      onChange={(gravityZ, mergeKey) => onChange({ gravityZ }, mergeKey)}
                    />
                  </div>
                </PropertyRow>

                <PropertyRow
                  label="Air Drag"
                  isModified={isNumberModified(state.drag, DEFAULT_PARTICLE.drag)}
                  onReset={() => onChange({ drag: DEFAULT_PARTICLE.drag })}
                >
                  <SliderInput
                    value={state.drag}
                    min={0}
                    max={5}
                    hardMax={20}
                    step={0.05}
                    precision={2}
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:drag`}
                    onChange={(drag, mergeKey) => onChange({ drag }, mergeKey)}
                  />
                </PropertyRow>
              </PanelCard>

              <PanelCard
                storageKey="inspector.particle.shape"
                title="Emitter Shape"
                defaultOpen
                meta={
                  SHAPE_TYPE_OPTIONS.find((opt) => opt.value === state.shapeType)?.label ??
                  state.shapeType
                }
              >
                <PropertyRow
                  label="Shape"
                  isModified={state.shapeType !== DEFAULT_PARTICLE.shapeType}
                  onReset={() => onChange({ shapeType: DEFAULT_PARTICLE.shapeType })}
                >
                  <SelectInput
                    value={state.shapeType}
                    options={SHAPE_TYPE_OPTIONS}
                    ariaLabel="Emission shape"
                    disabled={isLocked}
                    onChange={(shapeType) => onChange({ shapeType })}
                  />
                </PropertyRow>

                {state.shapeType === PARTICLE_SHAPE_TYPE.BOX && (
                  <PropertyRow
                    label="Box Size"
                    isModified={
                      isNumberModified(state.boxWidth, DEFAULT_PARTICLE.boxWidth) ||
                      isNumberModified(state.boxHeight, DEFAULT_PARTICLE.boxHeight) ||
                      isNumberModified(state.boxDepth, DEFAULT_PARTICLE.boxDepth)
                    }
                    onReset={() =>
                      onChange({
                        boxWidth: DEFAULT_PARTICLE.boxWidth,
                        boxHeight: DEFAULT_PARTICLE.boxHeight,
                        boxDepth: DEFAULT_PARTICLE.boxDepth,
                      })
                    }
                  >
                    <div className={styles.vec3Grid}>
                      <NumberScrubber
                        label="W"
                        value={state.boxWidth}
                        step={0.1}
                        min={0}
                        disabled={isLocked}
                        onChange={(boxWidth, mergeKey) => onChange({ boxWidth }, mergeKey)}
                      />
                      <NumberScrubber
                        label="H"
                        value={state.boxHeight}
                        step={0.1}
                        min={0}
                        disabled={isLocked}
                        onChange={(boxHeight, mergeKey) => onChange({ boxHeight }, mergeKey)}
                      />
                      <NumberScrubber
                        label="D"
                        value={state.boxDepth}
                        step={0.1}
                        min={0}
                        disabled={isLocked}
                        onChange={(boxDepth, mergeKey) => onChange({ boxDepth }, mergeKey)}
                      />
                    </div>
                  </PropertyRow>
                )}

                {showRadius && (
                  <PropertyRow
                    label="Radius"
                    isModified={isNumberModified(state.radius, DEFAULT_PARTICLE.radius)}
                    onReset={() => onChange({ radius: DEFAULT_PARTICLE.radius })}
                  >
                    <SliderInput
                      value={state.radius}
                      min={0}
                      max={10}
                      hardMax={100}
                      step={0.05}
                      precision={2}
                      unit="m"
                      disabled={isLocked}
                      mergeKeyPrefix={`particle:${targetId}:radius`}
                      onChange={(radius, mergeKey) => onChange({ radius }, mergeKey)}
                    />
                  </PropertyRow>
                )}

                {state.shapeType === PARTICLE_SHAPE_TYPE.CIRCLE && (
                  <PropertyRow
                    label="Inner Radius"
                    isModified={isNumberModified(state.innerRadius, DEFAULT_PARTICLE.innerRadius)}
                    onReset={() => onChange({ innerRadius: DEFAULT_PARTICLE.innerRadius })}
                  >
                    <SliderInput
                      value={state.innerRadius}
                      min={0}
                      max={Math.max(0.01, state.radius)}
                      step={0.05}
                      precision={2}
                      unit="m"
                      disabled={isLocked}
                      mergeKeyPrefix={`particle:${targetId}:innerRadius`}
                      onChange={(innerRadius, mergeKey) => onChange({ innerRadius }, mergeKey)}
                    />
                  </PropertyRow>
                )}

                {state.shapeType === PARTICLE_SHAPE_TYPE.CONE && (
                  <PropertyRow
                    label="Cone Angle"
                    isModified={isNumberModified(state.angle, DEFAULT_PARTICLE.angle)}
                    onReset={() => onChange({ angle: DEFAULT_PARTICLE.angle })}
                  >
                    <SliderInput
                      value={state.angle}
                      min={0}
                      max={89}
                      step={1}
                      precision={0}
                      unit="°"
                      disabled={isLocked}
                      mergeKeyPrefix={`particle:${targetId}:angle`}
                      onChange={(angle, mergeKey) => onChange({ angle }, mergeKey)}
                    />
                  </PropertyRow>
                )}

                {showHeight && (
                  <PropertyRow
                    label="Height"
                    isModified={isNumberModified(state.height, DEFAULT_PARTICLE.height)}
                    onReset={() => onChange({ height: DEFAULT_PARTICLE.height })}
                  >
                    <SliderInput
                      value={state.height}
                      min={0}
                      max={10}
                      hardMax={100}
                      step={0.05}
                      precision={2}
                      unit="m"
                      disabled={isLocked}
                      mergeKeyPrefix={`particle:${targetId}:height`}
                      onChange={(height, mergeKey) => onChange({ height }, mergeKey)}
                    />
                  </PropertyRow>
                )}

                {showShell && (
                  <PropertyRow
                    label="Surface Only"
                    isModified={state.emitFromShell !== DEFAULT_PARTICLE.emitFromShell}
                    onReset={() => onChange({ emitFromShell: DEFAULT_PARTICLE.emitFromShell })}
                  >
                    <ToggleInput
                      checked={state.emitFromShell}
                      disabled={isLocked}
                      onChange={(emitFromShell) => onChange({ emitFromShell })}
                    />
                  </PropertyRow>
                )}

                {state.shapeType === PARTICLE_SHAPE_TYPE.MESH && (
                  <PropertyRow
                    label="Source Mesh"
                    isModified={state.shapeMeshPrimitive !== DEFAULT_PARTICLE.shapeMeshPrimitive}
                    onReset={() =>
                      onChange({ shapeMeshPrimitive: DEFAULT_PARTICLE.shapeMeshPrimitive })
                    }
                  >
                    <SelectInput
                      value={state.shapeMeshPrimitive}
                      options={MESH_PRIMITIVE_OPTIONS}
                      ariaLabel="Shape source mesh"
                      disabled={isLocked}
                      onChange={(shapeMeshPrimitive) => onChange({ shapeMeshPrimitive })}
                    />
                  </PropertyRow>
                )}

                <PropertyDivider />

                <PropertyRow
                  label="Spread"
                  isModified={isNumberModified(
                    state.randomizeDirection,
                    DEFAULT_PARTICLE.randomizeDirection
                  )}
                  onReset={() =>
                    onChange({ randomizeDirection: DEFAULT_PARTICLE.randomizeDirection })
                  }
                >
                  <SliderInput
                    value={state.randomizeDirection}
                    min={0}
                    max={1}
                    step={0.01}
                    precision={2}
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:randDir`}
                    onChange={(randomizeDirection, mergeKey) =>
                      onChange({ randomizeDirection }, mergeKey)
                    }
                  />
                </PropertyRow>
              </PanelCard>

          <InspectorParticleVisualTab
            targetId={targetId}
            state={state}
            isLocked={isLocked}
            onChange={onChange}
          />

          <InspectorParticlePhysicsTab
            targetId={targetId}
            state={state}
            isLocked={isLocked}
            onChange={onChange}
          />

          <InspectorParticleFlipbookCard
            targetId={targetId}
            state={state}
            isLocked={isLocked}
            onChange={onChange}
          />
        </div>
      </CollapsibleSection>
    </div>
  );
}
