import { useMemo, useRef } from 'react';
import {
  PARTICLE_COLLISION_MODE,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../../../../../editor/core/ParticleTypes';
import { useEditorApp } from '../../../../EditorAppContext';
import { useWindRevision } from '../../../../hooks/useEditorState';
import { PanelCard } from '../../../../components/inputs/PanelCard';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../../components/inputs/propertyResetUtils';
import { SliderInput } from '../../../../components/inputs/SliderInput';
import styles from './InspectorParticleSection.module.css';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());

export interface InspectorParticlePhysicsTabProps {
  targetId: string;
  state: ParticleEmitterSnapshot;
  isLocked: boolean;
  onChange: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticlePhysicsTab({
  targetId,
  state,
  isLocked,
  onChange,
}: InspectorParticlePhysicsTabProps) {
  const app = useEditorApp();
  const windRevision = useWindRevision();
  const globalWindEnabled = useMemo(() => {
    void windRevision;
    return app.getWindState().enabled;
  }, [app, windRevision]);

  const turbulenceEnabled = state.curlNoiseStrength > 0.0001;
  const lastCurlStrengthRef = useRef(1.0);
  if (turbulenceEnabled) {
    lastCurlStrengthRef.current = state.curlNoiseStrength;
  }
  const collisionEnabled = state.collisionMode === PARTICLE_COLLISION_MODE.PLANE;

  return (
    <>
      <PanelCard
        storageKey="inspector.particle.turbulence"
        title="Turbulence"
        defaultOpen={false}
        toggleChecked={turbulenceEnabled}
        toggleDisabled={isLocked}
        toggleAriaLabel="Toggle Turbulence"
        onToggle={(enabled) =>
          onChange({ curlNoiseStrength: enabled ? lastCurlStrengthRef.current : 0 })
        }
        meta={turbulenceEnabled ? state.curlNoiseStrength.toFixed(1) : 'Off'}
      >
        <PropertyRow
          label="Strength"
          isModified={isNumberModified(state.curlNoiseStrength, DEFAULT_PARTICLE.curlNoiseStrength)}
          onReset={() => onChange({ curlNoiseStrength: 1.0 })}
        >
          <SliderInput
            value={state.curlNoiseStrength}
            min={0.05}
            max={10}
            hardMin={0.01}
            hardMax={50}
            step={0.05}
            precision={2}
            disabled={isLocked}
            mergeKeyPrefix={`particle:${targetId}:curlStr`}
            onChange={(curlNoiseStrength, mergeKey) =>
              onChange({ curlNoiseStrength: Math.max(0.01, curlNoiseStrength) }, mergeKey)
            }
          />
        </PropertyRow>
        <PropertyRow
          label="Scale"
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
            onChange={(curlNoiseFrequency, mergeKey) => onChange({ curlNoiseFrequency }, mergeKey)}
          />
        </PropertyRow>
        <PropertyRow
          label="Speed"
          isModified={isNumberModified(
            state.curlNoiseScrollSpeed,
            DEFAULT_PARTICLE.curlNoiseScrollSpeed
          )}
          onReset={() => onChange({ curlNoiseScrollSpeed: DEFAULT_PARTICLE.curlNoiseScrollSpeed })}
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
      </PanelCard>

      <PanelCard
        storageKey="inspector.particle.wind"
        title="Wind"
        defaultOpen={false}
        toggleChecked={state.useWind}
        toggleDisabled={isLocked}
        toggleAriaLabel="Toggle Wind"
        onToggle={(useWind) => onChange({ useWind })}
        meta={
          !state.useWind
            ? 'Off'
            : globalWindEnabled
              ? `${state.windMultiplier.toFixed(1)}×`
              : 'Global Off'
        }
      >
        <PropertyRow
          label="Influence"
          isModified={isNumberModified(state.windMultiplier, DEFAULT_PARTICLE.windMultiplier)}
          onReset={() => onChange({ windMultiplier: DEFAULT_PARTICLE.windMultiplier })}
          disabledReason={!globalWindEnabled ? 'Requires Wind enabled in Environment' : undefined}
        >
          <SliderInput
            value={state.windMultiplier}
            min={0}
            max={10}
            hardMax={50}
            step={0.05}
            precision={2}
            disabled={isLocked || !globalWindEnabled}
            mergeKeyPrefix={`particle:${targetId}:windMul`}
            onChange={(windMultiplier, mergeKey) => onChange({ windMultiplier }, mergeKey)}
          />
        </PropertyRow>
        {globalWindEnabled ? (
          <div className={styles.hintBadge}>
            Driven by Environment → Wind direction &amp; strength
          </div>
        ) : (
          <div className={styles.windWarningRow}>
            <span className={styles.windWarningText}>
              Environment Wind is currently disabled.
            </span>
            <button
              type="button"
              className={styles.windEnableBtn}
              disabled={isLocked}
              onClick={() => app.setWindState({ enabled: true })}
            >
              Enable
            </button>
          </div>
        )}
      </PanelCard>

      <PanelCard
        storageKey="inspector.particle.collision"
        title="Floor Collision"
        defaultOpen={false}
        toggleChecked={collisionEnabled}
        toggleDisabled={isLocked}
        toggleAriaLabel="Toggle Floor Collision"
        onToggle={(enabled) =>
          onChange({
            collisionMode: enabled ? PARTICLE_COLLISION_MODE.PLANE : PARTICLE_COLLISION_MODE.NONE,
          })
        }
        meta={collisionEnabled ? `Y=${state.collisionPlaneY.toFixed(1)}m` : 'Off'}
      >
        <PropertyRow
          label="Floor Height"
          isModified={isNumberModified(state.collisionPlaneY, DEFAULT_PARTICLE.collisionPlaneY)}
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
            onChange={(collisionPlaneY, mergeKey) => onChange({ collisionPlaneY }, mergeKey)}
          />
        </PropertyRow>
        <PropertyRow
          label="Bounce"
          isModified={isNumberModified(state.collisionBounce, DEFAULT_PARTICLE.collisionBounce)}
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
            onChange={(collisionBounce, mergeKey) => onChange({ collisionBounce }, mergeKey)}
          />
        </PropertyRow>
        <PropertyRow
          label="Friction"
          isModified={isNumberModified(
            state.collisionFriction,
            DEFAULT_PARTICLE.collisionFriction
          )}
          onReset={() => onChange({ collisionFriction: DEFAULT_PARTICLE.collisionFriction })}
        >
          <SliderInput
            value={state.collisionFriction}
            min={0}
            max={1}
            step={0.01}
            precision={2}
            disabled={isLocked}
            mergeKeyPrefix={`particle:${targetId}:colFric`}
            onChange={(collisionFriction, mergeKey) => onChange({ collisionFriction }, mergeKey)}
          />
        </PropertyRow>
        <PropertyRow
          label="Energy Loss"
          isModified={isNumberModified(
            state.collisionLifeLoss,
            DEFAULT_PARTICLE.collisionLifeLoss
          )}
          onReset={() => onChange({ collisionLifeLoss: DEFAULT_PARTICLE.collisionLifeLoss })}
        >
          <SliderInput
            value={state.collisionLifeLoss}
            min={0}
            max={1}
            step={0.01}
            precision={2}
            disabled={isLocked}
            mergeKeyPrefix={`particle:${targetId}:colLoss`}
            onChange={(collisionLifeLoss, mergeKey) => onChange({ collisionLifeLoss }, mergeKey)}
          />
        </PropertyRow>
      </PanelCard>
    </>
  );
}
