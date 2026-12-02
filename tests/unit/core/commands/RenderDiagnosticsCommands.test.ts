import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  CONVOLUTION_PRESET,
  GENERAL_POST_EFFECT_KIND,
  createGeneralPostEffectEntry,
  reorderGeneralPostEffects,
} from '../../../../src/editor/core/PostEffectCatalog';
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

  it('SetPostEffectPropertyCommand isolates generalEffects deep clones across add, reorder, param merge, and remove', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    let activeState: PostEffectSnapshot = createDefaultPostEffectSnapshot();

    const applyFn = (next: PostEffectSnapshot): boolean => {
      activeState = clonePostEffectSnapshot(next);
      return true;
    };

    const e1 = createGeneralPostEffectEntry(GENERAL_POST_EFFECT_KIND.GRAYSCALE, 'efx-gray');
    const e2 = createGeneralPostEffectEntry(GENERAL_POST_EFFECT_KIND.CONVOLUTION, 'efx-conv');

    const s0 = clonePostEffectSnapshot(activeState);
    const s1 = clonePostEffectSnapshot({ ...s0, generalEffects: [e1] });
    const s2 = clonePostEffectSnapshot({ ...s1, generalEffects: [e1, e2] });
    const s3 = clonePostEffectSnapshot({
      ...s2,
      generalEffects: [
        e1,
        { ...e2, params: { ...e2.params, preset: CONVOLUTION_PRESET.EMBOSS } },
      ],
    });
    const s4 = clonePostEffectSnapshot({
      ...s3,
      generalEffects: [s3.generalEffects[1], s3.generalEffects[0]],
    });
    const s5 = clonePostEffectSnapshot({
      ...s4,
      generalEffects: [s4.generalEffects[0]],
    });

    history.execute(
      new SetPostEffectPropertyCommand({ sceneId: 'scene-1', prev: s0, next: s1, applyFn, eventBus })
    );
    history.execute(
      new SetPostEffectPropertyCommand({ sceneId: 'scene-1', prev: s1, next: s2, applyFn, eventBus })
    );
    history.execute(
      new SetPostEffectPropertyCommand({
        sceneId: 'scene-1',
        prev: s2,
        next: s3,
        applyFn,
        eventBus,
        mergeKey: 'gefx-efx-conv-preset',
      })
    );
    history.execute(
      new SetPostEffectPropertyCommand({ sceneId: 'scene-1', prev: s3, next: s4, applyFn, eventBus })
    );
    history.execute(
      new SetPostEffectPropertyCommand({ sceneId: 'scene-1', prev: s4, next: s5, applyFn, eventBus })
    );

    expect(activeState.generalEffects.map((e) => e.id)).toEqual(['efx-conv']);
    expect(activeState.generalEffects[0].params.preset).toBe(CONVOLUTION_PRESET.EMBOSS);

    // Undo remove -> restores reordered stack
    history.undo();
    expect(activeState.generalEffects.map((e) => e.id)).toEqual(['efx-conv', 'efx-gray']);

    // Undo reorder -> restores original order
    history.undo();
    expect(activeState.generalEffects.map((e) => e.id)).toEqual(['efx-gray', 'efx-conv']);

    // Redo back to reordered + verify deep clone isolation
    history.redo();
    activeState.generalEffects[0].params.preset = CONVOLUTION_PRESET.NORMAL;
    history.undo();
    expect(activeState.generalEffects[1].params.preset).toBe(CONVOLUTION_PRESET.EMBOSS);
  });

  it('reorderGeneralPostEffects computes before/after drag insertions and returns null on no-op', () => {
    const a = createGeneralPostEffectEntry(GENERAL_POST_EFFECT_KIND.GRAYSCALE, 'a');
    const b = createGeneralPostEffectEntry(GENERAL_POST_EFFECT_KIND.BRIGHTNESS_CONTRAST, 'b');
    const c = createGeneralPostEffectEntry(GENERAL_POST_EFFECT_KIND.SHARPEN, 'c');
    const list = [a, b, c];

    const cBeforeA = reorderGeneralPostEffects(list, 'c', 'a', 'before');
    expect(cBeforeA?.map((item) => item.id)).toEqual(['c', 'a', 'b']);

    const aAfterC = reorderGeneralPostEffects(list, 'a', 'c', 'after');
    expect(aAfterC?.map((item) => item.id)).toEqual(['b', 'c', 'a']);

    expect(reorderGeneralPostEffects(list, 'b', 'c', 'before')).toBeNull();
    expect(reorderGeneralPostEffects(list, 'a', 'a', 'after')).toBeNull();
    expect(reorderGeneralPostEffects(list, 'missing', 'a', 'before')).toBeNull();
  });
});
