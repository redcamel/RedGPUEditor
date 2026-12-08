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
import { useState } from 'react';
import type { AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  PARTICLE_SHAPE_TYPE,
  PARTICLE_SIMULATION_SPACE,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
  type ParticleShapeType,
  type ParticleSimulationSpace,
} from '../../../../editor/core/ParticleTypes';
import type { ParticlePlaybackAction } from '../../../../editor/viewport/ViewportParticleNodeHelper';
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
  InspectorParticleVisualTab,
  MESH_PRIMITIVE_OPTIONS,
} from './InspectorParticleVisualTab';
import { ParticlePresetPickerPopover } from './ParticlePresetPickerPopover';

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
  const [activeTab, setActiveTab] = useState<ParticleTab>(PARTICLE_TAB.EMIT);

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

        <div className={styles.tabBarWrap} data-testid="particle-inspector-tabs">
          <SegmentedControl
            value={activeTab}
            options={PARTICLE_TAB_OPTIONS}
            ariaLabel="Particle inspector section tabs"
            onChange={setActiveTab}
          />
        </div>

        <div className={styles.tabPanel} role="tabpanel">
          {/* TAB 1: EMIT (Emission + Emitter Shape) */}
          {activeTab === PARTICLE_TAB.EMIT && (
            <>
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
            </>
          )}

          {activeTab === PARTICLE_TAB.VISUAL && (
            <InspectorParticleVisualTab
              targetId={targetId}
              state={state}
              isLocked={isLocked}
              textureAssets={textureAssets}
              onChange={onChange}
            />
          )}

          {activeTab === PARTICLE_TAB.PHYSICS && (
            <InspectorParticlePhysicsTab
              targetId={targetId}
              state={state}
              isLocked={isLocked}
              onChange={onChange}
            />
          )}
        </div>
      </CollapsibleSection>
    </div>
  );
}
