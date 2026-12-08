import { Box, Palette } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import type { LightSnapshot, PBRMaterialSnapshot } from '../../../editor/core/LookDevTypes';
import {
  NODE_KIND,
  isGltfSubnodeMetadata,
  isLightNodeKind,
  type MeshRenderStateSnapshot,
} from '../../../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../../../editor/core/RenderDiagnosticsTypes';
import type {
  LakeSnapshot,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
} from '../../../editor/core/RuntimeSimulationTypes';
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
import { aggregateInspectorSelection } from './multiSelectUtils';
import { InspectorGltfRootSection } from './sections/InspectorGltfSection';
import { InspectorJointSection } from './sections/InspectorJointSection';
import {
  InspectorCameraSection,
  InspectorLightSection,
} from './sections/InspectorLightCameraSection';
import { InspectorMaterialSection } from './sections/InspectorMaterialSection';
import { InspectorMeshRendererSection } from './sections/InspectorMeshRendererSection';
import { InspectorObjectHeader } from './sections/InspectorObjectHeader';
import { InspectorLakeSection } from './sections/InspectorSimulationSection';
import {
  InspectorSprite3DSection,
  InspectorSpriteSheet3DSection,
} from './sections/InspectorSpriteSection';
import { InspectorTextFieldSection } from './sections/InspectorTextFieldSection';
import { InspectorParticleSection } from './sections/InspectorParticleSection';
import { InspectorStandaloneMaterialView } from './sections/InspectorStandaloneMaterialView';
import { InspectorTransformSection } from './sections/InspectorTransformSection';
import { resolvePbrDependencyState } from './sections/pbrDependencyRules';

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
  const selectedIds = useSelectedIds();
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
  const lakeState =
    !isMultiSelect && nodeMeta?.nodeKind === NODE_KIND.WATER_LAKE
      ? app.getLakeState(targetId)
      : null;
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

  const updateSprite3D = (patch: Partial<Sprite3DSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setSprite3DState(targetId, patch, mergeKey);
  };

  const updateSpriteSheet3D = (patch: Partial<SpriteSheet3DSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setSpriteSheet3DState(targetId, patch, mergeKey);
  };

  const controlSpriteSheetPlayback = (action: 'play' | 'pause' | 'stop') => {
    app.controlSpriteSheetPlayback(targetId, action);
  };

  const updateTextField3D = (patch: Partial<TextField3DSnapshot>, mergeKey?: string) => {
    if (isLocked) return;
    app.setTextField3DState(targetId, patch, mergeKey);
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
          (Boolean(sprite3DState) || Boolean(spriteSheet3DState)) &&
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
            updateSprite3D({ textureAssetId: payload.id });
          } else if (spriteSheet3DState) {
            event.preventDefault();
            event.stopPropagation();
            updateSpriteSheet3D({ textureAssetId: payload.id });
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
          {!anyJointSelected && !isDirectionalLightOnly ? (
            <InspectorTransformSection
              targetId={targetId}
              selectedIds={selectedIds}
              transform={transform}
              mixedFields={transformMixed}
              isLocked={isLocked}
              isGltfSubnode={isGltfSubnode}
              rotationDisabledReason={rotationDisabledReason}
              scaleDisabledReason={scaleDisabledReason}
              hideHeaderActions={isCameraTarget || isPointLight || isSpotLight}
              hideRotation={isPointLight}
              hideScale={isCameraTarget || isPointLight || isSpotLight}
              derivedDirection={spotDirection}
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

          {sprite3DState ? (
            <InspectorSprite3DSection
              targetId={targetId}
              spriteState={sprite3DState}
              textureAssets={textureAssets}
              isLocked={isLocked}
              onUpdateSprite={updateSprite3D}
            />
          ) : null}

          {spriteSheet3DState ? (
            <InspectorSpriteSheet3DSection
              targetId={targetId}
              sheetState={spriteSheet3DState}
              playbackState={spriteSheetPlaybackState}
              textureAssets={textureAssets}
              previewImageUrl={app.getAssetObjectUrl(spriteSheet3DState.textureAssetId)}
              isLocked={isLocked}
              onUpdateSheet={updateSpriteSheet3D}
              onControlPlayback={controlSpriteSheetPlayback}
            />
          ) : null}

          {textField3DState ? (
            <InspectorTextFieldSection
              targetId={targetId}
              textFieldState={textField3DState}
              runtimePixelSize={textFieldPixelSize}
              isLocked={isLocked}
              onUpdateTextField={updateTextField3D}
            />
          ) : null}

          {particleState ? (
            <InspectorParticleSection
              targetId={targetId}
              state={particleState}
              isPlaying={particlePlaying}
              isLocked={isLocked}
              textureAssets={textureAssets}
              onChange={(patch, mergeKey) => {
                if (isLocked) return;
                app.setParticleEmitterState(targetId, patch, mergeKey);
              }}
              onApplyPreset={(presetId) => {
                if (isLocked) return;
                app.applyParticlePreset(targetId, presetId);
              }}
              onPlayback={(action) => {
                if (isLocked) return;
                app.controlParticlePlayback(targetId, action);
              }}
              onBurst={(count) => {
                if (isLocked) return;
                app.burstParticleEmitter(targetId, count);
              }}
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
