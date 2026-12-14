import {
  EDITOR_EVENT,
  EditorEventBus,
  type GizmoMode,
  type TransformSpace,
} from './EditorEventBus';
import { DEFAULT_SCENE_NAME, normalizeSceneName } from './SceneTemplateCatalog';

export const GIZMO_MODE = Object.freeze({
  SELECT: 'select',
  TRANSLATE: 'translate',
  ROTATE: 'rotate',
  SCALE: 'scale',
} as const);

export const TRANSFORM_SPACE = Object.freeze({
  WORLD: 'world',
  LOCAL: 'local',
} as const);

export class EditorState {
  #eventBus: EditorEventBus;
  #scene: unknown = null;
  #sceneId: string = 'default-scene';
  #sceneName: string = DEFAULT_SCENE_NAME;
  #selectedIds: string[] = [];
  #selectedAssetId: string | null = null;
  #selectionAnchorId: string | null = null;
  #gizmoMode: GizmoMode = GIZMO_MODE.TRANSLATE;
  #transformSpace: TransformSpace = TRANSFORM_SPACE.WORLD;
  #snapEnabled: boolean = false;

  constructor(eventBus: EditorEventBus) {
    this.#eventBus = eventBus;
  }

  get eventBus(): EditorEventBus {
    return this.#eventBus;
  }

  get scene(): unknown {
    return this.#scene;
  }

  get sceneId(): string {
    return this.#sceneId;
  }

  get sceneName(): string {
    return this.#sceneName;
  }

  get selectedIds(): string[] {
    return this.#selectedIds;
  }

  get primarySelectedId(): string | null {
    return this.#selectedIds.length > 0 ? this.#selectedIds[0] : null;
  }

  get selectedAssetId(): string | null {
    return this.#selectedAssetId;
  }

  get gizmoMode(): GizmoMode {
    return this.#gizmoMode;
  }

  get transformSpace(): TransformSpace {
    return this.#transformSpace;
  }

  get snapEnabled(): boolean {
    return this.#snapEnabled;
  }

  setScene(scene: unknown, sceneId: string): void {
    this.#scene = scene;
    this.#sceneId = sceneId;
    if (this.#selectedIds.length > 0) {
      this.#selectedIds = [];
      this.#eventBus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: this.#selectedIds });
    }
    if (this.#selectedAssetId !== null) {
      this.#selectedAssetId = null;
      this.#eventBus.emit(EDITOR_EVENT.ASSET_SELECTION_CHANGED, { selectedAssetId: null });
    }
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId });
  }

  setSceneName(name: string): void {
    const normalized = normalizeSceneName(name);
    if (this.#sceneName === normalized) return;
    this.#sceneName = normalized;
    this.#eventBus.emit(EDITOR_EVENT.SCENE_NAME_CHANGED, { sceneName: normalized });
  }

  setSelection(ids: string[], preserveAnchor: boolean = false): void {
    const uniqueIds: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      if (!seen.has(id)) {
        seen.add(id);
        uniqueIds.push(id);
      }
    }

    if (!preserveAnchor) {
      this.#selectionAnchorId =
        uniqueIds.length > 0 ? uniqueIds[uniqueIds.length - 1] : null;
    }

    if (uniqueIds.length > 0 && this.#selectedAssetId !== null) {
      this.#selectedAssetId = null;
      this.#eventBus.emit(EDITOR_EVENT.ASSET_SELECTION_CHANGED, { selectedAssetId: null });
    }

    if (
      uniqueIds.length === this.#selectedIds.length &&
      uniqueIds.every((id, index) => id === this.#selectedIds[index])
    ) {
      return;
    }

    this.#selectedIds = uniqueIds;
    this.#eventBus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: this.#selectedIds });
  }

  setSelectedAsset(assetId: string | null): void {
    if (assetId !== null && this.#selectedIds.length > 0) {
      this.#selectedIds = [];
      this.#selectionAnchorId = null;
      this.#eventBus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: this.#selectedIds });
    }
    if (this.#selectedAssetId === assetId) {
      return;
    }
    this.#selectedAssetId = assetId;
    this.#eventBus.emit(EDITOR_EVENT.ASSET_SELECTION_CHANGED, { selectedAssetId: assetId });
  }

  toggleSelection(id: string): void {
    if (this.#selectedIds.includes(id)) {
      const next = this.#selectedIds.filter((existing) => existing !== id);
      if (this.#selectionAnchorId === id) {
        this.#selectionAnchorId = next.length > 0 ? next[next.length - 1] : null;
      }
      this.setSelection(next, true);
    } else {
      this.#selectionAnchorId = id;
      this.setSelection([...this.#selectedIds, id], true);
    }
  }

  selectRange(orderedIds: string[], targetId: string): void {
    const anchorId =
      this.#selectionAnchorId ??
      (this.#selectedIds.length > 0 ? this.#selectedIds[0] : null);
    if (!anchorId) {
      this.setSelection([targetId]);
      return;
    }

    const startIndex = orderedIds.indexOf(anchorId);
    const endIndex = orderedIds.indexOf(targetId);
    if (startIndex === -1 || endIndex === -1) {
      this.setSelection([targetId]);
      return;
    }

    const min = Math.min(startIndex, endIndex);
    const max = Math.max(startIndex, endIndex);
    this.setSelection(orderedIds.slice(min, max + 1), true);
  }

  clearSelection(): void {
    this.setSelection([]);
  }

  pruneSelection(isValidId: (id: string) => boolean): boolean {
    if (this.#selectedIds.length === 0) return false;
    const next: string[] = [];
    for (let i = 0; i < this.#selectedIds.length; i += 1) {
      const id = this.#selectedIds[i];
      if (isValidId(id)) {
        next.push(id);
      }
    }
    if (next.length === this.#selectedIds.length) return false;

    if (this.#selectionAnchorId && !next.includes(this.#selectionAnchorId)) {
      this.#selectionAnchorId = next.length > 0 ? next[next.length - 1] : null;
    }
    this.#selectedIds = next;
    this.#eventBus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: this.#selectedIds });
    return true;
  }

  setGizmoMode(mode: GizmoMode): void {
    if (this.#gizmoMode === mode) return;
    this.#gizmoMode = mode;
    this.#eventBus.emit(EDITOR_EVENT.GIZMO_MODE_CHANGED, { mode });
  }

  setTransformSpace(space: TransformSpace): void {
    if (this.#transformSpace === space) return;
    this.#transformSpace = space;
    this.#eventBus.emit(EDITOR_EVENT.TRANSFORM_SPACE_CHANGED, { space });
  }

  setSnapEnabled(enabled: boolean): void {
    if (this.#snapEnabled === enabled) return;
    this.#snapEnabled = enabled;
    this.#eventBus.emit(EDITOR_EVENT.SNAP_CHANGED, { enabled });
  }
}
