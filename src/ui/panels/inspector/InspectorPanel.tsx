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
  type MeshCullMode,
} from '../../../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../../../editor/core/RenderDiagnosticsTypes';
import type {
  LakeSnapshot,
  ParticleEmitterSnapshot,
  PhysicsBodySnapshot,
} from '../../../editor/core/RuntimeSimulationTypes';
import type { BatchTransformItem } from '../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';
import { CollapsibleSection } from '../../components/CollapsibleSection';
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
import { InspectorGltfRootSection, InspectorGltfSubnodeSection } from './sections/InspectorGltfSection';
import {
  InspectorCameraSection,
  InspectorLightSection,
} from './sections/InspectorLightCameraSection';
import { InspectorMaterialSection } from './sections/InspectorMaterialSection';
import {
  InspectorLakeSection,
  InspectorParticleSection,
  InspectorPhysicsSection,
} from './sections/InspectorSimulationSection';

const MESH_CULL_MODE_OPTIONS: SelectOption<MeshCullMode>[] = [
  { value: MESH_CULL_MODE.BACK, label: 'Back' },
  { value: MESH_CULL_MODE.FRONT, label: 'Front' },
  { value: MESH_CULL_MODE.NONE, label: 'None (Double-Sided)' },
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
  const pbrState = !isMultiSelect ? app.getPBRMaterialState(targetId) : null;
  const isPbrTarget = Boolean(pbrState);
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
        <InspectorMaterialSection
          targetId={targetId}
          pbrState={pbrState}
          textureAssets={textureAssets}
          isLocked={isLocked}
          onUpdatePbr={updatePbr}
        />
      ) : null}

      {isLightTarget && lightState ? (
        <InspectorLightSection
          targetId={targetId}
          lightState={lightState}
          isLocked={isLocked}
          onUpdateLight={updateLight}
        />
      ) : null}

      {isCameraTarget && cameraState ? (
        <InspectorCameraSection
          targetId={targetId}
          cameraState={cameraState}
          isLocked={isLocked}
          isPipActive={isPipActive}
          onUpdateCamera={updateCamera}
          onTogglePip={() => app.setPipCameraNode(isPipActive ? null : targetId)}
        />
      ) : null}

      {physicsState ? (
        <InspectorPhysicsSection
          targetId={targetId}
          physicsState={physicsState}
          isLocked={isLocked}
          onUpdatePhysics={updatePhysics}
        />
      ) : null}

      {gltfInfo ? (
        <InspectorGltfRootSection
          gltfInfo={gltfInfo}
          onApplyVariant={(variant) => app.applyGltfVariant(targetId, variant)}
          onPlayAnimation={(clipIndex) => app.playGltfAnimation(targetId, clipIndex)}
          onSelectSubnode={(nodeId) => app.state.setSelection([nodeId])}
        />
      ) : null}

      {gltfSubnodeInfo ? (
        <InspectorGltfSubnodeSection gltfSubnodeInfo={gltfSubnodeInfo} />
      ) : null}

      {particleState ? (
        <InspectorParticleSection
          targetId={targetId}
          particleState={particleState}
          isLocked={isLocked}
          onUpdateParticle={updateParticle}
        />
      ) : null}

      {lakeState ? (
        <InspectorLakeSection
          targetId={targetId}
          lakeState={lakeState}
          isLocked={isLocked}
          onUpdateLake={updateLake}
        />
      ) : null}
    </div>
  );
}
