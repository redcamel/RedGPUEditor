import {
  PARTICLE_COLLISION_MODE,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../../../../editor/core/ParticleTypes';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PanelCard } from '../../../components/PanelCard';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SliderInput } from '../../../components/SliderInput';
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
  const turbulenceEnabled = state.curlNoiseStrength > 0.0001;
  const collisionEnabled = state.collisionMode === PARTICLE_COLLISION_MODE.PLANE;

  return (
    <>
      <PanelCard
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
        storageKey="inspector.particle.turbulence"
        title="Turbulence"
        defaultOpen={false}
        toggleChecked={turbulenceEnabled}
        toggleDisabled={isLocked}
        toggleAriaLabel="Toggle Turbulence"
        onToggle={(enabled) => onChange({ curlNoiseStrength: enabled ? 1.0 : 0 })}
        meta={turbulenceEnabled ? state.curlNoiseStrength.toFixed(1) : 'Off'}
      >
        <PropertyRow
          label="Strength"
          isModified={isNumberModified(state.curlNoiseStrength, DEFAULT_PARTICLE.curlNoiseStrength)}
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
            onChange={(curlNoiseStrength, mergeKey) => onChange({ curlNoiseStrength }, mergeKey)}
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
        title="Scene Wind"
        defaultOpen={false}
        toggleChecked={state.useWind}
        toggleDisabled={isLocked}
        toggleAriaLabel="Toggle Scene Wind"
        onToggle={(useWind) => onChange({ useWind })}
        meta={state.useWind ? `${state.windMultiplier.toFixed(1)}×` : 'Off'}
      >
        <PropertyRow
          label="Influence"
          isModified={isNumberModified(state.windMultiplier, DEFAULT_PARTICLE.windMultiplier)}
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
