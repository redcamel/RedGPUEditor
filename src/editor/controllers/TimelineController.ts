import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  EASING_PRESET,
  TANGENT_MODE,
  cloneAnimationClip,
  createAnimationUid,
  createDefaultAnimationClip,
  createDefaultKeyframe,
  normalizeAnimationClip,
  recomputeAutoTangents,
  sortKeyframes,
  type AnimationClip,
  type AnimationInterpolation,
  type AnimationKeyframe,
  type AnimationPropertyPath,
  type AnimationTrack,
  type EasingPreset,
} from '../core/AnimationTypes';
import { EDITOR_EVENT, type Unsubscribe } from '../core/EditorEventBus';
import { evaluateTrackAtTime } from '../core/TimelineEvaluator';
import {
  UpdateAnimationStateCommand,
  type AnimationClipsStateSnapshot,
} from '../core/commands/AnimationCommands';
import type { EditorControllerContext } from './EditorControllerContext';

const TIME_EPSILON = 1e-4;

export interface KeyframeMoveSpec {
  trackId: string;
  keyframeId: string;
  nextTime: number;
  nextValue?: number;
}

export interface KeyframeRef {
  trackId: string;
  keyframeId: string;
}

interface SavedPoseEntry {
  nodeId: string;
  property: AnimationPropertyPath;
  value: number;
}

export class TimelineController {
  #ctx: EditorControllerContext;
  #clips: AnimationClip[];
  #activeClipId: string;
  #currentTime: number = 0;
  #isPlaying: boolean = false;
  #autoKeyEnabled: boolean = false;
  #savedBasePose: Map<string, SavedPoseEntry> = new Map();
  #timeListeners: Set<(time: number, scrubbing?: boolean) => void> = new Set();
  #pendingAutoKeyMap: Map<string, { nodeId: string; prop: AnimationPropertyPath; value: number; time: number }> = new Map();
  #autoKeyFlushTimer: ReturnType<typeof setTimeout> | null = null;
  #unsubscribeHistory: Unsubscribe;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
    const initialClip = createDefaultAnimationClip('Main Sequence');
    this.#clips = [initialClip];
    this.#activeClipId = initialClip.id;
    this.#unsubscribeHistory = this.#ctx.eventBus.on(EDITOR_EVENT.HISTORY_CHANGED, () => {
      if (this.#ctx.history.isReplaying || this.#ctx.history.undoCount === 0) {
        this.#clearPendingAutoKeys();
      }
      if (this.#ctx.history.isReplaying && this.#isPlaying) {
        this.#savedBasePose.clear();
        this.pause();
      }
    });
  }

  dispose(): void {
    this.stop();
    this.#clearPendingAutoKeys();
    this.#unsubscribeHistory();
    this.#timeListeners.clear();
  }

  get clips(): AnimationClip[] {
    return this.#clips;
  }

  get activeClipId(): string {
    return this.#activeClipId;
  }

  get activeClip(): AnimationClip {
    for (let i = 0; i < this.#clips.length; i += 1) {
      if (this.#clips[i].id === this.#activeClipId) {
        return this.#clips[i];
      }
    }
    return this.#clips[0];
  }

  get currentTime(): number {
    return this.#currentTime;
  }

  get isPlaying(): boolean {
    return this.#isPlaying;
  }

  get autoKeyEnabled(): boolean {
    return this.#autoKeyEnabled;
  }

  setAutoKeyEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.#autoKeyEnabled === next) return;
    this.#autoKeyEnabled = next;
    this.#emitChanged();
  }

  hasAnyKeyframes(): boolean {
    const clip = this.activeClip;
    for (let i = 0; i < clip.tracks.length; i += 1) {
      if (clip.tracks[i].keyframes.length > 0) return true;
    }
    return false;
  }

  onTimeUpdate(listener: (time: number, scrubbing?: boolean) => void): Unsubscribe {
    this.#timeListeners.add(listener);
    return () => {
      this.#timeListeners.delete(listener);
    };
  }

  #notifyTimeListeners(scrubbing = false): void {
    for (const listener of this.#timeListeners) {
      listener(this.#currentTime, scrubbing);
    }
  }

  #notifyAnimatedNodesChanged(): void {
    const tracks = this.activeClip.tracks;
    if (tracks.length === 0) return;
    const seen = new Set<string>();
    for (let i = 0; i < tracks.length; i += 1) {
      const nodeId = tracks[i].nodeId;
      if (seen.has(nodeId)) continue;
      seen.add(nodeId);
      this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'transform',
        source: 'timeline',
      });
    }
  }

  #emitChanged(): void {
    this.#ctx.eventBus.emit(EDITOR_EVENT.TIMELINE_CHANGED, {
      activeClipId: this.#activeClipId,
    });
  }

  #emitPlaybackChanged(): void {
    this.#ctx.eventBus.emit(EDITOR_EVENT.TIMELINE_PLAYBACK_CHANGED, {
      isPlaying: this.#isPlaying,
      currentTime: this.#currentTime,
    });
  }

  #snapshotState(): AnimationClipsStateSnapshot {
    return {
      clips: this.#clips,
      activeClipId: this.#activeClipId,
    };
  }

  #applySnapshot(snapshot: AnimationClipsStateSnapshot, evaluate = true): void {
    this.#clips =
      snapshot.clips.length > 0
        ? snapshot.clips.map(cloneAnimationClip)
        : [createDefaultAnimationClip('Main Sequence')];
    const hasActive = this.#clips.some((c) => c.id === snapshot.activeClipId);
    this.#activeClipId = hasActive ? snapshot.activeClipId : this.#clips[0].id;
    const clip = this.activeClip;
    if (this.#currentTime > clip.duration) {
      this.#currentTime = clip.duration;
      this.#notifyTimeListeners();
    }
    if (evaluate || this.#ctx.history.isReplaying) {
      this.evaluateAt(this.#currentTime);
    }
    this.#emitChanged();
  }

  #commitMutation(
    name: string,
    mutator: (draft: AnimationClipsStateSnapshot) => boolean,
    mergeKey?: string,
    evaluateOnApply = true
  ): boolean {
    if (this.#isPlaying) {
      this.pause();
    }
    const before = this.#snapshotState();
    const draft: AnimationClipsStateSnapshot = {
      clips: before.clips.map(cloneAnimationClip),
      activeClipId: before.activeClipId,
    };
    if (!mutator(draft)) return false;

    this.#ctx.history.execute(
      new UpdateAnimationStateCommand(
        name,
        before,
        draft,
        (next) => this.#applySnapshot(next, evaluateOnApply),
        mergeKey
      )
    );
    return true;
  }

  #captureBasePose(): void {
    if (this.#savedBasePose.size > 0) return;
    const clip = this.activeClip;
    for (let i = 0; i < clip.tracks.length; i += 1) {
      const track = clip.tracks[i];
      const key = `${track.nodeId}::${track.property}`;
      if (this.#savedBasePose.has(key)) continue;
      const val = this.#ctx.viewport.readAnimatedPropertyDirect(track.nodeId, track.property);
      if (val !== null) {
        this.#savedBasePose.set(key, {
          nodeId: track.nodeId,
          property: track.property,
          value: val,
        });
      }
    }
  }

  #restoreBasePose(): void {
    if (this.#savedBasePose.size === 0) return;
    for (const entry of this.#savedBasePose.values()) {
      this.#ctx.viewport.applyAnimatedPropertyDirect(entry.nodeId, entry.property, entry.value);
    }
    this.#savedBasePose.clear();
  }

  invalidateBasePose(nodeId?: string): void {
    if (this.#savedBasePose.size === 0) return;
    if (!nodeId) {
      this.#savedBasePose.clear();
      return;
    }
    const prefix = `${nodeId}::`;
    for (const key of Array.from(this.#savedBasePose.keys())) {
      if (key.startsWith(prefix)) {
        this.#savedBasePose.delete(key);
      }
    }
  }

  play(): void {
    if (this.#isPlaying) return;
    const clip = this.activeClip;
    let maxKeyTime = 0;
    for (let i = 0; i < clip.tracks.length; i += 1) {
      const kfs = clip.tracks[i].keyframes;
      if (kfs.length > 0) {
        const lastT = kfs[kfs.length - 1].time;
        if (lastT > maxKeyTime) maxKeyTime = lastT;
      }
    }
    const rewindThreshold = maxKeyTime > TIME_EPSILON ? maxKeyTime : clip.duration;
    if (this.#currentTime >= rewindThreshold - TIME_EPSILON) {
      this.#currentTime = 0;
    }
    this.#captureBasePose();
    this.#isPlaying = true;
    this.evaluateAt(this.#currentTime);
    this.#notifyTimeListeners();
    this.#emitPlaybackChanged();
  }

  pause(): void {
    if (!this.#isPlaying) return;
    this.#isPlaying = false;
    this.#notifyAnimatedNodesChanged();
    this.#emitPlaybackChanged();
  }

  togglePlayPause(): void {
    if (this.#isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  stop(): void {
    this.#clearPendingAutoKeys();
    const wasPlaying = this.#isPlaying;
    this.#isPlaying = false;
    this.#currentTime = 0;
    if (this.#savedBasePose.size > 0) {
      this.#restoreBasePose();
    }
    this.#notifyTimeListeners(false);
    this.#notifyAnimatedNodesChanged();
    if (wasPlaying || this.#currentTime === 0) {
      this.#emitPlaybackChanged();
    }
  }

  seek(time: number, options?: { scrubbing?: boolean }): void {
    const clip = this.activeClip;
    const clamped = Math.max(0, Math.min(clip.duration, Number.isFinite(time) ? time : 0));
    if (clip.tracks.length > 0) {
      this.#captureBasePose();
    }
    this.#currentTime = clamped;
    this.evaluateAt(clamped);
    const scrubbing = Boolean(options?.scrubbing);
    this.#notifyTimeListeners(scrubbing);
    if (!scrubbing) {
      this.#notifyAnimatedNodesChanged();
    }
  }

  tick(dtSec: number): void {
    if (!this.#isPlaying) return;
    const clip = this.activeClip;
    let nextTime = this.#currentTime + dtSec;
    if (nextTime >= clip.duration) {
      if (clip.loop && clip.duration > 0) {
        nextTime = nextTime % clip.duration;
      } else {
        this.#currentTime = clip.duration;
        this.evaluateAt(this.#currentTime);
        this.#notifyTimeListeners();
        this.pause();
        return;
      }
    }
    this.#currentTime = nextTime;
    this.evaluateAt(nextTime);
    this.#notifyTimeListeners();
  }

  evaluateAt(time: number): void {
    const clip = this.activeClip;
    const tracks = clip.tracks;
    for (let i = 0; i < tracks.length; i += 1) {
      const track = tracks[i];
      if (!track.enabled || track.keyframes.length === 0) continue;
      const val = evaluateTrackAtTime(track, time);
      if (Number.isNaN(val)) continue;
      this.#ctx.viewport.applyAnimatedPropertyDirect(track.nodeId, track.property, val);
    }
  }

  jumpToAdjacentKeyframe(direction: -1 | 1): boolean {
    const clip = this.activeClip;
    let best: number | null = null;
    for (let i = 0; i < clip.tracks.length; i += 1) {
      const kfs = clip.tracks[i].keyframes;
      for (let k = 0; k < kfs.length; k += 1) {
        const t = kfs[k].time;
        if (direction > 0 && t > this.#currentTime + TIME_EPSILON) {
          if (best === null || t < best) best = t;
        } else if (direction < 0 && t < this.#currentTime - TIME_EPSILON) {
          if (best === null || t > best) best = t;
        }
      }
    }
    if (best === null) return false;
    this.seek(best);
    return true;
  }

  // --- Clip CRUD ---

  createClip(name?: string): string {
    const nextName = name?.trim() || `Sequence ${this.#clips.length + 1}`;
    const newClip = createDefaultAnimationClip(nextName);
    this.#commitMutation('Create Animation Clip', (draft) => {
      draft.clips.push(newClip);
      draft.activeClipId = newClip.id;
      return true;
    });
    return newClip.id;
  }

  setActiveClip(clipId: string): boolean {
    if (this.#activeClipId === clipId) return false;
    const found = this.#clips.some((c) => c.id === clipId);
    if (!found) return false;
    this.stop();
    this.#activeClipId = clipId;
    this.#emitChanged();
    return true;
  }

  updateClipMeta(
    patch: Partial<Pick<AnimationClip, 'name' | 'duration' | 'fps' | 'loop'>>,
    mergeKey?: string
  ): boolean {
    return this.#commitMutation(
      'Update Animation Clip',
      (draft) => {
        const clip = draft.clips.find((c) => c.id === draft.activeClipId);
        if (!clip) return false;
        if (typeof patch.name === 'string' && patch.name.trim().length > 0) {
          clip.name = patch.name.trim();
        }
        if (typeof patch.duration === 'number' && Number.isFinite(patch.duration)) {
          clip.duration = Math.max(0.1, Math.min(600, patch.duration));
        }
        if (typeof patch.fps === 'number' && Number.isFinite(patch.fps)) {
          clip.fps = Math.max(1, Math.min(120, Math.round(patch.fps)));
        }
        if (typeof patch.loop === 'boolean') {
          clip.loop = patch.loop;
        }
        return true;
      },
      mergeKey
    );
  }

  // --- Track & Keyframe CRUD ---

  addTrack(nodeId: string, property: AnimationPropertyPath): string | null {
    let createdId: string | null = null;
    this.#commitMutation('Add Animation Track', (draft) => {
      const clip = draft.clips.find((c) => c.id === draft.activeClipId);
      if (!clip) return false;
      const existing = clip.tracks.find((t) => t.nodeId === nodeId && t.property === property);
      if (existing) {
        createdId = existing.id;
        return false;
      }
      const track: AnimationTrack = {
        id: createAnimationUid('trk'),
        nodeId,
        property,
        enabled: true,
        keyframes: [],
      };
      clip.tracks.push(track);
      createdId = track.id;
      return true;
    }, undefined, false);
    return createdId;
  }

  removeTrack(trackId: string): boolean {
    return this.removeTracks([trackId]);
  }

  removeTracks(trackIds: string[]): boolean {
    if (trackIds.length === 0) return false;
    const idSet = new Set(trackIds);
    return this.#commitMutation('Remove Animation Tracks', (draft) => {
      const clip = draft.clips.find((c) => c.id === draft.activeClipId);
      if (!clip) return false;
      const beforeLen = clip.tracks.length;
      clip.tracks = clip.tracks.filter((t) => !idSet.has(t.id));
      return clip.tracks.length !== beforeLen;
    });
  }

  hasKeyframeAtTime(
    nodeId: string,
    property: AnimationPropertyPath,
    time = this.#currentTime
  ): boolean {
    const track = this.activeClip.tracks.find(
      (t) => t.nodeId === nodeId && t.property === property
    );
    if (!track) return false;
    return track.keyframes.some((kf) => Math.abs(kf.time - time) <= TIME_EPSILON);
  }

  upsertKeyframe(
    nodeId: string,
    property: AnimationPropertyPath,
    time: number,
    value?: number,
    options?: { interpolation?: AnimationInterpolation; mergeKey?: string }
  ): boolean {
    const resolvedValue =
      typeof value === 'number' && Number.isFinite(value)
        ? value
        : this.#ctx.viewport.readAnimatedPropertyDirect(nodeId, property);
    if (resolvedValue === null) return false;

    const safeTime = Math.max(0, Number.isFinite(time) ? time : this.#currentTime);
    return this.#commitMutation(
      'Set Keyframe',
      (draft) => {
        const clip = draft.clips.find((c) => c.id === draft.activeClipId);
        if (!clip) return false;
        let track = clip.tracks.find((t) => t.nodeId === nodeId && t.property === property);
        if (!track) {
          track = {
            id: createAnimationUid('trk'),
            nodeId,
            property,
            enabled: true,
            keyframes: [],
          };
          clip.tracks.push(track);
        }
        const existing = track.keyframes.find((kf) => Math.abs(kf.time - safeTime) <= TIME_EPSILON);
        if (existing) {
          existing.value = resolvedValue;
          if (options?.interpolation) {
            existing.interpolation = options.interpolation;
          }
        } else {
          track.keyframes.push(
            createDefaultKeyframe(safeTime, resolvedValue, {
              interpolation: options?.interpolation,
            })
          );
          sortKeyframes(track.keyframes);
        }
        recomputeAutoTangents(track.keyframes);
        if (safeTime > clip.duration) {
          clip.duration = Math.min(600, Math.ceil(safeTime));
        }
        return true;
      },
      options?.mergeKey,
      false
    );
  }

  upsertKeyframesBatch(
    nodeId: string,
    properties: AnimationPropertyPath[],
    time: number
  ): boolean {
    if (properties.length === 0) return false;
    const safeTime = Math.max(0, Number.isFinite(time) ? time : this.#currentTime);
    const items: Array<{ prop: AnimationPropertyPath; value: number }> = [];
    for (let i = 0; i < properties.length; i += 1) {
      const prop = properties[i];
      const val = this.#ctx.viewport.readAnimatedPropertyDirect(nodeId, prop);
      if (val !== null && Number.isFinite(val)) {
        items.push({ prop, value: val });
      }
    }
    if (items.length === 0) return false;

    return this.#commitMutation('Set Keyframes', (draft) => {
      const clip = draft.clips.find((c) => c.id === draft.activeClipId);
      if (!clip) return false;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        let track = clip.tracks.find((t) => t.nodeId === nodeId && t.property === item.prop);
        if (!track) {
          track = {
            id: createAnimationUid('trk'),
            nodeId,
            property: item.prop,
            enabled: true,
            keyframes: [],
          };
          clip.tracks.push(track);
        }
        const existing = track.keyframes.find((kf) => Math.abs(kf.time - safeTime) <= TIME_EPSILON);
        if (existing) {
          existing.value = item.value;
        } else {
          track.keyframes.push(createDefaultKeyframe(safeTime, item.value));
          sortKeyframes(track.keyframes);
        }
        recomputeAutoTangents(track.keyframes);
      }
      if (safeTime > clip.duration) {
        clip.duration = Math.min(600, Math.ceil(safeTime));
      }
      return true;
    }, undefined, false);
  }

  #clearPendingAutoKeys(): void {
    if (this.#autoKeyFlushTimer !== null) {
      clearTimeout(this.#autoKeyFlushTimer);
      this.#autoKeyFlushTimer = null;
    }
    this.#pendingAutoKeyMap.clear();
  }

  #commitAutoKeyItems(
    items: Array<{ nodeId: string; prop: AnimationPropertyPath; value: number; time: number }>,
    mergeKey: string
  ): boolean {
    if (items.length === 0) return false;
    return this.#commitMutation(
      'Auto-Key',
      (draft) => {
        const clip = draft.clips.find((c) => c.id === draft.activeClipId);
        if (!clip) return false;
        let maxTime = clip.duration;
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          const safeTime = Math.max(0, item.time);
          let track = clip.tracks.find(
            (t) => t.nodeId === item.nodeId && t.property === item.prop
          );
          if (!track) {
            track = {
              id: createAnimationUid('trk'),
              nodeId: item.nodeId,
              property: item.prop,
              enabled: true,
              keyframes: [],
            };
            clip.tracks.push(track);
          }
          const existing = track.keyframes.find((kf) => Math.abs(kf.time - safeTime) <= TIME_EPSILON);
          if (existing) {
            existing.value = item.value;
          } else {
            track.keyframes.push(createDefaultKeyframe(safeTime, item.value));
            sortKeyframes(track.keyframes);
          }
          recomputeAutoTangents(track.keyframes);
          if (safeTime > maxTime) maxTime = safeTime;
        }
        if (maxTime > clip.duration) {
          clip.duration = Math.min(600, Math.ceil(maxTime));
        }
        return true;
      },
      mergeKey,
      false
    );
  }

  recordAutoKeyFromPropertyChange(
    nodeId: string,
    property: string,
    source?: string
  ): boolean {
    if (this.#isPlaying) return false;
    if (this.#ctx.history.isReplaying) return false;
    if (!nodeId || source === 'undo' || source === 'redo' || source === 'timeline') {
      return false;
    }

    const candidates = resolveAutoKeyCandidates(property);
    if (candidates.length === 0) return false;

    const currentTime = this.#currentTime;
    const allowCreate = this.#autoKeyEnabled;
    const toRecord: Array<{ nodeId: string; prop: AnimationPropertyPath; value: number; time: number }> = [];
    for (let i = 0; i < candidates.length; i += 1) {
      const prop = candidates[i];
      const existingTrack = this.activeClip.tracks.find(
        (t) => t.nodeId === nodeId && t.property === prop
      );
      if (!allowCreate) {
        // Auto-Key OFF: only update keyframes that already exist at currentTime
        const existingKf = existingTrack?.keyframes.find(
          (kf) => Math.abs(kf.time - currentTime) <= TIME_EPSILON
        );
        if (!existingKf) continue;
        const val = this.#ctx.viewport.readAnimatedPropertyDirect(nodeId, prop);
        if (val === null || Math.abs(existingKf.value - val) <= 1e-4) continue;
        toRecord.push({ nodeId, prop, value: val, time: existingKf.time });
        continue;
      }

      const val = this.#ctx.viewport.readAnimatedPropertyDirect(nodeId, prop);
      if (val === null) continue;
      if (existingTrack && existingTrack.keyframes.length > 0) {
        const evaluated = evaluateTrackAtTime(existingTrack, currentTime);
        if (Math.abs(evaluated - val) <= 1e-4) continue;
      }
      toRecord.push({ nodeId, prop, value: val, time: currentTime });
    }

    if (toRecord.length === 0) return false;

    // Never re-enter HistoryManager.execute() while another command is executing:
    // defer & debounce so drag-scrub SetTransformCommand merging is never broken.
    if (this.#ctx.history.isExecuting) {
      for (let i = 0; i < toRecord.length; i += 1) {
        const item = toRecord[i];
        this.#pendingAutoKeyMap.set(`${item.nodeId}::${item.prop}`, item);
      }
      if (this.#autoKeyFlushTimer !== null) {
        clearTimeout(this.#autoKeyFlushTimer);
      }
      this.#autoKeyFlushTimer = setTimeout(() => {
        this.#autoKeyFlushTimer = null;
        if (this.#ctx.history.isReplaying || this.#isPlaying || this.#pendingAutoKeyMap.size === 0) {
          this.#pendingAutoKeyMap.clear();
          return;
        }
        const batch = Array.from(this.#pendingAutoKeyMap.values());
        this.#pendingAutoKeyMap.clear();
        this.#commitAutoKeyItems(batch, `autokey:${Math.round(this.#currentTime * 1000)}`);
      }, 120);
      return true;
    }

    const mergeKey = `autokey:${nodeId}:${property}:${Math.round(currentTime * 1000)}`;
    return this.#commitAutoKeyItems(toRecord, mergeKey);
  }

  removeKeyframes(refs: KeyframeRef[]): boolean {
    if (refs.length === 0) return false;
    return this.#commitMutation('Delete Keyframes', (draft) => {
      const clip = draft.clips.find((c) => c.id === draft.activeClipId);
      if (!clip) return false;
      let removed = false;
      for (let i = 0; i < refs.length; i += 1) {
        const ref = refs[i];
        const track = clip.tracks.find((t) => t.id === ref.trackId);
        if (!track) continue;
        const idx = track.keyframes.findIndex((kf) => kf.id === ref.keyframeId);
        if (idx !== -1) {
          track.keyframes.splice(idx, 1);
          recomputeAutoTangents(track.keyframes);
          removed = true;
        }
      }
      return removed;
    });
  }

  moveKeyframes(moves: KeyframeMoveSpec[], mergeKey?: string, dedupe = true): boolean {
    if (moves.length === 0) return false;
    return this.#commitMutation(
      'Move Keyframes',
      (draft) => {
        const clip = draft.clips.find((c) => c.id === draft.activeClipId);
        if (!clip) return false;
        const touchedTracks = new Set<AnimationTrack>();
        const movedIdsByTrack = new Map<AnimationTrack, Set<string>>();

        for (let i = 0; i < moves.length; i += 1) {
          const m = moves[i];
          const track = clip.tracks.find((t) => t.id === m.trackId);
          if (!track) continue;
          const kf = track.keyframes.find((k) => k.id === m.keyframeId);
          if (!kf) continue;
          kf.time = Math.max(0, Math.min(clip.duration, m.nextTime));
          if (typeof m.nextValue === 'number' && Number.isFinite(m.nextValue)) {
            kf.value = m.nextValue;
          }
          touchedTracks.add(track);
          let set = movedIdsByTrack.get(track);
          if (!set) {
            set = new Set();
            movedIdsByTrack.set(track, set);
          }
          set.add(kf.id);
        }

        if (touchedTracks.size === 0) return false;

        for (const track of touchedTracks) {
          sortKeyframes(track.keyframes);
          if (dedupe) {
            const movedIds = movedIdsByTrack.get(track);
            const deduped: AnimationKeyframe[] = [];
            for (let i = 0; i < track.keyframes.length; i += 1) {
              const cur = track.keyframes[i];
              const prev = deduped.length > 0 ? deduped[deduped.length - 1] : null;
              if (prev && Math.abs(cur.time - prev.time) <= TIME_EPSILON) {
                if (movedIds?.has(cur.id)) {
                  deduped[deduped.length - 1] = cur;
                }
              } else {
                deduped.push(cur);
              }
            }
            track.keyframes = deduped;
          }
          recomputeAutoTangents(track.keyframes);
        }
        return true;
      },
      mergeKey
    );
  }

  dedupeKeyframeCollisions(refs: KeyframeRef[], mergeKey?: string): boolean {
    if (refs.length === 0) return false;
    const clipNow = this.activeClip;
    const byTrack = new Map<string, Set<string>>();
    for (let i = 0; i < refs.length; i += 1) {
      let set = byTrack.get(refs[i].trackId);
      if (!set) {
        set = new Set();
        byTrack.set(refs[i].trackId, set);
      }
      set.add(refs[i].keyframeId);
    }

    // Only commit when an actual same-time collision exists (avoids extra Undo steps)
    let hasCollision = false;
    for (const trackId of byTrack.keys()) {
      const tr = clipNow.tracks.find((t) => t.id === trackId);
      if (!tr || tr.keyframes.length < 2) continue;
      for (let i = 1; i < tr.keyframes.length; i += 1) {
        if (Math.abs(tr.keyframes[i].time - tr.keyframes[i - 1].time) <= TIME_EPSILON) {
          hasCollision = true;
          break;
        }
      }
      if (hasCollision) break;
    }
    if (!hasCollision) return false;

    return this.#commitMutation(
      'Move Keyframes',
      (draft) => {
        const clip = draft.clips.find((c) => c.id === draft.activeClipId);
        if (!clip) return false;
        let changed = false;
        for (const [trackId, movedIds] of byTrack.entries()) {
          const track = clip.tracks.find((t) => t.id === trackId);
          if (!track || track.keyframes.length < 2) continue;
          sortKeyframes(track.keyframes);
          const deduped: AnimationKeyframe[] = [];
          for (let i = 0; i < track.keyframes.length; i += 1) {
            const cur = track.keyframes[i];
            const prev = deduped.length > 0 ? deduped[deduped.length - 1] : null;
            if (prev && Math.abs(cur.time - prev.time) <= TIME_EPSILON) {
              changed = true;
              if (movedIds.has(cur.id)) {
                deduped[deduped.length - 1] = cur;
              }
            } else {
              deduped.push(cur);
            }
          }
          if (changed) {
            track.keyframes = deduped;
            recomputeAutoTangents(track.keyframes);
          }
        }
        return changed;
      },
      mergeKey
    );
  }

  duplicateKeyframes(refs: KeyframeRef[], timeOffset: number, mergeKey?: string): KeyframeRef[] {
    if (refs.length === 0) return [];
    const createdRefs: KeyframeRef[] = [];
    this.#commitMutation(
      'Duplicate Keyframes',
      (draft) => {
        const clip = draft.clips.find((c) => c.id === draft.activeClipId);
        if (!clip) return false;
        const touched = new Set<AnimationTrack>();
        for (let i = 0; i < refs.length; i += 1) {
          const ref = refs[i];
          const track = clip.tracks.find((t) => t.id === ref.trackId);
          const orig = track?.keyframes.find((k) => k.id === ref.keyframeId);
          if (!track || !orig) continue;
          const nextTime = Math.max(0, Math.min(clip.duration, orig.time + timeOffset));
          const copy: AnimationKeyframe = {
            id: createAnimationUid('kf'),
            time: nextTime,
            value: orig.value,
            interpolation: orig.interpolation,
            inTangent: [orig.inTangent[0], orig.inTangent[1]],
            outTangent: [orig.outTangent[0], orig.outTangent[1]],
            tangentMode: orig.tangentMode,
          };
          track.keyframes.push(copy);
          createdRefs.push({ trackId: track.id, keyframeId: copy.id });
          touched.add(track);
        }
        for (const track of touched) {
          sortKeyframes(track.keyframes);
          recomputeAutoTangents(track.keyframes);
        }
        return createdRefs.length > 0;
      },
      mergeKey
    );
    return createdRefs;
  }

  updateKeyframeProps(
    trackId: string,
    keyframeId: string,
    patch: Partial<
      Pick<
        AnimationKeyframe,
        'time' | 'value' | 'interpolation' | 'tangentMode' | 'inTangent' | 'outTangent'
      >
    >,
    mergeKey?: string
  ): boolean {
    return this.#commitMutation(
      'Edit Keyframe',
      (draft) => {
        const clip = draft.clips.find((c) => c.id === draft.activeClipId);
        const track = clip?.tracks.find((t) => t.id === trackId);
        const kf = track?.keyframes.find((k) => k.id === keyframeId);
        if (!clip || !track || !kf) return false;
        const timeChanged = typeof patch.time === 'number' && Number.isFinite(patch.time);
        if (timeChanged && typeof patch.time === 'number') {
          kf.time = Math.max(0, Math.min(clip.duration, patch.time));
        }
        if (typeof patch.value === 'number' && Number.isFinite(patch.value)) {
          kf.value = patch.value;
        }
        if (patch.interpolation) {
          kf.interpolation = patch.interpolation;
        }
        if (patch.tangentMode) {
          kf.tangentMode = patch.tangentMode;
        }
        if (patch.inTangent) {
          kf.inTangent = [patch.inTangent[0], patch.inTangent[1]];
        }
        if (patch.outTangent) {
          kf.outTangent = [patch.outTangent[0], patch.outTangent[1]];
        }
        sortKeyframes(track.keyframes);
        if (timeChanged) {
          const deduped: AnimationKeyframe[] = [];
          for (let i = 0; i < track.keyframes.length; i += 1) {
            const cur = track.keyframes[i];
            const prev = deduped.length > 0 ? deduped[deduped.length - 1] : null;
            if (prev && Math.abs(cur.time - prev.time) <= TIME_EPSILON) {
              if (cur.id === keyframeId) {
                deduped[deduped.length - 1] = cur;
              }
            } else {
              deduped.push(cur);
            }
          }
          track.keyframes = deduped;
        }
        recomputeAutoTangents(track.keyframes);
        return true;
      },
      mergeKey
    );
  }

  applyEasingPreset(refs: KeyframeRef[], preset: EasingPreset): boolean {
    if (refs.length === 0) return false;
    return this.#commitMutation('Apply Easing Preset', (draft) => {
      const clip = draft.clips.find((c) => c.id === draft.activeClipId);
      if (!clip) return false;
      let changed = false;
      for (let i = 0; i < refs.length; i += 1) {
        const ref = refs[i];
        const track = clip.tracks.find((t) => t.id === ref.trackId);
        if (!track) continue;
        const idx = track.keyframes.findIndex((k) => k.id === ref.keyframeId);
        if (idx === -1) continue;
        const kf = track.keyframes[idx];
        const prevKf = idx > 0 ? track.keyframes[idx - 1] : null;
        const nextKf = idx < track.keyframes.length - 1 ? track.keyframes[idx + 1] : null;
        const startKf = nextKf ? kf : (prevKf ?? kf);
        const endKf = nextKf ?? (prevKf ? kf : null);
        const dt = endKf ? Math.max(0.05, endKf.time - startKf.time) : 0.3;

        if (preset === EASING_PRESET.STEP) {
          startKf.interpolation = ANIMATION_INTERPOLATION.STEP;
        } else if (preset === EASING_PRESET.LINEAR) {
          startKf.interpolation = ANIMATION_INTERPOLATION.LINEAR;
        } else if (preset === EASING_PRESET.EASE_IN) {
          startKf.interpolation = ANIMATION_INTERPOLATION.BEZIER;
          startKf.tangentMode = TANGENT_MODE.BROKEN;
          startKf.outTangent = [dt * 0.42, 0];
          if (endKf) {
            endKf.tangentMode = TANGENT_MODE.BROKEN;
            endKf.inTangent = [0, 0];
          }
        } else if (preset === EASING_PRESET.EASE_OUT) {
          startKf.interpolation = ANIMATION_INTERPOLATION.BEZIER;
          startKf.tangentMode = TANGENT_MODE.BROKEN;
          startKf.outTangent = [0, 0];
          if (endKf) {
            endKf.tangentMode = TANGENT_MODE.BROKEN;
            endKf.inTangent = [-dt * 0.42, 0];
          }
        } else if (preset === EASING_PRESET.EASE_IN_OUT) {
          startKf.interpolation = ANIMATION_INTERPOLATION.BEZIER;
          startKf.tangentMode = TANGENT_MODE.BROKEN;
          startKf.outTangent = [dt * 0.42, 0];
          if (endKf) {
            endKf.tangentMode = TANGENT_MODE.BROKEN;
            endKf.inTangent = [-dt * 0.42, 0];
          }
        }
        changed = true;
      }
      return changed;
    });
  }

  // --- Serialization / Scene Lifecycle ---

  exportClips(): { animations: AnimationClip[]; activeAnimationId: string } {
    return {
      animations: this.#clips.map(cloneAnimationClip),
      activeAnimationId: this.#activeClipId,
    };
  }

  restoreClips(rawClips?: unknown[], activeAnimationId?: string): void {
    this.stop();
    const restored: AnimationClip[] = [];
    if (Array.isArray(rawClips)) {
      for (let i = 0; i < rawClips.length; i += 1) {
        const normalized = normalizeAnimationClip(rawClips[i]);
        if (normalized) restored.push(normalized);
      }
    }
    if (restored.length === 0) {
      restored.push(createDefaultAnimationClip('Main Sequence'));
    }
    this.#clips = restored;
    const hasActive = activeAnimationId && restored.some((c) => c.id === activeAnimationId);
    this.#activeClipId = hasActive ? activeAnimationId : restored[0].id;
    this.#currentTime = 0;
    this.#notifyTimeListeners();
    this.#emitChanged();
  }

  reset(): void {
    this.restoreClips();
  }
}

const AUTO_KEY_TRANSFORM_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.POS_X,
  ANIMATION_PROPERTY.POS_Y,
  ANIMATION_PROPERTY.POS_Z,
  ANIMATION_PROPERTY.ROT_X,
  ANIMATION_PROPERTY.ROT_Y,
  ANIMATION_PROPERTY.ROT_Z,
  ANIMATION_PROPERTY.SCALE_X,
  ANIMATION_PROPERTY.SCALE_Y,
  ANIMATION_PROPERTY.SCALE_Z,
];

const AUTO_KEY_MATERIAL_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.MAT_OPACITY,
  ANIMATION_PROPERTY.MAT_ROUGHNESS,
  ANIMATION_PROPERTY.MAT_METALLIC,
  ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH,
];

const AUTO_KEY_LIGHT_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.LIGHT_INTENSITY,
  ANIMATION_PROPERTY.LIGHT_ELEVATION,
  ANIMATION_PROPERTY.LIGHT_AZIMUTH,
];

const AUTO_KEY_UI2D_ALL: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.UI2D_X,
  ANIMATION_PROPERTY.UI2D_Y,
  ANIMATION_PROPERTY.UI2D_ROT,
  ANIMATION_PROPERTY.UI2D_SCALE_X,
  ANIMATION_PROPERTY.UI2D_SCALE_Y,
  ANIMATION_PROPERTY.UI2D_OPACITY,
];

const AUTO_KEY_EMPTY: AnimationPropertyPath[] = [];

function resolveAutoKeyCandidates(property: string): AnimationPropertyPath[] {
  if (property === 'transform') return AUTO_KEY_TRANSFORM_ALL;
  if (property === 'position') {
    return [ANIMATION_PROPERTY.POS_X, ANIMATION_PROPERTY.POS_Y, ANIMATION_PROPERTY.POS_Z];
  }
  if (property === 'rotation') {
    return [ANIMATION_PROPERTY.ROT_X, ANIMATION_PROPERTY.ROT_Y, ANIMATION_PROPERTY.ROT_Z];
  }
  if (property === 'scale') {
    return [ANIMATION_PROPERTY.SCALE_X, ANIMATION_PROPERTY.SCALE_Y, ANIMATION_PROPERTY.SCALE_Z];
  }
  if (property === 'material') return AUTO_KEY_MATERIAL_ALL;
  if (property === 'light') return AUTO_KEY_LIGHT_ALL;
  if (property === 'camera') return [ANIMATION_PROPERTY.CAMERA_FOV];
  const lower = property.toLowerCase();
  if (lower === 'transform2d' || lower === 'ui2d' || lower === 'sprite2d') return AUTO_KEY_UI2D_ALL;
  return AUTO_KEY_EMPTY;
}
