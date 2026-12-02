import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';

export interface ApplyTextureCommandParams {
  node: object;
  nodeId: string;
  prevTextureAssetId: string | null;
  nextTextureAssetId: string | null;
  applyFn: (node: object, assetId: string | null) => boolean;
  eventBus: EditorEventBus;
}

export class ApplyTextureCommand implements EditorCommand {
  name: string = 'ApplyTexture';
  #node: object;
  #nodeId: string;
  #prevTextureAssetId: string | null;
  #nextTextureAssetId: string | null;
  #applyFn: (node: object, assetId: string | null) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: ApplyTextureCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prevTextureAssetId = params.prevTextureAssetId;
    this.#nextTextureAssetId = params.nextTextureAssetId;
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    this.#applyFn(this.#node, this.#nextTextureAssetId);
    this.#emit(this.#nextTextureAssetId);
  }

  undo(): void {
    this.#applyFn(this.#node, this.#prevTextureAssetId);
    this.#emit(this.#prevTextureAssetId);
  }

  #emit(activeAssetId: string | null): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'material',
      source: 'asset',
    });
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
      reason: 'update',
      assetId: activeAssetId ?? undefined,
    });
  }
}
