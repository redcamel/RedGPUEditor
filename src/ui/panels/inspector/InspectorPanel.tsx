import { useEffect, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import {
  TONE_MAPPING_MODES,
  isLightNodeKind,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
  type ToneMappingModeValue,
} from '../../../editor/core/LookDevTypes';
import {
  NODE_KIND,
  isTextureTargetMetadata,
} from '../../../editor/core/PrimitiveTypes';
import {
  AA_MODE,
  type AAMode,
  type CameraSnapshot,
  type PostEffectSnapshot,
} from '../../../editor/core/RenderDiagnosticsTypes';
import {
  PHYSICS_BODY_MODE,
  PHYSICS_COLLIDER_SHAPE,
  type LakeSnapshot,
  type LandscapeSnapshot,
  type ParticleEmitterSnapshot,
  type PhysicsBodyMode,
  type PhysicsBodySnapshot,
  type PhysicsColliderShape,
  type WindSnapshot,
} from '../../../editor/core/RuntimeSimulationTypes';
import type { BatchTransformItem } from '../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';
import { AssetSlot } from '../../components/AssetSlot';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import { ColorInput } from '../../components/ColorInput';
import { MaterialPreviewSphere } from '../../components/MaterialPreviewSphere';
import { PropertyRow } from '../../components/PropertyRow';
import { SliderInput } from '../../components/SliderInput';
import { ToggleInput } from '../../components/ToggleInput';
import { VectorInput } from '../../components/VectorInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  usePropertyRevision,
  useSceneRevision,
  useSelectedIds,
  useViewportConfig,
} from '../../hooks/useEditorState';
import styles from './InspectorPanel.module.css';

const TONE_MAPPING_LABELS: Array<{ value: ToneMappingModeValue; label: string }> = [
  { value: TONE_MAPPING_MODES.ACES_FILMIC_HILL, label: 'ACES Filmic (Hill)' },
  { value: TONE_MAPPING_MODES.ACES_FILMIC_NARKOWICZ, label: 'ACES Filmic (Narkowicz)' },
  { value: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL, label: 'Khronos PBR Neutral' },
  { value: TONE_MAPPING_MODES.LINEAR, label: 'Linear' },
];

export function InspectorPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const targetId = selectedIds.length > 0 ? selectedIds[0] : null;
  const revision = usePropertyRevision(targetId);
  const assetsRevision = useAssetsRevision();
  const sceneRevision = useSceneRevision();

  const textureAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.TEXTURE);
  }, [app, assetsRevision]);

  const hdrAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.HDR);
  }, [app, assetsRevision]);

  const envState = useMemo(() => {
    void sceneRevision;
    return app.getEnvironmentState();
  }, [app, sceneRevision]);

  const postEffectState = useMemo(() => {
    void sceneRevision;
    return app.getPostEffectState();
  }, [app, sceneRevision]);

  const windState = useMemo(() => {
    void sceneRevision;
    return app.getWindState();
  }, [app, sceneRevision]);

  const landscapeState = useMemo(() => {
    void sceneRevision;
    return app.getLandscapeState();
  }, [app, sceneRevision]);

  const viewportConfig = useViewportConfig();

  const mesh = targetId ? app.idMap.getObject<RedGPU.Display.Mesh>(targetId) : null;
  const currentName = mesh ? mesh.name || '' : '';

  const [nameDraft, setNameDraft] = useState(currentName);
  const [isEditingName, setIsEditingName] = useState(false);
  const skipBlurNameRef = useRef(false);

  useEffect(() => {
    if (!isEditingName) {
      setNameDraft(currentName);
    }
  }, [currentName, targetId, revision, isEditingName]);

  const updateEnvironment = (
    patch: Partial<EnvironmentSnapshot>,
    mergeKey?: string
  ) => {
    app.setEnvironmentState(patch, mergeKey);
  };

  const updatePostEffect = (
    patch: Partial<PostEffectSnapshot>,
    mergeKey?: string
  ) => {
    app.setPostEffectState(patch, mergeKey);
  };

  const updateWind = (patch: Partial<WindSnapshot>, mergeKey?: string) => {
    app.setWindState(patch, mergeKey);
  };

  const updateLandscape = (patch: Partial<LandscapeSnapshot>, mergeKey?: string) => {
    app.setLandscapeState(patch, mergeKey);
  };

  const hasIbl = Boolean(app.environmentAssetId);

  const environmentSection = (
    <CollapsibleSection title="Scene Environment" defaultOpen={true}>
      <PropertyRow label="IBL (HDR)">
        <AssetSlot
          acceptKind={ASSET_KIND.HDR}
          assetId={app.environmentAssetId}
          assets={hdrAssets}
          placeholder="None (Drop HDR)"
          onChange={(assetId) => {
            app.applyEnvironmentAsset(assetId);
          }}
        />
      </PropertyRow>

      {hasIbl ? (
        <div className={styles.subGroup}>
          <div className={styles.subGroupTitle}>SkyBox</div>
          <PropertyRow label="Blur">
            <SliderInput
              value={envState.skyboxBlur}
              min={0}
              max={1}
              step={0.01}
              mergeKeyPrefix="env-skybox-blur"
              ariaLabel="SkyBox Blur"
              onChange={(val, mk) => updateEnvironment({ skyboxBlur: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Opacity">
            <SliderInput
              value={envState.skyboxOpacity}
              min={0}
              max={1}
              step={0.01}
              mergeKeyPrefix="env-skybox-opacity"
              ariaLabel="SkyBox Opacity"
              onChange={(val, mk) => updateEnvironment({ skyboxOpacity: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Intensity">
            <SliderInput
              value={envState.skyboxIntensity}
              min={0}
              max={3}
              step={0.05}
              mergeKeyPrefix="env-skybox-intensity"
              ariaLabel="SkyBox Intensity"
              onChange={(val, mk) => updateEnvironment({ skyboxIntensity: val }, mk)}
            />
          </PropertyRow>
        </div>
      ) : null}

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Atmosphere & Sky</div>
        <PropertyRow label="SkyAtmosphere">
          <ToggleInput
            checked={envState.useSkyAtmosphere}
            label={envState.useSkyAtmosphere ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle SkyAtmosphere"
            onChange={(checked) => updateEnvironment({ useSkyAtmosphere: checked })}
          />
        </PropertyRow>
        {envState.useSkyAtmosphere ? (
          <>
            <PropertyRow label="Cloud Cover">
              <SliderInput
                value={envState.cloudCoverage}
                min={0}
                max={1}
                step={0.01}
                mergeKeyPrefix="env-cloud-cov"
                ariaLabel="Cloud Coverage"
                onChange={(val, mk) => updateEnvironment({ cloudCoverage: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Cloud Density">
              <SliderInput
                value={envState.cloudDensity}
                min={0}
                max={1}
                step={0.01}
                mergeKeyPrefix="env-cloud-den"
                ariaLabel="Cloud Density"
                onChange={(val, mk) => updateEnvironment({ cloudDensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Sun Size">
              <SliderInput
                value={envState.sunSize}
                min={0.05}
                max={5}
                step={0.05}
                mergeKeyPrefix="env-sun-size"
                ariaLabel="Sun Size"
                onChange={(val, mk) => updateEnvironment({ sunSize: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Tone Mapping</div>
        <PropertyRow label="Mode">
          <select
            className={styles.selectInput}
            value={envState.toneMappingMode}
            aria-label="Tone Mapping Mode"
            onChange={(event) => {
              updateEnvironment({
                toneMappingMode: event.target.value as ToneMappingModeValue,
              });
            }}
          >
            {TONE_MAPPING_LABELS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </PropertyRow>
        <PropertyRow label="Contrast">
          <SliderInput
            value={envState.toneMappingContrast}
            min={0}
            max={2}
            step={0.02}
            mergeKeyPrefix="env-tm-contrast"
            ariaLabel="Tone Mapping Contrast"
            onChange={(val, mk) => updateEnvironment({ toneMappingContrast: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow label="Brightness">
          <SliderInput
            value={envState.toneMappingBrightness}
            min={-1}
            max={1}
            step={0.02}
            mergeKeyPrefix="env-tm-brightness"
            ariaLabel="Tone Mapping Brightness"
            onChange={(val, mk) => updateEnvironment({ toneMappingBrightness: val }, mk)}
          />
        </PropertyRow>
      </div>

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Ambient Light</div>
        <PropertyRow label="Color">
          <ColorInput
            value={envState.ambientColorHex}
            mergeKeyPrefix="env-ambient-color"
            ariaLabel="Ambient Light Color"
            onChange={(hex, mk) => updateEnvironment({ ambientColorHex: hex }, mk)}
          />
        </PropertyRow>
        <PropertyRow label="Lux">
          <SliderInput
            value={envState.ambientLux}
            min={0}
            max={500}
            step={1}
            precision={0}
            unit="lx"
            mergeKeyPrefix="env-ambient-lux"
            ariaLabel="Ambient Light Lux"
            onChange={(val, mk) => updateEnvironment({ ambientLux: val }, mk)}
          />
        </PropertyRow>
      </div>

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Shadows (CSM)</div>
        <PropertyRow label="Bias">
          <SliderInput
            value={envState.shadowBias}
            min={0}
            max={0.05}
            step={0.0005}
            precision={4}
            mergeKeyPrefix="env-shadow-bias"
            ariaLabel="Shadow Bias"
            onChange={(val, mk) => updateEnvironment({ shadowBias: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow label="Strength">
          <SliderInput
            value={envState.shadowStrength}
            min={0}
            max={1}
            step={0.02}
            mergeKeyPrefix="env-shadow-strength"
            ariaLabel="Shadow Strength"
            onChange={(val, mk) => updateEnvironment({ shadowStrength: val }, mk)}
          />
        </PropertyRow>
      </div>

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Wind</div>
        <PropertyRow label="Enabled">
          <ToggleInput
            checked={windState.enabled}
            label={windState.enabled ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Wind"
            onChange={(checked) => updateWind({ enabled: checked })}
          />
        </PropertyRow>
        {windState.enabled ? (
          <>
            <PropertyRow label="Direction">
              <SliderInput
                value={windState.directionAngle}
                min={0}
                max={360}
                step={1}
                precision={0}
                unit="°"
                mergeKeyPrefix="env-wind-dir"
                ariaLabel="Wind Direction"
                onChange={(val, mk) => updateWind({ directionAngle: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Speed">
              <SliderInput
                value={windState.speed}
                min={0}
                max={10}
                step={0.1}
                mergeKeyPrefix="env-wind-spd"
                ariaLabel="Wind Speed"
                onChange={(val, mk) => updateWind({ speed: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Strength">
              <SliderInput
                value={windState.strength}
                min={0}
                max={10}
                step={0.1}
                mergeKeyPrefix="env-wind-str"
                ariaLabel="Wind Strength"
                onChange={(val, mk) => updateWind({ strength: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Landscape Terrain</div>
        <PropertyRow label="Terrain">
          <ToggleInput
            checked={landscapeState.enabled}
            label={landscapeState.enabled ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Landscape"
            onChange={(checked) => updateLandscape({ enabled: checked })}
          />
        </PropertyRow>
        {landscapeState.enabled ? (
          <>
            <PropertyRow label="Height Scale">
              <SliderInput
                value={landscapeState.heightScale}
                min={1}
                max={120}
                step={1}
                precision={0}
                mergeKeyPrefix="env-land-h"
                ariaLabel="Landscape Height Scale"
                onChange={(val, mk) => updateLandscape({ heightScale: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Wireframe">
              <ToggleInput
                checked={landscapeState.wireframe}
                label={landscapeState.wireframe ? 'On' : 'Off'}
                ariaLabel="Landscape Wireframe"
                onChange={(checked) => updateLandscape({ wireframe: checked })}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>
    </CollapsibleSection>
  );

  const postEffectSection = (
    <CollapsibleSection title="Post-Processing & AA" defaultOpen={false}>
      <PropertyRow label="Anti-Aliasing">
        <select
          className={styles.selectInput}
          value={postEffectState.aaMode}
          aria-label="Anti-Aliasing Mode"
          onChange={(event) => {
            updatePostEffect({ aaMode: event.target.value as AAMode });
          }}
        >
          <option value={AA_MODE.NONE}>None</option>
          <option value={AA_MODE.MSAA}>MSAA</option>
          <option value={AA_MODE.FXAA}>FXAA</option>
          <option value={AA_MODE.TAA}>TAA</option>
        </select>
      </PropertyRow>

      <div className={styles.subGroup}>
        <PropertyRow label="Bloom">
          <ToggleInput
            checked={postEffectState.useBloom}
            label={postEffectState.useBloom ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Bloom"
            onChange={(checked) => updatePostEffect({ useBloom: checked })}
          />
        </PropertyRow>
        {postEffectState.useBloom ? (
          <>
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.bloomIntensity}
                min={0}
                max={3}
                step={0.05}
                mergeKeyPrefix="pfx-bloom-int"
                ariaLabel="Bloom Intensity"
                onChange={(val, mk) => updatePostEffect({ bloomIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Threshold">
              <SliderInput
                value={postEffectState.bloomThreshold}
                min={0}
                max={5}
                step={0.05}
                mergeKeyPrefix="pfx-bloom-thr"
                ariaLabel="Bloom Threshold"
                onChange={(val, mk) => updatePostEffect({ bloomThreshold: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Radius">
              <SliderInput
                value={postEffectState.bloomRadius}
                min={0}
                max={1}
                step={0.02}
                mergeKeyPrefix="pfx-bloom-rad"
                ariaLabel="Bloom Radius"
                onChange={(val, mk) => updatePostEffect({ bloomRadius: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="SSAO">
          <ToggleInput
            checked={postEffectState.useSSAO}
            label={postEffectState.useSSAO ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle SSAO"
            onChange={(checked) => updatePostEffect({ useSSAO: checked })}
          />
        </PropertyRow>
        {postEffectState.useSSAO ? (
          <>
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.ssaoIntensity}
                min={0}
                max={5}
                step={0.05}
                mergeKeyPrefix="pfx-ssao-int"
                ariaLabel="SSAO Intensity"
                onChange={(val, mk) => updatePostEffect({ ssaoIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Radius">
              <SliderInput
                value={postEffectState.ssaoRadius}
                min={0.05}
                max={3}
                step={0.05}
                mergeKeyPrefix="pfx-ssao-rad"
                ariaLabel="SSAO Radius"
                onChange={(val, mk) => updatePostEffect({ ssaoRadius: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="SSR">
          <ToggleInput
            checked={postEffectState.useSSR}
            label={postEffectState.useSSR ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle SSR"
            onChange={(checked) => updatePostEffect({ useSSR: checked })}
          />
        </PropertyRow>
        {postEffectState.useSSR ? (
          <>
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.ssrIntensity}
                min={0}
                max={3}
                step={0.05}
                mergeKeyPrefix="pfx-ssr-int"
                ariaLabel="SSR Intensity"
                onChange={(val, mk) => updatePostEffect({ ssrIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Max Dist">
              <SliderInput
                value={postEffectState.ssrMaxDistance}
                min={1}
                max={50}
                step={0.5}
                mergeKeyPrefix="pfx-ssr-dist"
                ariaLabel="SSR Max Distance"
                onChange={(val, mk) => updatePostEffect({ ssrMaxDistance: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Depth of Field">
          <ToggleInput
            checked={postEffectState.useDOF}
            label={postEffectState.useDOF ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle DOF"
            onChange={(checked) => updatePostEffect({ useDOF: checked })}
          />
        </PropertyRow>
        {postEffectState.useDOF ? (
          <>
            <PropertyRow label="Focus Dist">
              <SliderInput
                value={postEffectState.dofFocusDistance}
                min={0.2}
                max={100}
                step={0.2}
                mergeKeyPrefix="pfx-dof-focus"
                ariaLabel="DOF Focus Distance"
                onChange={(val, mk) => updatePostEffect({ dofFocusDistance: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Aperture">
              <SliderInput
                value={postEffectState.dofAperture}
                min={0.5}
                max={16}
                step={0.1}
                mergeKeyPrefix="pfx-dof-aper"
                ariaLabel="DOF Aperture"
                onChange={(val, mk) => updatePostEffect({ dofAperture: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Focal Length">
              <SliderInput
                value={postEffectState.dofFocalLength}
                min={12}
                max={200}
                step={1}
                precision={0}
                unit="mm"
                mergeKeyPrefix="pfx-dof-fl"
                ariaLabel="DOF Focal Length"
                onChange={(val, mk) => updatePostEffect({ dofFocalLength: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Fog">
          <ToggleInput
            checked={postEffectState.useFog}
            label={postEffectState.useFog ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Fog"
            onChange={(checked) => updatePostEffect({ useFog: checked })}
          />
        </PropertyRow>
        {postEffectState.useFog ? (
          <>
            <PropertyRow label="Fog Color">
              <ColorInput
                value={postEffectState.fogColorHex}
                mergeKeyPrefix="pfx-fog-color"
                ariaLabel="Fog Color"
                onChange={(hex, mk) => updatePostEffect({ fogColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Density">
              <SliderInput
                value={postEffectState.fogDensity}
                min={0}
                max={0.25}
                step={0.005}
                precision={3}
                mergeKeyPrefix="pfx-fog-den"
                ariaLabel="Fog Density"
                onChange={(val, mk) => updatePostEffect({ fogDensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Near">
              <SliderInput
                value={postEffectState.fogNear}
                min={0}
                max={50}
                step={0.5}
                mergeKeyPrefix="pfx-fog-near"
                ariaLabel="Fog Near Distance"
                onChange={(val, mk) => updatePostEffect({ fogNear: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Far">
              <SliderInput
                value={postEffectState.fogFar}
                min={1}
                max={200}
                step={1}
                precision={0}
                mergeKeyPrefix="pfx-fog-far"
                ariaLabel="Fog Far Distance"
                onChange={(val, mk) => updatePostEffect({ fogFar: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Vignetting">
          <ToggleInput
            checked={postEffectState.useVignetting}
            label={postEffectState.useVignetting ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Vignetting"
            onChange={(checked) => updatePostEffect({ useVignetting: checked })}
          />
        </PropertyRow>
        {postEffectState.useVignetting ? (
          <PropertyRow label="Intensity">
            <SliderInput
              value={postEffectState.vignettingIntensity}
              min={0}
              max={2}
              step={0.05}
              mergeKeyPrefix="pfx-vig-int"
              ariaLabel="Vignetting Intensity"
              onChange={(val, mk) => updatePostEffect({ vignettingIntensity: val }, mk)}
            />
          </PropertyRow>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Chromatic Abr">
          <ToggleInput
            checked={postEffectState.useChromaticAberration}
            label={postEffectState.useChromaticAberration ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Chromatic Aberration"
            onChange={(checked) => updatePostEffect({ useChromaticAberration: checked })}
          />
        </PropertyRow>
        {postEffectState.useChromaticAberration ? (
          <PropertyRow label="Intensity">
            <SliderInput
              value={postEffectState.chromaticIntensity}
              min={0}
              max={2}
              step={0.05}
              mergeKeyPrefix="pfx-chrom-int"
              ariaLabel="Chromatic Aberration Intensity"
              onChange={(val, mk) => updatePostEffect({ chromaticIntensity: val }, mk)}
            />
          </PropertyRow>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Film Grain">
          <ToggleInput
            checked={postEffectState.useFilmGrain}
            label={postEffectState.useFilmGrain ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Film Grain"
            onChange={(checked) => updatePostEffect({ useFilmGrain: checked })}
          />
        </PropertyRow>
        {postEffectState.useFilmGrain ? (
          <PropertyRow label="Intensity">
            <SliderInput
              value={postEffectState.filmGrainIntensity}
              min={0}
              max={0.5}
              step={0.01}
              mergeKeyPrefix="pfx-grain-int"
              ariaLabel="Film Grain Intensity"
              onChange={(val, mk) => updatePostEffect({ filmGrainIntensity: val }, mk)}
            />
          </PropertyRow>
        ) : null}
      </div>
    </CollapsibleSection>
  );

  if (!targetId) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Select an object in the Viewport or Hierarchy.</div>
        {environmentSection}
        {postEffectSection}
      </div>
    );
  }

  const transform = app.getObjectTransform(targetId);
  if (!mesh || !transform) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Selected object is no longer in the scene.</div>
        {environmentSection}
        {postEffectSection}
      </div>
    );
  }

  const isMultiSelect = selectedIds.length > 1;
  const nodeMeta = app.viewport.getNodeMetadata(mesh);
  const flags = app.nodeMeta.getFlags(mesh);
  const isLocked = !isMultiSelect && flags.locked;
  const isPbrTarget = !isMultiSelect && isTextureTargetMetadata(nodeMeta);
  const pbrState = isPbrTarget ? app.getPBRMaterialState(targetId) : null;
  const isLightTarget = !isMultiSelect && isLightNodeKind(nodeMeta?.nodeKind);
  const lightState = isLightTarget ? app.getLightState(targetId) : null;
  const isCameraTarget = !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.CAMERA;
  const cameraState = isCameraTarget ? app.getCameraState(targetId) : null;
  const isPipActive = isCameraTarget && viewportConfig.pipCameraNodeId === targetId;
  const physicsState = !isMultiSelect ? app.getPhysicsState(targetId) : null;
  const particleState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.PARTICLE_EMITTER
      ? app.getParticleState(targetId)
      : null;
  const lakeState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.WATER_LAKE
      ? app.getLakeState(targetId)
      : null;
  const gltfInfo =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.GLTF_MODEL
      ? app.getGltfInspection(targetId)
      : null;

  const commitName = () => {
    app.renameObject(targetId, nameDraft);
  };

  const updateTransformField = (
    key: keyof TransformSnapshot,
    nextValue: number,
    mergeKey?: string
  ) => {
    if (isLocked) return;

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      if (!current) return;
      const next = { ...current, [key]: nextValue };
      app.setObjectTransform(targetId, current, next, mergeKey, 'inspector');
      return;
    }

    const baseCurrent = app.getObjectTransform(targetId);
    if (!baseCurrent) return;
    const delta = nextValue - baseCurrent[key];
    const batchItems: BatchTransformItem[] = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.nodeMeta.isLocked(itemMesh)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: { ...itemCurrent, [key]: itemCurrent[key] + delta },
      });
    }

    app.applyBatchTransform(batchItems, mergeKey, 'inspector');
  };

  const updatePbr = (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setPBRMaterialState(targetId, patch, mergeKey);
  };

  const updateLight = (patch: Partial<LightSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setLightState(targetId, patch, mergeKey);
  };

  const updateCamera = (patch: Partial<CameraSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setCameraState(targetId, patch, mergeKey);
  };

  const updatePhysics = (patch: Partial<PhysicsBodySnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setPhysicsState(targetId, patch, mergeKey);
  };

  const updateParticle = (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setParticleState(targetId, patch, mergeKey);
  };

  const updateLake = (patch: Partial<LakeSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setLakeState(targetId, patch, mergeKey);
  };

  const objectBadge = isLocked ? (
    <span className={styles.lockedBadge}>Locked</span>
  ) : !isMultiSelect ? (
    <span className={styles.kindBadge}>{nodeMeta?.nodeKind ?? NODE_KIND.BOX}</span>
  ) : null;

  return (
    <div className={styles.panel}>
      <CollapsibleSection
        title={isMultiSelect ? `Selection (${selectedIds.length} objects)` : 'Object'}
        badge={objectBadge}
        defaultOpen={true}
      >
        <PropertyRow label="Name">
          {isMultiSelect ? (
            <div className={styles.nameDisplay}>{selectedIds.length} objects selected</div>
          ) : (
            <input
              type="text"
              className={styles.nameInput}
              disabled={isLocked}
              value={nameDraft}
              onFocus={() => setIsEditingName(true)}
              onChange={(event) => setNameDraft(event.target.value)}
              onBlur={() => {
                setIsEditingName(false);
                if (skipBlurNameRef.current) {
                  skipBlurNameRef.current = false;
                  return;
                }
                commitName();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  skipBlurNameRef.current = true;
                  setNameDraft(currentName);
                  event.currentTarget.blur();
                }
              }}
            />
          )}
        </PropertyRow>
        {!isMultiSelect ? (
          <PropertyRow label="UUID">
            <div className={styles.nameDisplay}>{targetId.slice(0, 13)}</div>
          </PropertyRow>
        ) : null}
        {isPbrTarget ? (
          <div className={styles.inlineToggleGrid}>
            <ToggleInput
              checked={nodeMeta?.castShadow ?? mesh.castShadow ?? true}
              disabled={isLocked}
              label="Cast Shadow"
              onChange={(checked) => app.setMeshShadowFlags(targetId, { castShadow: checked })}
            />
            <ToggleInput
              checked={nodeMeta?.receiveShadow ?? mesh.receiveShadow ?? true}
              disabled={isLocked}
              label="Receive Shadow"
              onChange={(checked) => app.setMeshShadowFlags(targetId, { receiveShadow: checked })}
            />
          </div>
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection title="Transform" defaultOpen={true}>
        <PropertyRow label="Position">
          <VectorInput
            x={transform.x}
            y={transform.y}
            z={transform.z}
            step={0.1}
            disabled={isLocked}
            onChange={(axis, value, mergeKey) => updateTransformField(axis, value, mergeKey)}
          />
        </PropertyRow>
        <PropertyRow label="Rotation">
          <VectorInput
            x={transform.rotationX}
            y={transform.rotationY}
            z={transform.rotationZ}
            step={1}
            disabled={isLocked}
            onChange={(axis, value, mergeKey) => {
              const field =
                axis === 'x' ? 'rotationX' : axis === 'y' ? 'rotationY' : 'rotationZ';
              updateTransformField(field, value, mergeKey);
            }}
          />
        </PropertyRow>
        <PropertyRow label="Scale">
          <VectorInput
            x={transform.scaleX}
            y={transform.scaleY}
            z={transform.scaleZ}
            step={0.05}
            disabled={isLocked}
            onChange={(axis, value, mergeKey) => {
              const field = axis === 'x' ? 'scaleX' : axis === 'y' ? 'scaleY' : 'scaleZ';
              updateTransformField(field, value, mergeKey);
            }}
          />
        </PropertyRow>
      </CollapsibleSection>

      {isPbrTarget && pbrState ? (
        <CollapsibleSection title="Material (PBR)" defaultOpen={true}>
          <MaterialPreviewSphere pbr={pbrState} />

          <PropertyRow label="Base Color">
            <ColorInput
              value={pbrState.baseColorHex}
              disabled={isLocked}
              mergeKeyPrefix={`mat-base-${targetId}`}
              ariaLabel="Base Color"
              onChange={(hex, mk) => updatePbr({ baseColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Opacity">
            <SliderInput
              value={pbrState.opacity}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-opacity-${targetId}`}
              ariaLabel="Opacity"
              onChange={(val, mk) => updatePbr({ opacity: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Metallic">
            <SliderInput
              value={pbrState.metallicFactor}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-metallic-${targetId}`}
              ariaLabel="Metallic"
              onChange={(val, mk) => updatePbr({ metallicFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Roughness">
            <SliderInput
              value={pbrState.roughnessFactor}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-roughness-${targetId}`}
              ariaLabel="Roughness"
              onChange={(val, mk) => updatePbr({ roughnessFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Emissive">
            <ColorInput
              value={pbrState.emissiveHex}
              disabled={isLocked}
              mergeKeyPrefix={`mat-emissive-${targetId}`}
              ariaLabel="Emissive Color"
              onChange={(hex, mk) => updatePbr({ emissiveHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Emissive Str">
            <SliderInput
              value={pbrState.emissiveStrength}
              min={0}
              max={10}
              step={0.1}
              disabled={isLocked}
              mergeKeyPrefix={`mat-emissive-str-${targetId}`}
              ariaLabel="Emissive Strength"
              onChange={(val, mk) => updatePbr({ emissiveStrength: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Normal Scale">
            <SliderInput
              value={pbrState.normalScale}
              min={0}
              max={2}
              step={0.05}
              disabled={isLocked}
              mergeKeyPrefix={`mat-normal-scale-${targetId}`}
              ariaLabel="Normal Scale"
              onChange={(val, mk) => updatePbr({ normalScale: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="AO Strength">
            <SliderInput
              value={pbrState.occlusionStrength}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-ao-str-${targetId}`}
              ariaLabel="Occlusion Strength"
              onChange={(val, mk) => updatePbr({ occlusionStrength: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="IOR">
            <SliderInput
              value={pbrState.ior}
              min={1}
              max={2.5}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-ior-${targetId}`}
              ariaLabel="Index of Refraction"
              onChange={(val, mk) => updatePbr({ ior: val }, mk)}
            />
          </PropertyRow>

          <div className={styles.inlineToggleGrid}>
            <ToggleInput
              checked={pbrState.doubleSided}
              disabled={isLocked}
              label="Double Sided"
              onChange={(checked) => updatePbr({ doubleSided: checked })}
            />
            <ToggleInput
              checked={pbrState.unlit}
              disabled={isLocked}
              label="Unlit"
              onChange={(checked) => updatePbr({ unlit: checked })}
            />
          </div>

          <CollapsibleSection title="Texture Maps" defaultOpen={true} compact={true}>
            <PropertyRow label="Base Color">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.baseColorTextureId}
                assets={textureAssets}
                placeholder="None (Drop Texture)"
                disabled={isLocked}
                onChange={(assetId) => updatePbr({ baseColorTextureId: assetId })}
              />
            </PropertyRow>
            <PropertyRow label="Normal">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.normalTextureId}
                assets={textureAssets}
                placeholder="None (Normal)"
                disabled={isLocked}
                onChange={(assetId) => updatePbr({ normalTextureId: assetId })}
              />
            </PropertyRow>
            <PropertyRow label="Metal / Rough">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.metallicRoughnessTextureId}
                assets={textureAssets}
                placeholder="None (ORM)"
                disabled={isLocked}
                onChange={(assetId) => updatePbr({ metallicRoughnessTextureId: assetId })}
              />
            </PropertyRow>
            <PropertyRow label="Occlusion">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.occlusionTextureId}
                assets={textureAssets}
                placeholder="None (AO)"
                disabled={isLocked}
                onChange={(assetId) => updatePbr({ occlusionTextureId: assetId })}
              />
            </PropertyRow>
            <PropertyRow label="Emissive">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.emissiveTextureId}
                assets={textureAssets}
                placeholder="None (Emissive)"
                disabled={isLocked}
                onChange={(assetId) => updatePbr({ emissiveTextureId: assetId })}
              />
            </PropertyRow>
          </CollapsibleSection>

          <CollapsibleSection title="PBR Extensions (KHR)" defaultOpen={false} compact={true}>
            <PropertyRow label="Clearcoat">
              <ToggleInput
                checked={pbrState.useClearcoat}
                disabled={isLocked}
                onChange={(checked) => updatePbr({ useClearcoat: checked })}
              />
            </PropertyRow>
            {pbrState.useClearcoat ? (
              <>
                <PropertyRow label="Coat Factor">
                  <SliderInput
                    value={pbrState.clearcoatFactor}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-cc-factor-${targetId}`}
                    onChange={(val, mk) => updatePbr({ clearcoatFactor: val }, mk)}
                  />
                </PropertyRow>
                <PropertyRow label="Coat Rough">
                  <SliderInput
                    value={pbrState.clearcoatRoughnessFactor}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-cc-rough-${targetId}`}
                    onChange={(val, mk) => updatePbr({ clearcoatRoughnessFactor: val }, mk)}
                  />
                </PropertyRow>
              </>
            ) : null}

            <PropertyRow label="Transmission">
              <ToggleInput
                checked={pbrState.useTransmission}
                disabled={isLocked}
                onChange={(checked) => updatePbr({ useTransmission: checked })}
              />
            </PropertyRow>
            {pbrState.useTransmission ? (
              <PropertyRow label="Trans Factor">
                <SliderInput
                  value={pbrState.transmissionFactor}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={isLocked}
                  mergeKeyPrefix={`mat-trans-${targetId}`}
                  onChange={(val, mk) => updatePbr({ transmissionFactor: val }, mk)}
                />
              </PropertyRow>
            ) : null}

            <PropertyRow label="Sheen">
              <ToggleInput
                checked={pbrState.useSheen}
                disabled={isLocked}
                onChange={(checked) => updatePbr({ useSheen: checked })}
              />
            </PropertyRow>
            {pbrState.useSheen ? (
              <>
                <PropertyRow label="Sheen Color">
                  <ColorInput
                    value={pbrState.sheenColorHex}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-sheen-col-${targetId}`}
                    onChange={(hex, mk) => updatePbr({ sheenColorHex: hex }, mk)}
                  />
                </PropertyRow>
                <PropertyRow label="Sheen Rough">
                  <SliderInput
                    value={pbrState.sheenRoughnessFactor}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-sheen-rough-${targetId}`}
                    onChange={(val, mk) => updatePbr({ sheenRoughnessFactor: val }, mk)}
                  />
                </PropertyRow>
              </>
            ) : null}

            <PropertyRow label="Iridescence">
              <ToggleInput
                checked={pbrState.useIridescence}
                disabled={isLocked}
                onChange={(checked) => updatePbr({ useIridescence: checked })}
              />
            </PropertyRow>
            {pbrState.useIridescence ? (
              <>
                <PropertyRow label="Irid Factor">
                  <SliderInput
                    value={pbrState.iridescenceFactor}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-irid-fac-${targetId}`}
                    onChange={(val, mk) => updatePbr({ iridescenceFactor: val }, mk)}
                  />
                </PropertyRow>
                <PropertyRow label="Irid IOR">
                  <SliderInput
                    value={pbrState.iridescenceIor}
                    min={1}
                    max={2.5}
                    step={0.02}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-irid-ior-${targetId}`}
                    onChange={(val, mk) => updatePbr({ iridescenceIor: val }, mk)}
                  />
                </PropertyRow>
              </>
            ) : null}

            <PropertyRow label="Specular">
              <ToggleInput
                checked={pbrState.useSpecular}
                disabled={isLocked}
                onChange={(checked) => updatePbr({ useSpecular: checked })}
              />
            </PropertyRow>
            {pbrState.useSpecular ? (
              <>
                <PropertyRow label="Spec Factor">
                  <SliderInput
                    value={pbrState.specularFactor}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-spec-fac-${targetId}`}
                    onChange={(val, mk) => updatePbr({ specularFactor: val }, mk)}
                  />
                </PropertyRow>
                <PropertyRow label="Spec Color">
                  <ColorInput
                    value={pbrState.specularColorHex}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-spec-col-${targetId}`}
                    onChange={(hex, mk) => updatePbr({ specularColorHex: hex }, mk)}
                  />
                </PropertyRow>
              </>
            ) : null}

            <PropertyRow label="Anisotropy">
              <ToggleInput
                checked={pbrState.useAnisotropy}
                disabled={isLocked}
                onChange={(checked) => updatePbr({ useAnisotropy: checked })}
              />
            </PropertyRow>
            {pbrState.useAnisotropy ? (
              <>
                <PropertyRow label="Aniso Str">
                  <SliderInput
                    value={pbrState.anisotropyStrength}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-aniso-str-${targetId}`}
                    onChange={(val, mk) => updatePbr({ anisotropyStrength: val }, mk)}
                  />
                </PropertyRow>
                <PropertyRow label="Aniso Rot">
                  <SliderInput
                    value={pbrState.anisotropyRotation}
                    min={-3.14}
                    max={3.14}
                    step={0.02}
                    unit="rad"
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-aniso-rot-${targetId}`}
                    onChange={(val, mk) => updatePbr({ anisotropyRotation: val }, mk)}
                  />
                </PropertyRow>
              </>
            ) : null}
          </CollapsibleSection>
        </CollapsibleSection>
      ) : null}

      {isLightTarget && lightState ? (
        <CollapsibleSection title="Light" defaultOpen={true}>
          <PropertyRow label="Color">
            <ColorInput
              value={lightState.colorHex}
              disabled={isLocked}
              mergeKeyPrefix={`light-color-${targetId}`}
              ariaLabel="Light Color"
              onChange={(hex, mk) => updateLight({ colorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label={lightState.kind === 'directionalLight' ? 'Lux' : 'Lumen'}>
            <SliderInput
              value={lightState.intensity}
              min={0}
              max={lightState.kind === 'directionalLight' ? 200000 : 10000}
              step={lightState.kind === 'directionalLight' ? 500 : 25}
              precision={0}
              unit={lightState.kind === 'directionalLight' ? 'lx' : 'lm'}
              disabled={isLocked}
              mergeKeyPrefix={`light-int-${targetId}`}
              ariaLabel="Light Intensity"
              onChange={(val, mk) => updateLight({ intensity: val }, mk)}
            />
          </PropertyRow>
          {lightState.kind === 'directionalLight' ? (
            <>
              <PropertyRow label="Elevation">
                <SliderInput
                  value={lightState.elevation}
                  min={-90}
                  max={90}
                  step={1}
                  precision={0}
                  unit="°"
                  disabled={isLocked}
                  mergeKeyPrefix={`light-elev-${targetId}`}
                  ariaLabel="Light Elevation"
                  onChange={(val, mk) => updateLight({ elevation: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Azimuth">
                <SliderInput
                  value={lightState.azimuth}
                  min={0}
                  max={360}
                  step={1}
                  precision={0}
                  unit="°"
                  disabled={isLocked}
                  mergeKeyPrefix={`light-azim-${targetId}`}
                  ariaLabel="Light Azimuth"
                  onChange={(val, mk) => updateLight({ azimuth: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : (
            <PropertyRow label="Radius">
              <SliderInput
                value={lightState.radius}
                min={0.5}
                max={100}
                step={0.5}
                precision={1}
                unit="m"
                disabled={isLocked}
                mergeKeyPrefix={`light-rad-${targetId}`}
                ariaLabel="Light Radius"
                onChange={(val, mk) => updateLight({ radius: val }, mk)}
              />
            </PropertyRow>
          )}
          {lightState.kind === 'spotLight' ? (
            <>
              <PropertyRow label="Inner Cut">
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
                    updateLight(
                      {
                        innerCutoff: val,
                        outerCutoff: Math.max(val, lightState.outerCutoff),
                      },
                      mk
                    )
                  }
                />
              </PropertyRow>
              <PropertyRow label="Outer Cut">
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
                    updateLight(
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
          <PropertyRow label="Debug Gizmo">
            <ToggleInput
              checked={lightState.enableDebugger}
              disabled={isLocked}
              label={lightState.enableDebugger ? 'Visible' : 'Hidden'}
              ariaLabel="Toggle Light Debug Gizmo"
              onChange={(checked) => updateLight({ enableDebugger: checked })}
            />
          </PropertyRow>
        </CollapsibleSection>
      ) : null}

      {isCameraTarget && cameraState ? (
        <CollapsibleSection title="Camera" defaultOpen={true}>
          <PropertyRow label="Projection">
            <select
              className={styles.selectInput}
              disabled={isLocked}
              value={cameraState.projection}
              aria-label="Camera Projection"
              onChange={(event) => {
                updateCamera({
                  projection: event.target.value as 'perspective' | 'orthographic',
                });
              }}
            >
              <option value="perspective">Perspective</option>
              <option value="orthographic">Orthographic</option>
            </select>
          </PropertyRow>
          {cameraState.projection === 'perspective' ? (
            <PropertyRow label="FOV">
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
                onChange={(val, mk) => updateCamera({ fov: val }, mk)}
              />
            </PropertyRow>
          ) : (
            <PropertyRow label="Ortho Zoom">
              <SliderInput
                value={cameraState.orthoZoom}
                min={0.1}
                max={10}
                step={0.1}
                precision={2}
                disabled={isLocked}
                mergeKeyPrefix={`cam-zoom-${targetId}`}
                ariaLabel="Orthographic Zoom"
                onChange={(val, mk) => updateCamera({ orthoZoom: val }, mk)}
              />
            </PropertyRow>
          )}
          <PropertyRow label="Near">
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
                updateCamera(
                  { near: val, far: Math.max(val + 0.1, cameraState.far) },
                  mk
                )
              }
            />
          </PropertyRow>
          <PropertyRow label="Far">
            <SliderInput
              value={cameraState.far}
              min={1}
              max={5000}
              step={10}
              precision={0}
              disabled={isLocked}
              mergeKeyPrefix={`cam-far-${targetId}`}
              ariaLabel="Camera Far"
              onChange={(val, mk) =>
                updateCamera({ far: Math.max(cameraState.near + 0.1, val) }, mk)
              }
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
              onClick={() => app.setPipCameraNode(isPipActive ? null : targetId)}
            >
              {isPipActive ? 'Stop PIP Preview' : 'Preview in PIP'}
            </button>
          </PropertyRow>
        </CollapsibleSection>
      ) : null}

      {physicsState ? (
        <CollapsibleSection title="Physics (Rapier)" defaultOpen={physicsState.enabled}>
          <PropertyRow label="Enabled">
            <ToggleInput
              checked={physicsState.enabled}
              disabled={isLocked}
              label={physicsState.enabled ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Physics Body"
              onChange={(checked) => updatePhysics({ enabled: checked })}
            />
          </PropertyRow>
          {physicsState.enabled ? (
            <>
              <PropertyRow label="Body Type">
                <select
                  className={styles.selectInput}
                  disabled={isLocked}
                  value={physicsState.bodyType}
                  aria-label="Physics Body Type"
                  onChange={(event) =>
                    updatePhysics({ bodyType: event.target.value as PhysicsBodyMode })
                  }
                >
                  <option value={PHYSICS_BODY_MODE.DYNAMIC}>Dynamic</option>
                  <option value={PHYSICS_BODY_MODE.STATIC}>Static</option>
                  <option value={PHYSICS_BODY_MODE.KINEMATIC}>Kinematic</option>
                </select>
              </PropertyRow>
              <PropertyRow label="Collider">
                <select
                  className={styles.selectInput}
                  disabled={isLocked}
                  value={physicsState.shape}
                  aria-label="Physics Collider Shape"
                  onChange={(event) =>
                    updatePhysics({ shape: event.target.value as PhysicsColliderShape })
                  }
                >
                  <option value={PHYSICS_COLLIDER_SHAPE.BOX}>Box</option>
                  <option value={PHYSICS_COLLIDER_SHAPE.SPHERE}>Sphere</option>
                  <option value={PHYSICS_COLLIDER_SHAPE.CAPSULE}>Capsule</option>
                  <option value={PHYSICS_COLLIDER_SHAPE.CYLINDER}>Cylinder</option>
                </select>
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
                  onChange={(val, mk) => updatePhysics({ mass: val }, mk)}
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
                  onChange={(val, mk) => updatePhysics({ friction: val }, mk)}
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
                  onChange={(val, mk) => updatePhysics({ restitution: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Sensor">
                <ToggleInput
                  checked={physicsState.isSensor}
                  disabled={isLocked}
                  label={physicsState.isSensor ? 'Trigger Only' : 'Solid'}
                  ariaLabel="Physics Is Sensor"
                  onChange={(checked) => updatePhysics({ isSensor: checked })}
                />
              </PropertyRow>
            </>
          ) : null}
        </CollapsibleSection>
      ) : null}

      {gltfInfo ? (
        <CollapsibleSection title="GLTF Inspector" defaultOpen={true}>
          {gltfInfo.variants.length > 0 ? (
            <PropertyRow label="Variant">
              <select
                className={styles.selectInput}
                value={gltfInfo.activeVariant ?? ''}
                aria-label="GLTF Material Variant"
                onChange={(event) => {
                  const val = event.target.value;
                  app.applyGltfVariant(targetId, val ? val : null);
                }}
              >
                <option value="">Default Material</option>
                {gltfInfo.variants.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </PropertyRow>
          ) : null}

          <div className={styles.subGroup}>
            <div className={styles.subGroupTitle}>
              Animations ({gltfInfo.animations.length})
            </div>
            <div className={styles.infoList}>
              {gltfInfo.animations.length === 0 ? (
                <div className={styles.infoMeta}>No animation clips</div>
              ) : (
                gltfInfo.animations.map((clip) => {
                  const isPlaying = gltfInfo.activeAnimationIndex === clip.index;
                  return (
                    <div key={clip.index} className={styles.infoItemRow}>
                      <span>{clip.name}</span>
                      <button
                        type="button"
                        className={
                          isPlaying
                            ? `${styles.inlineMiniBtn} ${styles.inlineMiniBtnActive}`
                            : styles.inlineMiniBtn
                        }
                        onClick={() =>
                          app.playGltfAnimation(targetId, isPlaying ? null : clip.index)
                        }
                      >
                        {isPlaying ? 'Stop' : 'Play'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className={styles.subGroup}>
            <div className={styles.subGroupTitle}>
              Submeshes ({gltfInfo.submeshes.length}) · Materials ({gltfInfo.materials.length})
            </div>
            <div className={styles.infoList}>
              {gltfInfo.submeshes.slice(0, 12).map((sub, idx) => (
                <div key={`${sub.name}-${idx}`} className={styles.infoItemRow}>
                  <span>{sub.name}</span>
                  <span className={styles.infoMeta}>
                    {sub.triangleCount.toLocaleString()} tri
                  </span>
                </div>
              ))}
            </div>
          </div>
        </CollapsibleSection>
      ) : null}

      {particleState ? (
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
              onChange={(val, mk) => updateParticle({ particleNum: val }, mk)}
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
                updateParticle(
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
                updateParticle({ maxLife: Math.max(particleState.minLife, val) }, mk)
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
                updateParticle(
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
              onChange={(checked) => updateParticle({ useBillboard: checked })}
            />
          </PropertyRow>
        </CollapsibleSection>
      ) : null}

      {lakeState ? (
        <CollapsibleSection title="Water (Lake)" defaultOpen={true}>
          <PropertyRow label="Shallow Color">
            <ColorInput
              value={lakeState.baseColorHex}
              disabled={isLocked}
              mergeKeyPrefix={`lake-base-${targetId}`}
              ariaLabel="Lake Shallow Color"
              onChange={(hex, mk) => updateLake({ baseColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Deep Color">
            <ColorInput
              value={lakeState.deepColorHex}
              disabled={isLocked}
              mergeKeyPrefix={`lake-deep-${targetId}`}
              ariaLabel="Lake Deep Color"
              onChange={(hex, mk) => updateLake({ deepColorHex: hex }, mk)}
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
              onChange={(val, mk) => updateLake({ waveAmplitude: val }, mk)}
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
              onChange={(val, mk) => updateLake({ waveWavelength: val }, mk)}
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
              onChange={(val, mk) => updateLake({ opacity: val }, mk)}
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
              onChange={(val, mk) => updateLake({ flowRateScale: val }, mk)}
            />
          </PropertyRow>
        </CollapsibleSection>
      ) : null}

      {environmentSection}
      {postEffectSection}
    </div>
  );
}
