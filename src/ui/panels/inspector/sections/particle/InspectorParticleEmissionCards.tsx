import { ICON_SIZE } from '../../../../iconSizes';
import { Box, CircleDot, Cone, Cylinder, Disc, Globe, Pyramid } from 'lucide-react';
import {
  PARTICLE_SHAPE_TYPE,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
  type ParticleShapeType,
} from '../../../../../editor/core/ParticleTypes';
import { NumberScrubber } from '../../../../components/inputs/NumberScrubber';
import { PanelCard } from '../../../../components/inputs/PanelCard';
import { PropertyDivider } from '../../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../../components/inputs/SelectInput';
import { SliderInput } from '../../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../../components/inputs/ToggleInput';
import { MESH_PRIMITIVE_OPTIONS } from './InspectorParticleRenderingCard';
import styles from './InspectorParticleSection.module.css';

const DEFAULT_PARTICLE = Object.freeze(createDefaultParticleEmitterSnapshot());

const HEMISPHERE_ICON = (
  <svg
    width={ICON_SIZE.SM} height={ICON_SIZE.SM}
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
  { value: PARTICLE_SHAPE_TYPE.POINT, label: 'Point', icon: <CircleDot size={ICON_SIZE.SM} /> },
  { value: PARTICLE_SHAPE_TYPE.BOX, label: 'Box', icon: <Box size={ICON_SIZE.SM} /> },
  { value: PARTICLE_SHAPE_TYPE.SPHERE, label: 'Sphere', icon: <Globe size={ICON_SIZE.SM} /> },
  { value: PARTICLE_SHAPE_TYPE.HEMISPHERE, label: 'Hemisphere', icon: HEMISPHERE_ICON },
  { value: PARTICLE_SHAPE_TYPE.CONE, label: 'Cone', icon: <Cone size={ICON_SIZE.SM} /> },
  { value: PARTICLE_SHAPE_TYPE.CIRCLE, label: 'Circle / Ring', icon: <Disc size={ICON_SIZE.SM} /> },
  { value: PARTICLE_SHAPE_TYPE.CYLINDER, label: 'Cylinder', icon: <Cylinder size={ICON_SIZE.SM} /> },
  { value: PARTICLE_SHAPE_TYPE.MESH, label: 'Mesh Surface', icon: <Pyramid size={ICON_SIZE.SM} /> },
];

export interface InspectorParticleEmissionCardsProps {
  targetId: string;
  state: ParticleEmitterSnapshot;
  isLocked: boolean;
  onChange: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticleEmissionCards({
  targetId,
  state,
  isLocked,
  onChange,
}: InspectorParticleEmissionCardsProps) {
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

  const shapeLabel =
    SHAPE_TYPE_OPTIONS.find((opt) => opt.value === state.shapeType)?.label ?? state.shapeType;

  return (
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
        meta={shapeLabel}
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
      </PanelCard>
    </>
  );
}
