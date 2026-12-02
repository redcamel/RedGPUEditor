import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneCameraSnapshot,
  type CameraSnapshot,
} from '../RenderDiagnosticsTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetCameraPropertyCommandParams {
  node: object;
  nodeId: string;
  prev: CameraSnapshot;
  next: CameraSnapshot;
  applyFn: (node: object, state: CameraSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetCameraPropertyCommand implements EditorCommand {
  name: string = 'SetCameraProperty';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: CameraSnapshot;
  #next: CameraSnapshot;
  #applyFn: (node: object, state: CameraSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetCameraPropertyCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = cloneCameraSnapshot(params.prev);
    this.#next = cloneCameraSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): CameraSnapshot {
    return cloneCameraSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, cloneCameraSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, cloneCameraSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetCameraPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetCameraPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'camera',
      source,
    });
  }
}
