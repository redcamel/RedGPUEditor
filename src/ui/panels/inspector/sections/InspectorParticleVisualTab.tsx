import {
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../../../../editor/core/ParticleTypes';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PanelCard } from '../../../components/PanelCard';
import { PropertyDivider } from '../../../components/PropertyDivider';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import { ParticleGradientEditor } from './ParticleGradientEditor';
import styles from './InspectorParticleSection.module.css';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export interface InspectorParticleVisualTabProps {
  targetId: string;
  state: ParticleEmitterSnapshot;
  isLocked: boolean;
  onChange: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticleVisualTab({
  targetId,
  state,
  isLocked,
  onChange,
}: InspectorParticleVisualTabProps) {
  const startRotMinDeg = Math.round(state.startRotationMin * RAD_TO_DEG);
  const startRotMaxDeg = Math.round(state.startRotationMax * RAD_TO_DEG);
  const spinMinDeg = Math.round(state.angularVelocityMin * RAD_TO_DEG);
  const spinMaxDeg = Math.round(state.angularVelocityMax * RAD_TO_DEG);

  return (
    <>
      <PanelCard
        storageKey="inspector.particle.transform"
        title="Particle Transform"
        defaultOpen
      >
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
        title="Color & Opacity"
        defaultOpen
        meta={
          state.colorOverLifetimeEnabled
            ? `${state.colorStops.length} stops`
            : `${Math.round(state.startAlpha * 100)}%→${Math.round(state.endAlpha * 100)}%`
        }
      >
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
          label="Color Gradient"
          isModified={state.colorOverLifetimeEnabled !== DEFAULT_PARTICLE.colorOverLifetimeEnabled}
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

        {state.colorOverLifetimeEnabled ? (
          <ParticleGradientEditor
            targetId={targetId}
            stops={state.colorStops}
            disabled={isLocked}
            onChange={(colorStops, mergeKey) => onChange({ colorStops }, mergeKey)}
          />
        ) : null}
      </PanelCard>
    </>
  );
}

export interface InspectorParticleFlipbookCardProps {
  targetId: string;
  state: ParticleEmitterSnapshot;
  isLocked: boolean;
  onChange: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticleFlipbookCard({
  targetId,
  state,
  isLocked,
  onChange,
}: InspectorParticleFlipbookCardProps) {
  const flipbookEnabled = state.flipbookColumns > 1 || state.flipbookRows > 1;

  return (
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
  );
}
