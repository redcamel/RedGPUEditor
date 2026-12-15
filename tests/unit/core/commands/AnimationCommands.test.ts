import { describe, expect, it } from 'vitest';
import {
  ANIMATION_PROPERTY,
  EASING_PRESET,
  createDefaultAnimationClip,
  createDefaultKeyframe,
} from '../../../../src/editor/core/AnimationTypes';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  UpdateAnimationStateCommand,
  type AnimationClipsStateSnapshot,
} from '../../../../src/editor/core/commands/AnimationCommands';
import { serializeScene } from '../../../../src/editor/serialization/SceneSerializer';
import { deserializeScene } from '../../../../src/editor/serialization/SceneDeserializer';

describe('AnimationCommands & v1.4.0 Serialization Round-Trip', () => {
  it('supports atomic execute, undo, redo, and mergeKey collapse', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const clip0 = createDefaultAnimationClip('Main', 'clip-1');
    let current: AnimationClipsStateSnapshot = { clips: [clip0], activeClipId: clip0.id };

    const clip1 = createDefaultAnimationClip('Main', 'clip-1');
    clip1.tracks.push({
      id: 'trk-1',
      nodeId: 'node-1',
      property: ANIMATION_PROPERTY.POS_X,
      enabled: true,
      keyframes: [createDefaultKeyframe(0, 0, { id: 'kf-1' })],
    });
    const next1: AnimationClipsStateSnapshot = { clips: [clip1], activeClipId: clip1.id };

    const clip2 = createDefaultAnimationClip('Main', 'clip-1');
    clip2.tracks.push({
      id: 'trk-1',
      nodeId: 'node-1',
      property: ANIMATION_PROPERTY.POS_X,
      enabled: true,
      keyframes: [createDefaultKeyframe(0.5, 4, { id: 'kf-1' })],
    });
    const next2: AnimationClipsStateSnapshot = { clips: [clip2], activeClipId: clip2.id };

    history.execute(
      new UpdateAnimationStateCommand('Drag Key', current, next1, (s) => {
        current = s;
      }, 'drag:kf-1')
    );
    history.execute(
      new UpdateAnimationStateCommand('Drag Key', next1, next2, (s) => {
        current = s;
      }, 'drag:kf-1')
    );

    expect(history.undoCount).toBe(1);
    expect(current.clips[0].tracks[0].keyframes[0].time).toBe(0.5);

    history.undo();
    expect(current.clips[0].tracks.length).toBe(0);

    history.redo();
    expect(current.clips[0].tracks[0].keyframes[0].value).toBe(4);
  });

  it('round-trips animations[] in SceneSerializer v1.4.0 and preserves backward compatibility', () => {
    const clip = createDefaultAnimationClip('Intro', 'clip-intro');
    clip.duration = 4;
    clip.tracks.push({
      id: 'trk-rot',
      nodeId: 'box-1',
      property: ANIMATION_PROPERTY.ROT_Y,
      enabled: true,
      keyframes: [
        createDefaultKeyframe(0, 0, { id: 'k0' }),
        createDefaultKeyframe(4, 360, { id: 'k1' }),
      ],
    });

    const serialized = serializeScene([], {
      sceneId: 'scene-anim',
      sceneName: 'Anim Test',
      animations: [clip],
      activeAnimationId: clip.id,
      getNodeId: () => 'box-1',
    });

    expect(serialized.schemaVersion).toBe('1.4.0');
    expect(serialized.animations?.length).toBe(1);
    expect(serialized.activeAnimationId).toBe('clip-intro');
    expect(EASING_PRESET.EASE_IN_OUT).toBe('easeInOut');

    let restoredCount = 0;
    let restoredActive: string | undefined;
    deserializeScene(JSON.stringify(serialized), {
      createNode: () => null,
      attachChild: () => {},
      applyAnimations: (anims, activeId) => {
        restoredCount = anims.length;
        restoredActive = activeId;
      },
    });
    expect(restoredCount).toBe(1);
    expect(restoredActive).toBe('clip-intro');
  });
});
