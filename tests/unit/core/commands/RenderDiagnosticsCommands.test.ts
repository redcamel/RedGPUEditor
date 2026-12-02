import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  AA_MODE,
  cloneCameraSnapshot,
  clonePostEffectSnapshot,
  createDefaultCameraSnapshot,
  createDefaultPostEffectSnapshot,
  type CameraSnapshot,
  type PostEffectSnapshot,
} from '../../../../src/editor/core/RenderDiagnosticsTypes';
import { SetCameraPropertyCommand } from '../../../../src/editor/core/commands/SetCameraPropertyCommand';
import { SetPostEffectPropertyCommand } from '../../../../src/editor/core/commands/SetPostEffectPropertyCommand';

describe('v0.0.6 Render & Camera Inspector Commands', () => {
  it('SetPostEffectPropertyCommand supports execute, undo, redo, and mergeKey coalescing', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    let activeState: PostEffectSnapshot = createDefaultPostEffectSnapshot();
    const onSceneChanged = vi.fn();
    const onPropChanged = vi.fn();
    eventBus.on(EDITOR_EVENT.SCENE_CHANGED, onSceneChanged);
    eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, onPropChanged);

    const applyFn = (next: PostEffectSnapshot): boolean => {
      activeState = clonePostEffectSnapshot(next);
      return true;
    };

    const s0 = clonePostEffectSnapshot(activeState);
    const s1 = clonePostEffectSnapshot({
      ...s0,
      aaMode: AA_MODE.FXAA,
      useBloom: true,
      bloomIntensity: 0.9,
    });
    const s2 = clonePostEffectSnapshot({
      ...s1,
      bloomIntensity: 1.85,
    });

    history.execute(
      new SetPostEffectPropertyCommand({
        sceneId: 'scene-1',
        prev: s0,
        next: s1,
        applyFn,
        eventBus,
        mergeKey: 'pfx-bloom-int',
      })
    );
    history.execute(
      new SetPostEffectPropertyCommand({
        sceneId: 'scene-1',
        prev: s1,
        next: s2,
        applyFn,
        eventBus,
        mergeKey: 'pfx-bloom-int',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(activeState.bloomIntensity).toBe(1.85);
    expect(activeState.useBloom).toBe(true);
    expect(activeState.aaMode).toBe(AA_MODE.FXAA);

    history.execute(
      new SetPostEffectPropertyCommand({
        sceneId: 'scene-1',
        prev: s2,
        next: { ...s2, useVignetting: true, vignettingIntensity: 0.7 },
        applyFn,
        eventBus,
        mergeKey: 'pfx-vig',
      })
    );
    expect(history.undoCount).toBe(2);

    history.undo();
    expect(activeState.useVignetting).toBe(false);
    expect(activeState.bloomIntensity).toBe(1.85);

    history.undo();
    expect(activeState).toEqual(s0);

    history.redo();
    expect(activeState.bloomIntensity).toBe(1.85);
    expect(onSceneChanged).toHaveBeenCalled();
    expect(onPropChanged).toHaveBeenCalledWith(
      expect.objectContaining({ targetId: 'scene-1', property: 'postEffect' })
    );
  });

  it('SetCameraPropertyCommand supports execute, undo, redo, and mergeKey coalescing', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    const mockNode = { name: 'Cam1' };
    let cameraState: CameraSnapshot = createDefaultCameraSnapshot();
    const onPropChanged = vi.fn();
    eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, onPropChanged);

    const applyFn = (_node: object, state: CameraSnapshot): boolean => {
      cameraState = cloneCameraSnapshot(state);
      return true;
    };

    const c0 = cloneCameraSnapshot(cameraState);
    const c1 = cloneCameraSnapshot({ ...c0, fov: 45 });
    const c2 = cloneCameraSnapshot({ ...c1, fov: 35 });

    history.execute(
      new SetCameraPropertyCommand({
        node: mockNode,
        nodeId: 'cam-1',
        prev: c0,
        next: c1,
        applyFn,
        eventBus,
        mergeKey: 'cam-fov-cam-1',
      })
    );
    history.execute(
      new SetCameraPropertyCommand({
        node: mockNode,
        nodeId: 'cam-1',
        prev: c1,
        next: c2,
        applyFn,
        eventBus,
        mergeKey: 'cam-fov-cam-1',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(cameraState.fov).toBe(35);

    history.undo();
    expect(cameraState.fov).toBe(60);

    history.redo();
    expect(cameraState.fov).toBe(35);
    expect(onPropChanged).toHaveBeenCalledWith(
      expect.objectContaining({ targetId: 'cam-1', property: 'camera' })
    );
  });
});
