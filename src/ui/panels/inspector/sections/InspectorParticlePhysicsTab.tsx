import {
  PARTICLE_COLLISION_MODE,
  createDefaultParticleEmitterSnapshot,
  type ParticleCollisionMode,
  type ParticleEmitterSnapshot,
} from '../../../../editor/core/ParticleTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PropertyDivider } from '../../../components/PropertyDivider';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/SegmentedControl';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from './InspectorParticleSection.module.css';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());

const COLLISION_MODE_OPTIONS: SegmentedOption<ParticleCollisionMode>[] = [
  { value: PARTICLE_COLLISION_MODE.NONE, label: 'None' },
  { value: PARTICLE_COLLISION_MODE.PLANE, label: 'Floor Plane' },
];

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
  return (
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
      </CollapsibleSection>

      <CollapsibleSection
        storageKey="inspector.particle.forces"
        title="Turbulence & Wind"
        defaultOpen
        badge={state.curlNoiseStrength > 0 || state.useWind ? 'Active' : undefined}
      >
        <PropertyRow
          label="Curl Strength"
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
          label="Curl Freq"
          isModified={isNumberModified(
            state.curlNoiseFrequency,
            DEFAULT_PARTICLE.curlNoiseFrequency
          )}
          resetDisabled={isLocked || state.curlNoiseStrength <= 0.0001}
          disabledReason={
            state.curlNoiseStrength <= 0.0001 ? 'Requires Curl Strength > 0' : null
          }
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
          label="Curl Scroll"
          isModified={isNumberModified(
            state.curlNoiseScrollSpeed,
            DEFAULT_PARTICLE.curlNoiseScrollSpeed
          )}
          resetDisabled={isLocked || state.curlNoiseStrength <= 0.0001}
          disabledReason={
            state.curlNoiseStrength <= 0.0001 ? 'Requires Curl Strength > 0' : null
          }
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
        <PropertyDivider />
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
                onChange={(collisionLifeLoss, mergeKey) =>
                  onChange({ collisionLifeLoss }, mergeKey)
                }
              />
            </PropertyRow>
          </>
        )}
      </CollapsibleSection>
    </>
  );
}
