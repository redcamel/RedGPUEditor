import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { BackgroundTaskTracker } from '../../../src/editor/core/BackgroundTaskTracker';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { EditorObjectIdMap } from '../../../src/editor/core/EditorObjectIdMap';
import { EditorState } from '../../../src/editor/core/EditorState';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import { createDefaultEnvironmentSnapshot } from '../../../src/editor/core/LookDevTypes';
import { createDefaultPostEffectSnapshot } from '../../../src/editor/core/RenderDiagnosticsTypes';
import { createDefaultWindSnapshot } from '../../../src/editor/core/RuntimeSimulationTypes';
import { SceneNodeMeta } from '../../../src/editor/core/SceneNodeMeta';
import type { EditorControllerContext } from '../../../src/editor/controllers/EditorControllerContext';
import { ScenePersistenceController } from '../../../src/editor/controllers/ScenePersistenceController';
import type { LocalFileHandleLike } from '../../../src/editor/serialization/LocalSceneFileBridge';

function createPersistenceHarness() {
  const eventBus = new EditorEventBus();
  const state = new EditorState(eventBus);
  const history = new HistoryManager(eventBus);
  const idMap = new EditorObjectIdMap();
  const assetRegistry = new AssetRegistry();
  const tasks = new BackgroundTaskTracker(eventBus);
  const nodeMeta = new SceneNodeMeta();

  const mockScene = { children: [] as object[], addChild: () => {}, removeChild: () => {} };
  const mockViewport: unknown = {
    scene: mockScene,
    environmentAssetId: null,
    getUserSceneChildren: () => [],
    getEnvironmentState: () => createDefaultEnvironmentSnapshot(),
    getPostEffectState: () => createDefaultPostEffectSnapshot(),
    getWindState: () => createDefaultWindSnapshot(),
    getNodeMetadata: () => null,
    isGltfInternalSubmesh: () => false,
    getGltfSubnodeOverrides: () => undefined,
    ui2d: {
      root2DChildren: [],
      clearAll2DNodes: () => {},
    },
    setPipCameraNode: () => {},
    applyEnvironmentAsset: () => {},
    applyEnvironmentState: () => {},
    applyPostEffectState: () => {},
    applyWindState: () => {},
    clearRenderCastingLists: () => {},
    releaseMeshAssets: () => {},
    createSceneNode: () => null,
  };

  const mockAssetImporter: unknown = {};

  const ctx: EditorControllerContext = {
    eventBus,
    state,
    history,
    idMap,
    assetRegistry,
    assetImporter: mockAssetImporter as EditorControllerContext['assetImporter'],
    tasks,
    nodeMeta,
    viewport: mockViewport as EditorControllerContext['viewport'],
    syncAssetUsage: () => {},
    handleNodeDetached: () => {},
    unregisterSubtreeIds: () => {},
    isEffectivelyLocked: () => false,
  };

  const controller = new ScenePersistenceController(ctx, {
    applyEnvironmentInternal: () => true,
    applyEnvironmentPreset: () => true,
    applyRenderingPreset: () => true,
    applyTransformSnapshot: () => {},
    getSharedMaterialInfo: () => null,
    restoreSharedMaterial: () => {},
  });

  return { controller, eventBus, state };
}

describe('ScenePersistenceController local file workflow', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('triggers Save As on first Ctrl+S, preserves file-dirty across autosave, and overwrites directly on second Ctrl+S', async () => {
    const written: string[] = [];
    let pickerCalls = 0;
    let lastSuggestedName = '';

    const handle: LocalFileHandleLike = {
      name: 'showroom_v25.redgpu.json',
      getFile: async () => ({ text: async () => written[written.length - 1] ?? '{}' }),
      createWritable: async () => ({
        write: async (data: string) => {
          written.push(data);
        },
        close: async () => {},
      }),
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
    };

    vi.stubGlobal('window', {
      showOpenFilePicker: async () => [handle],
      showSaveFilePicker: async (opts?: { suggestedName?: string }) => {
        pickerCalls += 1;
        lastSuggestedName = opts?.suggestedName ?? '';
        return handle;
      },
    });

    const { controller, eventBus, state } = createPersistenceHarness();
    state.setSceneName('Showroom V25');

    // 1. First saveScene() with no handle -> triggers Save As picker
    const first = await controller.saveScene();
    expect(first).toEqual({ status: 'saved-file', fileName: 'showroom_v25.redgpu.json' });
    expect(pickerCalls).toBe(1);
    expect(lastSuggestedName).toBe('Showroom_V25.redgpu.json');
    expect(written.length).toBe(1);
    expect(controller.currentFileName).toBe('showroom_v25.redgpu.json');
    expect(controller.hasLocalFileHandle).toBe(true);
    expect(controller.isDirty).toBe(false);

    // 2. Edit scene -> becomes dirty; background autosave does NOT clear local-file dirty state
    eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'add' });
    expect(controller.isDirty).toBe(true);
    await controller.saveAutoSnapshot();
    expect(controller.isDirty).toBe(true);

    // 3. Second saveScene() -> overwrites directly without opening picker and clears dirty
    const second = await controller.saveScene();
    expect(second).toEqual({ status: 'saved-file', fileName: 'showroom_v25.redgpu.json' });
    expect(pickerCalls).toBe(1);
    expect(written.length).toBe(2);
    expect(controller.isDirty).toBe(false);

    // 4. newScene() -> detaches handle and saves clean initial snapshot
    await controller.newScene({ sceneName: 'Fresh Scene' });
    expect(controller.currentFileName).toBeNull();
    expect(controller.hasLocalFileHandle).toBe(false);
    expect(controller.isDirty).toBe(false);
    expect(state.sceneName).toBe('Fresh Scene');

    controller.dispose();
  });

  it('falls back cleanly on Safari/Firefox when File System Access API is unavailable', async () => {
    vi.stubGlobal('window', {});

    const { controller, state } = createPersistenceHarness();
    state.setSceneName('Safari Scene');

    const saveRes = await controller.saveScene();
    expect(saveRes).toEqual({ status: 'saved-autosave' });
    expect(controller.isDirty).toBe(false);

    const saveAsRes = await controller.saveSceneAs();
    expect(saveAsRes.status).toBe('unsupported');
    if (saveAsRes.status === 'unsupported') {
      expect(saveAsRes.suggestedName).toBe('Safari_Scene.redgpu.json');
      expect(saveAsRes.json).toContain('"sceneName": "Safari Scene"');
    }

    controller.dispose();
  });
});
