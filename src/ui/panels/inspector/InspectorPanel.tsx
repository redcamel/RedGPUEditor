import { useMemo } from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import {
  isLightNodeKind,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../../../editor/core/LookDevTypes';
import {
  NODE_KIND,
  isGltfSubnodeMetadata,
  type MeshRenderStateSnapshot,
} from '../../../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../../../editor/core/RenderDiagnosticsTypes';
import type {
  LakeSnapshot,
  ParticleEmitterSnapshot,
} from '../../../editor/core/RuntimeSimulationTypes';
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
import { InspectorMeshRendererSection } from './sections/InspectorMeshRendererSection';
import { InspectorObjectHeader } from './sections/InspectorObjectHeader';
import {
  InspectorLakeSection,
  InspectorParticleSection,
} from './sections/InspectorSimulationSection';
import { InspectorTransformSection } from './sections/InspectorTransformSection';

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

  const updateMeshRender = (patch: Partial<MeshRenderStateSnapshot>) => {
    if (isLocked) return;
    app.setMeshRenderState(targetId, patch);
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

  return (
    <div className={styles.panel} data-testid="inspector-panel">
      <InspectorObjectHeader
        targetId={targetId}
        selectedCount={selectedIds.length}
        currentName={mesh.name || ''}
        revision={revision}
        nodeKind={nodeMeta?.nodeKind}
        isLocked={isLocked}
        isVisible={isVisible}
        isGltfSubnode={isGltfSubnode}
        gltfSubnodeInfo={gltfSubnodeInfo}
        onRename={(name) => app.renameObject(targetId, name)}
        onToggleVisibility={(visible) => app.setNodeVisibility(targetId, visible)}
        onSelectBreadcrumb={(nodeId) => app.state.setSelection([nodeId])}
        onSelectGltfRoot={() => app.selectGltfRoot(targetId)}
      />

      <InspectorTransformSection
        targetId={targetId}
        selectedIds={selectedIds}
        transform={transform}
        isLocked={isLocked}
        isGltfSubnode={isGltfSubnode}
      />

      {isMeshRenderTarget && meshRenderState ? (
        <InspectorMeshRendererSection
          meshRenderState={meshRenderState}
          hasMeshMaterial={hasMeshMaterial}
          isLocked={isLocked}
          onUpdateMeshRender={updateMeshRender}
        />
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
