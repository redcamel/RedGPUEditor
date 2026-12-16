import { describe, expect, it } from 'vitest';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  EASING_PRESET,
} from '../../../src/editor/core/AnimationTypes';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { EditorState } from '../../../src/editor/core/EditorState';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import { TimelineController } from '../../../src/editor/controllers/TimelineController';
import type { EditorControllerContext } from '../../../src/editor/controllers/EditorControllerContext';
import {
  applyAnimatedPropertyDirect,
  type AnimatedPropertyContext,
} from '../../../src/editor/viewport/ViewportAnimationApplier';

function createMockTimelineEnv() {
  const eventBus = new EditorEventBus();
  const state = new EditorState(eventBus);
  const history = new HistoryManager(eventBus);
  const props = new Map<string, number>([
    [`box-1|${ANIMATION_PROPERTY.POS_X}`, 1.5],
    [`box-1|${ANIMATION_PROPERTY.POS_Y}`, 0],
    [`box-1|${ANIMATION_PROPERTY.MAT_OPACITY}`, 1],
    [`ui-1|${ANIMATION_PROPERTY.UI2D_X}`, 120],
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
  return { timeline, history, props, eventBus };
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

  it('H-01: preserves pass-through keyframes during drag (dedupe=false) and dedupes only on collision', () => {
    const { timeline, history } = createMockTimelineEnv();
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 0);
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 1, 5);
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 2, 10);

    const track = timeline.activeClip.tracks[0];
    const keyA = track.keyframes[0];
    const dragKey = 'tl-drag:passthrough';

    // Drag key A right over key B (1.0s) and past it to 2.5s with dedupe=false
    timeline.moveKeyframes([{ trackId: track.id, keyframeId: keyA.id, nextTime: 1.0 }], dragKey, false);
    timeline.moveKeyframes([{ trackId: track.id, keyframeId: keyA.id, nextTime: 2.5 }], dragKey, false);
    expect(timeline.activeClip.tracks[0].keyframes.length).toBe(3);

    const undoAfterDrag = history.undoCount;
    // No collision at 2.5s -> dedupeKeyframeCollisions must be a no-op (0 extra undo steps)
    expect(timeline.dedupeKeyframeCollisions([{ trackId: track.id, keyframeId: keyA.id }], dragKey)).toBe(false);
    expect(history.undoCount).toBe(undoAfterDrag);

    // Dropping directly onto 1.0s -> dedupeKeyframeCollisions resolves collision cleanly
    timeline.moveKeyframes([{ trackId: track.id, keyframeId: keyA.id, nextTime: 1.0 }], dragKey, false);
    expect(timeline.dedupeKeyframeCollisions([{ trackId: track.id, keyframeId: keyA.id }], dragKey)).toBe(true);
    expect(timeline.activeClip.tracks[0].keyframes.length).toBe(2);
    timeline.dispose();
  });

  it('H-02: emits PROPERTY_CHANGED (source=timeline) on non-scrubbing seek/stop and skips during scrub', () => {
    const { timeline, eventBus } = createMockTimelineEnv();
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 0);
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 2, 10);

    const sources: string[] = [];
    const off = eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      if (payload.targetId === 'box-1') sources.push(payload.source ?? '');
    });

    // Scrubbing seek must NOT spam PROPERTY_CHANGED
    timeline.seek(1.0, { scrubbing: true });
    expect(sources.length).toBe(0);

    // Final non-scrubbing seek emits once with source='timeline'
    timeline.seek(1.0, { scrubbing: false });
    expect(sources).toEqual(['timeline']);

    timeline.stop();
    expect(sources).toEqual(['timeline', 'timeline']);
    off();
    timeline.dispose();
  });

  it('H-03: captures base pose on seek before play/stop, and invalidateBasePose respects user edits', () => {
    const { timeline, props } = createMockTimelineEnv();
    const posXKey = `box-1|${ANIMATION_PROPERTY.POS_X}`;
    expect(props.get(posXKey)).toBe(1.5);

    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 1.5, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 2, 11.5, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });

    // Seek to 1.0s (evaluates to 6.5), then Play -> Stop must restore original 1.5 (NOT 6.5)
    timeline.seek(1.0);
    expect(props.get(posXKey)).toBeCloseTo(6.5, 4);
    timeline.play();
    timeline.tick(0.5);
    timeline.stop();
    expect(props.get(posXKey)).toBeCloseTo(1.5, 4);

    // If user edits directly after seek, invalidateBasePose prevents stop() from clobbering user edit
    timeline.seek(1.0);
    props.set(posXKey, 42);
    timeline.invalidateBasePose('box-1');
    timeline.stop();
    expect(props.get(posXKey)).toBe(42);
    timeline.dispose();
  });

  it('manual keyframing one channel does not clobber unkeyed edits on sibling channels', () => {
    const { timeline, props } = createMockTimelineEnv();
    const posXKey = `box-1|${ANIMATION_PROPERTY.POS_X}`;
    const posYKey = `box-1|${ANIMATION_PROPERTY.POS_Y}`;

    // Key both X and Y at 0s
    timeline.upsertKeyframesBatch('box-1', [ANIMATION_PROPERTY.POS_X, ANIMATION_PROPERTY.POS_Y], 0);
    timeline.seek(2.0);

    // User manually moves BOTH X and Y with Auto-Key OFF, then keys X first
    props.set(posXKey, 5);
    props.set(posYKey, 8);
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 2.0);

    // Unkeyed Y edit (8) MUST still be intact so user can key Y next
    expect(props.get(posXKey)).toBe(5);
    expect(props.get(posYKey)).toBe(8);
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_Y, 2.0);

    // Playback interpolates both X and Y properly
    timeline.play();
    timeline.tick(1.0);
    expect(props.get(posXKey)).toBeGreaterThan(1.5);
    expect(props.get(posYKey)).toBeGreaterThan(0);
    timeline.dispose();
  });

  it('B-01: records UI2D Auto-Key for lowercase transform2d and sprite2d events', () => {
    const { timeline, props } = createMockTimelineEnv();
    timeline.setAutoKeyEnabled(true);
    timeline.seek(0.5);
    props.set(`ui-1|${ANIMATION_PROPERTY.UI2D_X}`, 240);

    expect(timeline.recordAutoKeyFromPropertyChange('ui-1', 'transform2d', 'gizmo')).toBe(true);
    const track = timeline.activeClip.tracks.find(
      (t) => t.nodeId === 'ui-1' && t.property === ANIMATION_PROPERTY.UI2D_X
    );
    expect(track?.keyframes.length).toBe(1);
    expect(track?.keyframes[0].value).toBe(240);

    props.set(`ui-1|${ANIMATION_PROPERTY.UI2D_X}`, 300);
    expect(timeline.recordAutoKeyFromPropertyChange('ui-1', 'sprite2d', 'inspector')).toBe(true);
    const updatedTrack = timeline.activeClip.tracks.find(
      (t) => t.nodeId === 'ui-1' && t.property === ANIMATION_PROPERTY.UI2D_X
    );
    expect(updatedTrack?.keyframes[0].value).toBe(300);
    timeline.dispose();
  });

  it('B-02 & B-03: applyAnimatedPropertyDirect enables mat.transparent on opacity fade and syncs meta.lightState', () => {
    const fakeMat = { opacity: 1, transparent: false };
    const fakeNode = { material: fakeMat };
    const fakeDirLight = { lux: 1, elevation: 45, azimuth: 30 };
    const fakeMeta = {
      lightState: { intensity: 1, elevation: 45, azimuth: 30 },
    };

    const ctx = {
      getNode: () => fakeNode,
      getNodeMetadata: () => fakeMeta,
      getLightBinding: () => ({ kind: 'directionalLight', light: fakeDirLight }),
      cameraManager: {},
      ui2d: {},
    } as unknown as AnimatedPropertyContext;

    expect(applyAnimatedPropertyDirect(ctx, 'mesh-1', ANIMATION_PROPERTY.MAT_OPACITY, 0.35)).toBe(true);
    expect(fakeMat.opacity).toBeCloseTo(0.35, 5);
    expect(fakeMat.transparent).toBe(true);

    expect(applyAnimatedPropertyDirect(ctx, 'light-1', ANIMATION_PROPERTY.LIGHT_INTENSITY, 4.5)).toBe(true);
    expect(applyAnimatedPropertyDirect(ctx, 'light-1', ANIMATION_PROPERTY.LIGHT_ELEVATION, 20)).toBe(true);
    expect(applyAnimatedPropertyDirect(ctx, 'light-1', ANIMATION_PROPERTY.LIGHT_AZIMUTH, 110)).toBe(true);
    expect(fakeDirLight.lux).toBe(4.5);
    expect(fakeMeta.lightState.intensity).toBe(4.5);
    expect(fakeMeta.lightState.elevation).toBe(20);
    expect(fakeMeta.lightState.azimuth).toBe(110);
  });

  it('B-08: applyEasingPreset on the last keyframe updates the incoming segment (prevKf -> lastKf)', () => {
    const { timeline } = createMockTimelineEnv();
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 0, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 2, 10, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });

    const track = timeline.activeClip.tracks[0];
    const lastKf = track.keyframes[1];

    expect(
      timeline.applyEasingPreset([{ trackId: track.id, keyframeId: lastKf.id }], EASING_PRESET.EASE_IN_OUT)
    ).toBe(true);
    const updatedTrack = timeline.activeClip.tracks[0];
    expect(updatedTrack.keyframes[0].interpolation).toBe(ANIMATION_INTERPOLATION.BEZIER);
    expect(updatedTrack.keyframes[0].outTangent[0]).toBeCloseTo(2 * 0.42, 4);
    expect(updatedTrack.keyframes[1].inTangent[0]).toBeCloseTo(-2 * 0.42, 4);

    expect(
      timeline.applyEasingPreset([{ trackId: track.id, keyframeId: lastKf.id }], EASING_PRESET.LINEAR)
    ).toBe(true);
    expect(timeline.activeClip.tracks[0].keyframes[0].interpolation).toBe(
      ANIMATION_INTERPOLATION.LINEAR
    );
    timeline.dispose();
  });

  it('updates existing keyframe value even when Auto-Key is OFF, without creating keys on empty times', () => {
    const { timeline, props } = createMockTimelineEnv();
    const posXKey = `box-1|${ANIMATION_PROPERTY.POS_X}`;
    expect(timeline.autoKeyEnabled).toBe(false);

    // User places keyframes at 0.0s and 1.5s first (both at 1.5)
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 0, 1.5, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });
    timeline.upsertKeyframe('box-1', ANIMATION_PROPERTY.POS_X, 1.5, 1.5, {
      interpolation: ANIMATION_INTERPOLATION.LINEAR,
    });

    // At 1.5s (existing keyframe), user moves object to 9.5 -> existing 1.5s key auto-updates!
    timeline.seek(1.5);
    props.set(posXKey, 9.5);
    expect(timeline.recordAutoKeyFromPropertyChange('box-1', 'transform', 'gizmo')).toBe(true);
    expect(timeline.activeClip.tracks[0].keyframes[1].value).toBeCloseTo(9.5, 4);

    // At 0.75s (no existing keyframe), Auto-Key OFF must NOT create a new keyframe
    timeline.seek(0.75);
    props.set(posXKey, 99);
    expect(timeline.recordAutoKeyFromPropertyChange('box-1', 'transform', 'gizmo')).toBe(false);
    expect(timeline.activeClip.tracks[0].keyframes.length).toBe(2);

    // Pressing Play while playhead sits at last keyframe (1.5s) rewinds to 0s and animates
    timeline.seek(1.5);
    timeline.play();
    expect(timeline.currentTime).toBe(0);
    timeline.tick(0.75);
    expect(props.get(posXKey)).toBeCloseTo(5.5, 4);
    timeline.dispose();
  });

  it('upsertKeyframesMulti commits 2-pass easing in a single Undo step and deleteClip preserves at least one clip', () => {
    const { timeline, history } = createMockTimelineEnv();
    const beforeUndo = history.undoCount;

    const results = timeline.upsertKeyframesMulti([
      {
        nodeId: 'box-1',
        property: ANIMATION_PROPERTY.POS_X,
        time: 0,
        value: 0,
        easingPreset: EASING_PRESET.EASE_IN_OUT,
      },
      {
        nodeId: 'box-1',
        property: ANIMATION_PROPERTY.POS_X,
        time: 2,
        value: 10,
      },
    ]);
    expect(results).toHaveLength(2);
    expect(history.undoCount).toBe(beforeUndo + 1);
    const track = timeline.activeClip.tracks.find((t) => t.property === ANIMATION_PROPERTY.POS_X);
    expect(track?.keyframes[0].interpolation).toBe(ANIMATION_INTERPOLATION.BEZIER);
    // 2-Pass easing: dt = 2s -> outTangent[0] = 2 * 0.42 = 0.84
    expect(track?.keyframes[0].outTangent[0]).toBeCloseTo(0.84, 3);
    expect(track?.keyframes[1].inTangent[0]).toBeCloseTo(-0.84, 3);

    // Single Undo removes the entire multi-keyframe batch
    expect(history.undo()).toBe(true);
    expect(timeline.activeClip.tracks).toHaveLength(0);

    // deleteClip blocks deleting the last remaining clip
    const onlyClipId = timeline.activeClip.id;
    expect(timeline.deleteClip(onlyClipId)).toBe(false);
    const secondId = timeline.createClip('Door Open');
    expect(timeline.clips).toHaveLength(2);
    expect(timeline.deleteClip(secondId)).toBe(true);
    expect(timeline.clips).toHaveLength(1);
    expect(timeline.activeClip.id).toBe(onlyClipId);
    timeline.dispose();
  });
});
