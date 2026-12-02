import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { PLAYBACK_STATE, type PlaybackState } from '../core/RuntimeSimulationTypes';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';

export interface RuntimeSandboxHooks {
  eventBus: EditorEventBus;
  captureSceneTransforms: () => Map<string, TransformSnapshot>;
  restoreSceneTransforms: (snapshot: Map<string, TransformSnapshot>) => void;
  onStartSimulation?: () => Promise<void> | void;
  onStepSimulation?: (dtSec: number, elapsedSec: number) => void;
  onPauseSimulation?: () => void;
  onResumeSimulation?: () => void;
  onStopSimulation?: () => void;
}

const PLAYBACK_EMIT_INTERVAL_SEC = 0.1;

export class RuntimeSandboxController {
  #hooks: RuntimeSandboxHooks;
  #state: PlaybackState = PLAYBACK_STATE.EDIT;
  #elapsedSec: number = 0;
  #lastEmitElapsedSec: number = 0;
  #initialSnapshot: Map<string, TransformSnapshot> | null = null;
  #isStarting: boolean = false;

  constructor(hooks: RuntimeSandboxHooks) {
    this.#hooks = hooks;
  }

  get state(): PlaybackState {
    return this.#state;
  }

  get elapsedSec(): number {
    return this.#elapsedSec;
  }

  get isSimulating(): boolean {
    return this.#state !== PLAYBACK_STATE.EDIT;
  }

  async play(): Promise<void> {
    if (this.#state === PLAYBACK_STATE.PLAYING || this.#isStarting) {
      return;
    }

    if (this.#state === PLAYBACK_STATE.PAUSED) {
      this.#hooks.onResumeSimulation?.();
      this.#state = PLAYBACK_STATE.PLAYING;
      this.#emitPlaybackChanged();
      return;
    }

    this.#isStarting = true;
    try {
      this.#initialSnapshot = this.#hooks.captureSceneTransforms();
      this.#elapsedSec = 0;
      this.#lastEmitElapsedSec = 0;
      await this.#hooks.onStartSimulation?.();
      // Guard against stop() called while async physics init was running.
      if (!this.#isStarting) return;
      this.#state = PLAYBACK_STATE.PLAYING;
      this.#emitPlaybackChanged();
    } finally {
      this.#isStarting = false;
    }
  }

  pause(): void {
    if (this.#state !== PLAYBACK_STATE.PLAYING) return;
    this.#hooks.onPauseSimulation?.();
    this.#state = PLAYBACK_STATE.PAUSED;
    this.#emitPlaybackChanged();
  }

  stop(): void {
    if (this.#state === PLAYBACK_STATE.EDIT && !this.#isStarting) return;
    this.#isStarting = false;
    this.#hooks.onStopSimulation?.();
    if (this.#initialSnapshot) {
      this.#hooks.restoreSceneTransforms(this.#initialSnapshot);
      this.#initialSnapshot = null;
    }
    this.#elapsedSec = 0;
    this.#lastEmitElapsedSec = 0;
    this.#state = PLAYBACK_STATE.EDIT;
    this.#emitPlaybackChanged();
  }

  step(dtSec: number): void {
    if (this.#state !== PLAYBACK_STATE.PLAYING) return;
    const clampedDt = dtSec > 0 ? (dtSec > 0.05 ? 0.05 : dtSec) : 0;
    if (clampedDt <= 0) return;

    this.#elapsedSec += clampedDt;
    this.#hooks.onStepSimulation?.(clampedDt, this.#elapsedSec);

    if (this.#elapsedSec - this.#lastEmitElapsedSec >= PLAYBACK_EMIT_INTERVAL_SEC) {
      this.#lastEmitElapsedSec = this.#elapsedSec;
      this.#emitPlaybackChanged();
    }
  }

  #emitPlaybackChanged(): void {
    const isPlaying = this.#state === PLAYBACK_STATE.PLAYING;
    this.#hooks.eventBus.emit(EDITOR_EVENT.PLAY_STATE_CHANGED, { isPlaying });
    this.#hooks.eventBus.emit(EDITOR_EVENT.PLAYBACK_CHANGED, {
      state: this.#state,
      elapsedSec: this.#elapsedSec,
    });
  }
}
