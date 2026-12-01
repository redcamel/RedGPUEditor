import type * as RedGPU from 'redgpu';
import { AssetRegistry } from './core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from './core/EditorEventBus';
import { EditorObjectIdMap } from './core/EditorObjectIdMap';
import { EditorState, GIZMO_MODE } from './core/EditorState';
import { HistoryManager } from './core/HistoryManager';
import { KeymapManager } from './core/KeymapManager';
import { PRIMITIVE_KIND, type PrimitiveKind } from './core/PrimitiveTypes';
import { AddObjectCommand, type SceneContainerLike } from './core/commands/AddObjectCommand';
import {
  BatchTransformCommand,
  type BatchTransformItem,
} from './core/commands/BatchTransformCommand';
import { RemoveObjectCommand } from './core/commands/RemoveObjectCommand';
import {
  SetTransformCommand,
  captureTransform,
  type TransformSnapshot,
} from './core/commands/SetTransformCommand';
import { deserializeScene } from './serialization/SceneDeserializer';
import {
  serializeScene,
  type SerializableNodeLike,
} from './serialization/SceneSerializer';
import { ViewportBridge } from './viewport/ViewportBridge';

export class EditorApp {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #history: HistoryManager;
  #keymap: KeymapManager;
  #idMap: EditorObjectIdMap;
  #assetRegistry: AssetRegistry;
  #viewport: ViewportBridge;

  constructor() {
    this.#eventBus = new EditorEventBus();
    this.#state = new EditorState(this.#eventBus);
    this.#history = new HistoryManager(this.#eventBus);
    this.#keymap = new KeymapManager();
    this.#idMap = new EditorObjectIdMap();
    this.#assetRegistry = new AssetRegistry();
    this.#viewport = new ViewportBridge(
      this.#eventBus,
      this.#state,
      this.#idMap,
      this.#assetRegistry
    );
    this.#viewport.setBatchTransformHandler((items, mergeKey) => {
      this.applyBatchTransform(items, mergeKey, 'gizmo');
    });

    this.#registerDefaultKeymaps();
  }

  get eventBus(): EditorEventBus {
    return this.#eventBus;
  }

  get state(): EditorState {
    return this.#state;
  }

  get history(): HistoryManager {
    return this.#history;
  }

  get keymap(): KeymapManager {
    return this.#keymap;
  }

  get idMap(): EditorObjectIdMap {
    return this.#idMap;
  }

  get assetRegistry(): AssetRegistry {
    return this.#assetRegistry;
  }

  get viewport(): ViewportBridge {
    return this.#viewport;
  }

  addPrimitive(kind: PrimitiveKind): string | null {
    const scene = this.#viewport.scene;
    if (!scene) return null;

    const created = this.#viewport.createPrimitiveMesh(kind);
    if (!created) return null;

    const offset = (this.#viewport.getUserSceneChildren().length % 5) * 1.6 - 3.2;
    created.mesh.x = offset;
    created.mesh.y = kind === PRIMITIVE_KIND.PLANE ? 0 : 0.5;

    this.#history.execute(
      new AddObjectCommand({
        parent: scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>,
        object: created.mesh,
        objectId: created.id,
        eventBus: this.#eventBus,
        onPermanentDiscard: (mesh, id) => {
          this.#viewport.releaseMeshAssets(mesh);
          this.#idMap.unregisterById(id);
        },
      })
    );

    this.#state.setSelection([created.id]);
    return created.id;
  }

  removeObjectById(id: string): boolean {
    const scene = this.#viewport.scene;
    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!scene || !mesh) return false;

    this.#history.execute(
      new RemoveObjectCommand({
        parent: scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>,
        object: mesh,
        objectId: id,
        eventBus: this.#eventBus,
        onPermanentRemove: (removedMesh, removedId) => {
          this.#viewport.releaseMeshAssets(removedMesh);
          this.#idMap.unregisterById(removedId);
        },
      })
    );

    if (this.#state.isSelected(id)) {
      this.#state.setSelection(this.#state.selectedIds.filter((selectedId) => selectedId !== id));
    }
    return true;
  }

  removeSelectedObjects(): void {
    const selected = [...this.#state.selectedIds];
    for (let i = 0; i < selected.length; i += 1) {
      this.removeObjectById(selected[i]);
    }
  }

  setObjectTransform(
    id: string,
    prev: TransformSnapshot,
    next: TransformSnapshot,
    mergeKey?: string,
    source?: string
  ): boolean {
    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!mesh) return false;

    this.#history.execute(
      new SetTransformCommand({
        target: mesh as unknown as TransformSnapshot,
        targetId: id,
        prev,
        next,
        eventBus: this.#eventBus,
        mergeKey,
        source,
      })
    );
    return true;
  }

  applyBatchTransform(
    items: BatchTransformItem[],
    mergeKey?: string,
    source?: string
  ): void {
    if (items.length === 0) return;
    this.#history.execute(
      new BatchTransformCommand({
        items,
        eventBus: this.#eventBus,
        mergeKey,
        source,
      })
    );
  }

  getObjectTransform(id: string): TransformSnapshot | null {
    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!mesh) return null;
    return captureTransform(mesh as unknown as TransformSnapshot);
  }

  focusSelectedObjects(): void {
    this.#viewport.focusOnSelection();
  }

  exportSceneJson(): string {
    const children = this.#viewport.getUserSceneChildren() as unknown as SerializableNodeLike[];
    const serialized = serializeScene(children, {
      sceneId: this.#state.sceneId,
      getNodeId: (node) => this.#idMap.register(node),
      getPrimitiveMetadata: (node) => this.#viewport.getPrimitiveMetadata(node),
    });
    return JSON.stringify(serialized, null, 2);
  }

  importSceneJson(rawJson: string): void {
    const scene = this.#viewport.scene;
    if (!scene) return;

    this.#history.clear();
    this.#state.clearSelection();

    const existingChildren = this.#viewport.getUserSceneChildren();
    for (let i = 0; i < existingChildren.length; i += 1) {
      const child = existingChildren[i];
      scene.removeChild(child);
      this.#viewport.releaseMeshAssets(child);
      this.#idMap.unregisterObject(child);
    }

    deserializeScene<RedGPU.Display.Mesh>(rawJson, {
      createNode: ({ id, name, transform, primitiveKind, colorHex }) => {
        const created = this.#viewport.createPrimitiveMesh(primitiveKind ?? PRIMITIVE_KIND.BOX, {
          id,
          name,
          colorHex,
        });
        if (!created) return null;
        created.mesh.x = transform.x;
        created.mesh.y = transform.y;
        created.mesh.z = transform.z;
        created.mesh.rotationX = transform.rotationX;
        created.mesh.rotationY = transform.rotationY;
        created.mesh.rotationZ = transform.rotationZ;
        created.mesh.scaleX = transform.scaleX;
        created.mesh.scaleY = transform.scaleY;
        created.mesh.scaleZ = transform.scaleZ;
        return created.mesh;
      },
      attachChild: (parent, child) => {
        if (parent) {
          parent.addChild(child);
        } else {
          scene.addChild(child);
        }
      },
    });

    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
  }

  dispose(): void {
    this.#keymap.dispose();
    this.#history.clear();
    this.#viewport.unmount();
    this.#assetRegistry.disposeAll();
    this.#idMap.clear();
    this.#eventBus.clear();
  }

  #registerDefaultKeymaps(): void {
    this.#keymap.register({
      id: 'undo',
      key: 'z',
      ctrlOrMeta: true,
      handler: () => {
        this.#history.undo();
      },
    });
    this.#keymap.register({
      id: 'redo-shift-z',
      key: 'z',
      ctrlOrMeta: true,
      shift: true,
      handler: () => {
        this.#history.redo();
      },
    });
    this.#keymap.register({
      id: 'delete-selected',
      key: 'Delete',
      handler: () => {
        this.removeSelectedObjects();
      },
    });
    this.#keymap.register({
      id: 'gizmo-translate',
      key: 'w',
      handler: () => {
        this.#state.setGizmoMode(GIZMO_MODE.TRANSLATE);
      },
    });
    this.#keymap.register({
      id: 'gizmo-rotate',
      key: 'e',
      handler: () => {
        this.#state.setGizmoMode(GIZMO_MODE.ROTATE);
      },
    });
    this.#keymap.register({
      id: 'gizmo-scale',
      key: 'r',
      handler: () => {
        this.#state.setGizmoMode(GIZMO_MODE.SCALE);
      },
    });
    this.#keymap.register({
      id: 'focus-selection',
      key: 'f',
      handler: () => {
        this.focusSelectedObjects();
      },
    });
  }
}
