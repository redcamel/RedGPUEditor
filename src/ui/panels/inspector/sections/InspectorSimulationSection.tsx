import {
  PHYSICS_BODY_MODE,
  PHYSICS_COLLIDER_SHAPE,
  type LakeSnapshot,
  type ParticleEmitterSnapshot,
  type PhysicsBodyMode,
  type PhysicsBodySnapshot,
  type PhysicsColliderShape,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';

const PHYSICS_BODY_MODE_OPTIONS: SelectOption<PhysicsBodyMode>[] = [
  { value: PHYSICS_BODY_MODE.DYNAMIC, label: 'Dynamic' },
  { value: PHYSICS_BODY_MODE.STATIC, label: 'Static' },
  { value: PHYSICS_BODY_MODE.KINEMATIC, label: 'Kinematic' },
];

const PHYSICS_COLLIDER_SHAPE_OPTIONS: SelectOption<PhysicsColliderShape>[] = [
  { value: PHYSICS_COLLIDER_SHAPE.BOX, label: 'Box' },
  { value: PHYSICS_COLLIDER_SHAPE.SPHERE, label: 'Sphere' },
  { value: PHYSICS_COLLIDER_SHAPE.CAPSULE, label: 'Capsule' },
  { value: PHYSICS_COLLIDER_SHAPE.CYLINDER, label: 'Cylinder' },
];

interface InspectorPhysicsSectionProps {
  targetId: string;
  physicsState: PhysicsBodySnapshot;
  isLocked: boolean;
  onUpdatePhysics: (patch: Partial<PhysicsBodySnapshot>, mergeKey?: string) => void;
}

export function InspectorPhysicsSection({
  targetId,
  physicsState,
  isLocked,
  onUpdatePhysics,
}: InspectorPhysicsSectionProps) {
  return (
    <CollapsibleSection title="Physics (Rapier)" defaultOpen={physicsState.enabled}>
      <PropertyRow label="Enabled">
        <ToggleInput
          checked={physicsState.enabled}
          disabled={isLocked}
          label={physicsState.enabled ? 'Enabled' : 'Disabled'}
          ariaLabel="Toggle Physics Body"
          onChange={(checked) => onUpdatePhysics({ enabled: checked })}
        />
      </PropertyRow>
      {physicsState.enabled ? (
        <>
          <PropertyRow label="Body Type">
            <SelectInput
              variant="field"
              disabled={isLocked}
              value={physicsState.bodyType}
              options={PHYSICS_BODY_MODE_OPTIONS}
              ariaLabel="Physics Body Type"
              onChange={(nextBodyType) => onUpdatePhysics({ bodyType: nextBodyType })}
            />
          </PropertyRow>
          <PropertyRow label="Collider">
            <SelectInput
              variant="field"
              disabled={isLocked}
              value={physicsState.shape}
              options={PHYSICS_COLLIDER_SHAPE_OPTIONS}
              ariaLabel="Physics Collider Shape"
              onChange={(nextShape) => onUpdatePhysics({ shape: nextShape })}
            />
          </PropertyRow>
          <PropertyRow label="Mass">
            <SliderInput
              value={physicsState.mass}
              min={0.1}
              max={50}
              step={0.1}
              disabled={isLocked}
              mergeKeyPrefix={`phys-mass-${targetId}`}
              ariaLabel="Physics Mass"
              onChange={(val, mk) => onUpdatePhysics({ mass: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Friction">
            <SliderInput
              value={physicsState.friction}
              min={0}
              max={1}
              step={0.05}
              disabled={isLocked}
              mergeKeyPrefix={`phys-fric-${targetId}`}
              ariaLabel="Physics Friction"
              onChange={(val, mk) => onUpdatePhysics({ friction: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Restitution">
            <SliderInput
              value={physicsState.restitution}
              min={0}
              max={1}
              step={0.05}
              disabled={isLocked}
              mergeKeyPrefix={`phys-rest-${targetId}`}
              ariaLabel="Physics Restitution"
              onChange={(val, mk) => onUpdatePhysics({ restitution: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Sensor">
            <ToggleInput
              checked={physicsState.isSensor}
              disabled={isLocked}
              label={physicsState.isSensor ? 'Trigger Only' : 'Solid'}
              ariaLabel="Physics Is Sensor"
              onChange={(checked) => onUpdatePhysics({ isSensor: checked })}
            />
          </PropertyRow>
        </>
      ) : null}
    </CollapsibleSection>
  );
}

interface InspectorParticleSectionProps {
  targetId: string;
  particleState: ParticleEmitterSnapshot;
  isLocked: boolean;
  onUpdateParticle: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticleSection({
  targetId,
  particleState,
  isLocked,
  onUpdateParticle,
}: InspectorParticleSectionProps) {
  return (
    <CollapsibleSection title="Particle Emitter" defaultOpen={true}>
      <PropertyRow label="Count">
        <SliderInput
          value={particleState.particleNum}
          min={10}
          max={10000}
          step={50}
          precision={0}
          disabled={isLocked}
          mergeKeyPrefix={`part-num-${targetId}`}
          ariaLabel="Particle Count"
          onChange={(val, mk) => onUpdateParticle({ particleNum: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Min Life">
        <SliderInput
          value={particleState.minLife}
          min={0.1}
          max={10}
          step={0.1}
          unit="s"
          disabled={isLocked}
          mergeKeyPrefix={`part-minl-${targetId}`}
          ariaLabel="Particle Min Life"
          onChange={(val, mk) =>
            onUpdateParticle(
              { minLife: val, maxLife: Math.max(val, particleState.maxLife) },
              mk
            )
          }
        />
      </PropertyRow>
      <PropertyRow label="Max Life">
        <SliderInput
          value={particleState.maxLife}
          min={0.1}
          max={10}
          step={0.1}
          unit="s"
          disabled={isLocked}
          mergeKeyPrefix={`part-maxl-${targetId}`}
          ariaLabel="Particle Max Life"
          onChange={(val, mk) =>
            onUpdateParticle({ maxLife: Math.max(particleState.minLife, val) }, mk)
          }
        />
      </PropertyRow>
      <PropertyRow label="Rise Height">
        <SliderInput
          value={particleState.maxEndY}
          min={0}
          max={20}
          step={0.25}
          disabled={isLocked}
          mergeKeyPrefix={`part-ey-${targetId}`}
          ariaLabel="Particle Rise Height"
          onChange={(val, mk) =>
            onUpdateParticle(
              { minEndY: Math.min(particleState.minEndY, val), maxEndY: val },
              mk
            )
          }
        />
      </PropertyRow>
      <PropertyRow label="Billboard">
        <ToggleInput
          checked={particleState.useBillboard}
          disabled={isLocked}
          label={particleState.useBillboard ? 'Camera Facing' : 'World Aligned'}
          ariaLabel="Particle Billboard"
          onChange={(checked) => onUpdateParticle({ useBillboard: checked })}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}

interface InspectorLakeSectionProps {
  targetId: string;
  lakeState: LakeSnapshot;
  isLocked: boolean;
  onUpdateLake: (patch: Partial<LakeSnapshot>, mergeKey?: string) => void;
}

export function InspectorLakeSection({
  targetId,
  lakeState,
  isLocked,
  onUpdateLake,
}: InspectorLakeSectionProps) {
  return (
    <CollapsibleSection title="Water (Lake)" defaultOpen={true}>
      <PropertyRow label="Shallow Color">
        <ColorInput
          value={lakeState.baseColorHex}
          disabled={isLocked}
          mergeKeyPrefix={`lake-base-${targetId}`}
          ariaLabel="Lake Shallow Color"
          onChange={(hex, mk) => onUpdateLake({ baseColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Deep Color">
        <ColorInput
          value={lakeState.deepColorHex}
          disabled={isLocked}
          mergeKeyPrefix={`lake-deep-${targetId}`}
          ariaLabel="Lake Deep Color"
          onChange={(hex, mk) => onUpdateLake({ deepColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Wave Amp">
        <SliderInput
          value={lakeState.waveAmplitude}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`lake-amp-${targetId}`}
          ariaLabel="Lake Wave Amplitude"
          onChange={(val, mk) => onUpdateLake({ waveAmplitude: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Wavelength">
        <SliderInput
          value={lakeState.waveWavelength}
          min={0.5}
          max={30}
          step={0.5}
          disabled={isLocked}
          mergeKeyPrefix={`lake-len-${targetId}`}
          ariaLabel="Lake Wavelength"
          onChange={(val, mk) => onUpdateLake({ waveWavelength: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Opacity">
        <SliderInput
          value={lakeState.opacity}
          min={0.1}
          max={1}
          step={0.02}
          disabled={isLocked}
          mergeKeyPrefix={`lake-opac-${targetId}`}
          ariaLabel="Lake Opacity"
          onChange={(val, mk) => onUpdateLake({ opacity: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Flow Rate">
        <SliderInput
          value={lakeState.flowRateScale}
          min={0}
          max={0.2}
          step={0.005}
          precision={3}
          disabled={isLocked}
          mergeKeyPrefix={`lake-flow-${targetId}`}
          ariaLabel="Lake Flow Rate"
          onChange={(val, mk) => onUpdateLake({ flowRateScale: val }, mk)}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}
