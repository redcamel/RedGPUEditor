import { cloneAnimationClip, type AnimationClip } from '../AnimationTypes';
import type { EditorCommand } from './EditorCommand';

export interface AnimationClipsStateSnapshot {
  clips: AnimationClip[];
  activeClipId: string;
}

export function cloneAnimationClipsState(
  state: AnimationClipsStateSnapshot
): AnimationClipsStateSnapshot {
  return {
    clips: state.clips.map(cloneAnimationClip),
    activeClipId: state.activeClipId,
  };
}

/**
 * Atomic snapshot-based Undo/Redo command for all timeline mutations
 * (keyframe upsert/move/delete/duplicate, tangent edits, track & clip edits).
 * Supports drag-scrub merging via `mergeKey` so drags collapse to a single Undo step.
 */
export class UpdateAnimationStateCommand implements EditorCommand {
  name: string;
  mergeKey?: string;
  #before: AnimationClipsStateSnapshot;
  #after: AnimationClipsStateSnapshot;
  #apply: (snapshot: AnimationClipsStateSnapshot) => void;

  constructor(
    name: string,
    before: AnimationClipsStateSnapshot,
    after: AnimationClipsStateSnapshot,
    apply: (snapshot: AnimationClipsStateSnapshot) => void,
    mergeKey?: string
  ) {
    this.name = name;
    this.mergeKey = mergeKey;
    this.#before = cloneAnimationClipsState(before);
    this.#after = cloneAnimationClipsState(after);
    this.#apply = apply;
  }

  execute(): void {
    this.#apply(cloneAnimationClipsState(this.#after));
  }

  undo(): void {
    this.#apply(cloneAnimationClipsState(this.#before));
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey || !(next instanceof UpdateAnimationStateCommand)) return false;
    return this.mergeKey === next.mergeKey;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof UpdateAnimationStateCommand)) return;
    this.#after = cloneAnimationClipsState(next.#after);
  }
}
