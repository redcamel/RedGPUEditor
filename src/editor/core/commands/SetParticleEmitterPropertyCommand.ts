import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../ParticleTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetParticleEmitterPropertyCommandParams {
  node: object;
  nodeId: string;
  prev: ParticleEmitterSnapshot;
  next: ParticleEmitterSnapshot;
  applyFn: (node: object, state: ParticleEmitterSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetParticleEmitterPropertyCommand implements EditorCommand {
  name: string = 'SetParticleEmitterProperty';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: ParticleEmitterSnapshot;
  #next: ParticleEmitterSnapshot;
  #applyFn: (node: object, state: ParticleEmitterSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetParticleEmitterPropertyCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = cloneParticleEmitterSnapshot(params.prev);
    this.#next = cloneParticleEmitterSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): ParticleEmitterSnapshot {
    return cloneParticleEmitterSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, cloneParticleEmitterSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, cloneParticleEmitterSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetParticleEmitterPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetParticleEmitterPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'particle',
      source,
    });
  }
}
