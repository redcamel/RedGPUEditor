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
    </CollapsibleSection>
  );

  if (!targetId) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Select an object in the Viewport or Hierarchy.</div>
        {environmentSection}
      </div>
    );
  }

  const transform = app.getObjectTransform(targetId);
  if (!mesh || !transform) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Selected object is no longer in the scene.</div>
        {environmentSection}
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

      {environmentSection}
    </div>
  );
}
