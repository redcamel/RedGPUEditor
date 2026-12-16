import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MESH_RENDER_STATE,
  createDefaultEnvironmentSnapshot,
  createDefaultPBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { createDefaultParticleEmitterSnapshot } from '../../../src/editor/core/ParticleTypes';
import {
  createDefaultCameraSnapshot,
  createDefaultPostEffectSnapshot,
} from '../../../src/editor/core/RenderDiagnosticsTypes';
import {
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  createDefaultTextField3DSnapshot,
  createDefaultWindSnapshot,
} from '../../../src/editor/core/RuntimeSimulationTypes';
import { createDefaultCustomShaderSnapshot } from '../../../src/editor/core/ShaderTypes';
import {
  createDefaultSprite2DSnapshot,
  createDefaultSpriteSheet2DSnapshot,
  createDefaultTextField2DSnapshot,
  createDefaultTransform2DSnapshot,
} from '../../../src/editor/core/UI2DTypes';
import { McpToolRegistry, type McpToolHost } from '../../../src/editor/mcp/McpToolRegistry';

function createFullMockHost(): McpToolHost {
  let sceneName = 'StudioScene';
  let selectedIds: string[] = ['mesh-1'];
  let env = createDefaultEnvironmentSnapshot();
  let post = createDefaultPostEffectSnapshot();
  let wind = createDefaultWindSnapshot();
  let ui2dVisible = true;
  let editorPose = { centerX: 0, centerY: 0, centerZ: 0, pan: 35, tilt: -28, distance: 10 };
  let pipCameraId: string | null = null;
  let autoKey = false;
  let currentTime = 0;
  let playing = false;

  return {
    exportSceneJson: vi.fn(() =>
      JSON.stringify({
        sceneName,
        nodes: [{ id: 'mesh-1', name: 'Hero', nodeKind: 'box' }],
        ui2d: [{ id: 'ui-1', name: 'HudTitle', nodeKind: 'textField2d' }],
      })
    ),
    importSceneJsonAsync: vi.fn(async () => {}),
    getSceneName: vi.fn(() => sceneName),
    setSceneName: vi.fn((next) => {
      sceneName = next;
    }),
    newScene: vi.fn(async (opts) => {
      if (opts?.sceneName) sceneName = opts.sceneName;
    }),
    undo: vi.fn(() => true),
    redo: vi.fn(() => true),

    getSelectedIds: vi.fn(() => selectedIds),
    setSelection: vi.fn((ids) => {
      selectedIds = [...ids];
    }),
    addNode: vi.fn((kind) => `created-${kind}`),
    renameObject: vi.fn(() => true),
    removeSelectedObjects: vi.fn(),
    reparentRelative: vi.fn(() => true),
    setNodeVisibility: vi.fn(() => true),
    setBatchNodeVisibility: vi.fn(() => true),
    setNodeLocked: vi.fn(() => true),
    setNodesScaleLocked: vi.fn(),
    duplicateSelectedObjects: vi.fn(() => ['dup-1']),
    groupSelectedObjects: vi.fn(() => 'group-1'),
    resetSelectedTransforms: vi.fn(() => true),
    getObjectTransform: vi.fn((id) =>
      id === 'mesh-1'
        ? { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1 }
        : null
    ),
    setObjectTransform: vi.fn(() => true),

    captureViewportScreenshot: vi.fn(async () => 'data:image/jpeg;base64,TEST'),
    setShadingMode: vi.fn(),
    getCameraState: vi.fn((id) => (id === 'cam-1' ? createDefaultCameraSnapshot() : null)),
    setCameraState: vi.fn(() => true),
    getPipCameraNodeId: vi.fn(() => pipCameraId),
    setPipCameraNode: vi.fn((id) => {
      pipCameraId = id;
    }),
    getEditorCameraPose: vi.fn(() => ({ ...editorPose })),
    setEditorCameraPose: vi.fn((patch) => {
      editorPose = { ...editorPose, ...patch };
      return { ...editorPose };
    }),
    focusSelectedObjects: vi.fn(),
    getShowGrid: vi.fn(() => true),
    setShowGrid: vi.fn(),
    getShowAxis: vi.fn(() => true),
    setShowAxis: vi.fn(),
    getShowViewCube: vi.fn(() => true),
    setShowViewCube: vi.fn(),
    getViewGizmoStyle: vi.fn(() => 'axis' as const),
    setViewGizmoStyle: vi.fn(),
    getViewportLayout: vi.fn(() => 'single' as const),
    setViewportLayout: vi.fn(),
    getGizmoMode: vi.fn(() => 'translate' as const),
    setGizmoMode: vi.fn(),
    getTransformSpace: vi.fn(() => 'world' as const),
    setTransformSpace: vi.fn(),
    getSnapEnabled: vi.fn(() => false),
    setSnapEnabled: vi.fn(),
    getPerformanceMetrics: vi.fn(() => ({
      fps: 60,
      frameTimeMs: 16.6,
      cpuRecordingMs: 1.2,
      drawCalls: 12,
      triangles: 4200,
      objects: 5,
      vramTotalBytes: 1024000,
      vramBreakdown: {
        texturesBytes: 512000,
        cubeHdrBytes: 256000,
        geometryBytes: 128000,
        buffersBytes: 64000,
        postEffectBytes: 64000,
      },
      frameTimeHistory: [16.6],
    })),

    getPBRMaterialState: vi.fn((id) =>
      id === 'mesh-1' || id === 'mesh-2' ? createDefaultPBRMaterialSnapshot() : null
    ),
    setPBRMaterialState: vi.fn(() => true),
    setBatchPBRMaterialState: vi.fn(() => true),
    getMeshRenderState: vi.fn(() => ({ ...DEFAULT_MESH_RENDER_STATE })),
    setMeshRenderState: vi.fn(() => true),
    setBatchMeshRenderState: vi.fn(() => true),
    listSharedMaterials: vi.fn(() => []),
    createSharedMaterial: vi.fn((name) => ({
      id: 'mat-shared-1',
      name: name ?? 'SharedMat',
      kind: 'material' as const,
      resource: {},
      refCount: 0,
      keepAliveWhenUnused: true,
    })),
    duplicateSharedMaterial: vi.fn(() => ({
      id: 'mat-shared-2',
      name: 'SharedMat_Copy',
      kind: 'material' as const,
      resource: {},
      refCount: 0,
      keepAliveWhenUnused: true,
    })),
    getSharedMaterialPbrState: vi.fn(() => createDefaultPBRMaterialSnapshot()),
    setSharedMaterialPbrState: vi.fn(() => true),
    assignSharedMaterial: vi.fn(() => true),
    saveNodesMaterialAsShared: vi.fn(() => 'mat-shared-3'),
    compileSharedShaderMaterial: vi.fn(async () => ({ ok: true, error: null })),
    getCustomShaderState: vi.fn(() => createDefaultCustomShaderSnapshot()),
    compileCustomShader: vi.fn(async () => ({ ok: true, error: null })),
    setCustomShaderUniform: vi.fn(() => true),

    getLightState: vi.fn((id) =>
      id === 'light-1'
        ? {
            kind: 'directionalLight' as const,
            colorHex: '#ffffff',
            intensity: 1,
            radius: 10,
            innerCutoff: 15,
            outerCutoff: 30,
            elevation: 45,
            azimuth: 30,
            enableDebugger: false,
          }
        : null
    ),
    setLightState: vi.fn(() => true),
    getEnvironmentState: vi.fn(() => ({ ...env })),
    setEnvironmentState: vi.fn((patch) => {
      env = { ...env, ...patch };
      return true;
    }),
    applyEnvironmentPreset: vi.fn(() => true),
    applyEnvironmentAsset: vi.fn(() => true),
    getPostEffectState: vi.fn(() => ({ ...post })),
    setPostEffectState: vi.fn((patch) => {
      post = { ...post, ...patch };
      return true;
    }),
    applyRenderingPreset: vi.fn(() => true),
    addGeneralPostEffect: vi.fn(() => 'fx-1'),
    removeGeneralPostEffect: vi.fn(() => true),
    moveGeneralPostEffect: vi.fn(() => true),
    toggleGeneralPostEffect: vi.fn(() => true),
    updateGeneralPostEffectParam: vi.fn(() => true),
    resetGeneralPostEffect: vi.fn(() => true),
    getWindState: vi.fn(() => ({ ...wind })),
    setWindState: vi.fn((patch) => {
      wind = { ...wind, ...patch };
      return true;
    }),

    listAssets: vi.fn(() => []),
    importAssetFiles: vi.fn(async () => []),
    instantiateGltfAsset: vi.fn(async () => 'gltf-1'),
    renameAsset: vi.fn(() => true),
    findAssetReferenceNodeIds: vi.fn(() => ['mesh-1']),
    selectAssetReferences: vi.fn(() => 1),
    deleteUnusedAsset: vi.fn(async () => true),
    purgeUnusedAssets: vi.fn(async () => ['unused-1']),
    getTextField3DState: vi.fn(() => createDefaultTextField3DSnapshot()),
    setTextField3DState: vi.fn(() => true),
    getSprite3DState: vi.fn(() => createDefaultSprite3DSnapshot()),
    setSprite3DState: vi.fn(() => true),
    getSpriteSheet3DState: vi.fn(() => createDefaultSpriteSheet3DSnapshot()),
    setSpriteSheet3DState: vi.fn(() => true),
    controlSpriteSheetPlayback: vi.fn(() => true),
    getParticleEmitterState: vi.fn(() => createDefaultParticleEmitterSnapshot()),
    setParticleEmitterState: vi.fn(() => true),
    applyParticlePreset: vi.fn(() => true),
    controlParticlePlayback: vi.fn(() => true),
    burstParticleEmitter: vi.fn(() => true),
    getGltfInspection: vi.fn(() => ({
      totalTriangles: 1200,
      boundsSize: [1, 2, 1] as [number, number, number],
      submeshes: [],
      materials: [],
      variants: ['Red', 'Blue'],
      activeVariant: 'Red',
      animations: [{ index: 0, name: 'Walk' }],
      activeAnimationIndex: 0,
    })),
    getGltfSubnodeInspection: vi.fn(() => ({
      rootId: 'gltf-1',
      rootName: 'HeroGLTF',
      nodePath: 'root/arm',
      role: 'mesh' as const,
      breadcrumbs: [],
    })),
    selectGltfRoot: vi.fn(() => true),
    applyGltfVariant: vi.fn(() => true),
    playGltfAnimation: vi.fn(() => true),

    getUI2DOverlayVisible: vi.fn(() => ui2dVisible),
    setUI2DOverlayVisible: vi.fn((v) => {
      ui2dVisible = v;
    }),
    getTransform2DState: vi.fn((id) => (id === 'ui-1' ? createDefaultTransform2DSnapshot() : null)),
    setTransform2DState: vi.fn(() => true),
    getSprite2DState: vi.fn(() => createDefaultSprite2DSnapshot()),
    setSprite2DState: vi.fn(() => true),
    getSpriteSheet2DState: vi.fn(() => createDefaultSpriteSheet2DSnapshot()),
    setSpriteSheet2DState: vi.fn(() => true),
    controlSpriteSheet2DPlayback: vi.fn(() => true),
    getTextField2DState: vi.fn(() => createDefaultTextField2DSnapshot()),
    setTextField2DState: vi.fn(() => true),
    reorder2DNodes: vi.fn(() => true),

    timeline: {
      getClips: vi.fn(() => []),
      getActiveClipId: vi.fn(() => 'clip-1'),
      getCurrentTime: vi.fn(() => currentTime),
      isPlaying: vi.fn(() => playing),
      getAutoKeyEnabled: vi.fn(() => autoKey),
      setAutoKeyEnabled: vi.fn((v) => {
        autoKey = v;
      }),
      createClip: vi.fn(() => 'clip-2'),
      setActiveClip: vi.fn(() => true),
      updateClipMeta: vi.fn(() => true),
      addTrack: vi.fn(() => 'track-1'),
      removeTrack: vi.fn(() => true),
      upsertKeyframe: vi.fn(() => true),
      updateKeyframeProps: vi.fn(() => true),
      removeKeyframes: vi.fn(() => true),
      applyEasingPreset: vi.fn(() => true),
      play: vi.fn(() => {
        playing = true;
      }),
      pause: vi.fn(() => {
        playing = false;
      }),
      stop: vi.fn(() => {
        playing = false;
        currentTime = 0;
      }),
      seek: vi.fn((t) => {
        currentTime = t;
      }),
    },
  };
}

describe('McpToolRegistry Full Editor Coverage (38 tools)', () => {
  it('registers exactly 38 unique tools with 1:1 handlers and full presets catalog', () => {
    const registry = new McpToolRegistry(createFullMockHost());
    const decls = registry.getDeclarations();
    expect(decls.length).toBe(38);
    const uniqueNames = new Set(decls.map((d) => d.name));
    expect(uniqueNames.size).toBe(38);

    const help = registry.getHelpPayload();
    expect(Array.isArray(help.sceneTemplates)).toBe(true);
    expect(Array.isArray(help.particlePresets)).toBe(true);
    expect(Array.isArray(help.shaderPresets)).toBe(true);
    expect(Array.isArray(help.generalPostEffectKinds)).toBe(true);
    expect(Array.isArray(help.animationProperties)).toBe(true);
    expect(Array.isArray(help.easingPresets)).toBe(true);
  });

  it('supports 2D node get_node_detail, manage_scene, manage_nodes, and batch visibility', async () => {
    const host = createFullMockHost();
    const registry = new McpToolRegistry(host);

    // 2D node detail must not fail when 3D getObjectTransform returns null
    const detail2D = await registry.execute('get_node_detail', { nodeId: 'ui-1' });
    expect(detail2D.ok).toBe(true);
    expect((detail2D.data as Record<string, unknown>).transform2D).toBeTruthy();

    expect((await registry.execute('manage_scene', { action: 'set_name', sceneName: 'Gallery' })).ok).toBe(true);
    expect((await registry.execute('manage_scene', { action: 'new_scene', templateId: 'empty-3d' })).ok).toBe(true);
    expect((await registry.execute('manage_nodes', { action: 'duplicate', nodeIds: ['mesh-1'] })).ok).toBe(true);
    expect((await registry.execute('manage_nodes', { action: 'group', nodeIds: ['mesh-1'] })).ok).toBe(true);
    expect((await registry.execute('manage_nodes', { action: 'set_locked', nodeId: 'mesh-1', locked: true })).ok).toBe(true);
    expect((await registry.execute('manage_nodes', { action: 'set_scale_locked', nodeIds: ['mesh-1'], locked: true })).ok).toBe(true);
    expect((await registry.execute('set_node_visibility', { nodeIds: ['mesh-1', 'ui-1'], visible: false })).ok).toBe(true);
    expect(host.setBatchNodeVisibility).toHaveBeenCalledWith(['mesh-1', 'ui-1'], false);
  });

  it('supports camera, editor camera presets, viewport options, and diagnostics', async () => {
    const host = createFullMockHost();
    const registry = new McpToolRegistry(host);

    expect((await registry.execute('set_camera', { nodeId: 'cam-1', fov: 50, setAsPip: true })).ok).toBe(true);
    const presetRes = await registry.execute('set_editor_camera', {
      action: 'preset_view',
      preset: 'iso',
      distance: 14,
    });
    expect(presetRes.ok).toBe(true);
    expect((await registry.execute('set_viewport_options', { showGrid: false, gizmoMode: 'rotate', snapEnabled: true })).ok).toBe(true);
    const diag = await registry.execute('get_viewport_diagnostics', {});
    expect(diag.ok).toBe(true);
    expect((diag.data as { fps: number }).fps).toBe(60);
  });

  it('supports full PBR/Env/Rendering patches, prototype pollution guard, shaders, post-effects, and wind', async () => {
    const host = createFullMockHost();
    const registry = new McpToolRegistry(host);

    const maliciousPatch = JSON.parse('{"useClearcoat":true,"clearcoatFactor":0.8,"__proto__":{"polluted":true}}');
    const pbrRes = await registry.execute('set_pbr_material', {
      nodeIds: ['mesh-1', 'mesh-2'],
      patch: maliciousPatch,
    });
    expect(pbrRes.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(host.setBatchPBRMaterialState).toHaveBeenCalled();

    expect((await registry.execute('set_mesh_render_state', { nodeIds: ['mesh-1', 'mesh-2'], castShadow: false })).ok).toBe(true);
    expect((await registry.execute('manage_shared_material', { action: 'create', name: 'Chrome' })).ok).toBe(true);
    expect((await registry.execute('manage_shared_material', { action: 'compile_shader', sharedMaterialId: 'mat-shared-1', fragmentBody: 'return vec4<f32>(1.0);' })).ok).toBe(true);
    expect((await registry.execute('set_custom_shader', { action: 'apply_preset', nodeId: 'mesh-1', presetId: 'plasmaWave' })).ok).toBe(true);
    expect((await registry.execute('set_custom_shader', { action: 'set_uniform', nodeId: 'mesh-1', uniformName: 'uSpeed', uniformValue: 3.0 })).ok).toBe(true);
    expect((await registry.execute('set_light', { nodeId: 'light-1', enableDebugger: true })).ok).toBe(true);
    expect((await registry.execute('apply_environment', { hdrAssetId: 'hdr-1', patch: { skyMode: 'skybox', iblIntensity: 1.5 } })).ok).toBe(true);
    expect((await registry.execute('apply_rendering', { patch: { aaMode: 'taa', useDOF: true, dofAperture: 2.8 } })).ok).toBe(true);
    expect((await registry.execute('manage_post_effect', { action: 'add', kind: 'sharpen' })).ok).toBe(true);
    expect((await registry.execute('set_wind', { enabled: true, strength: 2.5 })).ok).toBe(true);
  });

  it('supports assets, 3D media, particles, glTF, UI2D, and timeline tools', async () => {
    const host = createFullMockHost();
    const registry = new McpToolRegistry(host);

    expect((await registry.execute('manage_assets', { action: 'rename', assetId: 'a1', name: 'Wood' })).ok).toBe(true);
    expect((await registry.execute('manage_assets', { action: 'import_url', url: 'javascript:alert(1)' })).ok).toBe(false);
    expect((await registry.execute('manage_assets', { action: 'purge_unused' })).ok).toBe(true);
    expect((await registry.execute('set_text_field_3d', { nodeId: 't3d', patch: { text: 'Hello', fontSize: 64 } })).ok).toBe(true);
    expect((await registry.execute('set_sprite_3d', { nodeId: 's3d', mode: 'spriteSheet3D', patch: { frameRate: 24 }, playbackAction: 'play' })).ok).toBe(true);
    expect((await registry.execute('set_particle_emitter', { action: 'apply_preset', nodeId: 'p1', presetId: 'fire' })).ok).toBe(true);
    expect((await registry.execute('set_particle_emitter', { action: 'playback', nodeId: 'p1', playbackAction: 'reset' })).ok).toBe(true);
    expect((await registry.execute('set_particle_emitter', { action: 'burst', nodeId: 'p1', count: 200 })).ok).toBe(true);
    expect((await registry.execute('control_gltf', { action: 'inspect', nodeId: 'gltf-1' })).ok).toBe(true);
    expect((await registry.execute('control_gltf', { action: 'play_animation', nodeId: 'gltf-1', clipIndex: 0 })).ok).toBe(true);
    expect((await registry.execute('manage_ui2d', { action: 'set_overlay_visible', visible: false })).ok).toBe(true);
    expect((await registry.execute('manage_ui2d', { action: 'set_text', nodeId: 'ui-1', patch: { text: 'Score 100' } })).ok).toBe(true);
    expect((await registry.execute('manage_ui2d', { action: 'reorder', nodeId: 'ui-1', orderAction: 'bringToFront' })).ok).toBe(true);

    expect((await registry.execute('manage_timeline', { action: 'create_clip', name: 'Intro' })).ok).toBe(true);
    expect((await registry.execute('manage_timeline', { action: 'upsert_keyframe', nodeId: 'mesh-1', property: 'transform.y', time: 1.5, value: 3 })).ok).toBe(true);
    expect((await registry.execute('manage_timeline', { action: 'update_keyframe', trackId: 'track-1', keyframeId: 'kf-1', interpolation: 'bezier', tangentMode: 'auto' })).ok).toBe(true);
    expect((await registry.execute('manage_timeline', { action: 'playback', playbackAction: 'seek', time: 1.5 })).ok).toBe(true);
  });
});
