import type { EditorEventBus } from '../EditorEventBus';
import {
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  type Sprite2DSnapshot,
  type SpriteSheet2DSnapshot,
  type TextField2DSnapshot,
} from '../UI2DTypes';
import { SetNodeComponentCommand } from './RuntimePropertyCommands';

export interface SetUI2DPropertyCommandParams<T> {
  node: object;
  nodeId: string;
  prev: T;
  next: T;
  applyFn: (node: object, state: T) => boolean | void;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetSprite2DPropertyCommand extends SetNodeComponentCommand<Sprite2DSnapshot> {
  constructor(params: SetUI2DPropertyCommandParams<Sprite2DSnapshot>) {
    super({
      name: 'SetSprite2DProperty',
      property: 'sprite2d',
      node: params.node,
      nodeId: params.nodeId,
      prev: params.prev,
      next: params.next,
      cloneFn: cloneSprite2DSnapshot,
      applyFn: params.applyFn,
      eventBus: params.eventBus,
      mergeKey: params.mergeKey,
    });
  }
}

export class SetSpriteSheet2DPropertyCommand extends SetNodeComponentCommand<SpriteSheet2DSnapshot> {
  constructor(params: SetUI2DPropertyCommandParams<SpriteSheet2DSnapshot>) {
    super({
      name: 'SetSpriteSheet2DProperty',
      property: 'spriteSheet2d',
      node: params.node,
      nodeId: params.nodeId,
      prev: params.prev,
      next: params.next,
      cloneFn: cloneSpriteSheet2DSnapshot,
      applyFn: params.applyFn,
      eventBus: params.eventBus,
      mergeKey: params.mergeKey,
    });
  }
}

export class SetTextField2DPropertyCommand extends SetNodeComponentCommand<TextField2DSnapshot> {
  constructor(params: SetUI2DPropertyCommandParams<TextField2DSnapshot>) {
    super({
      name: 'SetTextField2DProperty',
      property: 'textField2d',
      node: params.node,
      nodeId: params.nodeId,
      prev: params.prev,
      next: params.next,
      cloneFn: cloneTextField2DSnapshot,
      applyFn: params.applyFn,
      eventBus: params.eventBus,
      mergeKey: params.mergeKey,
    });
  }
}
