import { describe, expect, it } from 'vitest';
import { ANIMATION_INTERPOLATION, ANIMATION_PROPERTY } from '../../../src/editor/core/AnimationTypes';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { EditorState } from '../../../src/editor/core/EditorState';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import { TimelineController } from '../../../src/editor/controllers/TimelineController';
import type { EditorControllerContext } from '../../../src/editor/controllers/EditorControllerContext';

function createMockTimelineEnv() {
  const eventBus = new EditorEventBus();
  const state = new EditorState(eventBus);
  const history = new HistoryManager(eventBus);
  const props = new Map<string, number>([
    [`box-1|${ANIMATION_PROPERTY.POS_X}`, 1.5],
    [`box-1|${ANIMATION_PROPERTY.POS_Y}`, 0],
    [`box-1|${ANIMATION_PROPERTY.MAT_OPACITY}`, 1],
  ]);

  const viewportStub = {
    readAnimatedPropertyDirect: (nodeId: string, prop: string) => {
      const v = props.get(`${nodeId}|${prop}`);
      return v === undefined ? null : v;
    },
    applyAnimatedPropertyDirect: (nodeId: string, prop: string, val: number) => {
      const k = `${nodeId}|${prop}`;
      if (!props.has(k)) return false;
      props.set(k, val);
      return true;
    },
  };

  const ctx = {
    eventBus,
    state,
    history,
    viewport: viewportStub,
  } as unknown as EditorControllerContext;

  const timeline = new TimelineController(ctx);
  return { timeline, history, props };
}

describe('TimelineController playback isolation & Auto-Key', () => {
  it('play + tick never pollutes Undo history and stop restores pre-play base pose', () => {
    const { timeline, history, props } = createMockTimelineEnv();

    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 1.5, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 2, 11.5, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });

    const undoBeforePlay = history.undoCount;
    const posXKey = `box-1|${ANIMATION_PROPERTY.POS_X}`;
    expect(props.get(posXKey)).toBe(1.5);

    timeline.play();
    timeline.tick(1.0);
    expect(props.get(posXKey)).toBeCloseTo(6.5, 4);
    expect(history.undoCount).toBe(undoBeforePlay);

    timeline.stop();
    expect(props.get(posXKey)).toBeCloseTo(1.5, 4);
    expect(history.undoCount).toBe(undoBeforePlay);
    expect(timeline.isPlaying).toBe(false);
    expect(timeline.currentTime).toBe(0);
  });

  it('safely skips tracks referencing missing/deleted nodes without throwing', () => {
    const { timeline } = createMockTimelineEnv();
    timeline.upsertKeyframe('deleted-node', ANIMATION_PROPERTY.POS_X, 0, 0);
    timeline.upsertKeyframe('deleted-node', ANIMATION_PROPERTY.POS_X, 1, 5);

    expect(() => {
      timeline.play();
      timeline.tick(0.5);
      timeline.stop();
    }).not.toThrow();
  });

  it('records Auto-Key only when enabled, not playing, and not triggered by undo/redo', () => {
    const { timeline, props } = createMockTimelineEnv();
    timeline.seek(1.0);
    props.set(`box-1|${ANIMATION_PROPERTY.POS_X}`, 4.25);

    // Disabled by default
    expect(timeline.recordAutoKeyFromPropertyChange('box-1', 'position', 'inspector')).toBe(false);

    // Enable Auto-Key
    timeline.setAutoKeyEnabled(true);
    expect(timeline.recordAutoKeyFromPropertyChange('box-1', 'position', 'undo')).toBe(false);
    expect(timeline.recordAutoKeyFromPropertyChange('box-1', 'position', 'redo')).toBe(false);
    expect(timeline.recordAutoKeyFromPropertyChange('box-1', 'position', 'inspector')).toBe(true);

    const track = timeline.activeClip.tracks.find(
      (t) => t.nodeId === 'box-1' && t.property === ANIMATION_PROPERTY.POS_X
    );
    expect(track?.keyframes.length).toBe(1);
    expect(track?.keyframes[0].time).toBeCloseTo(1.0, 4);
    expect(track?.keyframes[0].value).toBeCloseTo(4.25, 4);
  });

  it('round-trips multi-clip exportClips -> restoreClips with activeClipId preserved', () => {
    const { timeline } = createMockTimelineEnv();
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 0);
    const secondId = timeline.createClip('Intro Cam');
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.MAT_OPACITY, 0.5, 0.4);

    const exported = timeline.exportClips();
    expect(exported.animations.length).toBe(2);
    expect(exported.activeAnimationId).toBe(secondId);

    timeline.reset();
    expect(timeline.clips.length).toBe(1);

    timeline.restoreClips(exported.animations, exported.activeAnimationId);
    expect(timeline.clips.length).toBe(2);
    expect(timeline.activeClip.id).toBe(secondId);
    expect(timeline.activeClip.tracks.length).toBe(1);
    expect(timeline.activeClip.tracks[0].keyframes[0].value).toBeCloseTo(0.4, 4);
  });
});
