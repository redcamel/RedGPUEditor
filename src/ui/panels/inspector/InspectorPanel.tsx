import { RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import {
  isLightNodeKind,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../../../editor/core/LookDevTypes';
import {
  MESH_CULL_MODE,
  NODE_KIND,
  isGltfSubnodeMetadata,
  isTextureTargetMetadata,
  type MeshCullMode,
} from '../../../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../../../editor/core/RenderDiagnosticsTypes';
import {
  PHYSICS_BODY_MODE,
  PHYSICS_COLLIDER_SHAPE,
  type LakeSnapshot,
  type ParticleEmitterSnapshot,
  type PhysicsBodyMode,
  type PhysicsBodySnapshot,
  type PhysicsColliderShape,
} from '../../../editor/core/RuntimeSimulationTypes';
import type { BatchTransformItem } from '../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';
import { AssetSlot } from '../../components/AssetSlot';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import { ColorInput } from '../../components/ColorInput';
import { MaterialPreviewSphere } from '../../components/MaterialPreviewSphere';
import { PropertyRow } from '../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
import { SliderInput } from '../../components/SliderInput';
import { ToggleInput } from '../../components/ToggleInput';
import { VectorInput } from '../../components/VectorInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  usePropertyRevision,
  useSelectedIds,
  useViewportConfig,
} from '../../hooks/useEditorState';
import styles from './InspectorPanel.module.css';

const CAMERA_PROJECTION_OPTIONS: SelectOption<'perspective' | 'orthographic'>[] = [
  { value: 'perspective', label: 'Perspective' },
  { value: 'orthographic', label: 'Orthographic' },
];

const MESH_CULL_MODE_OPTIONS: SelectOption<MeshCullMode>[] = [
  { value: MESH_CULL_MODE.BACK, label: 'Back' },
  { value: MESH_CULL_MODE.FRONT, label: 'Front' },
  { value: MESH_CULL_MODE.NONE, label: 'None (Double-Sided)' },
];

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

export function InspectorPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const targetId = selectedIds.length > 0 ? selectedIds[0] : null;
  const revision = usePropertyRevision(targetId);
  const assetsRevision = useAssetsRevision();

  const textureAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.TEXTURE);
  }, [app, assetsRevision]);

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

  if (!targetId) {
    return (
      <div className={styles.panel} data-testid="inspector-panel">
        <div className={styles.empty}>Select an object in the Viewport or Hierarchy.</div>
      </div>
    );
  }

  const transform = app.getObjectTransform(targetId);
  if (!mesh || !transform) {
    return (
      <div className={styles.panel} data-testid="inspector-panel">
        <div className={styles.empty}>Selected object is no longer in the scene.</div>
      </div>
    );
  }

  const isMultiSelect = selectedIds.length > 1;
  const nodeMeta = app.viewport.getNodeMetadata(mesh);
  const isGltfSubnode = !isMultiSelect && isGltfSubnodeMetadata(nodeMeta);
  const isLocked = !isMultiSelect && app.isNodeEffectivelyLocked(targetId);
  const isVisible = !isMultiSelect && app.nodeMeta.isVisible(mesh);
  const isMeshRenderTarget = !isMultiSelect && app.isMeshRenderTarget(targetId);
  const hasMeshMaterial = isMeshRenderTarget && app.hasMeshMaterial(targetId);
  const meshRenderState = isMeshRenderTarget ? app.getMeshRenderState(targetId) : null;
  const isPbrTarget = !isMultiSelect && isTextureTargetMetadata(nodeMeta);
  const pbrState = isPbrTarget ? app.getPBRMaterialState(targetId) : null;
  const isLightTarget = !isMultiSelect && isLightNodeKind(nodeMeta?.nodeKind);
  const lightState = isLightTarget ? app.getLightState(targetId) : null;
  const isCameraTarget = !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.CAMERA;
  const cameraState = isCameraTarget ? app.getCameraState(targetId) : null;
  const isPipActive = isCameraTarget && viewportConfig.pipCameraNodeId === targetId;
  const physicsState = !isMultiSelect && !isGltfSubnode ? app.getPhysicsState(targetId) : null;
  const particleState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.PARTICLE_EMITTER
      ? app.getParticleState(targetId)
      : null;
  const lakeState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.WATER_LAKE
      ? app.getLakeState(targetId)
      : null;
  const gltfInfo =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.GLTF_MODEL && !isGltfSubnode
      ? app.getGltfInspection(targetId)
      : null;
  const gltfSubnodeInfo = isGltfSubnode ? app.getGltfSubnodeInspection(targetId) : null;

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

  const resetTransform = () => {
    if (isLocked) return;

    const identityTransform: TransformSnapshot = {
      x: 0,
      y: 0,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
    };

    const matchesTransform = (a: TransformSnapshot, b: TransformSnapshot) =>
      a.x === b.x &&
      a.y === b.y &&
      a.z === b.z &&
      a.rotationX === b.rotationX &&
      a.rotationY === b.rotationY &&
      a.rotationZ === b.rotationZ &&
      a.scaleX === b.scaleX &&
      a.scaleY === b.scaleY &&
      a.scaleZ === b.scaleZ;

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      const resetTarget = isGltfSubnode
        ? (app.getInitialGltfSubnodeTransform(targetId) ?? identityTransform)
        : identityTransform;
      if (!current || matchesTransform(current, resetTarget)) return;
      app.setObjectTransform(targetId, current, resetTarget, undefined, 'inspector');
      return;
    }

    const batchItems: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      const itemTarget = app.isGltfSubnode(id)
        ? (app.getInitialGltfSubnodeTransform(id) ?? identityTransform)
        : identityTransform;
      if (
        !itemMesh ||
        !itemCurrent ||
        app.isNodeEffectivelyLocked(id) ||
        matchesTransform(itemCurrent, itemTarget)
      ) {
        continue;
      }
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: itemTarget,
      });
    }

    if (batchItems.length > 0) {
      app.applyBatchTransform(batchItems, undefined, 'inspector');
    }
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
    <span className={styles.kindBadge}>
      {gltfSubnodeInfo ? `gltf ${gltfSubnodeInfo.role}` : (nodeMeta?.nodeKind ?? NODE_KIND.BOX)}
    </span>
  ) : null;

  return (
    <div className={styles.panel} data-testid="inspector-panel">
      <CollapsibleSection
        title={isMultiSelect ? `Selection (${selectedIds.length} objects)` : 'Object'}
        badge={objectBadge}
        headerActions={
          gltfSubnodeInfo ? (
            <button
              type="button"
              className={styles.sectionActionButton}
              data-testid="gltf-select-root-btn"
              title={`Select GLTF Root (${gltfSubnodeInfo.rootName})`}
              onClick={() => app.selectGltfRoot(targetId)}
            >
              <span>Select Root</span>
            </button>
          ) : undefined
        }
        defaultOpen={true}
      >
        {gltfSubnodeInfo && gltfSubnodeInfo.breadcrumbs.length > 0 ? (
          <div className={styles.breadcrumbBar} data-testid="gltf-subnode-breadcrumb">
            {gltfSubnodeInfo.breadcrumbs.map((crumb, idx) => {
              const isLast = idx === gltfSubnodeInfo.breadcrumbs.length - 1;
              return (
                <span key={crumb.id} className={styles.swatchValueRow}>
                  {idx > 0 ? <span className={styles.breadcrumbSep}>›</span> : null}
                  {isLast ? (
                    <span className={styles.breadcrumbCurrent}>{crumb.name}</span>
                  ) : (
                    <button
                      type="button"
                      className={styles.breadcrumbItem}
                      onClick={() => app.state.setSelection([crumb.id])}
                    >
                      {crumb.name}
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        ) : null}

        <PropertyRow label="Name">
          {isMultiSelect ? (
            <div className={styles.nameDisplay}>{selectedIds.length} objects selected</div>
          ) : (
            <input
              type="text"
              className={styles.nameInput}
              disabled={isLocked || isGltfSubnode}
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
        {!isMultiSelect ? (
          <PropertyRow label="Visible">
            <ToggleInput
              checked={isVisible}
              disabled={isLocked}
              label={isVisible ? 'Visible' : 'Hidden'}
              onChange={(checked) => app.setNodeVisibility(targetId, checked)}
            />
          </PropertyRow>
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection
        title="Transform"
        defaultOpen={true}
        headerActions={
          <button
            type="button"
            className={styles.sectionActionButton}
            data-testid="transform-reset-btn"
            title="Reset Transform (Pos 0, Rot 0, Scale 1)"
            aria-label="Reset Transform"
            disabled={isLocked}
            onClick={resetTransform}
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        }
      >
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

      {isMeshRenderTarget && meshRenderState ? (
        <CollapsibleSection title="Mesh" defaultOpen={true}>
          <PropertyRow label="Opacity">
            <SliderInput
              value={meshRenderState.opacity}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mesh-opacity-${targetId}`}
              ariaLabel="Mesh Opacity"
              onChange={(val, mk) => app.setMeshRenderState(targetId, { opacity: val }, mk)}
            />
          </PropertyRow>
          {hasMeshMaterial ? (
            <>
              <PropertyRow label="Transparent">
                <ToggleInput
                  checked={meshRenderState.transparent}
                  disabled={isLocked}
                  label={meshRenderState.transparent ? 'Enabled' : 'Opaque'}
                  onChange={(checked) =>
                    app.setMeshRenderState(targetId, { transparent: checked })
                  }
                />
              </PropertyRow>
              <PropertyRow label="Cull Mode">
                <SelectInput
                  value={meshRenderState.cullMode}
                  options={MESH_CULL_MODE_OPTIONS}
                  disabled={isLocked}
                  ariaLabel="Mesh Cull Mode"
                  onChange={(cullMode) => app.setMeshRenderState(targetId, { cullMode })}
                />
              </PropertyRow>
            </>
          ) : null}
          <div className={styles.inlineToggleGrid}>
            <ToggleInput
              checked={meshRenderState.castShadow}
              disabled={isLocked}
              label="Cast Shadow"
              onChange={(checked) => app.setMeshRenderState(targetId, { castShadow: checked })}
            />
            <ToggleInput
              checked={meshRenderState.receiveShadow}
              disabled={isLocked}
              label="Receive Shadow"
              onChange={(checked) => app.setMeshRenderState(targetId, { receiveShadow: checked })}
            />
          </div>
          <PropertyRow label="Frustum Cull">
            <ToggleInput
              checked={meshRenderState.ignoreFrustumCulling}
              disabled={isLocked}
              label="Ignore Culling"
              onChange={(checked) =>
                app.setMeshRenderState(targetId, { ignoreFrustumCulling: checked })
              }
            />
          </PropertyRow>
        </CollapsibleSection>
      ) : null}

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
            <SelectInput
              variant="field"
              disabled={isLocked}
              value={cameraState.projection}
              options={CAMERA_PROJECTION_OPTIONS}
              ariaLabel="Camera Projection"
              onChange={(nextProjection) => {
                updateCamera({
                  projection: nextProjection,
                });
              }}
            />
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
                <SelectInput
                  variant="field"
                  disabled={isLocked}
                  value={physicsState.bodyType}
                  options={PHYSICS_BODY_MODE_OPTIONS}
                  ariaLabel="Physics Body Type"
                  onChange={(nextBodyType) =>
                    updatePhysics({ bodyType: nextBodyType })
                  }
                />
              </PropertyRow>
              <PropertyRow label="Collider">
                <SelectInput
                  variant="field"
                  disabled={isLocked}
                  value={physicsState.shape}
                  options={PHYSICS_COLLIDER_SHAPE_OPTIONS}
                  ariaLabel="Physics Collider Shape"
                  onChange={(nextShape) =>
                    updatePhysics({ shape: nextShape })
                  }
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
              <SelectInput
                variant="field"
                value={gltfInfo.activeVariant ?? ''}
                options={[
                  { value: '', label: 'Default Material' },
                  ...gltfInfo.variants.map((v) => ({ value: v, label: v })),
                ]}
                ariaLabel="GLTF Material Variant"
                onChange={(val) => {
                  app.applyGltfVariant(targetId, val ? val : null);
                }}
              />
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
              {gltfInfo.submeshes.slice(0, 48).map((sub, idx) =>
                sub.nodeId ? (
                  <button
                    key={`${sub.nodeId}-${idx}`}
                    type="button"
                    className={styles.infoItemButton}
                    onClick={() => app.state.setSelection([sub.nodeId as string])}
                  >
                    <span>{sub.name}</span>
                    <span className={styles.infoMeta}>
                      {sub.triangleCount.toLocaleString()} tri
                    </span>
                  </button>
                ) : (
                  <div key={`${sub.name}-${idx}`} className={styles.infoItemRow}>
                    <span>{sub.name}</span>
                    <span className={styles.infoMeta}>
                      {sub.triangleCount.toLocaleString()} tri
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        </CollapsibleSection>
      ) : null}

      {gltfSubnodeInfo ? (
        <CollapsibleSection title="GLTF Subnode" defaultOpen={true}>
          <PropertyRow label="Role">
            <span className={styles.valueMono}>{gltfSubnodeInfo.role}</span>
          </PropertyRow>
          <PropertyRow label="Node Path">
            <span className={styles.valueMono} title={gltfSubnodeInfo.nodePath}>
              {gltfSubnodeInfo.nodePath}
            </span>
          </PropertyRow>
          {gltfSubnodeInfo.vertexCount !== null ? (
            <PropertyRow label="Vertices">
              <span className={styles.valueMono}>
                {gltfSubnodeInfo.vertexCount.toLocaleString()}
              </span>
            </PropertyRow>
          ) : null}
          {gltfSubnodeInfo.triangleCount !== null ? (
            <PropertyRow label="Triangles">
              <span className={styles.valueMono}>
                {gltfSubnodeInfo.triangleCount.toLocaleString()}
              </span>
            </PropertyRow>
          ) : null}
          {gltfSubnodeInfo.materialName ? (
            <>
              <div className={styles.subGroup}>
                <div className={styles.subGroupTitle}>Material Summary</div>
              </div>
              <PropertyRow label="Material">
                <span className={styles.valueMono}>{gltfSubnodeInfo.materialName}</span>
              </PropertyRow>
              {gltfSubnodeInfo.baseColorHex ? (
                <PropertyRow label="Base Color">
                  <span className={styles.swatchValueRow}>
                    <span
                      className={styles.swatchInline}
                      style={{ backgroundColor: gltfSubnodeInfo.baseColorHex }}
                    />
                    <span className={styles.valueMono}>{gltfSubnodeInfo.baseColorHex}</span>
                  </span>
                </PropertyRow>
              ) : null}
              {gltfSubnodeInfo.metallic !== null ? (
                <PropertyRow label="Metallic">
                  <span className={styles.valueMono}>{gltfSubnodeInfo.metallic.toFixed(2)}</span>
                </PropertyRow>
              ) : null}
              {gltfSubnodeInfo.roughness !== null ? (
                <PropertyRow label="Roughness">
                  <span className={styles.valueMono}>{gltfSubnodeInfo.roughness.toFixed(2)}</span>
                </PropertyRow>
              ) : null}
              {gltfSubnodeInfo.textureNames.length > 0 ? (
                <PropertyRow label="Textures">
                  <span className={styles.valueMono}>
                    {gltfSubnodeInfo.textureNames.join(', ')}
                  </span>
                </PropertyRow>
              ) : null}
            </>
          ) : null}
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
    </div>
  );
}
