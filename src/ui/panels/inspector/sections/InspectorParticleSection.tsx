import { Pause, Play, Repeat, Square, Zap } from 'lucide-react';
import type { AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  PARTICLE_SIMULATION_SPACE,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
  type ParticleSimulationSpace,
} from '../../../../editor/core/ParticleTypes';
import type { ParticlePlaybackAction } from '../../../../editor/viewport/ViewportParticleNodeHelper';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { EditorTooltip } from '../../../components/EditorTooltip';
import { ParticleIcon } from '../../../components/ParticleIcon';
import { PropertyRow } from '../../../components/PropertyRow';
import { SegmentedControl, type SegmentedOption } from '../../../components/SegmentedControl';
import { InspectorParticleEmissionCards } from './InspectorParticleEmissionCards';
import { InspectorParticlePhysicsTab } from './InspectorParticlePhysicsTab';
import { InspectorParticleRenderingCard } from './InspectorParticleRenderingCard';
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
  return (
    <div data-testid="inspector-particle-section">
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
          <InspectorParticleRenderingCard
            targetId={targetId}
            state={state}
            isLocked={isLocked}
            textureAssets={textureAssets}
            onChange={onChange}
          />

          <InspectorParticleEmissionCards
            targetId={targetId}
            state={state}
            isLocked={isLocked}
            onChange={onChange}
          />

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
