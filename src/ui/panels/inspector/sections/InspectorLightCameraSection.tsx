import { useMemo } from 'react';
import {
  createDefaultLightSnapshot,
  type LightSnapshot,
} from '../../../../editor/core/LookDevTypes';
import {
  createDefaultCameraSnapshot,
  type CameraSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { LightKelvinPresets } from '../../../components/LightKelvinPresets';
import {
  POINT_LIGHT_PRESETS,
  SPOT_LIGHT_PRESETS,
  detectMatchingLightPresetId,
} from '../../../components/lightDiagramMath';
import { PointFalloffDiagram } from '../../../components/PointFalloffDiagram';
import { PropertyRow } from '../../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { SpotConeDiagram } from '../../../components/SpotConeDiagram';
import { SunDirectionDials } from '../../../components/SunDirectionDials';
import { SunTimeOfDayControl } from '../../../components/SunTimeOfDayControl';
import { ToggleInput } from '../../../components/ToggleInput';
import { usePresetRevision } from '../../../hooks/usePresetRevision';
import styles from '../InspectorPanel.module.css';

const CAMERA_PROJECTION_OPTIONS: SelectOption<'perspective' | 'orthographic'>[] = [
  { value: 'perspective', label: 'Perspective' },
  { value: 'orthographic', label: 'Orthographic' },
];

const DEFAULT_CAMERA = Object.freeze(createDefaultCameraSnapshot());
const DEFAULT_LIGHTS = Object.freeze({
  directionalLight: Object.freeze(createDefaultLightSnapshot('directionalLight')),
  pointLight: Object.freeze(createDefaultLightSnapshot('pointLight')),
  spotLight: Object.freeze(createDefaultLightSnapshot('spotLight')),
});

const LIGHT_SECTION_TITLE: Record<LightSnapshot['kind'], string> = Object.freeze({
  directionalLight: 'Directional Light',
  pointLight: 'Point Light',
  spotLight: 'Spot Light',
});

interface InspectorLightSectionProps {
  targetId: string;
  lightState: LightSnapshot;
  isLocked: boolean;
  onUpdateLight: (patch: Partial<LightSnapshot>, mergeKey?: string) => void;
}

export function InspectorLightSection({
  targetId,
  lightState,
  isLocked,
  onUpdateLight,
}: InspectorLightSectionProps) {
  const presetRevision = usePresetRevision();
  const defaultLight = DEFAULT_LIGHTS[lightState.kind];
  const matchedPresetId =
    lightState.kind === 'directionalLight' ? '' : detectMatchingLightPresetId(lightState);

  const presetOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    const list =
      lightState.kind === 'spotLight' ? SPOT_LIGHT_PRESETS : POINT_LIGHT_PRESETS;
    return [
      { value: '', label: 'Custom' },
      ...list.map((p) => ({ value: p.id, label: p.label })),
    ];
  }, [lightState.kind, presetRevision]);

  const handleSelectLightPreset = (presetId: string) => {
    if (!presetId) return;
    if (lightState.kind === 'pointLight') {
      const found = POINT_LIGHT_PRESETS.find((p) => p.id === presetId);
      if (found) onUpdateLight(found.patch);
    } else if (lightState.kind === 'spotLight') {
      const found = SPOT_LIGHT_PRESETS.find((p) => p.id === presetId);
      if (found) onUpdateLight(found.patch);
    }
  };

  return (
    <CollapsibleSection title={LIGHT_SECTION_TITLE[lightState.kind]} defaultOpen={true}>
      {lightState.kind !== 'directionalLight' ? (
        <PropertyRow label="Preset">
          <SelectInput
            variant="field"
            disabled={isLocked}
            value={matchedPresetId}
            options={presetOptions}
            ariaLabel="Light Look Preset"
            dataTestId="light-preset-select"
            onChange={handleSelectLightPreset}
          />
        </PropertyRow>
      ) : null}
      <PropertyRow
        label="Color"
        isModified={isHexColorModified(lightState.colorHex, defaultLight.colorHex)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLight({ colorHex: defaultLight.colorHex })}
      >
        <ColorInput
          value={lightState.colorHex}
          disabled={isLocked}
          mergeKeyPrefix={`light-color-${targetId}`}
          ariaLabel="Light Color"
          onChange={(hex, mk) => onUpdateLight({ colorHex: hex }, mk)}
        />
      </PropertyRow>
      <LightKelvinPresets
        colorHex={lightState.colorHex}
        disabled={isLocked}
        mergeKeyPrefix={`light-kelvin-${targetId}`}
        onSelectColor={(hex, mk) => onUpdateLight({ colorHex: hex }, mk)}
      />
      <PropertyRow
        label={lightState.kind === 'directionalLight' ? 'Lux' : 'Lumen'}
        isModified={isNumberModified(lightState.intensity, defaultLight.intensity)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLight({ intensity: defaultLight.intensity })}
      >
        <SliderInput
          value={lightState.intensity}
          min={0}
          max={lightState.kind === 'directionalLight' ? 200000 : 10000}
          hardMax={lightState.kind === 'directionalLight' ? 10000000 : 1000000}
          step={lightState.kind === 'directionalLight' ? 500 : 25}
          precision={0}
          unit={lightState.kind === 'directionalLight' ? 'lx' : 'lm'}
          disabled={isLocked}
          mergeKeyPrefix={`light-int-${targetId}`}
          ariaLabel="Light Intensity"
          onChange={(val, mk) => onUpdateLight({ intensity: val }, mk)}
        />
      </PropertyRow>
      {lightState.kind === 'directionalLight' ? (
        <>
          <SunTimeOfDayControl
            azimuth={lightState.azimuth}
            elevation={lightState.elevation}
            disabled={isLocked}
            mergeKeyPrefix={`light-tod-${targetId}`}
            testIdPrefix="inspector-sun-tod"
            onChangeSun={(patch, mk) => onUpdateLight(patch, mk)}
          />
          <SunDirectionDials
            azimuth={lightState.azimuth}
            elevation={lightState.elevation}
            defaultAzimuth={defaultLight.azimuth}
            defaultElevation={defaultLight.elevation}
            disabled={isLocked}
            azimuthMergeKeyPrefix={`light-azim-${targetId}`}
            elevationMergeKeyPrefix={`light-elev-${targetId}`}
            onChangeAzimuth={(deg, mk) => onUpdateLight({ azimuth: deg }, mk)}
            onChangeElevation={(val, mk) => onUpdateLight({ elevation: val }, mk)}
            onResetAzimuth={() => onUpdateLight({ azimuth: defaultLight.azimuth })}
            onResetElevation={() => onUpdateLight({ elevation: defaultLight.elevation })}
          />
        </>
      ) : (
        <>
          {lightState.kind === 'pointLight' ? (
            <PointFalloffDiagram
              colorHex={lightState.colorHex}
              radius={lightState.radius}
              intensity={lightState.intensity}
              defaultRadius={defaultLight.radius}
              disabled={isLocked}
              mergeKeyPrefix={`light-rad-${targetId}`}
              onChangeRadius={(val, mk) => onUpdateLight({ radius: val }, mk)}
              onResetRadius={() => onUpdateLight({ radius: defaultLight.radius })}
            />
          ) : null}
          <PropertyRow
            label="Radius"
            isModified={isNumberModified(lightState.radius, defaultLight.radius)}
            resetDisabled={isLocked}
            onReset={() => onUpdateLight({ radius: defaultLight.radius })}
          >
            <SliderInput
              value={lightState.radius}
              min={0.5}
              max={30}
              hardMax={1000}
              step={0.2}
              precision={1}
              unit="m"
              disabled={isLocked}
              mergeKeyPrefix={`light-rad-${targetId}`}
              ariaLabel="Light Radius"
              onChange={(val, mk) => onUpdateLight({ radius: val }, mk)}
            />
          </PropertyRow>
        </>
      )}
      {lightState.kind === 'spotLight' ? (
        <>
          <SpotConeDiagram
            colorHex={lightState.colorHex}
            radius={lightState.radius}
            innerCutoff={lightState.innerCutoff}
            outerCutoff={lightState.outerCutoff}
            defaultInnerCutoff={defaultLight.innerCutoff}
            defaultOuterCutoff={defaultLight.outerCutoff}
            disabled={isLocked}
            mergeKeyPrefix={`light-cone-${targetId}`}
            onChangeCutoffs={(patch, mk) => onUpdateLight(patch, mk)}
            onResetCutoffs={() =>
              onUpdateLight({
                innerCutoff: defaultLight.innerCutoff,
                outerCutoff: defaultLight.outerCutoff,
              })
            }
          />
          <PropertyRow
            label="Inner Cut"
            isModified={isNumberModified(lightState.innerCutoff, defaultLight.innerCutoff)}
            resetDisabled={isLocked}
            onReset={() =>
              onUpdateLight({
                innerCutoff: defaultLight.innerCutoff,
                outerCutoff: Math.max(defaultLight.innerCutoff, lightState.outerCutoff),
              })
            }
          >
            <SliderInput
              value={lightState.innerCutoff}
              min={1}
              max={85}
              step={1}
              precision={0}
              unit="°"
              disabled={isLocked}
              mergeKeyPrefix={`light-in-${targetId}`}
              ariaLabel="Spot Inner Cutoff"
              onChange={(val, mk) =>
                onUpdateLight(
                  {
                    innerCutoff: val,
                    outerCutoff: Math.max(val, lightState.outerCutoff),
                  },
                  mk
                )
              }
            />
          </PropertyRow>
          <PropertyRow
            label="Outer Cut"
            isModified={isNumberModified(lightState.outerCutoff, defaultLight.outerCutoff)}
            resetDisabled={isLocked}
            onReset={() =>
              onUpdateLight({
                outerCutoff: Math.max(lightState.innerCutoff, defaultLight.outerCutoff),
              })
            }
          >
            <SliderInput
              value={lightState.outerCutoff}
              min={1}
              max={89}
              step={1}
              precision={0}
              unit="°"
              disabled={isLocked}
              mergeKeyPrefix={`light-out-${targetId}`}
              ariaLabel="Spot Outer Cutoff"
              onChange={(val, mk) =>
                onUpdateLight(
                  {
                    outerCutoff: Math.max(lightState.innerCutoff, val),
                  },
                  mk
                )
              }
            />
          </PropertyRow>
        </>
      ) : null}
      <PropertyRow
        label="Debug Gizmo"
        isModified={lightState.enableDebugger !== defaultLight.enableDebugger}
        resetDisabled={isLocked}
        onReset={() => onUpdateLight({ enableDebugger: defaultLight.enableDebugger })}
      >
        <ToggleInput
          checked={lightState.enableDebugger}
          disabled={isLocked}
          label={lightState.enableDebugger ? 'Always Show' : 'Selected Only'}
          ariaLabel="Toggle Light Debug Gizmo"
          onChange={(checked) => onUpdateLight({ enableDebugger: checked })}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}

interface InspectorCameraSectionProps {
  targetId: string;
  cameraState: CameraSnapshot;
  isLocked: boolean;
  isPipActive: boolean;
  onUpdateCamera: (patch: Partial<CameraSnapshot>, mergeKey?: string) => void;
  onTogglePip: () => void;
}

export function InspectorCameraSection({
  targetId,
  cameraState,
  isLocked,
  isPipActive,
  onUpdateCamera,
  onTogglePip,
}: InspectorCameraSectionProps) {
  return (
    <CollapsibleSection title="Camera" defaultOpen={true}>
      <PropertyRow
        label="Projection"
        isModified={cameraState.projection !== DEFAULT_CAMERA.projection}
        resetDisabled={isLocked}
        onReset={() => onUpdateCamera({ projection: DEFAULT_CAMERA.projection })}
      >
        <SelectInput
          variant="field"
          disabled={isLocked}
          value={cameraState.projection}
          options={CAMERA_PROJECTION_OPTIONS}
          ariaLabel="Camera Projection"
          onChange={(nextProjection) => {
            onUpdateCamera({ projection: nextProjection });
          }}
        />
      </PropertyRow>
      {cameraState.projection === 'perspective' ? (
        <PropertyRow
          label="FOV"
          isModified={isNumberModified(cameraState.fov, DEFAULT_CAMERA.fov)}
          resetDisabled={isLocked}
          onReset={() => onUpdateCamera({ fov: DEFAULT_CAMERA.fov })}
        >
          <SliderInput
            value={cameraState.fov}
            min={15}
            max={120}
            step={1}
            precision={0}
            unit="°"
            disabled={isLocked}
            mergeKeyPrefix={`cam-fov-${targetId}`}
            ariaLabel="Camera FOV"
            onChange={(val, mk) => onUpdateCamera({ fov: val }, mk)}
          />
        </PropertyRow>
      ) : (
        <PropertyRow
          label="Ortho Zoom"
          isModified={isNumberModified(cameraState.orthoZoom, DEFAULT_CAMERA.orthoZoom)}
          resetDisabled={isLocked}
          onReset={() => onUpdateCamera({ orthoZoom: DEFAULT_CAMERA.orthoZoom })}
        >
          <SliderInput
            value={cameraState.orthoZoom}
            min={0.1}
            max={10}
            step={0.1}
            precision={2}
            disabled={isLocked}
            mergeKeyPrefix={`cam-zoom-${targetId}`}
            ariaLabel="Orthographic Zoom"
            onChange={(val, mk) => onUpdateCamera({ orthoZoom: val }, mk)}
          />
        </PropertyRow>
      )}
      <PropertyRow
        label="Near"
        isModified={isNumberModified(cameraState.near, DEFAULT_CAMERA.near)}
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateCamera({
            near: DEFAULT_CAMERA.near,
            far: Math.max(DEFAULT_CAMERA.near + 0.1, cameraState.far),
          })
        }
      >
        <SliderInput
          value={cameraState.near}
          min={0.01}
          max={10}
          step={0.05}
          precision={2}
          disabled={isLocked}
          mergeKeyPrefix={`cam-near-${targetId}`}
          ariaLabel="Camera Near"
          onChange={(val, mk) =>
            onUpdateCamera({ near: val, far: Math.max(val + 0.1, cameraState.far) }, mk)
          }
        />
      </PropertyRow>
      <PropertyRow
        label="Far"
        isModified={isNumberModified(cameraState.far, DEFAULT_CAMERA.far)}
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateCamera({
            far: Math.max(cameraState.near + 0.1, DEFAULT_CAMERA.far),
          })
        }
      >
        <SliderInput
          value={cameraState.far}
          min={1}
          max={5000}
          hardMax={100000}
          step={10}
          precision={0}
          disabled={isLocked}
          mergeKeyPrefix={`cam-far-${targetId}`}
          ariaLabel="Camera Far"
          onChange={(val, mk) =>
            onUpdateCamera({ far: Math.max(cameraState.near + 0.1, val) }, mk)
          }
        />
      </PropertyRow>
      <PropertyRow
        label="Debug Gizmo"
        isModified={cameraState.enableDebugger !== DEFAULT_CAMERA.enableDebugger}
        resetDisabled={isLocked}
        onReset={() => onUpdateCamera({ enableDebugger: DEFAULT_CAMERA.enableDebugger })}
      >
        <ToggleInput
          checked={cameraState.enableDebugger}
          disabled={isLocked}
          label={cameraState.enableDebugger ? 'Always Show' : 'Selected Only'}
          ariaLabel="Toggle Camera Debug Gizmo"
          onChange={(checked) => onUpdateCamera({ enableDebugger: checked })}
        />
      </PropertyRow>
      <PropertyRow label="Preview">
        <button
          type="button"
          className={
            isPipActive
              ? `${styles.actionButton} ${styles.actionButtonActive}`
              : styles.actionButton
          }
          onClick={onTogglePip}
        >
          {isPipActive ? 'Stop PIP Preview' : 'Preview in PIP'}
        </button>
      </PropertyRow>
    </CollapsibleSection>
  );
}
