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

  it('upsertKeyframesBatch and removeTracks each push exactly 1 Undo step', () => {
    const { timeline, history } = createMockTimelineEnv();
    const beforeUndo = history.undoCount;

    const ok = timeline.upsertKeyframesBatch(
      'box-1',
      [ANIMATION_PROPERTY.POS_X, ANIMATION_PROPERTY.POS_Y, ANIMATION_PROPERTY.MAT_OPACITY],
      0.5
    );
    expect(ok).toBe(true);
    expect(timeline.activeClip.tracks.length).toBe(3);
    expect(history.undoCount).toBe(beforeUndo + 1);

    const trackIds = timeline.activeClip.tracks.map((t) => t.id);
    expect(timeline.removeTracks(trackIds)).toBe(true);
    expect(timeline.activeClip.tracks.length).toBe(0);
    expect(history.undoCount).toBe(beforeUndo + 2);

    // Single Undo restores all 3 removed tracks atomically
    history.undo();
    expect(timeline.activeClip.tracks.length).toBe(3);

    // Second Undo reverts the batch insert atomically
    history.undo();
    expect(timeline.activeClip.tracks.length).toBe(0);
  });

  it('blocks Auto-Key during HistoryManager undo/redo so redo stack is never corrupted', () => {
    const { timeline, history, props } = createMockTimelineEnv();
    timeline.setAutoKeyEnabled(true);
    timeline.seek(1.0);

    history.execute({
      name: 'Dummy Transform',
      execute: () => {
        props.set(`box-1|${ANIMATION_PROPERTY.POS_X}`, 9);
      },
      undo: () => {
        props.set(`box-1|${ANIMATION_PROPERTY.POS_X}`, 1.5);
        // Simulate PROPERTY_CHANGED firing during undo with source='inspector'
        const recorded = timeline.recordAutoKeyFromPropertyChange('box-1', 'position', 'inspector');
        expect(recorded).toBe(false);
      },
    });

    expect(history.undo()).toBe(true);
    expect(history.canRedo).toBe(true);
    expect(history.redoCount).toBe(1);
    timeline.dispose();
  });

  it('cancels pending debounced Auto-Key on immediate undo and preserves redo stack', async () => {
    const { timeline, history, props } = createMockTimelineEnv();
    timeline.setAutoKeyEnabled(true);
    timeline.seek(1.0);

    history.execute({
      name: 'Drag Transform',
      execute: () => {
        props.set(`box-1|${ANIMATION_PROPERTY.POS_X}`, 12);
        // Trigger Auto-Key while history.isExecuting === true (deferred 120ms)
        timeline.recordAutoKeyFromPropertyChange('box-1', 'position', 'gizmo');
      },
      undo: () => {
        props.set(`box-1|${ANIMATION_PROPERTY.POS_X}`, 1.5);
      },
    });

    // Immediate Ctrl+Z before 120ms debounce fires
    expect(history.undo()).toBe(true);
    expect(history.redoCount).toBe(1);

    // Wait past 120ms debounce window
    await new Promise((resolve) => setTimeout(resolve, 160));
    expect(history.redoCount).toBe(1);
    expect(timeline.activeClip.tracks.length).toBe(0);
    timeline.dispose();
  });

  it('merges Alt+Drag duplicateKeyframes + moveKeyframes into a single Undo step', () => {
    const { timeline, history } = createMockTimelineEnv();
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 1.5);
    const track = timeline.activeClip.tracks[0];
    const origKf = track.keyframes[0];
    const undoBeforeAltDrag = history.undoCount;

    const dragMergeKey = 'tl-drag:test';
    const created = timeline.duplicateKeyframes(
      [{ trackId: track.id, keyframeId: origKf.id }],
      0,
      dragMergeKey
    );
    expect(created.length).toBe(1);
    timeline.moveKeyframes(
      [{ trackId: created[0].trackId, keyframeId: created[0].keyframeId, nextTime: 1.5 }],
      dragMergeKey
    );

    expect(history.undoCount).toBe(undoBeforeAltDrag + 1);
    expect(timeline.activeClip.tracks[0].keyframes.length).toBe(2);

    // Single Ctrl+Z reverts BOTH duplicate + move
    history.undo();
    expect(timeline.activeClip.tracks[0].keyframes.length).toBe(1);
    timeline.dispose();
  });

  it('auto-pauses playback when user triggers undo during active playback', () => {
    const { timeline, history, props } = createMockTimelineEnv();
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 1.5);
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 2, 11.5);

    timeline.play();
    timeline.tick(0.5);
    expect(timeline.isPlaying).toBe(true);

    // User presses Ctrl+Z while playing
    expect(history.undo()).toBe(true);
    expect(timeline.isPlaying).toBe(false);

    // Subsequent tick must NOT overwrite the undone state
    const valAfterUndo = props.get(`box-1|${ANIMATION_PROPERTY.POS_X}`);
    timeline.tick(0.5);
    expect(props.get(`box-1|${ANIMATION_PROPERTY.POS_X}`)).toBe(valAfterUndo);
    timeline.dispose();
  });
});
