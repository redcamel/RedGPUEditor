import { Pause, Play, RotateCcw, Square, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import { PARTICLE_PRESETS } from '../../../../editor/core/ParticlePresets';
import {
  PARTICLE_BLEND_MODE,
  PARTICLE_COLLISION_MODE,
  PARTICLE_MESH_PRIMITIVE,
  PARTICLE_RENDER_MODE,
  PARTICLE_SHAPE_TYPE,
  PARTICLE_SIMULATION_SPACE,
  createDefaultParticleEmitterSnapshot,
  type ParticleBlendMode,
  type ParticleCollisionMode,
  type ParticleEmitterSnapshot,
  type ParticleMeshPrimitive,
  type ParticleRenderMode,
  type ParticleShapeType,
  type ParticleSimulationSpace,
} from '../../../../editor/core/ParticleTypes';
import type { ParticlePlaybackAction } from '../../../../editor/viewport/ViewportParticleNodeHelper';
import { AssetSlot } from '../../../components/AssetSlot';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { ParticleIcon } from '../../../components/ParticleIcon';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/SegmentedControl';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import { usePresetRevision } from '../../../hooks/usePresetRevision';
import { ParticleGradientEditor } from './ParticleGradientEditor';
import styles from './InspectorParticleSection.module.css';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());

const PARTICLE_TAB = Object.freeze({
  EMIT: 'emit',
  VISUAL: 'visual',
  PHYSICS: 'physics',
} as const);

type ParticleTab = (typeof PARTICLE_TAB)[keyof typeof PARTICLE_TAB];

const PARTICLE_TAB_OPTIONS: SegmentedOption<ParticleTab>[] = [
  { value: PARTICLE_TAB.EMIT, label: 'Emit' },
  { value: PARTICLE_TAB.VISUAL, label: 'Visual' },
  { value: PARTICLE_TAB.PHYSICS, label: 'Physics' },
];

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

const SHAPE_TYPE_OPTIONS: SelectOption<ParticleShapeType>[] = [
  { value: PARTICLE_SHAPE_TYPE.POINT, label: 'Point' },
  { value: PARTICLE_SHAPE_TYPE.BOX, label: 'Box' },
  { value: PARTICLE_SHAPE_TYPE.SPHERE, label: 'Sphere' },
  { value: PARTICLE_SHAPE_TYPE.HEMISPHERE, label: 'Hemisphere' },
  { value: PARTICLE_SHAPE_TYPE.CONE, label: 'Cone' },
  { value: PARTICLE_SHAPE_TYPE.CIRCLE, label: 'Circle / Ring' },
  { value: PARTICLE_SHAPE_TYPE.CYLINDER, label: 'Cylinder' },
  { value: PARTICLE_SHAPE_TYPE.MESH, label: 'Mesh Surface' },
];

const COLLISION_MODE_OPTIONS: SegmentedOption<ParticleCollisionMode>[] = [
  { value: PARTICLE_COLLISION_MODE.NONE, label: 'None' },
  { value: PARTICLE_COLLISION_MODE.PLANE, label: 'Floor Plane' },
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
  const [activeTab, setActiveTab] = useState<ParticleTab>(PARTICLE_TAB.EMIT);
  const presetRevision = usePresetRevision();
  const vfxPresetOptions = useMemo<SelectOption<string>[]>(
    () =>
      PARTICLE_PRESETS.map((preset) => ({
        value: preset.id,
        label: preset.label,
      })),
    [presetRevision]
  );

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
          <SelectInput
            value=""
            placeholder="Apply VFX Preset..."
            ariaLabel="Apply particle VFX preset"
            options={vfxPresetOptions}
            disabled={isLocked}
            dataTestId="particle-preset-select"
            onChange={(presetId) => {
              if (presetId) onApplyPreset(presetId);
            }}
          />
        </PropertyRow>

        <PropertyRow label="Playback">
          <div className={styles.transportRow}>
            <button
              type="button"
              className={
                isPlaying
                  ? `${styles.transportBtn} ${styles.transportBtnActive}`
                  : styles.transportBtn
              }
              disabled={isLocked}
              data-testid="particle-play"
              onClick={() => onPlayback('play')}
              title="Play emission"
            >
              <Play size={11} />
              <span>Play</span>
            </button>
            <button
              type="button"
              className={
                !isPlaying
                  ? `${styles.transportBtn} ${styles.transportBtnActive}`
                  : styles.transportBtn
              }
              disabled={isLocked}
              data-testid="particle-pause"
              onClick={() => onPlayback('pause')}
              title="Pause emission"
            >
              <Pause size={11} />
              <span>Pause</span>
            </button>
            <button
              type="button"
              className={styles.transportBtn}
              disabled={isLocked}
              data-testid="particle-reset"
              onClick={() => onPlayback('reset')}
              title="Reset and restart"
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>
        </PropertyRow>

        <PropertyRow label="Trigger">
          <div className={styles.actionRow}>
            <button
              type="button"
              className={styles.transportBtn}
              disabled={isLocked}
              data-testid="particle-burst"
              onClick={() =>
                onBurst(Math.min(100, Math.max(20, Math.round(state.maxParticles * 0.05))))
              }
              title="Emit an instant particle burst"
            >
              <Zap size={11} />
              <span>Burst</span>
            </button>
            <button
              type="button"
              className={styles.transportBtn}
              disabled={isLocked}
              data-testid="particle-clear"
              onClick={() => onPlayback('clear')}
              title="Stop and clear active particles"
            >
              <Square size={10} />
              <span>Clear</span>
            </button>
          </div>
        </PropertyRow>

        <div className={styles.tabBarWrap} data-testid="particle-inspector-tabs">
          <SegmentedControl
            value={activeTab}
            options={PARTICLE_TAB_OPTIONS}
            ariaLabel="Particle inspector section tabs"
            onChange={setActiveTab}
          />
        </div>
      </CollapsibleSection>

      {/* TAB 1: EMIT (Core & Emission + Shape) */}
      {activeTab === PARTICLE_TAB.EMIT && (
        <>
          <CollapsibleSection
            storageKey="inspector.particle.emission"
            title="Emission & Core"
            defaultOpen
            badge={`${Math.round(state.rate)}/s`}
          >
            <PropertyRow
              label="Max Particles"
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
              label="Sim Space"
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

            <PropertyRow
              label="Loop"
              isModified={state.loop !== DEFAULT_PARTICLE.loop}
              onReset={() => onChange({ loop: DEFAULT_PARTICLE.loop })}
            >
              <ToggleInput
                checked={state.loop}
                disabled={isLocked}
                onChange={(loop) => onChange({ loop })}
              />
            </PropertyRow>

            <PropertyRow
              label="Lifetime (s)"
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
                  value={state.lifetimeMin}
                  step={0.05}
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
                  value={state.lifetimeMax}
                  step={0.05}
                  disabled={isLocked}
                  onChange={(lifetimeMax, mergeKey) => onChange({ lifetimeMax }, mergeKey)}
                />
              </div>
            </PropertyRow>

            <PropertyRow
              label="Speed (m/s)"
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
                  value={state.speedMin}
                  step={0.1}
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
                  value={state.speedMax}
                  step={0.1}
                  disabled={isLocked}
                  onChange={(speedMax, mergeKey) => onChange({ speedMax }, mergeKey)}
                />
              </div>
            </PropertyRow>
          </CollapsibleSection>

          <CollapsibleSection
            storageKey="inspector.particle.shape"
            title="Shape"
            defaultOpen
            badge={state.shapeType}
          >
            <PropertyRow
              label="Shape Type"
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
                    disabled={isLocked}
                    onChange={(boxWidth, mergeKey) => onChange({ boxWidth }, mergeKey)}
                  />
                  <NumberScrubber
                    label="H"
                    value={state.boxHeight}
                    step={0.1}
                    disabled={isLocked}
                    onChange={(boxHeight, mergeKey) => onChange({ boxHeight }, mergeKey)}
                  />
                  <NumberScrubber
                    label="D"
                    value={state.boxDepth}
                    step={0.1}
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
                label="Emit From Shell"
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

            <PropertyRow
              label="Randomize Dir"
              isModified={isNumberModified(
                state.randomizeDirection,
                DEFAULT_PARTICLE.randomizeDirection
              )}
              onReset={() => onChange({ randomizeDirection: DEFAULT_PARTICLE.randomizeDirection })}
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
          </CollapsibleSection>
        </>
      )}

      {/* TAB 2: VISUAL (Renderer & Material + Color over Lifetime + Flipbook) */}
      {activeTab === PARTICLE_TAB.VISUAL && (
        <>
          <CollapsibleSection
            storageKey="inspector.particle.renderer"
            title="Renderer & Material"
            defaultOpen
            badge={state.blendMode}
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

            <PropertyRow
              label="Soft Particle"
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
                  disabled={isLocked}
                  onChange={(startSizeMax, mergeKey) => onChange({ startSizeMax }, mergeKey)}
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
                  disabled={isLocked}
                  onChange={(endSizeMax, mergeKey) => onChange({ endSizeMax }, mergeKey)}
                />
              </div>
            </PropertyRow>

            <PropertyRow
              label="Alpha"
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
                  value={state.startAlpha}
                  step={0.05}
                  disabled={isLocked}
                  onChange={(startAlpha, mergeKey) => onChange({ startAlpha }, mergeKey)}
                />
                <NumberScrubber
                  label="End"
                  value={state.endAlpha}
                  step={0.05}
                  disabled={isLocked}
                  onChange={(endAlpha, mergeKey) => onChange({ endAlpha }, mergeKey)}
                />
              </div>
            </PropertyRow>

            <PropertyRow
              label="Start Rot (rad)"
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
                  value={state.startRotationMin}
                  step={0.1}
                  disabled={isLocked}
                  onChange={(startRotationMin, mergeKey) =>
                    onChange(
                      {
                        startRotationMin,
                        startRotationMax: Math.max(startRotationMin, state.startRotationMax),
                      },
                      mergeKey
                    )
                  }
                />
                <NumberScrubber
                  label="Max"
                  value={state.startRotationMax}
                  step={0.1}
                  disabled={isLocked}
                  onChange={(startRotationMax, mergeKey) =>
                    onChange({ startRotationMax }, mergeKey)
                  }
                />
              </div>
            </PropertyRow>

            <PropertyRow
              label="Spin (rad/s)"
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
                  value={state.angularVelocityMin}
                  step={0.1}
                  disabled={isLocked}
                  onChange={(angularVelocityMin, mergeKey) =>
                    onChange(
                      {
                        angularVelocityMin,
                        angularVelocityMax: Math.max(angularVelocityMin, state.angularVelocityMax),
                      },
                      mergeKey
                    )
                  }
                />
                <NumberScrubber
                  label="Max"
                  value={state.angularVelocityMax}
                  step={0.1}
                  disabled={isLocked}
                  onChange={(angularVelocityMax, mergeKey) =>
                    onChange({ angularVelocityMax }, mergeKey)
                  }
                />
              </div>
            </PropertyRow>
          </CollapsibleSection>

          <CollapsibleSection
            storageKey="inspector.particle.color"
            title="Color over Lifetime"
            defaultOpen
            badge={state.colorOverLifetimeEnabled ? 'LUT ON' : 'OFF'}
          >
            <PropertyRow
              label="Enable LUT"
              isModified={
                state.colorOverLifetimeEnabled !== DEFAULT_PARTICLE.colorOverLifetimeEnabled
              }
              onReset={() =>
                onChange({ colorOverLifetimeEnabled: DEFAULT_PARTICLE.colorOverLifetimeEnabled })
              }
            >
              <ToggleInput
                checked={state.colorOverLifetimeEnabled}
                disabled={isLocked}
                onChange={(colorOverLifetimeEnabled) => onChange({ colorOverLifetimeEnabled })}
              />
            </PropertyRow>

            <ParticleGradientEditor
              targetId={targetId}
              stops={state.colorStops}
              disabled={isLocked || !state.colorOverLifetimeEnabled}
              onChange={(colorStops, mergeKey) => onChange({ colorStops }, mergeKey)}
            />
          </CollapsibleSection>

          <CollapsibleSection
            storageKey="inspector.particle.flipbook"
            title="Flipbook (Sprite Sheet)"
            defaultOpen={false}
            badge={
              state.flipbookColumns > 1 || state.flipbookRows > 1
                ? `${state.flipbookColumns}×${state.flipbookRows}`
                : undefined
            }
          >
            <PropertyRow
              label="Columns"
              isModified={state.flipbookColumns !== DEFAULT_PARTICLE.flipbookColumns}
              onReset={() => onChange({ flipbookColumns: DEFAULT_PARTICLE.flipbookColumns })}
            >
              <SliderInput
                value={state.flipbookColumns}
                min={1}
                max={16}
                hardMax={64}
                step={1}
                precision={0}
                disabled={isLocked}
                mergeKeyPrefix={`particle:${targetId}:fbCol`}
                onChange={(flipbookColumns, mergeKey) =>
                  onChange({ flipbookColumns: Math.round(flipbookColumns) }, mergeKey)
                }
              />
            </PropertyRow>
            <PropertyRow
              label="Rows"
              isModified={state.flipbookRows !== DEFAULT_PARTICLE.flipbookRows}
              onReset={() => onChange({ flipbookRows: DEFAULT_PARTICLE.flipbookRows })}
            >
              <SliderInput
                value={state.flipbookRows}
                min={1}
                max={16}
                hardMax={64}
                step={1}
                precision={0}
                disabled={isLocked}
                mergeKeyPrefix={`particle:${targetId}:fbRow`}
                onChange={(flipbookRows, mergeKey) =>
                  onChange({ flipbookRows: Math.round(flipbookRows) }, mergeKey)
                }
              />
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
          </CollapsibleSection>
        </>
      )}

      {/* TAB 3: PHYSICS (Gravity & Drag + Turbulence & Wind + Collision) */}
      {activeTab === PARTICLE_TAB.PHYSICS && (
        <>
          <CollapsibleSection
            storageKey="inspector.particle.gravity"
            title="Gravity & Drag"
            defaultOpen
          >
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
                  accentColor="#ef4444"
                  disabled={isLocked}
                  onChange={(gravityX, mergeKey) => onChange({ gravityX }, mergeKey)}
                />
                <NumberScrubber
                  label="Y"
                  value={state.gravityY}
                  step={0.1}
                  accentColor="#22c55e"
                  disabled={isLocked}
                  onChange={(gravityY, mergeKey) => onChange({ gravityY }, mergeKey)}
                />
                <NumberScrubber
                  label="Z"
                  value={state.gravityZ}
                  step={0.1}
                  accentColor="#3b82f6"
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
          </CollapsibleSection>

          <CollapsibleSection
            storageKey="inspector.particle.forces"
            title="Turbulence & Wind"
            defaultOpen
            badge={state.curlNoiseStrength > 0 || state.useWind ? 'Active' : undefined}
          >
            <PropertyRow
              label="Curl Strength"
              isModified={isNumberModified(
                state.curlNoiseStrength,
                DEFAULT_PARTICLE.curlNoiseStrength
              )}
              onReset={() => onChange({ curlNoiseStrength: DEFAULT_PARTICLE.curlNoiseStrength })}
            >
              <SliderInput
                value={state.curlNoiseStrength}
                min={0}
                max={10}
                hardMax={50}
                step={0.05}
                precision={2}
                disabled={isLocked}
                mergeKeyPrefix={`particle:${targetId}:curlStr`}
                onChange={(curlNoiseStrength, mergeKey) =>
                  onChange({ curlNoiseStrength }, mergeKey)
                }
              />
            </PropertyRow>
            <PropertyRow
              label="Curl Freq"
              isModified={isNumberModified(
                state.curlNoiseFrequency,
                DEFAULT_PARTICLE.curlNoiseFrequency
              )}
              onReset={() => onChange({ curlNoiseFrequency: DEFAULT_PARTICLE.curlNoiseFrequency })}
            >
              <SliderInput
                value={state.curlNoiseFrequency}
                min={0.05}
                max={3}
                hardMin={0.001}
                hardMax={10}
                step={0.05}
                precision={2}
                disabled={isLocked}
                mergeKeyPrefix={`particle:${targetId}:curlFreq`}
                onChange={(curlNoiseFrequency, mergeKey) =>
                  onChange({ curlNoiseFrequency }, mergeKey)
                }
              />
            </PropertyRow>
            <PropertyRow
              label="Curl Scroll"
              isModified={isNumberModified(
                state.curlNoiseScrollSpeed,
                DEFAULT_PARTICLE.curlNoiseScrollSpeed
              )}
              onReset={() =>
                onChange({ curlNoiseScrollSpeed: DEFAULT_PARTICLE.curlNoiseScrollSpeed })
              }
            >
              <SliderInput
                value={state.curlNoiseScrollSpeed}
                min={-5}
                max={5}
                step={0.05}
                precision={2}
                disabled={isLocked}
                mergeKeyPrefix={`particle:${targetId}:curlScroll`}
                onChange={(curlNoiseScrollSpeed, mergeKey) =>
                  onChange({ curlNoiseScrollSpeed }, mergeKey)
                }
              />
            </PropertyRow>
            <PropertyRow
              label="Use Scene Wind"
              isModified={state.useWind !== DEFAULT_PARTICLE.useWind}
              onReset={() => onChange({ useWind: DEFAULT_PARTICLE.useWind })}
            >
              <ToggleInput
                checked={state.useWind}
                disabled={isLocked}
                onChange={(useWind) => onChange({ useWind })}
              />
            </PropertyRow>
            {state.useWind && (
              <>
                <PropertyRow
                  label="Wind Multiplier"
                  isModified={isNumberModified(
                    state.windMultiplier,
                    DEFAULT_PARTICLE.windMultiplier
                  )}
                  onReset={() => onChange({ windMultiplier: DEFAULT_PARTICLE.windMultiplier })}
                >
                  <SliderInput
                    value={state.windMultiplier}
                    min={0}
                    max={5}
                    hardMax={20}
                    step={0.05}
                    precision={2}
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:windMul`}
                    onChange={(windMultiplier, mergeKey) => onChange({ windMultiplier }, mergeKey)}
                  />
                </PropertyRow>
                <div className={styles.hintBadge}>
                  Driven by Environment → Wind direction &amp; strength
                </div>
              </>
            )}
          </CollapsibleSection>

          <CollapsibleSection
            storageKey="inspector.particle.collision"
            title="Collision"
            defaultOpen
            badge={state.collisionMode === PARTICLE_COLLISION_MODE.PLANE ? 'Plane' : undefined}
          >
            <PropertyRow
              label="Mode"
              isModified={state.collisionMode !== DEFAULT_PARTICLE.collisionMode}
              onReset={() => onChange({ collisionMode: DEFAULT_PARTICLE.collisionMode })}
            >
              <SegmentedControl
                value={state.collisionMode}
                options={COLLISION_MODE_OPTIONS}
                ariaLabel="Collision mode"
                disabled={isLocked}
                onChange={(collisionMode) => onChange({ collisionMode })}
              />
            </PropertyRow>

            {state.collisionMode === PARTICLE_COLLISION_MODE.PLANE && (
              <>
                <PropertyRow
                  label="Plane Y"
                  isModified={isNumberModified(
                    state.collisionPlaneY,
                    DEFAULT_PARTICLE.collisionPlaneY
                  )}
                  onReset={() => onChange({ collisionPlaneY: DEFAULT_PARTICLE.collisionPlaneY })}
                >
                  <SliderInput
                    value={state.collisionPlaneY}
                    min={-10}
                    max={10}
                    hardMin={-1000}
                    hardMax={1000}
                    step={0.05}
                    precision={2}
                    unit="m"
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:colY`}
                    onChange={(collisionPlaneY, mergeKey) =>
                      onChange({ collisionPlaneY }, mergeKey)
                    }
                  />
                </PropertyRow>
                <PropertyRow
                  label="Bounce"
                  isModified={isNumberModified(
                    state.collisionBounce,
                    DEFAULT_PARTICLE.collisionBounce
                  )}
                  onReset={() => onChange({ collisionBounce: DEFAULT_PARTICLE.collisionBounce })}
                >
                  <SliderInput
                    value={state.collisionBounce}
                    min={0}
                    max={1}
                    step={0.01}
                    precision={2}
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:colBounce`}
                    onChange={(collisionBounce, mergeKey) =>
                      onChange({ collisionBounce }, mergeKey)
                    }
                  />
                </PropertyRow>
                <PropertyRow
                  label="Friction"
                  isModified={isNumberModified(
                    state.collisionFriction,
                    DEFAULT_PARTICLE.collisionFriction
                  )}
                  onReset={() =>
                    onChange({ collisionFriction: DEFAULT_PARTICLE.collisionFriction })
                  }
                >
                  <SliderInput
                    value={state.collisionFriction}
                    min={0}
                    max={1}
                    step={0.01}
                    precision={2}
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:colFric`}
                    onChange={(collisionFriction, mergeKey) =>
                      onChange({ collisionFriction }, mergeKey)
                    }
                  />
                </PropertyRow>
                <PropertyRow
                  label="Life Loss"
                  isModified={isNumberModified(
                    state.collisionLifeLoss,
                    DEFAULT_PARTICLE.collisionLifeLoss
                  )}
                  onReset={() =>
                    onChange({ collisionLifeLoss: DEFAULT_PARTICLE.collisionLifeLoss })
                  }
                >
                  <SliderInput
                    value={state.collisionLifeLoss}
                    min={0}
                    max={1}
                    step={0.01}
                    precision={2}
                    disabled={isLocked}
                    mergeKeyPrefix={`particle:${targetId}:colLoss`}
                    onChange={(collisionLifeLoss, mergeKey) =>
                      onChange({ collisionLifeLoss }, mergeKey)
                    }
                  />
                </PropertyRow>
              </>
            )}
          </CollapsibleSection>
        </>
      )}
    </div>
  );
}
