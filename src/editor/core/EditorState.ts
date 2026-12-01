import {
  EDITOR_EVENT,
  EditorEventBus,
  type GizmoMode,
  type TransformSpace,
} from './EditorEventBus';

export const GIZMO_MODE = Object.freeze({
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
  #selectedIds: string[] = [];
  #gizmoMode: GizmoMode = GIZMO_MODE.TRANSLATE;
  #transformSpace: TransformSpace = TRANSFORM_SPACE.WORLD;
  #isPlaying: boolean = false;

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

  get selectedIds(): string[] {
    return this.#selectedIds;
  }

  get primarySelectedId(): string | null {
    return this.#selectedIds.length > 0 ? this.#selectedIds[0] : null;
  }

  get gizmoMode(): GizmoMode {
    return this.#gizmoMode;
  }

  get transformSpace(): TransformSpace {
    return this.#transformSpace;
  }

  get isPlaying(): boolean {
    return this.#isPlaying;
  }

  setScene(scene: unknown, sceneId: string): void {
    this.#scene = scene;
    this.#sceneId = sceneId;
    if (this.#selectedIds.length > 0) {
      this.#selectedIds = [];
      this.#eventBus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: this.#selectedIds });
    }
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId });
  }

  setSelection(ids: string[]): void {
    const uniqueIds: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      if (!seen.has(id)) {
        seen.add(id);
        uniqueIds.push(id);
      }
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

  clearSelection(): void {
    this.setSelection([]);
  }

  isSelected(id: string): boolean {
    return this.#selectedIds.includes(id);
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

  setPlaying(isPlaying: boolean): void {
    if (this.#isPlaying === isPlaying) return;
    this.#isPlaying = isPlaying;
    this.#eventBus.emit(EDITOR_EVENT.PLAY_STATE_CHANGED, { isPlaying });
  }
}
