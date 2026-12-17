import type { EditorMcpAppSource, McpToolHost } from './McpHostTypes';

export function createEditorMcpHost(app: EditorMcpAppSource): McpToolHost {
  return {
    // Core Scene & History
    exportSceneJson: () => app.exportSceneJson(),
    importSceneJsonAsync: (rawJson) => app.importSceneJsonAsync(rawJson),
    getSceneName: () => app.sceneName,
    setSceneName: (name) => {
      app.setSceneName(name);
    },
    newScene: (options) => app.newScene(options),
    undo: () => app.history.undo(),
    redo: () => app.history.redo(),

    // Selection & Hierarchy
    getSelectedIds: () => app.state.selectedIds,
    setSelection: (ids) => {
      app.state.setSelection(ids);
    },
    addNode: (kind, parentId) => app.addNode(kind, parentId),
    renameObject: (nodeId, nextName) => app.renameObject(nodeId, nextName),
    removeSelectedObjects: () => {
      app.removeSelectedObjects();
    },
    reparentRelative: (sourceId, targetId, placement, keepWorldTransform) =>
      app.reparentRelative(sourceId, targetId, placement, keepWorldTransform),
    setNodeVisibility: (nodeId, visible) => app.setNodeVisibility(nodeId, visible),
    setBatchNodeVisibility: (nodeIds, visible) => app.setBatchNodeVisibility(nodeIds, visible),
    setNodeLocked: (nodeId, locked) => app.setNodeLocked(nodeId, locked),
    setNodesScaleLocked: (nodeIds, locked) => {
      app.setNodesScaleLocked(nodeIds, locked);
    },
    duplicateSelectedObjects: () => app.duplicateSelectedObjects(),
    groupSelectedObjects: () => app.groupSelectedObjects(),
    resetSelectedTransforms: () => app.resetSelectedTransforms(),
    getObjectTransform: (id) => app.getObjectTransform(id),
    setObjectTransform: (id, next) => {
      const prev = app.getObjectTransform(id);
      if (!prev) return false;
      return app.setObjectTransform(id, prev, next);
    },
    getNodeWorldBounds: (id) => app.getNodeWorldBounds(id),

    // Viewport, Camera & Diagnostics
    runBatchedEvents: (fn) => app.runBatchedEvents(fn),
    captureViewportScreenshot: (maxWidth) => app.captureViewportScreenshot(maxWidth),
    setShadingMode: (mode) => {
      app.setShadingMode(mode);
    },
    getCameraState: (id) => app.getCameraState(id),
    setCameraState: (id, patch) => app.setCameraState(id, patch),
    getPipCameraNodeId: () => app.getPipCameraNodeId(),
    setPipCameraNode: (nodeId) => {
      app.setPipCameraNode(nodeId);
    },
    getEditorCameraPose: () => app.getEditorCameraPose(),
    setEditorCameraPose: (pose) => app.setEditorCameraPose(pose),
    focusSelectedObjects: () => {
      app.focusSelectedObjects();
    },
    getShowGrid: () => app.getShowGrid(),
    setShowGrid: (enabled) => {
      app.setShowGrid(enabled);
    },
    getShowAxis: () => app.getShowAxis(),
    setShowAxis: (enabled) => {
      app.setShowAxis(enabled);
    },
    getShowViewCube: () => app.getShowViewCube(),
    setShowViewCube: (enabled) => {
      app.setShowViewCube(enabled);
    },
    getViewGizmoStyle: () => app.getViewGizmoStyle(),
    setViewGizmoStyle: (style) => {
      app.setViewGizmoStyle(style);
    },
    getViewportLayout: () => app.getViewportLayout(),
    setViewportLayout: (layout) => {
      app.setViewportLayout(layout);
    },
    getGizmoMode: () => app.state.gizmoMode,
    setGizmoMode: (mode) => {
      app.state.setGizmoMode(mode);
    },
    getTransformSpace: () => app.state.transformSpace,
    setTransformSpace: (space) => {
      app.state.setTransformSpace(space);
    },
    getSnapEnabled: () => app.state.snapEnabled,
    setSnapEnabled: (enabled) => {
      app.state.setSnapEnabled(enabled);
    },
    getPerformanceMetrics: () => app.getPerformanceMetrics(),

    // Materials, Render State & Custom Shaders
    getPBRMaterialState: (id) => app.getPBRMaterialState(id),
    setPBRMaterialState: (id, next) => app.setPBRMaterialState(id, next),
    setBatchPBRMaterialState: (nodeIds, next) => app.setBatchPBRMaterialState(nodeIds, next),
    getMeshRenderState: (id) => app.getMeshRenderState(id),
    setMeshRenderState: (id, patch) => app.setMeshRenderState(id, patch),
    setBatchMeshRenderState: (nodeIds, patch) => app.setBatchMeshRenderState(nodeIds, patch),
    listSharedMaterials: () => app.listSharedMaterials(),
    createSharedMaterial: (name, initialPbr) => app.createSharedMaterial(name, initialPbr),
    duplicateSharedMaterial: (id) => app.duplicateSharedMaterial(id),
    getSharedMaterialPbrState: (id) => app.getSharedMaterialPbrState(id),
    setSharedMaterialPbrState: (id, next) => app.setSharedMaterialPbrState(id, next),
    assignSharedMaterial: (nodeIds, sharedId) => app.assignSharedMaterial(nodeIds, sharedId),
    saveNodesMaterialAsShared: (nodeIds, name) => app.saveNodesMaterialAsShared(nodeIds, name),
    compileSharedShaderMaterial: (assetId, nextShader) =>
      app.compileSharedShaderMaterial(assetId, nextShader),
    getCustomShaderState: (nodeId) => app.getCustomShaderState(nodeId),
    compileCustomShader: (nodeId, nextState) => app.compileCustomShader(nodeId, nextState),
    setCustomShaderUniform: (nodeId, name, value) =>
      app.setCustomShaderUniform(nodeId, name, value),

    // Lights, Environment, Rendering, PostEffect Stack & Wind
    getLightState: (id) => app.getLightState(id),
    setLightState: (id, patch) => app.setLightState(id, patch),
    getEnvironmentState: () => app.getEnvironmentState(),
    setEnvironmentState: (patch) => app.setEnvironmentState(patch),
    applyEnvironmentPreset: (presetId) => app.applyEnvironmentPreset(presetId),
    applyEnvironmentAsset: (hdrAssetId) => app.applyEnvironmentAsset(hdrAssetId),
    getPostEffectState: () => app.getPostEffectState(),
    setPostEffectState: (patch) => app.setPostEffectState(patch),
    applyRenderingPreset: (presetId) => app.applyRenderingPreset(presetId),
    addGeneralPostEffect: (kind) => app.addGeneralPostEffect(kind),
    removeGeneralPostEffect: (effectId) => app.removeGeneralPostEffect(effectId),
    moveGeneralPostEffect: (effectId, direction) => app.moveGeneralPostEffect(effectId, direction),
    toggleGeneralPostEffect: (effectId, enabled) => app.toggleGeneralPostEffect(effectId, enabled),
    updateGeneralPostEffectParam: (effectId, key, value) =>
      app.updateGeneralPostEffectParam(effectId, key, value),
    resetGeneralPostEffect: (effectId) => app.resetGeneralPostEffect(effectId),
    getWindState: () => app.getWindState(),
    setWindState: (patch) => app.setWindState(patch),

    // Assets, 3D Media, Particles & glTF
    listAssets: () => app.assetRegistry.listByKind(),
    importAssetFiles: (files) => app.importAssetFiles(files),
    instantiateGltfAsset: (assetId) => app.instantiateGltfAsset(assetId),
    renameAsset: (assetId, nextName) => app.renameAsset(assetId, nextName),
    findAssetReferenceNodeIds: (assetId) => app.findAssetReferenceNodeIds(assetId),
    selectAssetReferences: (assetId) => app.selectAssetReferences(assetId),
    deleteUnusedAsset: (assetId) => app.deleteUnusedAsset(assetId),
    purgeUnusedAssets: () => app.purgeUnusedAssets(),
    getTextField3DState: (nodeId) => app.getTextField3DState(nodeId),
    setTextField3DState: (nodeId, patch) => app.setTextField3DState(nodeId, patch),
    getSprite3DState: (nodeId) => app.getSprite3DState(nodeId),
    setSprite3DState: (nodeId, patch) => app.setSprite3DState(nodeId, patch),
    getSpriteSheet3DState: (nodeId) => app.getSpriteSheet3DState(nodeId),
    setSpriteSheet3DState: (nodeId, patch) => app.setSpriteSheet3DState(nodeId, patch),
    controlSpriteSheetPlayback: (nodeId, action) => app.controlSpriteSheetPlayback(nodeId, action),
    getParticleEmitterState: (nodeId) => app.getParticleEmitterState(nodeId),
    setParticleEmitterState: (nodeId, patch) => app.setParticleEmitterState(nodeId, patch),
    applyParticlePreset: (nodeId, presetId) => app.applyParticlePreset(nodeId, presetId),
    controlParticlePlayback: (nodeId, action) => app.controlParticlePlayback(nodeId, action),
    burstParticleEmitter: (nodeId, count) => app.burstParticleEmitter(nodeId, count),
    getGltfInspection: (nodeId) => app.getGltfInspection(nodeId),
    getGltfSubnodeInspection: (nodeId) => app.getGltfSubnodeInspection(nodeId),
    selectGltfRoot: (nodeId) => app.selectGltfRoot(nodeId),
    applyGltfVariant: (nodeId, variant) => app.applyGltfVariant(nodeId, variant),
    playGltfAnimation: (nodeId, clipIndex) => app.playGltfAnimation(nodeId, clipIndex),

    // 2D UI Overlay
    getUI2DOverlayVisible: () => app.getUI2DOverlayVisible(),
    setUI2DOverlayVisible: (visible) => {
      app.setUI2DOverlayVisible(visible);
    },
    getTransform2DState: (nodeId) => app.getTransform2DState(nodeId),
    setTransform2DState: (nodeId, patch) => app.setTransform2DState(nodeId, patch),
    getSprite2DState: (nodeId) => app.getSprite2DState(nodeId),
    setSprite2DState: (nodeId, patch) => app.setSprite2DState(nodeId, patch),
    getSpriteSheet2DState: (nodeId) => app.getSpriteSheet2DState(nodeId),
    setSpriteSheet2DState: (nodeId, patch) => app.setSpriteSheet2DState(nodeId, patch),
    controlSpriteSheet2DPlayback: (nodeId, action) =>
      app.controlSpriteSheet2DPlayback(nodeId, action),
    getTextField2DState: (nodeId) => app.getTextField2DState(nodeId),
    setTextField2DState: (nodeId, patch) => app.setTextField2DState(nodeId, patch),
    reorder2DNodes: (action, targetIds) => app.reorder2DNodes(action, targetIds),

    // Timeline
    timeline: {
      getClips: () => app.timeline.clips,
      getActiveClipId: () => app.timeline.activeClipId,
      getCurrentTime: () => app.timeline.currentTime,
      isPlaying: () => app.timeline.isPlaying,
      getAutoKeyEnabled: () => app.timeline.autoKeyEnabled,
      setAutoKeyEnabled: (enabled) => {
        app.timeline.setAutoKeyEnabled(enabled);
      },
      createClip: (name) => app.timeline.createClip(name),
      deleteClip: (clipId) => app.timeline.deleteClip?.(clipId) ?? false,
      setActiveClip: (clipId) => app.timeline.setActiveClip(clipId),
      updateClipMeta: (patch) => app.timeline.updateClipMeta(patch),
      addTrack: (nodeId, property) => app.timeline.addTrack(nodeId, property),
      removeTrack: (trackId) => app.timeline.removeTrack(trackId),
      upsertKeyframe: (nodeId, property, time, value) =>
        app.timeline.upsertKeyframe(nodeId, property, time, value),
      upsertKeyframesMulti: (entries) => app.timeline.upsertKeyframesMulti?.(entries) ?? [],
      updateKeyframeProps: (trackId, keyframeId, patch) =>
        app.timeline.updateKeyframeProps(trackId, keyframeId, patch),
      removeKeyframes: (refs) => app.timeline.removeKeyframes(refs),
      applyEasingPreset: (refs, preset) => app.timeline.applyEasingPreset(refs, preset),
      play: () => {
        app.timeline.play();
      },
      pause: () => {
        app.timeline.pause();
      },
      stop: () => {
        app.timeline.stop();
      },
      seek: (time) => {
        app.timeline.seek(time);
      },
    },
  };
}
