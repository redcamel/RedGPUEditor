import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { SceneContainerLike } from './AddObjectCommand';
import type { EditorCommand } from './EditorCommand';

export const LAYER_ORDER_2D_ACTION = Object.freeze({
  BRING_TO_FRONT: 'bringToFront',
  BRING_FORWARD: 'bringForward',
  SEND_BACKWARD: 'sendBackward',
  SEND_TO_BACK: 'sendToBack',
} as const);

export type LayerOrder2DAction =
  (typeof LAYER_ORDER_2D_ACTION)[keyof typeof LAYER_ORDER_2D_ACTION];

export interface Reorder2DContainerPlan {
  parent: SceneContainerLike<object>;
  prevOrder: object[];
  nextOrder: object[];
}

export interface Reorder2DLayerCommandParams {
  plans: Reorder2DContainerPlan[];
  targetIds: string[];
  action: LayerOrder2DAction;
  eventBus: EditorEventBus;
}

const ACTION_LABEL: Record<LayerOrder2DAction, string> = Object.freeze({
  [LAYER_ORDER_2D_ACTION.BRING_TO_FRONT]: 'Bring to Front',
  [LAYER_ORDER_2D_ACTION.BRING_FORWARD]: 'Bring Forward',
  [LAYER_ORDER_2D_ACTION.SEND_BACKWARD]: 'Send Backward',
  [LAYER_ORDER_2D_ACTION.SEND_TO_BACK]: 'Send to Back',
});

function applyChildOrder(parent: SceneContainerLike<object>, ordered: object[]): void {
  for (let i = 0; i < ordered.length; i += 1) {
    parent.removeChild(ordered[i]);
  }
  for (let i = 0; i < ordered.length; i += 1) {
    if (typeof parent.addChildAt === 'function') {
      parent.addChildAt(ordered[i], i);
    } else {
      parent.addChild(ordered[i]);
    }
  }
}

/**
 * Pure helper computing the new child order within a single parent container.
 * RedGPU renders children[0] first (back) and children[length - 1] last (front).
 * Internal editor nodes (e.g. Viewport2DGizmo) are kept untouched at the end.
 */
export function computeReorderedUserSiblings(
  userSiblings: object[],
  selectedSet: Set<object>,
  action: LayerOrder2DAction
): object[] | null {
  const len = userSiblings.length;
  if (len <= 1) return null;

  const next = userSiblings.slice();

  if (action === LAYER_ORDER_2D_ACTION.BRING_TO_FRONT) {
    const unselected: object[] = [];
    const selected: object[] = [];
    for (let i = 0; i < len; i += 1) {
      if (selectedSet.has(next[i])) {
        selected.push(next[i]);
      } else {
        unselected.push(next[i]);
      }
    }
    if (selected.length === 0) return null;
    const merged = unselected.concat(selected);
    return isSameOrder(userSiblings, merged) ? null : merged;
  }

  if (action === LAYER_ORDER_2D_ACTION.SEND_TO_BACK) {
    const unselected: object[] = [];
    const selected: object[] = [];
    for (let i = 0; i < len; i += 1) {
      if (selectedSet.has(next[i])) {
        selected.push(next[i]);
      } else {
        unselected.push(next[i]);
      }
    }
    if (selected.length === 0) return null;
    const merged = selected.concat(unselected);
    return isSameOrder(userSiblings, merged) ? null : merged;
  }

  if (action === LAYER_ORDER_2D_ACTION.BRING_FORWARD) {
    for (let i = len - 2; i >= 0; i -= 1) {
      if (selectedSet.has(next[i]) && !selectedSet.has(next[i + 1])) {
        const tmp = next[i];
        next[i] = next[i + 1];
        next[i + 1] = tmp;
      }
    }
    return isSameOrder(userSiblings, next) ? null : next;
  }

  // SEND_BACKWARD
  for (let i = 1; i < len; i += 1) {
    if (selectedSet.has(next[i]) && !selectedSet.has(next[i - 1])) {
      const tmp = next[i];
      next[i] = next[i - 1];
      next[i - 1] = tmp;
    }
  }
  return isSameOrder(userSiblings, next) ? null : next;
}

function isSameOrder(a: object[], b: object[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export class Reorder2DLayerCommand implements EditorCommand {
  name: string;
  #plans: Reorder2DContainerPlan[];
  #targetIds: string[];
  #eventBus: EditorEventBus;

  constructor(params: Reorder2DLayerCommandParams) {
    this.name = ACTION_LABEL[params.action];
    this.#plans = params.plans.map((plan) => ({
      parent: plan.parent,
      prevOrder: plan.prevOrder.slice(),
      nextOrder: plan.nextOrder.slice(),
    }));
    this.#targetIds = params.targetIds.slice();
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    for (let i = 0; i < this.#plans.length; i += 1) {
      applyChildOrder(this.#plans[i].parent, this.#plans[i].nextOrder);
    }
    this.#emitChanged();
  }

  undo(): void {
    for (let i = this.#plans.length - 1; i >= 0; i -= 1) {
      applyChildOrder(this.#plans[i].parent, this.#plans[i].prevOrder);
    }
    this.#emitChanged();
  }

  #emitChanged(): void {
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'reorder',
      targetId: this.#targetIds[0],
    });
  }
}
