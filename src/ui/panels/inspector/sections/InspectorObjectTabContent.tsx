import type { AssetEntry } from '../../../../editor/core/AssetRegistry';
import type { TransformSnapshot } from '../../../../editor/core/commands/SetTransformCommand';
import type { LightSnapshot } from '../../../../editor/core/LookDevTypes';
import type { ParticleEmitterSnapshot } from '../../../../editor/core/ParticleTypes';
import type { MeshRenderStateSnapshot } from '../../../../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../../../../editor/core/RenderDiagnosticsTypes';
import type {
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
  LakeSnapshot,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { useEditorApp } from '../../../EditorAppContext';
import { InspectorGltfRootSection } from './InspectorGltfSection';
import { InspectorJointSection } from './InspectorJointSection';
import {
  InspectorCameraSection,
  InspectorLightSection,
} from './InspectorLightCameraSection';
import { InspectorMeshRendererSection } from './InspectorMeshRendererSection';
import { InspectorParticleSection } from './InspectorParticleSection';
import { InspectorLakeSection } from './InspectorSimulationSection';
import {
  InspectorSprite3DSection,
  InspectorSpriteSheet3DSection,
} from './InspectorSpriteSection';
import { InspectorTextFieldSection } from './InspectorTextFieldSection';
import { InspectorTransformSection } from './InspectorTransformSection';

export interface InspectorObjectTabContentProps {
  targetId: string;
  selectedIds: string[];
  isMultiSelect: boolean;
  isLocked: boolean;
  isGltfSubnode: boolean;
  anyJointSelected: boolean;
  isDirectionalLightOnly: boolean;
  isCameraTarget: boolean;
  isPointLight: boolean;
  isSpotLight: boolean;
  isLightTarget: boolean;
  isPipActive: boolean;
  transform: TransformSnapshot;
  transformMixed?: Partial<Record<keyof TransformSnapshot, boolean>>;
  rotationDisabledReason: string | null;
  scaleDisabledReason: string | null;
  spotDirection: { x: number; y: number; z: number } | null;
  isMeshRenderTarget: boolean;
  hasMeshMaterial: boolean;
  meshRenderState: MeshRenderStateSnapshot | null;
  meshRenderMixed?: Partial<Record<keyof MeshRenderStateSnapshot, boolean>>;
  cullModeOverrideReason?: string | null;
  transparentAutoReason?: string | null;
  lightState: LightSnapshot | null;
  cameraState: CameraSnapshot | null;
  gltfInfo: GltfInspectionInfo | null;
  gltfSubnodeInfo: GltfSubnodeInspectionInfo | null;
  lakeState: LakeSnapshot | null;
  sprite3DState: Sprite3DSnapshot | null;
  spriteSheet3DState: SpriteSheet3DSnapshot | null;
  spriteSheetPlaybackState: 'play' | 'pause' | 'stop' | null;
  textField3DState: TextField3DSnapshot | null;
  textFieldPixelSize: number | null;
  particleState: ParticleEmitterSnapshot | null;
  particlePlaying: boolean;
  textureAssets: AssetEntry[];
}

export function InspectorObjectTabContent({
  targetId,
  selectedIds,
  isMultiSelect,
  isLocked,
  isGltfSubnode,
  anyJointSelected,
  isDirectionalLightOnly,
  isCameraTarget,
  isPointLight,
  isSpotLight,
  isLightTarget,
  isPipActive,
  transform,
  transformMixed,
  rotationDisabledReason,
  scaleDisabledReason,
  spotDirection,
  isMeshRenderTarget,
  hasMeshMaterial,
  meshRenderState,
  meshRenderMixed,
  cullModeOverrideReason,
  transparentAutoReason,
  lightState,
  cameraState,
  gltfInfo,
  gltfSubnodeInfo,
  lakeState,
  sprite3DState,
  spriteSheet3DState,
  spriteSheetPlaybackState,
  textField3DState,
  textFieldPixelSize,
  particleState,
  particlePlaying,
  textureAssets,
}: InspectorObjectTabContentProps) {
  const app = useEditorApp();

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

  return (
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
          cullModeOverrideReason={cullModeOverrideReason}
          transparentAutoReason={transparentAutoReason}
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
  );
}
