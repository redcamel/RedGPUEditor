import { ClipboardPaste, Copy, Link2, RotateCcw, Unlink2 } from 'lucide-react';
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
} from '../../../editor/core/RuntimeSimulationTypes';
import type { BatchTransformItem } from '../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import { PropertyRow } from '../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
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
import { InspectorGltfRootSection } from './sections/InspectorGltfSection';
import {
  InspectorCameraSection,
  InspectorLightSection,
} from './sections/InspectorLightCameraSection';
import { InspectorMaterialSection } from './sections/InspectorMaterialSection';
import {
  InspectorLakeSection,
  InspectorParticleSection,
} from './sections/InspectorSimulationSection';

const MESH_CULL_MODE_OPTIONS: SelectOption<MeshCullMode>[] = [
  { value: MESH_CULL_MODE.BACK, label: 'Back' },
  { value: MESH_CULL_MODE.FRONT, label: 'Front' },
  { value: MESH_CULL_MODE.NONE, label: 'None (Double-Sided)' },
];

const SCALE_LOCK_STORAGE_KEY = 'redgpu-editor-ui-scale-lock';
let copiedTransformClipboard: TransformSnapshot | null = null;

function readSavedScaleLock(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SCALE_LOCK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function roundTransformVal(val: number): number {
  const rounded = Math.round(val * 1000) / 1000;
  return Number.isFinite(rounded) ? rounded : 0;
}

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
  const [scaleLocked, setScaleLocked] = useState<boolean>(() => readSavedScaleLock());
  const [hasCopiedTransform, setHasCopiedTransform] = useState<boolean>(
    () => copiedTransformClipboard !== null
  );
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

  const toggleScaleLock = () => {
    setScaleLocked((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SCALE_LOCK_STORAGE_KEY, next ? '1' : '0');
        } catch {
          // Ignore storage write errors.
        }
      }
      return next;
    });
  };

  const updateScaleField = (
    axis: 'x' | 'y' | 'z',
    nextValue: number,
    mergeKey?: string
  ) => {
    const key: 'scaleX' | 'scaleY' | 'scaleZ' =
      axis === 'x' ? 'scaleX' : axis === 'y' ? 'scaleY' : 'scaleZ';
    if (!scaleLocked) {
      updateTransformField(key, nextValue, mergeKey);
      return;
    }
    if (isLocked) return;

    const applyUniform = (current: TransformSnapshot): TransformSnapshot => {
      const prevAxis = current[key];
      if (Math.abs(prevAxis) > 1e-5) {
        const ratio = nextValue / prevAxis;
        return {
          ...current,
          scaleX: key === 'scaleX' ? nextValue : roundTransformVal(current.scaleX * ratio),
          scaleY: key === 'scaleY' ? nextValue : roundTransformVal(current.scaleY * ratio),
          scaleZ: key === 'scaleZ' ? nextValue : roundTransformVal(current.scaleZ * ratio),
        };
      }
      return {
        ...current,
        scaleX: nextValue,
        scaleY: nextValue,
        scaleZ: nextValue,
      };
    };

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      if (!current) return;
      app.setObjectTransform(targetId, current, applyUniform(current), mergeKey, 'inspector');
      return;
    }

    const baseCurrent = app.getObjectTransform(targetId);
    if (!baseCurrent) return;
    const prevBase = baseCurrent[key];
    const hasRatio = Math.abs(prevBase) > 1e-5;
    const ratio = hasRatio ? nextValue / prevBase : 1;
    const delta = nextValue - prevBase;
    const batchItems: BatchTransformItem[] = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: hasRatio
          ? {
              ...itemCurrent,
              scaleX: roundTransformVal(itemCurrent.scaleX * ratio),
              scaleY: roundTransformVal(itemCurrent.scaleY * ratio),
              scaleZ: roundTransformVal(itemCurrent.scaleZ * ratio),
            }
          : {
              ...itemCurrent,
              scaleX: roundTransformVal(itemCurrent.scaleX + delta),
              scaleY: roundTransformVal(itemCurrent.scaleY + delta),
              scaleZ: roundTransformVal(itemCurrent.scaleZ + delta),
            },
      });
    }

    if (batchItems.length > 0) {
      app.applyBatchTransform(batchItems, mergeKey, 'inspector');
    }
  };

  const copyTransform = () => {
    const current = app.getObjectTransform(targetId);
    if (!current) return;
    copiedTransformClipboard = { ...current };
    setHasCopiedTransform(true);
  };

  const pasteTransform = () => {
    if (isLocked || !copiedTransformClipboard) return;
    const pasted = { ...copiedTransformClipboard };

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      if (!current) return;
      app.setObjectTransform(targetId, current, pasted, undefined, 'inspector');
      return;
    }

    const batchItems: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: { ...pasted },
      });
    }
    if (batchItems.length > 0) {
      app.applyBatchTransform(batchItems, undefined, 'inspector');
    }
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
      <div className={styles.objectHeader} data-testid="inspector-object-header">
        {gltfSubnodeInfo && gltfSubnodeInfo.breadcrumbs.length > 0 ? (
          <div
            className={styles.breadcrumbBar}
            data-testid="gltf-subnode-breadcrumb"
            title={gltfSubnodeInfo.breadcrumbs.map((c) => c.name).join(' › ')}
          >
            {gltfSubnodeInfo.breadcrumbs.map((crumb, idx) => {
              const isLast = idx === gltfSubnodeInfo.breadcrumbs.length - 1;
              return (
                <span key={crumb.id} className={styles.breadcrumbChunk}>
                  {idx > 0 ? <span className={styles.breadcrumbSep}>›</span> : null}
                  {isLast ? (
                    <span className={styles.breadcrumbCurrent} title={crumb.name}>
                      {crumb.name}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={styles.breadcrumbItem}
                      title={crumb.name}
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

        <div className={styles.objectHeaderRow}>
          {isMultiSelect ? (
            <div className={styles.multiSelectTitle}>
              Selection ({selectedIds.length} objects)
            </div>
          ) : (
            <>
              <input
                type="text"
                className={styles.nameInput}
                disabled={isLocked || isGltfSubnode}
                aria-label="Object Name"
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
              {objectBadge}
            </>
          )}
        </div>

        {!isMultiSelect ? (
          <div className={styles.objectMetaRow}>
            <span className={styles.objectUuid} title={targetId}>
              ID {targetId.slice(0, 13)}
            </span>
            <div className={styles.objectMetaActions}>
              {gltfSubnodeInfo ? (
                <button
                  type="button"
                  className={styles.sectionActionButton}
                  data-testid="gltf-select-root-btn"
                  title={`Select GLTF Root (${gltfSubnodeInfo.rootName})`}
                  onClick={() => app.selectGltfRoot(targetId)}
                >
                  <span>Select Root</span>
                </button>
              ) : null}
              <ToggleInput
                checked={isVisible}
                disabled={isLocked}
                label={isVisible ? 'Visible' : 'Hidden'}
                onChange={(checked) => app.setNodeVisibility(targetId, checked)}
              />
            </div>
          </div>
        ) : null}
      </div>

      <CollapsibleSection
        title="Transform"
        defaultOpen={true}
        headerActions={
          <>
            <button
              type="button"
              className={styles.sectionActionButton}
              data-testid="transform-copy-btn"
              title="Copy Transform"
              aria-label="Copy Transform"
              onClick={copyTransform}
            >
              <Copy size={13} />
            </button>
            <button
              type="button"
              className={styles.sectionActionButton}
              data-testid="transform-paste-btn"
              title="Paste Transform"
              aria-label="Paste Transform"
              disabled={isLocked || !hasCopiedTransform}
              onClick={pasteTransform}
            >
              <ClipboardPaste size={13} />
            </button>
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
          </>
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
          <div className={styles.scaleRowWrap}>
            <div className={styles.scaleVectorSlot}>
              <VectorInput
                x={transform.scaleX}
                y={transform.scaleY}
                z={transform.scaleZ}
                step={0.05}
                disabled={isLocked}
                onChange={updateScaleField}
              />
            </div>
            <button
              type="button"
              className={
                scaleLocked
                  ? `${styles.scaleLockButton} ${styles.scaleLockButtonActive}`
                  : styles.scaleLockButton
              }
              data-testid="transform-scale-lock-btn"
              aria-label="Toggle Uniform Scale Lock"
              aria-pressed={scaleLocked}
              title={scaleLocked ? 'Uniform Scale Lock (On)' : 'Uniform Scale Lock (Off)'}
              disabled={isLocked}
              onClick={toggleScaleLock}
            >
              {scaleLocked ? <Link2 size={14} /> : <Unlink2 size={14} />}
            </button>
          </div>
        </PropertyRow>
      </CollapsibleSection>

      {isMeshRenderTarget && meshRenderState ? (
        <CollapsibleSection title="Mesh Renderer" defaultOpen={true}>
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
                  ariaLabel="Mesh Renderer Cull Mode"
                  onChange={(cullMode) => app.setMeshRenderState(targetId, { cullMode })}
                />
              </PropertyRow>
            </>
          ) : null}
          <PropertyRow label="Cast Shadow">
            <ToggleInput
              checked={meshRenderState.castShadow}
              disabled={isLocked}
              label={meshRenderState.castShadow ? 'Enabled' : 'Disabled'}
              onChange={(checked) => app.setMeshRenderState(targetId, { castShadow: checked })}
            />
          </PropertyRow>
          <PropertyRow label="Receive Shadow">
            <ToggleInput
              checked={meshRenderState.receiveShadow}
              disabled={isLocked}
              label={meshRenderState.receiveShadow ? 'Enabled' : 'Disabled'}
              onChange={(checked) => app.setMeshRenderState(targetId, { receiveShadow: checked })}
            />
          </PropertyRow>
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

      {gltfInfo ? (
        <InspectorGltfRootSection
          gltfInfo={gltfInfo}
          onApplyVariant={(variant) => app.applyGltfVariant(targetId, variant)}
          onPlayAnimation={(clipIndex) => app.playGltfAnimation(targetId, clipIndex)}
          onSelectSubnode={(nodeId) => app.state.setSelection([nodeId])}
        />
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
