import { Box, Palette } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import {
  PBR_TEXTURE_CHANNELS,
  type EmbeddedPbrTextureLabels,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../../../editor/core/LookDevTypes';
import {
  GLTF_SUBNODE_ROLE,
  NODE_KIND,
  isGltfSubnodeMetadata,
  isLightNodeKind,
  type MeshRenderStateSnapshot,
} from '../../../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../../../editor/core/RenderDiagnosticsTypes';
import type {
  LakeSnapshot,
} from '../../../editor/core/RuntimeSimulationTypes';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';
import {
  PREVIEW_BACKDROP,
  type PreviewBackdrop,
} from '../../../editor/viewport/OffscreenPreviewRenderer';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  useEnvironmentRevision,
  usePropertyRevision,
  useSelectedAssetId,
  useSelectedIds,
  useSelectedPropertiesRevision,
  useViewportConfig,
} from '../../hooks/useEditorState';
import { hasDraggedAssetKind, readDraggedAsset } from '../../utils/assetDragPayload';
import styles from './InspectorPanel.module.css';
import {
  aggregateMeshRenderMixed,
  aggregatePbrMixed,
  aggregateTransformMixed,
  computeMixedBoolean,
} from './multiSelectUtils';
import { InspectorGltfRootSection } from './sections/InspectorGltfSection';
import { InspectorJointSection } from './sections/InspectorJointSection';
import {
  InspectorCameraSection,
  InspectorLightSection,
} from './sections/InspectorLightCameraSection';
import { InspectorMaterialSection } from './sections/InspectorMaterialSection';
import { resolvePbrDependencyState } from './sections/pbrDependencyRules';
import { InspectorMeshRendererSection } from './sections/InspectorMeshRendererSection';
import { InspectorObjectHeader } from './sections/InspectorObjectHeader';
import { InspectorLakeSection } from './sections/InspectorSimulationSection';
import { InspectorTransformSection } from './sections/InspectorTransformSection';

const INSPECTOR_TAB = {
  OBJECT: 'object',
  MATERIAL: 'material',
} as const;

type InspectorTab = (typeof INSPECTOR_TAB)[keyof typeof INSPECTOR_TAB];

const INSPECTOR_TAB_STORAGE_KEY = 'redgpu-editor-ui-inspector-tab';

function loadSavedInspectorTab(): InspectorTab {
  if (typeof localStorage === 'undefined') return INSPECTOR_TAB.OBJECT;
  try {
    const saved = localStorage.getItem(INSPECTOR_TAB_STORAGE_KEY);
    if (saved === INSPECTOR_TAB.OBJECT || saved === INSPECTOR_TAB.MATERIAL) {
      return saved;
    }
  } catch {
    // ignore storage access errors
  }
  return INSPECTOR_TAB.OBJECT;
}

export function InspectorPanel() {
  const app = useEditorApp();
  const [activeInspectorTab, setActiveInspectorTabState] = useState<InspectorTab>(() =>
    loadSavedInspectorTab()
  );
  const setActiveInspectorTab = useCallback((nextTab: InspectorTab) => {
    setActiveInspectorTabState(nextTab);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(INSPECTOR_TAB_STORAGE_KEY, nextTab);
      } catch {
        // ignore storage access errors
      }
    }
  }, []);
  const selectedIds = useSelectedIds();
  const selectedAssetId = useSelectedAssetId();
  const targetId = selectedIds.length > 0 ? selectedIds[0] : null;
  const revision = useSelectedPropertiesRevision(selectedIds);
  const selectedAssetRevision = usePropertyRevision(selectedAssetId);
  const assetsRevision = useAssetsRevision();
  const envRevision = useEnvironmentRevision();
  const [inlineBackdrops, setInlineBackdrops] = useState<Record<string, PreviewBackdrop>>({});

  const textureAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.TEXTURE);
  }, [app, assetsRevision]);

  const sharedMaterials = useMemo(() => {
    void assetsRevision;
    return app.listSharedMaterials();
  }, [app, assetsRevision]);

  const viewportConfig = useViewportConfig();
  const isLockedRef = useRef(false);
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  const updatePbr = useCallback(
    (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => {
      if (isLockedRef.current) return;
      const ids = selectedIdsRef.current;
      if (ids.length === 0) return;
      if (ids.length > 1) {
        app.setBatchPBRMaterialState(ids, patch, mergeKey);
      } else {
        app.setPBRMaterialState(ids[0], patch, mergeKey);
      }
    },
    [app]
  );

  const handleAssignSharedMaterial = useCallback(
    (nextSharedId: string | null) => {
      if (isLockedRef.current) return;
      app.assignSharedMaterial(selectedIdsRef.current, nextSharedId);
    },
    [app]
  );

  const handleSaveAsSharedMaterial = useCallback(() => {
    if (isLockedRef.current) return;
    app.saveNodesMaterialAsShared(selectedIdsRef.current);
  }, [app]);

  const handleRenderPreview = useCallback(
    (state: PBRMaterialSnapshot) => {
      const sid = targetId ? app.getNodeSharedMaterialId(targetId) : null;
      const mode = sid
        ? app.getSharedMaterialBackdrop(sid)
        : targetId
          ? (inlineBackdrops[targetId] ?? PREVIEW_BACKDROP.CHECKER)
          : PREVIEW_BACKDROP.CHECKER;
      return app.renderMaterialPreview(state, targetId, sid, mode);
    },
    [app, targetId, inlineBackdrops]
  );

  const handleRenderPresetPreview = useCallback(
    (state: PBRMaterialSnapshot, backdrop?: PreviewBackdrop) =>
      app.renderMaterialPreview(state, null, null, backdrop),
    [app]
  );

  const handleUpdateStandaloneMaterial = useCallback(
    (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => {
      if (!selectedAssetId) return;
      app.setSharedMaterialPbrState(selectedAssetId, patch, mergeKey);
    },
    [app, selectedAssetId]
  );

  const handleRenderStandalonePreview = useCallback(
    (state: PBRMaterialSnapshot) => app.renderMaterialPreview(state, null, selectedAssetId),
    [app, selectedAssetId]
  );

  if (!targetId && selectedAssetId) {
    void selectedAssetRevision;
    const assetEntry = app.assetRegistry.get(selectedAssetId);
    const standalonePbr = app.getSharedMaterialPbrState(selectedAssetId);
    if (!assetEntry || !standalonePbr) {
      return (
        <div className={styles.panel} data-testid="inspector-panel">
          <div className={styles.empty}>Selected material asset is no longer available.</div>
        </div>
      );
    }

    const standaloneBackdrop = app.getSharedMaterialBackdrop(selectedAssetId);

    return (
      <div className={styles.panel} data-testid="inspector-panel">
        <div className={styles.objectHeader} data-testid="inspector-material-asset-header">
          <div className={styles.objectMetaRow}>
            <div className={styles.objectHeaderRow}>
              <Palette size={14} />
              <span className={styles.multiSelectTitle}>{assetEntry.name}</span>
            </div>
            <span className={styles.kindBadge}>Material Asset</span>
          </div>
        </div>
        <InspectorMaterialSection
          targetId={selectedAssetId}
          pbrState={standalonePbr}
          materialName={assetEntry.name}
          textureAssets={textureAssets}
          sharedMaterials={sharedMaterials}
          sharedMaterialId={selectedAssetId}
          sharedMaterialUserCount={assetEntry.refCount}
          allowSharedMaterial={false}
          isStandaloneAsset
          isLocked={false}
          onUpdatePbr={handleUpdateStandaloneMaterial}
          onRenderPreview={handleRenderStandalonePreview}
          onRenderPresetPreview={handleRenderPresetPreview}
          previewBackdrop={standaloneBackdrop}
          onChangePreviewBackdrop={(mode) =>
            app.setSharedMaterialBackdrop(selectedAssetId, mode)
          }
          previewRevision={`${envRevision}:${standaloneBackdrop}`}
        />
      </div>
    );
  }

  if (!targetId) {
    return (
      <div className={styles.panel} data-testid="inspector-panel">
        <div className={styles.empty}>Select an object in the Viewport or Hierarchy.</div>
      </div>
    );
  }

  const mesh = app.idMap.getObject<RedGPU.Display.Mesh>(targetId);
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

  // Aggregate multi-select states cleanly
  let isLocked = app.isNodeEffectivelyLocked(targetId);
  isLockedRef.current = isLocked;
  let isVisible = app.nodeMeta.isVisible(mesh);
  let isVisibleMixed = false;
  let transformMixed = undefined;
  let isMeshRenderTarget = app.isMeshRenderTarget(targetId);
  let hasMeshMaterial = isMeshRenderTarget && app.hasMeshMaterial(targetId);
  let meshRenderState: MeshRenderStateSnapshot | null = isMeshRenderTarget
    ? app.getMeshRenderState(targetId)
    : null;
  let meshRenderMixed = undefined;
  let pbrState: PBRMaterialSnapshot | null = app.getPBRMaterialState(targetId);
  let pbrMixed = undefined;
  let materialName: string | null = app.getMaterialName(targetId);
  let materialTitleMixed = false;
  let sharedMaterialId: string | null = app.getNodeSharedMaterialId(targetId);
  let sharedMaterialMixed = false;
  let anySharedMaterial = Boolean(sharedMaterialId);
  let anyGltfSubnode = isGltfSubnodeMetadata(nodeMeta);
  let anyJointSelected =
    isGltfSubnodeMetadata(nodeMeta) && nodeMeta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT;
  let embeddedTextures: EmbeddedPbrTextureLabels = app.getEmbeddedPbrTextureLabels(targetId);

  if (isMultiSelect) {
    const visibleFlags: boolean[] = [];
    const transforms: TransformSnapshot[] = [];
    const renderStates: MeshRenderStateSnapshot[] = [];
    const pbrStates: PBRMaterialSnapshot[] = [];
    const embeddedMaps: EmbeddedPbrTextureLabels[] = [];
    const materialNames: Array<string | null> = [];
    const sharedIds: Array<string | null> = [];
    let allLocked = true;
    let allRenderTargets = true;
    let anyHasMeshMaterial = false;
    let allPbrTargets = true;
    anyGltfSubnode = false;
    anyJointSelected = false;
    embeddedTextures = {};

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!itemMesh) continue;
      const itemMeta = app.viewport.getNodeMetadata(itemMesh);
      if (isGltfSubnodeMetadata(itemMeta)) {
        anyGltfSubnode = true;
        if (itemMeta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT) {
          anyJointSelected = true;
        }
      }

      if (!app.isNodeEffectivelyLocked(id)) {
        allLocked = false;
      }
      visibleFlags.push(app.nodeMeta.isVisible(itemMesh));

      const tf = app.getObjectTransform(id);
      if (tf) transforms.push(tf);

      if (app.isMeshRenderTarget(id)) {
        const rs = app.getMeshRenderState(id);
        if (rs) {
          renderStates.push(rs);
          if (app.hasMeshMaterial(id)) anyHasMeshMaterial = true;
        } else {
          allRenderTargets = false;
        }
      } else {
        allRenderTargets = false;
      }

      const pbr = app.getPBRMaterialState(id);
      if (pbr) {
        pbrStates.push(pbr);
        embeddedMaps.push(app.getEmbeddedPbrTextureLabels(id));
        materialNames.push(app.getMaterialName(id));
        sharedIds.push(app.getNodeSharedMaterialId(id));
      } else {
        allPbrTargets = false;
      }
    }

    isLocked = allLocked;
    isLockedRef.current = isLocked;
    const visAgg = computeMixedBoolean(visibleFlags);
    isVisible = visAgg.value;
    isVisibleMixed = visAgg.mixed;
    transformMixed = aggregateTransformMixed(transforms);

    isMeshRenderTarget = allRenderTargets && renderStates.length > 0;
    hasMeshMaterial = isMeshRenderTarget && anyHasMeshMaterial;
    meshRenderState = isMeshRenderTarget ? renderStates[0] : null;
    meshRenderMixed = isMeshRenderTarget ? aggregateMeshRenderMixed(renderStates) : undefined;

    pbrState = allPbrTargets && pbrStates.length > 0 ? pbrStates[0] : null;
    pbrMixed = pbrState ? aggregatePbrMixed(pbrStates) : undefined;
    if (pbrState && embeddedMaps.length > 0) {
      for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
        const ch = PBR_TEXTURE_CHANNELS[c];
        let embeddedCount = 0;
        let firstLabel: string | undefined;
        let allSameLabel = true;
        for (let m = 0; m < embeddedMaps.length; m += 1) {
          const lbl = embeddedMaps[m][ch];
          if (lbl) {
            embeddedCount += 1;
            if (firstLabel === undefined) {
              firstLabel = lbl;
            } else if (firstLabel !== lbl) {
              allSameLabel = false;
            }
          }
        }
        if (embeddedCount === embeddedMaps.length && firstLabel) {
          embeddedTextures[ch] = allSameLabel ? firstLabel : 'Embedded (GLB)';
        } else if (embeddedCount > 0 && pbrMixed) {
          pbrMixed[ch] = true;
        }
      }
    }
    if (sharedIds.length > 0) {
      const firstShared = sharedIds[0];
      const allSameSharedAsset =
        firstShared !== null && sharedIds.every((sid) => sid === firstShared);
      sharedMaterialId = allSameSharedAsset ? firstShared : null;
      sharedMaterialMixed = !allSameSharedAsset;
      anySharedMaterial = sharedIds.some((sid) => sid !== null);
    } else {
      sharedMaterialId = null;
      sharedMaterialMixed = false;
      anySharedMaterial = false;
    }
    if (materialNames.length > 0) {
      const firstName = materialNames[0];
      const allSameName =
        firstName !== null && materialNames.every((name) => name === firstName);
      materialName = allSameName ? firstName : null;
      materialTitleMixed = !allSameName && !sharedMaterialId;
    } else {
      materialName = null;
      materialTitleMixed = false;
    }
  }

  const sharedMaterialUserCount =
    sharedMaterialId && !sharedMaterialMixed
      ? app.assetRegistry.getRefCount(sharedMaterialId)
      : 0;

  const isPbrTarget = Boolean(pbrState);
  const pbrDeps = pbrState
    ? resolvePbrDependencyState(pbrState, { embeddedTextures })
    : null;
  const isLightTarget = !isMultiSelect && isLightNodeKind(nodeMeta?.nodeKind);
  const lightState = isLightTarget ? app.getLightState(targetId) : null;
  const isCameraTarget = !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.CAMERA;
  const cameraState = isCameraTarget ? app.getCameraState(targetId) : null;
  const isPipActive = isCameraTarget && viewportConfig.pipCameraNodeId === targetId;
  const lakeState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.WATER_LAKE
      ? app.getLakeState(targetId)
      : null;
  const gltfInfo =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.GLTF_MODEL && !isGltfSubnode
      ? app.getGltfInspection(targetId)
      : null;
  const gltfSubnodeInfo = isGltfSubnode ? app.getGltfSubnodeInspection(targetId) : null;

  const updateVisibility = (visible: boolean) => {
    if (isLocked) return;
    if (isMultiSelect) {
      app.setBatchNodeVisibility(selectedIds, visible);
    } else {
      app.setNodeVisibility(targetId, visible);
    }
  };

  const updateMeshRender = (patch: Partial<MeshRenderStateSnapshot>) => {
    if (isLocked) return;
    if (isMultiSelect) {
      app.setBatchMeshRenderState(selectedIds, patch);
    } else {
      app.setMeshRenderState(targetId, patch);
    }
  };

  const updateLight = (patch: Partial<LightSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setLightState(targetId, patch, mergeKey);
  };

  const updateCamera = (patch: Partial<CameraSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setCameraState(targetId, patch, mergeKey);
  };

  const updateLake = (patch: Partial<LakeSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setLakeState(targetId, patch, mergeKey);
  };

  const hasMaterialTab = Boolean(isPbrTarget && pbrState);
  const effectiveInspectorTab: InspectorTab = hasMaterialTab
    ? activeInspectorTab
    : INSPECTOR_TAB.OBJECT;

  const objectMaterialBackdrop: PreviewBackdrop =
    sharedMaterialId && !sharedMaterialMixed
      ? app.getSharedMaterialBackdrop(sharedMaterialId)
      : (inlineBackdrops[targetId] ?? PREVIEW_BACKDROP.CHECKER);

  const handleChangeObjectMaterialBackdrop = (mode: PreviewBackdrop) => {
    if (sharedMaterialId && !sharedMaterialMixed) {
      app.setSharedMaterialBackdrop(sharedMaterialId, mode);
    } else {
      setInlineBackdrops((prev) => ({ ...prev, [targetId]: mode }));
    }
  };

  return (
    <div
      className={styles.panel}
      data-testid="inspector-panel"
      onDragOver={(event) => {
        if (
          !isLocked &&
          hasMaterialTab &&
          hasDraggedAssetKind(event.dataTransfer, ASSET_KIND.MATERIAL)
        ) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(event) => {
        if (isLocked || !hasMaterialTab) return;
        const payload = readDraggedAsset(event.dataTransfer);
        if (payload && payload.kind === ASSET_KIND.MATERIAL) {
          event.preventDefault();
          event.stopPropagation();
          app.assignSharedMaterial(selectedIds, payload.id);
        }
      }}
    >
      <InspectorObjectHeader
        targetId={targetId}
        selectedCount={selectedIds.length}
        currentName={mesh.name || ''}
        revision={revision}
        nodeKind={nodeMeta?.nodeKind}
        isLocked={isLocked}
        isVisible={isVisible}
        isVisibleMixed={isVisibleMixed}
        isGltfSubnode={isGltfSubnode}
        gltfSubnodeInfo={gltfSubnodeInfo}
        onRename={(name) => app.renameObject(targetId, name)}
        onToggleVisibility={updateVisibility}
        onSelectBreadcrumb={(nodeId) => app.state.setSelection([nodeId])}
        onSelectGltfRoot={() => app.selectGltfRoot(targetId)}
      />

      {hasMaterialTab ? (
        <div
          className={styles.inspectorTabBar}
          role="tablist"
          aria-label="Inspector Category Tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveInspectorTab === INSPECTOR_TAB.OBJECT}
            data-testid="inspector-tab-object"
            className={`${styles.inspectorTab} ${
              effectiveInspectorTab === INSPECTOR_TAB.OBJECT ? styles.inspectorTabActive : ''
            }`}
            onClick={() => setActiveInspectorTab(INSPECTOR_TAB.OBJECT)}
          >
            <Box size={13} />
            <span>Object</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveInspectorTab === INSPECTOR_TAB.MATERIAL}
            data-testid="inspector-tab-material"
            className={`${styles.inspectorTab} ${
              effectiveInspectorTab === INSPECTOR_TAB.MATERIAL ? styles.inspectorTabActive : ''
            }`}
            onClick={() => setActiveInspectorTab(INSPECTOR_TAB.MATERIAL)}
          >
            <Palette size={13} />
            <span>Material</span>
          </button>
        </div>
      ) : null}

      {effectiveInspectorTab === INSPECTOR_TAB.OBJECT ? (
        <>
          {!anyJointSelected ? (
            <InspectorTransformSection
              targetId={targetId}
              selectedIds={selectedIds}
              transform={transform}
              mixedFields={transformMixed}
              isLocked={isLocked}
              isGltfSubnode={isGltfSubnode}
            />
          ) : null}

          {isMeshRenderTarget && meshRenderState ? (
            <InspectorMeshRendererSection
              meshRenderState={meshRenderState}
              mixedFields={meshRenderMixed}
              hasMeshMaterial={hasMeshMaterial}
              isLocked={isLocked}
              scopeBadge={gltfInfo ? 'All Submeshes' : undefined}
              cullModeOverrideReason={pbrDeps?.cullModeOverrideReason}
              transparentAutoReason={pbrDeps?.transparentAutoReason}
              onUpdateMeshRender={updateMeshRender}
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
              onSelectSubnodes={(nodeIds) => app.state.setSelection(nodeIds)}
            />
          ) : null}

          {gltfSubnodeInfo?.jointInfo ? (
            <InspectorJointSection
              jointInfo={gltfSubnodeInfo.jointInfo}
              onSelectNode={(nodeId) => app.state.setSelection([nodeId])}
              onStopAnimation={() => app.playGltfAnimation(gltfSubnodeInfo.rootId, null)}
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
        </>
      ) : null}

      {effectiveInspectorTab === INSPECTOR_TAB.MATERIAL && hasMaterialTab && pbrState ? (
        <InspectorMaterialSection
          targetId={isMultiSelect ? 'multi' : targetId}
          pbrState={pbrState}
          mixedFields={pbrMixed}
          materialName={materialName}
          materialTitleMixed={materialTitleMixed}
          textureAssets={textureAssets}
          sharedMaterials={sharedMaterials}
          sharedMaterialId={sharedMaterialId}
          sharedMaterialMixed={sharedMaterialMixed}
          canClearSharedMaterial={anySharedMaterial}
          sharedMaterialUserCount={sharedMaterialUserCount}
          allowSharedMaterial={!anyGltfSubnode}
          embeddedTextures={embeddedTextures}
          isLocked={isLocked}
          onUpdatePbr={updatePbr}
          onAssignSharedMaterial={handleAssignSharedMaterial}
          onSaveAsSharedMaterial={handleSaveAsSharedMaterial}
          onRenderPreview={handleRenderPreview}
          onRenderPresetPreview={handleRenderPresetPreview}
          previewBackdrop={objectMaterialBackdrop}
          onChangePreviewBackdrop={handleChangeObjectMaterialBackdrop}
          previewRevision={`${envRevision}:${objectMaterialBackdrop}`}
        />
      ) : null}
    </div>
  );
}
