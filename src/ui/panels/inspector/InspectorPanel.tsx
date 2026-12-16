import { ICON_SIZE } from '../../iconSizes';
import { Box, Palette } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import type { PBRMaterialSnapshot } from '../../../editor/core/LookDevTypes';
import {
  NODE_KIND,
  is2DNodeKind,
  isGltfSubnodeMetadata,
  isLightNodeKind,
} from '../../../editor/core/PrimitiveTypes';
import {
  PREVIEW_BACKDROP,
  type PreviewBackdrop,
} from '../../../editor/viewport/material/OffscreenPreviewRenderer';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  useEnvironmentRevision,
  useHierarchyRevision,
  usePropertyRevision,
  useSelectedAssetId,
  useSelectedIds,
  useSelectedPropertiesRevision,
  useViewportConfig,
} from '../../hooks/useEditorState';
import { hasDraggedAssetKind, readDraggedAsset } from '../../utils/assetDragPayload';
import { AssetDetailInspector } from './AssetDetailInspector';
import styles from './InspectorPanel.module.css';
import { aggregateInspectorSelection } from './multiSelectUtils';
import { InspectorMaterialSection } from './sections/material/InspectorMaterialSection';
import { InspectorObjectHeader } from './sections/InspectorObjectHeader';
import { InspectorObjectTabContent } from './sections/InspectorObjectTabContent';
import { InspectorStandaloneMaterialView } from './sections/material/InspectorStandaloneMaterialView';
import { resolvePbrDependencyState } from './sections/material/pbrDependencyRules';

const INSPECTOR_TAB = {
  OBJECT: 'object',
  MATERIAL: 'material',
} as const;

type InspectorTab = (typeof INSPECTOR_TAB)[keyof typeof INSPECTOR_TAB];

const INSPECTOR_TAB_STORAGE_KEY = 'redgpu-editor-inspector-tab';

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
  const rawSelectedIds = useSelectedIds();
  const hierarchyRevision = useHierarchyRevision();
  const [pinnedTargetId, setPinnedTargetId] = useState<string | null>(null);
  useEffect(() => {
    if (pinnedTargetId && !app.idMap.getObject(pinnedTargetId)) {
      setPinnedTargetId(null);
    }
  }, [app, pinnedTargetId, hierarchyRevision]);
  const selectedIds = useMemo(
    () => (pinnedTargetId ? [pinnedTargetId] : rawSelectedIds),
    [pinnedTargetId, rawSelectedIds]
  );
  const selectedAssetId = useSelectedAssetId();
  const targetId = selectedIds.length > 0 ? selectedIds[0] : null;
  const revision = useSelectedPropertiesRevision(selectedIds);
  const selectedAssetRevision = usePropertyRevision(selectedAssetId);
  const assetsRevision = useAssetsRevision();
  const envRevision = useEnvironmentRevision();
  const [inlineBackdrops, setInlineBackdrops] = useState<Record<string, PreviewBackdrop>>({});
  const [spotDirTick, setSpotDirTick] = useState(0);

  useEffect(() => {
    if (!targetId) return;
    const obj = app.idMap.getObject<RedGPU.Display.Mesh>(targetId);
    const meta = obj ? app.viewport.getNodeMetadata(obj) : null;
    if (meta?.nodeKind !== NODE_KIND.SPOT_LIGHT) return;
    const raf = requestAnimationFrame(() => setSpotDirTick((t) => t + 1));
    return () => cancelAnimationFrame(raf);
  }, [app, targetId, revision]);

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

  if (!targetId && selectedAssetId) {
    const selectedAssetEntry = app.assetRegistry.get(selectedAssetId);
    if (selectedAssetEntry && selectedAssetEntry.kind !== ASSET_KIND.MATERIAL) {
      return (
        <AssetDetailInspector
          app={app}
          assetId={selectedAssetId}
          revision={assetsRevision}
        />
      );
    }
    return (
      <InspectorStandaloneMaterialView
        app={app}
        selectedAssetId={selectedAssetId}
        selectedAssetRevision={selectedAssetRevision}
        envRevision={envRevision}
        textureAssets={textureAssets}
        sharedMaterials={sharedMaterials}
        onRenderPresetPreview={handleRenderPresetPreview}
      />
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

  const selection = aggregateInspectorSelection(selectedIds, targetId, mesh, nodeMeta, {
    getNode: (id) => app.idMap.getObject<RedGPU.Display.Mesh>(id),
    getNodeMetadata: (node) => app.viewport.getNodeMetadata(node),
    isEffectivelyLocked: (id) => app.isNodeEffectivelyLocked(id),
    isVisible: (node) => app.nodeMeta.isVisible(node),
    getTransform: (id) => app.getObjectTransform(id),
    isMeshRenderTarget: (id) => app.isMeshRenderTarget(id),
    getMeshRenderState: (id) => app.getMeshRenderState(id),
    hasMeshMaterial: (id) => app.hasMeshMaterial(id),
    getPBRMaterialState: (id) => app.getPBRMaterialState(id),
    getEmbeddedPbrTextureLabels: (id) => app.getEmbeddedPbrTextureLabels(id),
    getMaterialName: (id) => app.getMaterialName(id),
    getNodeSharedMaterialId: (id) => app.getNodeSharedMaterialId(id),
  });

  const {
    isLocked,
    isVisible,
    isVisibleMixed,
    transformMixed,
    isMeshRenderTarget,
    hasMeshMaterial,
    meshRenderState,
    meshRenderMixed,
    pbrState,
    pbrMixed,
    materialName,
    materialTitleMixed,
    sharedMaterialId,
    sharedMaterialMixed,
    anySharedMaterial,
    anyGltfSubnode,
    anyJointSelected,
    embeddedTextures,
  } = selection;
  isLockedRef.current = isLocked;

  const sharedMaterialUserCount =
    sharedMaterialId && !sharedMaterialMixed
      ? app.assetRegistry.getRefCount(sharedMaterialId)
      : 0;

  const isPbrTarget = Boolean(pbrState);
  const pbrDeps = pbrState
    ? resolvePbrDependencyState(pbrState, { embeddedTextures })
    : null;
  const isLightTarget = !isMultiSelect && isLightNodeKind(nodeMeta?.nodeKind);
  const isDirectionalLightOnly =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.DIRECTIONAL_LIGHT;
  const lightState = isLightTarget ? app.getLightState(targetId) : null;
  const isCameraTarget = !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.CAMERA;
  const cameraState = isCameraTarget ? app.getCameraState(targetId) : null;
  const isPipActive = isCameraTarget && viewportConfig.pipCameraNodeId === targetId;
  const sprite3DState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.SPRITE_3D
      ? app.getSprite3DState(targetId)
      : null;
  const spriteSheet3DState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.SPRITE_SHEET_3D
      ? app.getSpriteSheet3DState(targetId)
      : null;
  const spriteSheetPlaybackState = spriteSheet3DState
    ? app.getSpriteSheetPlaybackState(targetId)
    : null;
  const textField3DState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.TEXT_FIELD_3D
      ? app.getTextField3DState(targetId)
      : null;
  const textFieldPixelSize = textField3DState ? app.getTextField3DPixelSize(targetId) : null;
  const particleState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.PARTICLE_EMITTER
      ? app.getParticleEmitterState(targetId)
      : null;
  const particlePlaying = particleState ? (app.getParticlePlaybackState(targetId) ?? true) : false;
  const isAll2DSelection =
    selectedIds.length > 0 &&
    selectedIds.every((id) => {
      const obj = app.idMap.getObject(id);
      const meta = obj ? app.viewport.getNodeMetadata(obj) : null;
      return is2DNodeKind(meta?.nodeKind);
    });
  const scene2D = app.viewport.ui2d.scene2D;
  const is2DRoot =
    isAll2DSelection &&
    scene2D !== null &&
    selectedIds.every((id) => {
      const obj = app.idMap.getObject(id) as { parent?: unknown } | null;
      return obj?.parent === scene2D;
    });
  const transform2DState = isAll2DSelection ? app.getTransform2DState(targetId) : null;
  const sprite2DState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.SPRITE_2D
      ? app.getSprite2DState(targetId)
      : null;
  const spriteSheet2DState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.SPRITE_SHEET_2D
      ? app.getSpriteSheet2DState(targetId)
      : null;
  const spriteSheet2DPlaybackState = spriteSheet2DState
    ? app.getSpriteSheet2DPlaybackState(targetId)
    : null;
  const textField2DState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.TEXT_FIELD_2D
      ? app.getTextField2DState(targetId)
      : null;
  const activeBillboardState = sprite3DState ?? spriteSheet3DState ?? textField3DState;
  const isPointLight = !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.POINT_LIGHT;
  const isSpotLight = !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.SPOT_LIGHT;
  void spotDirTick;
  const spotDirection = isSpotLight ? app.viewport.getSpotLightDirection(mesh) : null;
  const rotationDisabledReason = activeBillboardState?.useBillboard
    ? 'Ignored while Billboard is enabled'
    : null;
  const scaleDisabledReason =
    activeBillboardState?.useBillboard && activeBillboardState?.usePixelSize
      ? 'Ignored while Billboard + Pixel Size is enabled'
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
        } else if (
          !isLocked &&
          (Boolean(sprite3DState) ||
            Boolean(spriteSheet3DState) ||
            Boolean(sprite2DState) ||
            Boolean(spriteSheet2DState)) &&
          hasDraggedAssetKind(event.dataTransfer, ASSET_KIND.TEXTURE)
        ) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(event) => {
        if (isLocked) return;
        const payload = readDraggedAsset(event.dataTransfer);
        if (!payload) return;
        if (hasMaterialTab && payload.kind === ASSET_KIND.MATERIAL) {
          event.preventDefault();
          event.stopPropagation();
          app.assignSharedMaterial(selectedIds, payload.id);
        } else if (payload.kind === ASSET_KIND.TEXTURE) {
          if (sprite3DState) {
            event.preventDefault();
            event.stopPropagation();
            app.setSprite3DState(targetId, { textureAssetId: payload.id });
          } else if (spriteSheet3DState) {
            event.preventDefault();
            event.stopPropagation();
            app.setSpriteSheet3DState(targetId, { textureAssetId: payload.id });
          } else if (sprite2DState) {
            event.preventDefault();
            event.stopPropagation();
            app.setSprite2DState(targetId, { textureAssetId: payload.id });
          } else if (spriteSheet2DState) {
            event.preventDefault();
            event.stopPropagation();
            app.setSpriteSheet2DState(targetId, { textureAssetId: payload.id });
          }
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
        isPinned={pinnedTargetId === targetId}
        isVisible={isVisible}
        isVisibleMixed={isVisibleMixed}
        gltfSubnodeInfo={gltfSubnodeInfo}
        onRename={(name) => app.renameObject(targetId, name)}
        onTogglePin={() => setPinnedTargetId((prev) => (prev === targetId ? null : targetId))}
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
            <Box size={ICON_SIZE.SM} />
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
            <Palette size={ICON_SIZE.SM} />
            <span>Material</span>
          </button>
        </div>
      ) : null}

      {effectiveInspectorTab === INSPECTOR_TAB.OBJECT ? (
        <InspectorObjectTabContent
          targetId={targetId}
          selectedIds={selectedIds}
          isMultiSelect={isMultiSelect}
          isLocked={isLocked}
          isGltfSubnode={isGltfSubnode}
          anyJointSelected={anyJointSelected}
          isDirectionalLightOnly={isDirectionalLightOnly}
          isCameraTarget={isCameraTarget}
          isPointLight={isPointLight}
          isSpotLight={isSpotLight}
          isLightTarget={isLightTarget}
          isPipActive={isPipActive}
          transform={transform}
          transformMixed={transformMixed}
          rotationDisabledReason={rotationDisabledReason}
          scaleDisabledReason={scaleDisabledReason}
          spotDirection={spotDirection}
          isMeshRenderTarget={isMeshRenderTarget}
          hasMeshMaterial={hasMeshMaterial}
          meshRenderState={meshRenderState}
          meshRenderMixed={meshRenderMixed}
          cullModeOverrideReason={pbrDeps?.cullModeOverrideReason}
          transparentAutoReason={pbrDeps?.transparentAutoReason}
          lightState={lightState}
          cameraState={cameraState}
          gltfInfo={gltfInfo}
          gltfSubnodeInfo={gltfSubnodeInfo}
          sprite3DState={sprite3DState}
          spriteSheet3DState={spriteSheet3DState}
          spriteSheetPlaybackState={spriteSheetPlaybackState}
          textField3DState={textField3DState}
          textFieldPixelSize={textFieldPixelSize}
          particleState={particleState}
          particlePlaying={particlePlaying}
          is2DRoot={is2DRoot}
          transform2DState={transform2DState}
          sprite2DState={sprite2DState}
          spriteSheet2DState={spriteSheet2DState}
          spriteSheet2DPlaybackState={spriteSheet2DPlaybackState}
          textField2DState={textField2DState}
          textureAssets={textureAssets}
        />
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
          clearEmbeddedOnPreset={isMultiSelect && anyGltfSubnode}
          embeddedTextures={embeddedTextures}
          isLocked={isLocked}
          onUpdatePbr={updatePbr}
          onAssignSharedMaterial={handleAssignSharedMaterial}
          onSaveAsSharedMaterial={handleSaveAsSharedMaterial}
          onRenameSharedMaterial={(id, nextName) => {
            app.renameAsset(id, nextName);
          }}
          onRenderPreview={handleRenderPreview}
          onRenderPresetPreview={handleRenderPresetPreview}
          previewBackdrop={objectMaterialBackdrop}
          onChangePreviewBackdrop={handleChangeObjectMaterialBackdrop}
          previewRevision={`${envRevision}:${objectMaterialBackdrop}`}
          onOpenShaderEditor={() =>
            app.openShaderEditor(
              sharedMaterialId ? { assetId: sharedMaterialId } : { nodeId: targetId }
            )
          }
        />
      ) : null}
    </div>
  );
}
