import type * as RedGPU from 'redgpu';
import { AssetBlobStore } from './assets/AssetBlobStore';
import { AssetImporter, type AssetImportSource } from './assets/AssetImporter';
import { ASSET_KIND, AssetRegistry, type AssetEntry } from './core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from './core/EditorEventBus';
import { EditorObjectIdMap } from './core/EditorObjectIdMap';
import { EditorState, GIZMO_MODE } from './core/EditorState';
import { HistoryManager } from './core/HistoryManager';
import { KeymapManager } from './core/KeymapManager';
import {
  NODE_KIND,
  isGltfSubnodeMetadata,
  type MeshRenderStateSnapshot,
  type NodeKind,
} from './core/PrimitiveTypes';
import { SceneNodeMeta } from './core/SceneNodeMeta';
import {
  PBR_TEXTURE_CHANNELS,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultEnvironmentSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from './core/LookDevTypes';
import {
  createGeneralPostEffectEntry,
  reorderGeneralPostEffects,
  type GeneralPostEffectDropPosition,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamValue,
} from './core/PostEffectCatalog';
import {
  cloneCameraSnapshot,
  clonePostEffectSnapshot,
  createDefaultPostEffectSnapshot,
  type CameraPreset,
  type CameraSnapshot,
  type PerformanceMetricsSnapshot,
  type PostEffectSnapshot,
  type ShadingMode,
  type ViewportLayout,
} from './core/RenderDiagnosticsTypes';
import { AddObjectCommand, type SceneContainerLike } from './core/commands/AddObjectCommand';
import {
  GroupSelectionCommand,
  filterTopLevelGroupMembers,
} from './core/commands/GroupSelectionCommand';
import { ApplyEnvironmentCommand } from './core/commands/ApplyEnvironmentCommand';
import { SetCameraPropertyCommand } from './core/commands/SetCameraPropertyCommand';
import { SetEnvironmentPropertyCommand } from './core/commands/SetEnvironmentPropertyCommand';
import { SetLightPropertyCommand } from './core/commands/SetLightPropertyCommand';
import { SetMaterialPropertyCommand } from './core/commands/SetMaterialPropertyCommand';
import { SetMeshRenderStateCommand } from './core/commands/SetMeshRenderStateCommand';
import { SetPostEffectPropertyCommand } from './core/commands/SetPostEffectPropertyCommand';
import {
  SetNodeComponentCommand,
  SetSceneSimulationCommand,
} from './core/commands/RuntimePropertyCommands';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneLandscapeSnapshot,
  cloneParticleEmitterSnapshot,
  cloneWindSnapshot,
  createDefaultLandscapeSnapshot,
  createDefaultWindSnapshot,
  PLAYBACK_STATE,
  type CustomShaderSnapshot,
  type GltfInspectionInfo,
  type GltfSubnodeInspectionInfo,
  type GltfSubnodeOverride,
  type LakeSnapshot,
  type LandscapeSnapshot,
  type ParticleEmitterSnapshot,
  type PlaybackState,
  type WindSnapshot,
} from './core/RuntimeSimulationTypes';
import { ConsoleLogStore } from './diagnostics/ConsoleLogStore';
import { RuntimeSandboxController } from './runtime/RuntimeSandboxController';
import {
  BatchTransformCommand,
  type BatchTransformItem,
} from './core/commands/BatchTransformCommand';
import {
  DuplicateObjectCommand,
  type DuplicateObjectItem,
} from './core/commands/DuplicateObjectCommand';
import { RemoveObjectCommand } from './core/commands/RemoveObjectCommand';
import { RenameObjectCommand } from './core/commands/RenameObjectCommand';
import {
  DROP_PLACEMENT,
  ReparentCommand,
  canReparent,
  type DropPlacement,
  type HierarchyNodeLike,
} from './core/commands/ReparentCommand';
import { SetNodeFlagsCommand } from './core/commands/SetNodeFlagsCommand';
import {
  SetTransformCommand,
  captureTransform,
  type TransformSnapshot,
} from './core/commands/SetTransformCommand';
import { AutoSaveStore } from './serialization/AutoSaveStore';
import {
  loadViewportPrefs,
  saveViewportPrefs,
  type ViewportPrefsSnapshot,
} from './serialization/ViewportPrefsStore';
import { deserializeScene } from './serialization/SceneDeserializer';
import {
  serializeScene,
  type SerializableNodeLike,
} from './serialization/SceneSerializer';
import { ViewportBridge } from './viewport/ViewportBridge';

const AUTOSAVE_DEBOUNCE_MS = 1500;

export class EditorApp {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #history: HistoryManager;
  #keymap: KeymapManager;
  #idMap: EditorObjectIdMap;
  #assetRegistry: AssetRegistry;
  #assetBlobStore: AssetBlobStore;
  #assetImporter: AssetImporter;
  #nodeMeta: SceneNodeMeta;
  #autoSaveStore: AutoSaveStore;
  #consoleStore: ConsoleLogStore;
  #sandbox: RuntimeSandboxController;
  #viewport: ViewportBridge;

  #autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  #lastSavedAt: number | null = null;
  #suppressAutoSave: boolean = false;
  #viewportPrefs: ViewportPrefsSnapshot;
  #applyingViewportPrefs: boolean = false;
  #lastSimInspectorTick: number = -1;
  #pendingAltDragBaseline: Map<string, TransformSnapshot> | null = null;
  #stepRepeatDelta: { trackedIds: Set<string>; delta: TransformSnapshot } | null = null;
  #eventUnsubscribers: Array<() => void> = [];

  constructor() {
    this.#eventBus = new EditorEventBus();
    this.#state = new EditorState(this.#eventBus);
    this.#history = new HistoryManager(this.#eventBus);
    this.#keymap = new KeymapManager();
    this.#idMap = new EditorObjectIdMap();
    this.#assetRegistry = new AssetRegistry();
    this.#assetBlobStore = new AssetBlobStore();
    this.#assetImporter = new AssetImporter(
      this.#assetRegistry,
      this.#assetBlobStore,
      this.#eventBus
    );
    this.#nodeMeta = new SceneNodeMeta();
    this.#autoSaveStore = new AutoSaveStore();
    this.#consoleStore = new ConsoleLogStore(this.#eventBus);
    this.#viewport = new ViewportBridge(
      this.#eventBus,
      this.#state,
      this.#idMap,
      this.#assetRegistry,
      this.#nodeMeta
    );
    this.#viewport.setConsoleStore(this.#consoleStore);
    this.#sandbox = new RuntimeSandboxController({
      eventBus: this.#eventBus,
      captureSceneTransforms: () => this.#captureAllNodeTransforms(),
      restoreSceneTransforms: (snapshot) => this.#restoreAllNodeTransforms(snapshot),
      onStartSimulation: () => {
        this.#lastSimInspectorTick = -1;
        this.#viewport.setGizmoInteractionLocked(true);
        this.#viewport.setShaderPaused(false);
      },
      onStepSimulation: (_dtSec, elapsedSec) => {
        const tick = Math.floor(elapsedSec * 10);
        if (tick !== this.#lastSimInspectorTick) {
          this.#lastSimInspectorTick = tick;
          const primaryId = this.#state.primarySelectedId;
          if (primaryId) {
            this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
              targetId: primaryId,
              property: 'transform',
              source: 'simulation',
            });
          }
        }
      },
      onPauseSimulation: () => {
        this.#viewport.setShaderPaused(true);
      },
      onResumeSimulation: () => {
        this.#viewport.setShaderPaused(false);
      },
      onStopSimulation: () => {
        this.#viewport.setShaderPaused(false);
        this.#viewport.setGizmoInteractionLocked(false);
      },
    });
    this.#viewport.setRuntimeFrameHandler((dtSec) => {
      this.#sandbox.step(dtSec);
    });
    this.#viewport.setBatchTransformHandler((items, mergeKey) => {
      this.applyBatchTransform(items, mergeKey, 'gizmo');
    });
    this.#viewport.setGizmoDuplicateHandler(() => {
      const clonedIds = this.duplicateSelectedObjects(0, true);
      if (clonedIds.length === 0) return false;
      const baseline = new Map<string, TransformSnapshot>();
      const activeIds = this.#state.selectedIds;
      for (let i = 0; i < activeIds.length; i += 1) {
        const tf = this.getObjectTransform(activeIds[i]);
        if (tf) baseline.set(activeIds[i], tf);
      }
      this.#pendingAltDragBaseline = baseline.size > 0 ? baseline : null;
      return true;
    });
    this.#eventUnsubscribers.push(
      this.#viewport.onGizmoDragFeedback((active) => {
        if (!active) {
          this.#pendingAltDragBaseline = null;
        }
      }),
      this.#eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, ({ selectedIds }) => {
        if (!this.#stepRepeatDelta) return;
        const tracked = this.#stepRepeatDelta.trackedIds;
        if (
          selectedIds.length !== tracked.size ||
          selectedIds.some((id) => !tracked.has(id))
        ) {
          this.#stepRepeatDelta = null;
        }
      })
    );
    this.#viewport.setTextureSourceResolver((assetId) => {
      const acquired = this.#assetImporter.acquireObjectUrl(assetId);
      if (!acquired) return null;
      return { rawUrl: acquired.rawUrl, mimeType: acquired.mimeType };
    });

    this.#viewportPrefs = loadViewportPrefs();
    this.#state.setGizmoMode(this.#viewportPrefs.gizmoMode);
    this.#state.setTransformSpace(this.#viewportPrefs.transformSpace);
    this.#state.setSnapEnabled(this.#viewportPrefs.snapEnabled);
    this.#applySavedViewportPrefs();

    this.#registerDefaultKeymaps();
    this.#bindAutoSaveListeners();
    this.#bindViewportPrefsPersistence();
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

  get environmentAssetId(): string | null {
    return this.#viewport.environmentAssetId;
  }

  get nodeMeta(): SceneNodeMeta {
    return this.#nodeMeta;
  }

  get consoleStore(): ConsoleLogStore {
    return this.#consoleStore;
  }

  get lastSavedAt(): number | null {
    return this.#lastSavedAt;
  }

  get viewport(): ViewportBridge {
    return this.#viewport;
  }

  addNode(kind: NodeKind, parentId?: string | null): string | null {
    const scene = this.#viewport.scene;
    if (!scene) return null;

    let parentContainer: SceneContainerLike<RedGPU.Display.Mesh> =
      scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>;
    let attachUnderParent = false;

    if (parentId) {
      const parentNode = this.#idMap.getObject<RedGPU.Display.Mesh>(parentId);
      if (
        !parentNode ||
        this.#viewport.isGltfInternalSubmesh(parentNode) ||
        this.#isEffectivelyLocked(parentNode)
      ) {
        return null;
      }
      parentContainer = parentNode as unknown as SceneContainerLike<RedGPU.Display.Mesh>;
      attachUnderParent = true;
    }

    const created = this.#viewport.createSceneNode(kind);
    if (!created) return null;

    if (attachUnderParent) {
      created.node.x = 0;
      created.node.y = 0;
      created.node.z = 0;
    } else {
      const offset = (this.#viewport.getUserSceneChildren().length % 5) * 1.6 - 3.2;
      created.node.x = offset;
      if (
        kind === NODE_KIND.POINT_LIGHT ||
        kind === NODE_KIND.SPOT_LIGHT ||
        kind === NODE_KIND.DIRECTIONAL_LIGHT
      ) {
        created.node.y = 3.0;
      } else if (kind === NODE_KIND.CAMERA) {
        created.node.y = 1.6;
        created.node.z = 3.0;
      } else if (
        kind === NODE_KIND.PLANE ||
        kind === NODE_KIND.GROUP ||
        kind === NODE_KIND.WATER_LAKE
      ) {
        created.node.y = 0;
      } else {
        created.node.y = 0.5;
      }
    }

    this.#history.execute(
      new AddObjectCommand({
        parent: parentContainer,
        object: created.node,
        objectId: created.id,
        eventBus: this.#eventBus,
        onAttach: (node) => {
          this.#viewport.attachLightsForSubtree(node);
          this.#viewport.syncWaterRegistration(node, true);
          this.#syncAssetUsage();
        },
        onDetach: (node) => {
          this.#handleNodeDetached(node);
        },
        onPermanentDiscard: (mesh, id) => {
          this.#viewport.releaseMeshAssets(mesh);
          this.#unregisterSubtreeIds(mesh, id);
        },
      })
    );

    this.#state.setSelection([created.id]);
    return created.id;
  }

  groupSelectedObjects(): string | null {
    const scene = this.#viewport.scene;
    if (!scene) return null;

    const selectedIds = this.#state.selectedIds;
    if (selectedIds.length === 0) return null;

    const candidates: Array<{ node: HierarchyNodeLike; nodeId: string }> = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const obj = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!obj || this.#viewport.isGltfInternalSubmesh(obj) || this.#isEffectivelyLocked(obj)) {
        continue;
      }
      const parent = (obj as unknown as { parent?: SceneContainerLike<HierarchyNodeLike> | null }).parent;
      if (!parent) continue;
      candidates.push({
        node: obj as unknown as HierarchyNodeLike,
        nodeId: id,
      });
    }

    const topLevel = filterTopLevelGroupMembers(candidates);
    if (topLevel.length === 0) return null;

    const firstParent = (topLevel[0].node.parent ??
      (scene as unknown as SceneContainerLike<HierarchyNodeLike>)) as SceneContainerLike<HierarchyNodeLike>;
    const insertIndex = firstParent.children.indexOf(topLevel[0].node);

    const createdGroup = this.#viewport.createSceneNode(NODE_KIND.GROUP);
    if (!createdGroup) return null;

    const members = topLevel.map((entry) => ({
      node: entry.node,
      nodeId: entry.nodeId,
      prevParent: (entry.node.parent ??
        (scene as unknown as SceneContainerLike<HierarchyNodeLike>)) as SceneContainerLike<HierarchyNodeLike>,
    }));

    this.#history.execute(
      new GroupSelectionCommand({
        groupNode: createdGroup.node as unknown as HierarchyNodeLike,
        groupId: createdGroup.id,
        groupParent: firstParent,
        groupInsertIndex: insertIndex >= 0 ? insertIndex : undefined,
        members,
        eventBus: this.#eventBus,
        getWorldPosition: (container) => this.#resolveWorldPosition(container),
        prevSelectedIds: selectedIds,
        onSelectionChange: (ids) => {
          this.#state.setSelection(ids);
        },
        onPermanentDiscard: (groupNode, groupId) => {
          const mesh = groupNode as unknown as RedGPU.Display.Mesh;
          this.#viewport.releaseMeshAssets(mesh);
          this.#unregisterSubtreeIds(mesh, groupId);
        },
      })
    );

    return createdGroup.id;
  }

  resetSelectedTransforms(): boolean {
    const selectedIds = this.#state.selectedIds;
    if (selectedIds.length === 0) return false;

    const items: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const obj = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!obj || this.#isEffectivelyLocked(obj)) continue;
      const target = obj as unknown as TransformSnapshot;
      const prev = captureTransform(target);
      const next: TransformSnapshot = {
        x: 0,
        y: 0,
        z: 0,
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
      };
      if (
        prev.x === next.x &&
        prev.y === next.y &&
        prev.z === next.z &&
        prev.rotationX === next.rotationX &&
        prev.rotationY === next.rotationY &&
        prev.rotationZ === next.rotationZ &&
        prev.scaleX === next.scaleX &&
        prev.scaleY === next.scaleY &&
        prev.scaleZ === next.scaleZ
      ) {
        continue;
      }
      items.push({ target, targetId: id, prev, next });
    }

    if (items.length === 0) return false;

    this.#history.execute(
      new BatchTransformCommand({
        items,
        eventBus: this.#eventBus,
      })
    );
    return true;
  }

  #removeObjectById(id: string): boolean {
    const scene = this.#viewport.scene;
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!scene || !node) return false;
    if (this.#viewport.isGltfInternalSubmesh(node)) return false;
    if (this.#nodeMeta.isLocked(node)) return false;

    const parent =
      this.#viewport.findParentContainer(node) ??
      (scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);

    this.#history.execute(
      new RemoveObjectCommand({
        parent,
        object: node,
        objectId: id,
        eventBus: this.#eventBus,
        onAttach: (attached) => {
          this.#viewport.attachLightsForSubtree(attached);
          this.#viewport.syncWaterRegistration(attached, true);
          this.#syncAssetUsage();
        },
        onDetach: (detached) => {
          this.#handleNodeDetached(detached);
        },
        onPermanentRemove: (removedMesh, removedId) => {
          this.#viewport.releaseMeshAssets(removedMesh);
          this.#unregisterSubtreeIds(removedMesh, removedId);
        },
      })
    );

    return true;
  }

  removeSelectedObjects(): void {
    const selected = [...this.#state.selectedIds];
    for (let i = 0; i < selected.length; i += 1) {
      this.#removeObjectById(selected[i]);
    }
  }

  #reparentObject(
    nodeId: string,
    targetParentId: string | null,
    keepWorldTransform: boolean = true,
    insertIndex?: number
  ): boolean {
    const scene = this.#viewport.scene;
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!scene || !node) return false;
    if (this.#nodeMeta.isLocked(node)) return false;

    const prevParent = this.#viewport.findParentContainer(node);
    if (!prevParent) return false;

    const nextParentObj = targetParentId
      ? this.#idMap.getObject<RedGPU.Display.Mesh>(targetParentId)
      : scene;
    if (!nextParentObj) return false;

    const nextParent = nextParentObj as unknown as SceneContainerLike<HierarchyNodeLike>;
    const hierarchyNode = node as unknown as HierarchyNodeLike;
    const prevIndex = prevParent.children.indexOf(node);

    if ((prevParent as unknown) === (nextParent as unknown)) {
      if (typeof insertIndex !== 'number') return false;
      const maxIndex = Math.max(0, prevParent.children.length - 1);
      const rawAdjusted = prevIndex < insertIndex ? insertIndex - 1 : insertIndex;
      const adjustedIndex = Math.max(0, Math.min(Math.trunc(rawAdjusted), maxIndex));
      if (adjustedIndex === prevIndex) return false;

      this.#history.execute(
        new ReparentCommand({
          node: hierarchyNode,
          nodeId,
          prevParent: prevParent as unknown as SceneContainerLike<HierarchyNodeLike>,
          nextParent,
          nextIndex: adjustedIndex,
          eventBus: this.#eventBus,
          keepWorldTransform: false,
          getWorldPosition: (container) => this.#resolveWorldPosition(container),
        })
      );
      return true;
    }

    if (!canReparent(hierarchyNode, nextParent)) return false;

    const finalIndex =
      typeof insertIndex === 'number'
        ? Math.max(0, Math.min(Math.trunc(insertIndex), nextParent.children.length))
        : undefined;

    this.#history.execute(
      new ReparentCommand({
        node: hierarchyNode,
        nodeId,
        prevParent: prevParent as unknown as SceneContainerLike<HierarchyNodeLike>,
        nextParent,
        nextIndex: finalIndex,
        eventBus: this.#eventBus,
        keepWorldTransform,
        getWorldPosition: (container) => this.#resolveWorldPosition(container),
      })
    );
    return true;
  }

  canDropRelative(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement
  ): boolean {
    return this.#resolveDropTarget(sourceId, targetId, placement) !== null;
  }

  reparentRelative(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement,
    keepWorldTransform: boolean = true
  ): boolean {
    const resolved = this.#resolveDropTarget(sourceId, targetId, placement);
    if (!resolved) return false;
    return this.#reparentObject(
      sourceId,
      resolved.nextParentId,
      keepWorldTransform,
      resolved.insertIndex
    );
  }

  renameObject(nodeId: string, nextName: string): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#viewport.isGltfInternalSubmesh(node)) return false;
    if (this.#isEffectivelyLocked(node)) return false;

    const trimmed = nextName.trim();
    const prevName = node.name ?? '';
    if (!trimmed || trimmed === prevName) return false;

    this.#history.execute(
      new RenameObjectCommand({
        target: node,
        targetId: nodeId,
        prevName,
        nextName: trimmed,
        eventBus: this.#eventBus,
      })
    );
    return true;
  }

  duplicateSelectedObjects(
    offsetX?: number,
    preserveSelectionOnAsync: boolean = false
  ): string[] {
    const scene = this.#viewport.scene;
    if (!scene) return [];

    const selected = this.#state.selectedIds;
    const useStepRepeat =
      offsetX === undefined &&
      this.#stepRepeatDelta !== null &&
      selected.length === this.#stepRepeatDelta.trackedIds.size &&
      selected.every((id) => this.#stepRepeatDelta?.trackedIds.has(id));
    const repeatDelta = useStepRepeat ? this.#stepRepeatDelta?.delta ?? null : null;
    const effectiveOffsetX = repeatDelta ? 0 : (offsetX ?? 0.5);

    const items: DuplicateObjectItem<RedGPU.Display.Mesh>[] = [];
    const gltfTargets: Array<{
      source: RedGPU.Display.Mesh;
      parent: SceneContainerLike<RedGPU.Display.Mesh>;
      modelAssetId: string;
      name: string;
      visible: boolean;
      initialTransform: TransformSnapshot;
      gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
    }> = [];
    const newIds: string[] = [];

    for (let i = 0; i < selected.length; i += 1) {
      const source = this.#idMap.getObject<RedGPU.Display.Mesh>(selected[i]);
      if (!source || this.#viewport.isGltfInternalSubmesh(source) || this.#nodeMeta.isLocked(source)) {
        continue;
      }

      const parent =
        this.#viewport.findParentContainer(source) ??
        (scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);
      const meta = this.#viewport.getNodeMetadata(source);
      if (meta?.nodeKind === NODE_KIND.GLTF_MODEL && meta.modelAssetId) {
        gltfTargets.push({
          source,
          parent,
          modelAssetId: meta.modelAssetId,
          name: source.name || 'Model',
          visible: this.#nodeMeta.isVisible(source),
          initialTransform: captureTransform(source as unknown as TransformSnapshot),
          gltfSubnodeOverrides: this.#viewport.getGltfSubnodeOverrides(source),
        });
        continue;
      }

      const cloned = this.#viewport.cloneSceneNode(source, effectiveOffsetX);
      if (!cloned) continue;

      if (repeatDelta) {
        const srcTf = captureTransform(source as unknown as TransformSnapshot);
        this.#applyTransformSnapshot(cloned.node, {
          x: srcTf.x + repeatDelta.x,
          y: srcTf.y + repeatDelta.y,
          z: srcTf.z + repeatDelta.z,
          rotationX: srcTf.rotationX + repeatDelta.rotationX,
          rotationY: srcTf.rotationY + repeatDelta.rotationY,
          rotationZ: srcTf.rotationZ + repeatDelta.rotationZ,
          scaleX: srcTf.scaleX + repeatDelta.scaleX,
          scaleY: srcTf.scaleY + repeatDelta.scaleY,
          scaleZ: srcTf.scaleZ + repeatDelta.scaleZ,
        });
      }

      items.push({
        parent,
        clone: cloned.node,
        cloneId: cloned.id,
      });
      newIds.push(cloned.id);
    }

    if (items.length > 0) {
      this.#executeDuplicateCommand(items);
      if (repeatDelta && gltfTargets.length === 0) {
        this.#stepRepeatDelta = { trackedIds: new Set(newIds), delta: repeatDelta };
      }
      this.#state.setSelection(newIds);
    }

    if (gltfTargets.length > 0) {
      void this.#duplicateGltfNodesAsync(
        gltfTargets,
        scene,
        newIds,
        effectiveOffsetX,
        preserveSelectionOnAsync,
        repeatDelta
      );
    }

    return newIds.length > 0 ? newIds : gltfTargets.length > 0 ? ['__async_gltf__'] : [];
  }

  setNodeVisibility(nodeId: string, visible: boolean): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#nodeMeta.isVisible(node) === visible) return false;

    this.#history.execute(
      new SetNodeFlagsCommand({
        node,
        nodeId,
        nodeMeta: this.#nodeMeta,
        nextFlags: { visible },
        eventBus: this.#eventBus,
        onSyncFlags: (target) => {
          this.#viewport.syncNodeFlags(target);
        },
      })
    );
    return true;
  }

  setNodeLocked(nodeId: string, locked: boolean): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#viewport.isGltfInternalSubmesh(node)) return false;
    if (this.#nodeMeta.isLocked(node) === locked) return false;

    this.#history.execute(
      new SetNodeFlagsCommand({
        node,
        nodeId,
        nodeMeta: this.#nodeMeta,
        nextFlags: { locked },
        eventBus: this.#eventBus,
        onSyncFlags: (target) => {
          this.#viewport.syncNodeFlags(target);
        },
      })
    );
    return true;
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
    if (this.#isEffectivelyLocked(mesh)) return false;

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
    const unlockedItems = items.filter((item) => !this.#isEffectivelyLocked(item.target));
    if (unlockedItems.length === 0) return;
    this.#history.execute(
      new BatchTransformCommand({
        items: unlockedItems,
        eventBus: this.#eventBus,
        mergeKey,
        source,
      })
    );

    if (source === 'gizmo' && this.#pendingAltDragBaseline) {
      for (let i = 0; i < unlockedItems.length; i += 1) {
        const item = unlockedItems[i];
        const base = this.#pendingAltDragBaseline.get(item.targetId);
        if (!base) continue;
        this.#stepRepeatDelta = {
          trackedIds: new Set(this.#state.selectedIds),
          delta: {
            x: item.next.x - base.x,
            y: item.next.y - base.y,
            z: item.next.z - base.z,
            rotationX: item.next.rotationX - base.rotationX,
            rotationY: item.next.rotationY - base.rotationY,
            rotationZ: item.next.rotationZ - base.rotationZ,
            scaleX: item.next.scaleX - base.scaleX,
            scaleY: item.next.scaleY - base.scaleY,
            scaleZ: item.next.scaleZ - base.scaleZ,
          },
        };
        break;
      }
    }
  }

  getObjectTransform(id: string): TransformSnapshot | null {
    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!mesh) return null;
    return captureTransform(mesh as unknown as TransformSnapshot);
  }

  focusSelectedObjects(): void {
    this.#viewport.focusOnSelection();
  }

  async importAssetFiles(
    files: ArrayLike<File> | AssetImportSource[]
  ): Promise<AssetEntry[]> {
    return this.#assetImporter.importFiles(files);
  }

  async instantiateGltfAsset(
    assetId: string,
    worldPosition?: { x: number; y: number; z: number } | null
  ): Promise<string | null> {
    const scene = this.#viewport.scene;
    if (!scene) return null;
    const assetEntry = this.#assetRegistry.get(assetId);
    if (!assetEntry || assetEntry.kind !== ASSET_KIND.GLTF) return null;

    const acquired = this.#assetImporter.acquireObjectUrl(assetId);
    if (!acquired) return null;

    const created = await this.#viewport.instantiateGltfAsset({
      assetId,
      url: acquired.taggedUrl,
      name: assetEntry.name,
    });
    if (!created || this.#viewport.scene !== scene) return null;

    if (worldPosition) {
      created.node.x = worldPosition.x;
      created.node.y = worldPosition.y;
      created.node.z = worldPosition.z;
    }

    this.#history.execute(
      new AddObjectCommand({
        parent: scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>,
        object: created.node,
        objectId: created.id,
        eventBus: this.#eventBus,
        onAttach: (node) => {
          this.#viewport.attachLightsForSubtree(node);
          this.#syncAssetUsage();
        },
        onDetach: (node) => {
          this.#handleNodeDetached(node);
        },
        onPermanentDiscard: (mesh, id) => {
          this.#viewport.releaseMeshAssets(mesh);
          this.#unregisterSubtreeIds(mesh, id);
        },
      })
    );

    this.#state.setSelection([created.id]);
    return created.id;
  }

  applyEnvironmentAsset(hdrAssetId: string | null): boolean {
    if (!this.#viewport.view) return false;

    if (hdrAssetId !== null) {
      const entry = this.#assetRegistry.get(hdrAssetId);
      if (!entry || entry.kind !== ASSET_KIND.HDR) return false;
      if (!this.#assetImporter.acquireHdrCubeFaceUrls(hdrAssetId)) return false;
    }

    const prevEnvironmentAssetId = this.#viewport.environmentAssetId;
    if (prevEnvironmentAssetId === hdrAssetId) return false;

    this.#history.execute(
      new ApplyEnvironmentCommand({
        sceneId: this.#state.sceneId,
        prevEnvironmentAssetId,
        nextEnvironmentAssetId: hdrAssetId,
        applyFn: (assetId) => this.#applyEnvironmentInternal(assetId),
        eventBus: this.#eventBus,
      })
    );
    return true;
  }

  getPBRMaterialState(nodeId: string): PBRMaterialSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#viewport.getPBRMaterialState(node);
  }

  setPBRMaterialState(
    nodeId: string,
    patch: Partial<PBRMaterialSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.isNodeEffectivelyLocked(nodeId)) return false;

    const prev = this.#viewport.getPBRMaterialState(node);
    if (!prev) return false;

    const next = clonePBRMaterialSnapshot({ ...prev, ...patch });
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const texId = next[PBR_TEXTURE_CHANNELS[i]];
      if (texId !== null) {
        const entry = this.#assetRegistry.get(texId);
        if (!entry || entry.kind !== ASSET_KIND.TEXTURE) return false;
      }
    }

    let hasAssetChange = false;
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const channel = PBR_TEXTURE_CHANNELS[i];
      if (prev[channel] !== next[channel]) {
        hasAssetChange = true;
        break;
      }
    }

    this.#history.execute(
      new SetMaterialPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#viewport.applyPBRMaterialState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#eventBus,
        mergeKey,
        emitAssetsChanged: hasAssetChange,
      })
    );
    return true;
  }

  isMeshRenderTarget(nodeId: string): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.isMeshRenderTarget(node) : false;
  }

  hasMeshMaterial(nodeId: string): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.hasMeshMaterial(node) : false;
  }

  getMeshRenderState(nodeId: string): MeshRenderStateSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getMeshRenderState(node) : null;
  }

  setMeshRenderState(
    nodeId: string,
    patch: Partial<MeshRenderStateSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.isNodeEffectivelyLocked(nodeId)) return false;

    const prev = this.#viewport.getMeshRenderState(node);
    if (!prev) return false;

    const next: MeshRenderStateSnapshot = {
      transparent: patch.transparent ?? prev.transparent,
      castShadow: patch.castShadow ?? prev.castShadow,
      receiveShadow: patch.receiveShadow ?? prev.receiveShadow,
      cullMode: patch.cullMode ?? prev.cullMode,
      ignoreFrustumCulling: patch.ignoreFrustumCulling ?? prev.ignoreFrustumCulling,
    };

    if (
      prev.transparent === next.transparent &&
      prev.castShadow === next.castShadow &&
      prev.receiveShadow === next.receiveShadow &&
      prev.cullMode === next.cullMode &&
      prev.ignoreFrustumCulling === next.ignoreFrustumCulling
    ) {
      return false;
    }

    this.#history.execute(
      new SetMeshRenderStateCommand({
        nodeId,
        prev,
        next,
        mergeKey,
        applyFn: (id, state) => {
          const target = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
          return target ? this.#viewport.applyMeshRenderState(target, state) : false;
        },
        eventBus: this.#eventBus,
      })
    );
    return true;
  }

  getLightState(nodeId: string): LightSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#viewport.getLightState(node);
  }

  setLightState(
    nodeId: string,
    patch: Partial<LightSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#nodeMeta.isLocked(node)) return false;

    const prev = this.#viewport.getLightState(node);
    if (!prev) return false;

    const next = cloneLightSnapshot({ ...prev, ...patch, kind: prev.kind });
    if (next.outerCutoff < next.innerCutoff) {
      next.outerCutoff = next.innerCutoff;
    }

    this.#history.execute(
      new SetLightPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#viewport.applyLightState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getEnvironmentState(): EnvironmentSnapshot {
    return this.#viewport.getEnvironmentState();
  }

  setEnvironmentState(
    patch: Partial<EnvironmentSnapshot>,
    mergeKey?: string
  ): boolean {
    if (!this.#viewport.view) return false;

    const prev = this.#viewport.getEnvironmentState();
    const next = cloneEnvironmentSnapshot({ ...prev, ...patch });

    this.#history.execute(
      new SetEnvironmentPropertyCommand({
        sceneId: this.#state.sceneId,
        prev,
        next,
        applyFn: (state) => this.#viewport.applyEnvironmentState(state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  clearConsoleLogs(): void {
    this.#consoleStore.clear();
  }

  getPostEffectState(): PostEffectSnapshot {
    return this.#viewport.getPostEffectState();
  }

  setPostEffectState(
    patch: Partial<PostEffectSnapshot>,
    mergeKey?: string
  ): boolean {
    if (!this.#viewport.view) return false;

    const prev = this.#viewport.getPostEffectState();
    const next = clonePostEffectSnapshot({ ...prev, ...patch });

    this.#history.execute(
      new SetPostEffectPropertyCommand({
        sceneId: this.#state.sceneId,
        prev,
        next,
        applyFn: (state) => this.#viewport.applyPostEffectState(state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  addGeneralPostEffect(kind: GeneralPostEffectKind): string {
    const prev = this.#viewport.getPostEffectState();
    const entry = createGeneralPostEffectEntry(kind);
    const ok = this.setPostEffectState({
      generalEffects: [...prev.generalEffects, entry],
    });
    return ok ? entry.id : '';
  }

  removeGeneralPostEffect(effectId: string): boolean {
    const prev = this.#viewport.getPostEffectState();
    const nextList = prev.generalEffects.filter((item) => item.id !== effectId);
    if (nextList.length === prev.generalEffects.length) return false;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  moveGeneralPostEffect(effectId: string, direction: -1 | 1): boolean {
    const prev = this.#viewport.getPostEffectState();
    const index = prev.generalEffects.findIndex((item) => item.id === effectId);
    if (index < 0) return false;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= prev.generalEffects.length) return false;

    const nextList = prev.generalEffects.slice();
    const moved = nextList[index];
    nextList[index] = nextList[targetIndex];
    nextList[targetIndex] = moved;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  reorderGeneralPostEffect(
    sourceId: string,
    targetId: string,
    position: GeneralPostEffectDropPosition
  ): boolean {
    const prev = this.#viewport.getPostEffectState();
    const nextList = reorderGeneralPostEffects(prev.generalEffects, sourceId, targetId, position);
    if (!nextList) return false;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  toggleGeneralPostEffect(effectId: string, enabled: boolean): boolean {
    const prev = this.#viewport.getPostEffectState();
    const index = prev.generalEffects.findIndex((item) => item.id === effectId);
    if (index < 0 || prev.generalEffects[index].enabled === enabled) return false;

    const nextList = prev.generalEffects.slice();
    nextList[index] = { ...nextList[index], enabled };
    return this.setPostEffectState({ generalEffects: nextList });
  }

  updateGeneralPostEffectParam(
    effectId: string,
    key: string,
    value: GeneralPostEffectParamValue,
    mergeKey?: string
  ): boolean {
    const prev = this.#viewport.getPostEffectState();
    const index = prev.generalEffects.findIndex((item) => item.id === effectId);
    if (index < 0) return false;

    const target = prev.generalEffects[index];
    if (target.params[key] === value) return false;

    const nextList = prev.generalEffects.slice();
    nextList[index] = {
      ...target,
      params: {
        ...target.params,
        [key]: value,
      },
    };
    return this.setPostEffectState({ generalEffects: nextList }, mergeKey);
  }

  getCameraState(nodeId: string): CameraSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#viewport.getCameraState(node);
  }

  setCameraState(
    nodeId: string,
    patch: Partial<CameraSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#nodeMeta.isLocked(node)) return false;

    const prev = this.#viewport.getCameraState(node);
    if (!prev) return false;

    const next = cloneCameraSnapshot({ ...prev, ...patch });

    this.#history.execute(
      new SetCameraPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#viewport.applyCameraState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getPerformanceMetrics(): PerformanceMetricsSnapshot {
    return this.#viewport.getPerformanceMetrics();
  }

  getShadingMode(): ShadingMode {
    return this.#viewport.shadingMode;
  }

  setShadingMode(mode: ShadingMode): void {
    this.#viewport.setShadingMode(mode);
  }

  getShowGrid(): boolean {
    return this.#viewport.showGrid;
  }

  setShowGrid(enabled: boolean): void {
    this.#viewport.setShowGrid(enabled);
  }

  getShowAxis(): boolean {
    return this.#viewport.showAxis;
  }

  setShowAxis(enabled: boolean): void {
    this.#viewport.setShowAxis(enabled);
  }

  getShowViewCube(): boolean {
    return this.#viewport.showViewCube;
  }

  setShowViewCube(enabled: boolean): void {
    this.#viewport.setShowViewCube(enabled);
  }

  getViewportLayout(): ViewportLayout {
    return this.#viewport.viewportLayout;
  }

  setViewportLayout(layout: ViewportLayout): void {
    this.#viewport.setViewportLayout(layout);
  }

  getCameraPreset(): CameraPreset {
    return this.#viewportPrefs.cameraPreset;
  }

  applyCameraPreset(preset: CameraPreset): void {
    this.#viewportPrefs.cameraPreset = preset;
    this.#persistViewportPrefs();
    this.#viewport.applyCameraPreset(preset);
  }

  getPipCameraNodeId(): string | null {
    return this.#viewport.pipCameraNodeId;
  }

  setPipCameraNode(nodeId: string | null): void {
    this.#viewport.setPipCameraNode(nodeId);
  }

  get playbackState(): PlaybackState {
    return this.#sandbox.state;
  }

  get playbackElapsedSec(): number {
    return this.#sandbox.elapsedSec;
  }

  async playSimulation(): Promise<void> {
    if (this.#sandbox.state === PLAYBACK_STATE.EDIT) {
      this.#suppressAutoSave = true;
    }
    await this.#sandbox.play();
  }

  pauseSimulation(): void {
    this.#sandbox.pause();
  }

  stopSimulation(): void {
    this.#sandbox.stop();
    this.#suppressAutoSave = false;
    const primaryId = this.#state.primarySelectedId;
    if (primaryId) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: primaryId,
        property: 'transform',
        source: 'simulation',
      });
    }
  }

  getWindState(): WindSnapshot {
    return this.#viewport.getWindState();
  }

  setWindState(patch: Partial<WindSnapshot>, mergeKey?: string): boolean {
    if (!this.#viewport.scene) return false;
    const prev = this.#viewport.getWindState();
    const next = cloneWindSnapshot({ ...prev, ...patch });
    this.#history.execute(
      new SetSceneSimulationCommand<WindSnapshot>({
        name: 'SetWind',
        property: 'wind',
        sceneId: this.#state.sceneId,
        prev,
        next,
        cloneFn: cloneWindSnapshot,
        applyFn: (state) => this.#viewport.applyWindState(state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getLandscapeState(): LandscapeSnapshot {
    return this.#viewport.getLandscapeState();
  }

  setLandscapeState(patch: Partial<LandscapeSnapshot>, mergeKey?: string): boolean {
    if (!this.#viewport.scene) return false;
    const prev = this.#viewport.getLandscapeState();
    const next = cloneLandscapeSnapshot({ ...prev, ...patch });
    this.#history.execute(
      new SetSceneSimulationCommand<LandscapeSnapshot>({
        name: 'SetLandscape',
        property: 'landscape',
        sceneId: this.#state.sceneId,
        prev,
        next,
        cloneFn: cloneLandscapeSnapshot,
        applyFn: (state) => this.#viewport.applyLandscapeState(state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getParticleState(nodeId: string): ParticleEmitterSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getParticleState(node) : null;
  }

  setParticleState(
    nodeId: string,
    patch: Partial<ParticleEmitterSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#executeNodeComponentEdit(
      nodeId,
      'SetParticleEmitter',
      'particle',
      (n) => this.#viewport.getParticleState(n),
      (n, s) => this.#viewport.applyParticleState(n, s),
      cloneParticleEmitterSnapshot,
      patch,
      mergeKey
    );
  }

  getLakeState(nodeId: string): LakeSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getLakeState(node) : null;
  }

  setLakeState(nodeId: string, patch: Partial<LakeSnapshot>, mergeKey?: string): boolean {
    return this.#executeNodeComponentEdit(
      nodeId,
      'SetLake',
      'lake',
      (n) => this.#viewport.getLakeState(n),
      (n, s) => this.#viewport.applyLakeState(n, s),
      cloneLakeSnapshot,
      patch,
      mergeKey
    );
  }

  getCustomShaderState(nodeId: string): CustomShaderSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getCustomShaderState(node) : null;
  }

  async compileCustomShader(
    nodeId: string,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#nodeMeta.isLocked(node)) {
      return { ok: false, error: 'Selected mesh is missing or locked.' };
    }
    const prev = this.#viewport.getCustomShaderState(node);
    if (!prev) {
      return { ok: false, error: 'Selected node does not support ShaderMaterial.' };
    }

    const result = await this.#viewport.applyCustomShaderStateAsync(node, nextState);
    if (!result.ok) {
      return result;
    }

    let skipInitialExecute = true;
    this.#history.execute(
      new SetNodeComponentCommand<CustomShaderSnapshot>({
        name: 'SetCustomShader',
        property: 'customShader',
        node,
        nodeId,
        prev,
        next: cloneCustomShaderSnapshot(nextState),
        cloneFn: cloneCustomShaderSnapshot,
        applyFn: (target, state) => {
          if (skipInitialExecute) {
            skipInitialExecute = false;
            return true;
          }
          void this.#viewport.applyCustomShaderStateAsync(
            target as RedGPU.Display.Mesh,
            state
          );
          return true;
        },
        eventBus: this.#eventBus,
      })
    );
    return result;
  }

  setCustomShaderUniform(
    nodeId: string,
    name: string,
    value: number | number[]
  ): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#nodeMeta.isLocked(node)) return false;
    const ok = this.#viewport.updateCustomShaderUniform(node, name, value);
    if (ok) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'customShader',
        source: 'uniform',
      });
    }
    return ok;
  }

  getGltfInspection(nodeId: string): GltfInspectionInfo | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getGltfInspection(node) : null;
  }

  isGltfSubnode(nodeId: string): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.isGltfInternalSubmesh(node) : false;
  }

  isNodeEffectivelyLocked(nodeId: string): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#isEffectivelyLocked(node) : false;
  }

  getGltfSubnodeInspection(nodeId: string): GltfSubnodeInspectionInfo | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getGltfSubnodeInspection(node) : null;
  }

  getInitialGltfSubnodeTransform(nodeId: string): TransformSnapshot | null {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getInitialGltfSubnodeTransform(node) : null;
  }

  selectGltfRoot(nodeId: string): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    const meta = this.#viewport.getNodeMetadata(node);
    if (!isGltfSubnodeMetadata(meta)) return false;
    this.#state.setSelection([meta.gltfRootId]);
    return true;
  }

  applyGltfVariant(nodeId: string, variant: string | null): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    const ok = this.#viewport.applyGltfVariant(node, variant);
    if (ok) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'gltfVariant',
        source: 'inspector',
      });
    }
    return ok;
  }

  playGltfAnimation(nodeId: string, clipIndex: number | null): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    const ok = this.#viewport.playGltfAnimation(node, clipIndex);
    if (ok) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'gltfAnimation',
        source: 'inspector',
      });
    }
    return ok;
  }

  async purgeUnusedAssets(): Promise<number> {
    const purgedIds = await this.#assetImporter.purgeUnusedIds();
    if (purgedIds.length > 0) {
      this.#viewport.evictTextureCache(purgedIds);
    }
    return purgedIds.length;
  }

  exportSceneJson(): string {
    const children = this.#viewport.getUserSceneChildren() as unknown as SerializableNodeLike[];
    const serialized = serializeScene(children, {
      sceneId: this.#state.sceneId,
      environmentAssetId: this.#viewport.environmentAssetId,
      environment: this.#viewport.getEnvironmentState(),
      postEffect: this.#viewport.getPostEffectState(),
      wind: this.#viewport.getWindState(),
      landscape: this.#viewport.getLandscapeState(),
      getNodeId: (node) => this.#idMap.register(node),
      getNodeMetadata: (node) => this.#viewport.getNodeMetadata(node),
      getNodeFlags: (node) => this.#nodeMeta.getFlags(node),
      getAssetInfo: (id) => {
        const entry = this.#assetRegistry.get(id);
        if (!entry) return null;
        return {
          name: entry.name,
          mimeType: typeof entry.metadata?.mimeType === 'string' ? entry.metadata.mimeType : undefined,
        };
      },
      shouldSkipChild: (node) => this.#viewport.isGltfInternalSubmesh(node),
      getGltfSubnodeOverrides: (node) => this.#viewport.getGltfSubnodeOverrides(node),
    });
    return JSON.stringify(serialized, null, 2);
  }

  importSceneJson(rawJson: string): void {
    const scene = this.#viewport.scene;
    if (!scene) return;

    const pendingGltfRestores: Array<() => Promise<void>> = [];
    const pendingShaderRestores: Array<() => Promise<void>> = [];
    this.#suppressAutoSave = true;
    try {
      this.#clearUserScene();

      deserializeScene<RedGPU.Display.Mesh>(rawJson, {
        createNode: ({
          id,
          name,
          nodeKind,
          visible,
          locked,
          transform,
          primitiveKind,
          colorHex,
          pbr,
          light,
          camera,
          particle,
          lake,
          customShader,
          meshRenderState,
          modelAssetId,
          gltfSubnodeOverrides,
        }) => {
          const resolvedKind: NodeKind = nodeKind ?? primitiveKind ?? NODE_KIND.BOX;
          if (resolvedKind === NODE_KIND.GLTF_MODEL && modelAssetId) {
            const groupContainer = this.#viewport.createSceneNode(NODE_KIND.GROUP, {
              id,
              name,
              visible,
              locked,
            });
            if (!groupContainer) return null;
            this.#applyTransformSnapshot(groupContainer.node, transform);
            pendingGltfRestores.push(async () => {
              await this.#replacePlaceholderWithGltfAsync(
                groupContainer.node,
                id,
                name,
                modelAssetId,
                transform,
                visible,
                locked,
                meshRenderState,
                gltfSubnodeOverrides
              );
            });
            return groupContainer.node;
          }

          const created = this.#viewport.createSceneNode(resolvedKind, {
            id,
            name,
            colorHex,
            visible,
            locked,
            pbrState: pbr,
            lightState: light,
            cameraState: camera,
            particleState: particle,
            lakeState: lake,
            customShaderState: customShader,
            meshRenderState,
          });
          if (!created) return null;
          this.#applyTransformSnapshot(created.node, transform);
          if (customShader?.enabled) {
            pendingShaderRestores.push(async () => {
              if (this.#viewport.scene === scene) {
                await this.#viewport.applyCustomShaderStateAsync(created.node, customShader);
              }
            });
          }
          return created.node;
        },
        attachChild: (parent, child) => {
          if (parent) {
            parent.addChild(child);
          } else {
            scene.addChild(child);
            this.#viewport.syncWaterRegistration(child, true);
          }
        },
        applyEnvironment: (environmentAssetId) => {
          if (environmentAssetId) {
            this.#applyEnvironmentInternal(environmentAssetId);
          }
        },
        applyEnvironmentState: (environment) => {
          this.#viewport.applyEnvironmentState(environment);
        },
        applyPostEffectState: (postEffect) => {
          this.#viewport.applyPostEffectState(postEffect);
        },
        applyWindState: (wind) => {
          this.#viewport.applyWindState(wind);
        },
        applyLandscapeState: (landscape) => {
          this.#viewport.applyLandscapeState(landscape);
        },
      });

      this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#state.sceneId });
      this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
    } finally {
      this.#suppressAutoSave = false;
    }

    if (pendingGltfRestores.length > 0) {
      void Promise.all(pendingGltfRestores.map((task) => task())).then(() => {
        if (this.#viewport.scene === scene) {
          this.#viewport.syncLibraryAssetRefCounts();
          this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
          this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
        }
      });
    }

    if (pendingShaderRestores.length > 0) {
      void Promise.all(pendingShaderRestores.map((task) => task()));
    }
  }

  populateDefaultScene(options?: { includeBox?: boolean }): void {
    const scene = this.#viewport.scene;
    if (!scene) return;

    const dirCreated = this.#viewport.createSceneNode(NODE_KIND.DIRECTIONAL_LIGHT, {
      name: 'Directional Light',
      colorHex: '#ffffff',
    });
    if (dirCreated) {
      dirCreated.node.x = 3;
      dirCreated.node.y = 5;
      dirCreated.node.z = 3;
      scene.addChild(dirCreated.node);
    }

    if (options?.includeBox) {
      const boxCreated = this.#viewport.createSceneNode(NODE_KIND.BOX, {
        name: 'Box_1',
      });
      if (boxCreated) {
        scene.addChild(boxCreated.node);
        this.#state.setSelection([boxCreated.id]);
      }
    }

    this.#syncAssetUsage();
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#state.sceneId });
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
  }

  async newScene(): Promise<void> {
    this.#clearAutoSaveTimer();
    this.#suppressAutoSave = true;
    try {
      this.#clearUserScene();
      await this.#autoSaveStore.clear();
      this.#lastSavedAt = null;
      this.#eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: null });
      this.populateDefaultScene({ includeBox: false });
    } finally {
      this.#suppressAutoSave = false;
    }
  }

  async saveAutoSnapshot(): Promise<number | null> {
    if (!this.#viewport.scene) return null;
    this.#clearAutoSaveTimer();
    const json = this.exportSceneJson();
    const record = await this.#autoSaveStore.save(json);
    this.#lastSavedAt = record.savedAt;
    this.#eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
    return record.savedAt;
  }

  async restoreAutoSnapshot(): Promise<boolean> {
    if (!this.#viewport.scene) return false;
    try {
      await this.#assetImporter.hydrateFromBlobStore();
      const record = await this.#autoSaveStore.load();
      if (!record) return false;
      this.importSceneJson(record.sceneJson);
      this.#lastSavedAt = record.savedAt;
      this.#eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
      return true;
    } catch {
      return false;
    }
  }

  dispose(): void {
    this.#clearAutoSaveTimer();
    for (let i = 0; i < this.#eventUnsubscribers.length; i += 1) {
      this.#eventUnsubscribers[i]();
    }
    this.#eventUnsubscribers.length = 0;
    this.#keymap.dispose();
    this.#history.clear();
    this.#viewport.unmount();
    this.#assetImporter.disposeAll();
    this.#assetRegistry.disposeAll();
    this.#idMap.clear();
    this.#eventBus.clear();
  }

  #applyTransformSnapshot(node: TransformSnapshot, transform: TransformSnapshot): void {
    node.x = transform.x;
    node.y = transform.y;
    node.z = transform.z;
    node.rotationX = transform.rotationX;
    node.rotationY = transform.rotationY;
    node.rotationZ = transform.rotationZ;
    node.scaleX = transform.scaleX;
    node.scaleY = transform.scaleY;
    node.scaleZ = transform.scaleZ;
  }

  #executeDuplicateCommand(items: DuplicateObjectItem<RedGPU.Display.Mesh>[]): void {
    this.#history.execute(
      new DuplicateObjectCommand({
        items,
        eventBus: this.#eventBus,
        onAttach: (clone) => {
          this.#viewport.attachLightsForSubtree(clone);
          this.#viewport.syncWaterRegistration(clone, true);
          this.#syncAssetUsage();
        },
        onDetach: (clone) => {
          this.#handleNodeDetached(clone);
        },
        onPermanentDiscard: (clone, cloneId) => {
          this.#viewport.releaseMeshAssets(clone);
          this.#unregisterSubtreeIds(clone, cloneId);
        },
      })
    );
  }

  async #duplicateGltfNodesAsync(
    targets: Array<{
      source: RedGPU.Display.Mesh;
      parent: SceneContainerLike<RedGPU.Display.Mesh>;
      modelAssetId: string;
      name: string;
      visible: boolean;
      initialTransform: TransformSnapshot;
      gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
    }>,
    expectedScene: RedGPU.Display.Scene,
    syncNewIds: string[],
    offsetX: number,
    preserveSelectionOnAsync: boolean,
    repeatDelta: TransformSnapshot | null
  ): Promise<void> {
    const items: DuplicateObjectItem<RedGPU.Display.Mesh>[] = [];
    const gltfNewIds: string[] = [];

    for (let i = 0; i < targets.length; i += 1) {
      if (this.#viewport.scene !== expectedScene) {
        break;
      }
      const target = targets[i];
      const acquired = this.#assetImporter.acquireObjectUrl(target.modelAssetId);
      if (!acquired) continue;

      let created: Awaited<ReturnType<ViewportBridge['instantiateGltfAsset']>> = null;
      try {
        created = await this.#viewport.instantiateGltfAsset({
          assetId: target.modelAssetId,
          url: acquired.taggedUrl,
          name: `${target.name}_copy`,
          visible: target.visible,
          locked: false,
          gltfSubnodeOverrides: target.gltfSubnodeOverrides,
        });
      } catch {
        continue;
      }
      if (!created) continue;

      if (this.#viewport.scene !== expectedScene) {
        this.#viewport.releaseMeshAssets(created.node);
        this.#unregisterSubtreeIds(created.node, created.id);
        break;
      }

      this.#applyTransformSnapshot(
        created.node,
        repeatDelta
          ? {
              x: target.initialTransform.x + repeatDelta.x,
              y: target.initialTransform.y + repeatDelta.y,
              z: target.initialTransform.z + repeatDelta.z,
              rotationX: target.initialTransform.rotationX + repeatDelta.rotationX,
              rotationY: target.initialTransform.rotationY + repeatDelta.rotationY,
              rotationZ: target.initialTransform.rotationZ + repeatDelta.rotationZ,
              scaleX: target.initialTransform.scaleX + repeatDelta.scaleX,
              scaleY: target.initialTransform.scaleY + repeatDelta.scaleY,
              scaleZ: target.initialTransform.scaleZ + repeatDelta.scaleZ,
            }
          : {
              ...target.initialTransform,
              x: target.initialTransform.x + offsetX,
            }
      );

      const userChildren = this.#viewport.getUserSceneChildren(target.source);
      for (let c = 0; c < userChildren.length; c += 1) {
        const childClone = this.#viewport.cloneSceneNode(userChildren[c], 0);
        if (childClone) {
          created.node.addChild(childClone.node);
        }
      }

      const targetParent =
        (target.parent as unknown) === (expectedScene as unknown) ||
        this.#viewport.findParentContainer(target.parent) !== null
          ? target.parent
          : (expectedScene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);

      items.push({
        parent: targetParent,
        clone: created.node,
        cloneId: created.id,
      });
      gltfNewIds.push(created.id);
    }

    if (this.#viewport.scene !== expectedScene) {
      for (let i = 0; i < items.length; i += 1) {
        this.#viewport.releaseMeshAssets(items[i].clone);
        this.#unregisterSubtreeIds(items[i].clone, items[i].cloneId);
      }
      return;
    }

    if (items.length === 0) return;

    this.#executeDuplicateCommand(items);
    if (!preserveSelectionOnAsync) {
      const combinedIds = [...syncNewIds, ...gltfNewIds];
      if (repeatDelta) {
        this.#stepRepeatDelta = { trackedIds: new Set(combinedIds), delta: repeatDelta };
      }
      this.#state.setSelection(combinedIds);
    }
  }

  async #replacePlaceholderWithGltfAsync(
    placeholder: RedGPU.Display.Mesh,
    id: string,
    name: string,
    modelAssetId: string,
    transform: TransformSnapshot,
    visible: boolean,
    locked: boolean,
    meshRenderState?: Partial<MeshRenderStateSnapshot>,
    gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>
  ): Promise<void> {
    const scene = this.#viewport.scene;
    if (!scene) return;
    const acquired = this.#assetImporter.acquireObjectUrl(modelAssetId);
    if (!acquired) return;
    const initialParent = this.#viewport.findParentContainer(placeholder);
    if (!initialParent) return;

    let created: Awaited<ReturnType<ViewportBridge['instantiateGltfAsset']>> = null;
    try {
      created = await this.#viewport.instantiateGltfAsset({
        assetId: modelAssetId,
        url: acquired.taggedUrl,
        name,
        id,
        visible,
        locked,
        meshRenderState,
        gltfSubnodeOverrides,
      });
    } catch {
      return;
    }
    if (!created) return;

    const currentParent =
      this.#viewport.scene === scene ? this.#viewport.findParentContainer(placeholder) : null;
    if (!currentParent) {
      this.#viewport.releaseMeshAssets(created.node);
      this.#idMap.unregisterObject(created.node);
      return;
    }

    const indexInParent = currentParent.children.indexOf(placeholder);
    const existingChildren = this.#viewport.getUserSceneChildren(placeholder);
    for (let i = 0; i < existingChildren.length; i += 1) {
      placeholder.removeChild(existingChildren[i]);
    }

    this.#idMap.unregisterObject(placeholder);
    this.#viewport.releaseMeshAssets(placeholder);
    currentParent.removeChild(placeholder);

    this.#applyTransformSnapshot(created.node, transform);
    if (typeof currentParent.addChildAt === 'function' && indexInParent >= 0) {
      currentParent.addChildAt(created.node, indexInParent);
    } else {
      currentParent.addChild(created.node);
    }

    for (let i = 0; i < existingChildren.length; i += 1) {
      created.node.addChild(existingChildren[i]);
    }
    this.#syncAssetUsage();
  }

  #applyEnvironmentInternal(assetId: string | null): boolean {
    if (assetId === null) {
      return this.#viewport.applyEnvironmentAsset(null);
    }
    const cubeUrls = this.#assetImporter.acquireHdrCubeFaceUrls(assetId);
    if (!cubeUrls) return false;
    return this.#viewport.applyEnvironmentAsset({
      assetId,
      source: cubeUrls,
    });
  }

  #clearUserScene(): void {
    const scene = this.#viewport.scene;
    if (!scene) return;

    this.#sandbox.stop();
    this.#history.clear();
    this.#state.clearSelection();
    this.#viewport.setPipCameraNode(null);
    this.#viewport.applyEnvironmentAsset(null);
    this.#viewport.applyEnvironmentState(createDefaultEnvironmentSnapshot());
    this.#viewport.applyPostEffectState(createDefaultPostEffectSnapshot());
    this.#viewport.applyWindState(createDefaultWindSnapshot());
    this.#viewport.applyLandscapeState(createDefaultLandscapeSnapshot());

    const existingChildren = this.#viewport.getUserSceneChildren();
    for (let i = 0; i < existingChildren.length; i += 1) {
      const child = existingChildren[i];
      this.#viewport.syncWaterRegistration(child, false);
      if (scene.children.includes(child)) {
        scene.removeChild(child);
      }
      this.#viewport.releaseMeshAssets(child);
      this.#unregisterSubtreeIds(child);
    }
    this.#syncAssetUsage();
  }

  #handleNodeDetached(node: object): void {
    this.#viewport.detachLightsForSubtree(node);
    this.#viewport.syncWaterRegistration(node, false);
    const pipId = this.#viewport.pipCameraNodeId;
    if (pipId) {
      const pipNode = this.#idMap.getObject<RedGPU.Display.Mesh>(pipId);
      if (!pipNode || this.#viewport.findParentContainer(pipNode) === null) {
        this.#viewport.setPipCameraNode(null);
      }
    }
    this.#pruneDetachedSelection();
    this.#syncAssetUsage();
  }

  #executeNodeComponentEdit<T extends object>(
    nodeId: string,
    commandName: string,
    property: string,
    getFn: (node: RedGPU.Display.Mesh) => T | null,
    applyFn: (node: RedGPU.Display.Mesh, state: T) => boolean,
    cloneFn: (src: T) => T,
    patch: Partial<T>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#nodeMeta.isLocked(node)) return false;

    const prev = getFn(node);
    if (!prev) return false;
    const next = cloneFn({ ...prev, ...patch });

    this.#history.execute(
      new SetNodeComponentCommand<T>({
        name: commandName,
        property,
        node,
        nodeId,
        prev,
        next,
        cloneFn,
        applyFn: (target, state) => applyFn(target as RedGPU.Display.Mesh, state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  #captureAllNodeTransforms(): Map<string, TransformSnapshot> {
    const snapshot = new Map<string, TransformSnapshot>();
    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.#viewport.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const id = this.#idMap.getId(node);
        if (id) {
          snapshot.set(id, captureTransform(node));
        }
        walk(node);
      }
    };
    walk();
    return snapshot;
  }

  #restoreAllNodeTransforms(snapshot: Map<string, TransformSnapshot>): void {
    for (const [id, tf] of snapshot.entries()) {
      const node = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (node) {
        this.#applyTransformSnapshot(node, tf);
      }
    }
  }

  #pruneDetachedSelection(): void {
    if (this.#state.selectedIds.length === 0) return;
    this.#state.pruneSelection((selectedId) => {
      const obj = this.#idMap.getObject<RedGPU.Display.Mesh>(selectedId);
      if (!obj) return false;
      return this.#viewport.findParentContainer(obj) !== null;
    });
  }

  #syncAssetUsage(emitAlways: boolean = false): void {
    const changed = this.#viewport.syncLibraryAssetRefCounts();
    if (changed || emitAlways) {
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    }
  }

  #unregisterSubtreeIds(node: object, explicitId?: string): void {
    if (explicitId) {
      this.#idMap.unregisterById(explicitId);
    } else {
      this.#idMap.unregisterObject(node);
    }
    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.#unregisterSubtreeIds(container.children[i]);
      }
    }
  }

  #resolveWorldPosition(
    container: SceneContainerLike<HierarchyNodeLike>
  ): { x: number; y: number; z: number } {
    let x = 0;
    let y = 0;
    let z = 0;
    let current: object | null = container;
    let guard = 0;
    const sceneObj = this.#viewport.scene as unknown;

    while (current && current !== sceneObj && guard < 128) {
      const candidate = current as Partial<HierarchyNodeLike>;
      if (typeof candidate.x === 'number') x += candidate.x;
      if (typeof candidate.y === 'number') y += candidate.y;
      if (typeof candidate.z === 'number') z += candidate.z;
      current = this.#viewport.findParentContainer(current);
      guard += 1;
    }

    return { x, y, z };
  }

  #persistViewportPrefs(): void {
    if (this.#applyingViewportPrefs) return;
    saveViewportPrefs(this.#viewportPrefs);
  }

  #applySavedViewportPrefs(): void {
    this.#applyingViewportPrefs = true;
    try {
      const prefs = this.#viewportPrefs;
      this.#viewport.setShowGrid(prefs.showGrid);
      this.#viewport.setShowAxis(prefs.showAxis);
      this.#viewport.setShowViewCube(prefs.showViewCube);
      this.#viewport.setShadingMode(prefs.shadingMode);
      this.#viewport.setViewportLayout(prefs.viewportLayout);
      if (this.#viewport.isReady && prefs.cameraPreset !== 'perspective') {
        this.#viewport.applyCameraPreset(prefs.cameraPreset);
      }
    } finally {
      this.#applyingViewportPrefs = false;
    }
  }

  #bindViewportPrefsPersistence(): void {
    this.#eventUnsubscribers.push(
      this.#eventBus.on(EDITOR_EVENT.SCENE_CHANGED, ({ sceneId }) => {
        if (sceneId === 'editor-scene-1' && this.#viewport.isReady) {
          this.#applySavedViewportPrefs();
        }
      }),
      this.#eventBus.on(EDITOR_EVENT.GIZMO_MODE_CHANGED, ({ mode }) => {
        this.#viewportPrefs.gizmoMode = mode;
        this.#persistViewportPrefs();
      }),
      this.#eventBus.on(EDITOR_EVENT.TRANSFORM_SPACE_CHANGED, ({ space }) => {
        this.#viewportPrefs.transformSpace = space;
        this.#persistViewportPrefs();
      }),
      this.#eventBus.on(EDITOR_EVENT.SNAP_CHANGED, ({ enabled }) => {
        this.#viewportPrefs.snapEnabled = enabled;
        this.#persistViewportPrefs();
      }),
      this.#eventBus.on(EDITOR_EVENT.VIEWPORT_CONFIG_CHANGED, (cfg) => {
        this.#viewportPrefs.shadingMode = cfg.shadingMode;
        this.#viewportPrefs.showGrid = cfg.showGrid;
        this.#viewportPrefs.showAxis = cfg.showAxis;
        this.#viewportPrefs.showViewCube = cfg.showViewCube;
        this.#viewportPrefs.viewportLayout = cfg.layout;
        this.#persistViewportPrefs();
      })
    );
  }

  #bindAutoSaveListeners(): void {
    const schedule = () => {
      if (this.#suppressAutoSave || !this.#viewport.scene) return;
      this.#clearAutoSaveTimer();
      this.#autoSaveTimer = setTimeout(() => {
        this.#autoSaveTimer = null;
        void this.saveAutoSnapshot();
      }, AUTOSAVE_DEBOUNCE_MS);
    };

    this.#eventUnsubscribers.push(
      this.#eventBus.on(EDITOR_EVENT.HISTORY_CHANGED, schedule),
      this.#eventBus.on(EDITOR_EVENT.HIERARCHY_CHANGED, (payload) => {
        if (payload.reason !== 'reset') {
          schedule();
        }
      }),
      this.#eventBus.on(EDITOR_EVENT.ASSETS_CHANGED, (payload) => {
        if (payload.reason === 'update') {
          schedule();
        }
      })
    );
  }

  #isEffectivelyLocked(node: object): boolean {
    if (this.#nodeMeta.isLocked(node)) return true;
    const meta = this.#viewport.getNodeMetadata(node);
    if (isGltfSubnodeMetadata(meta)) {
      const rootNode = this.#idMap.getObject<RedGPU.Display.Mesh>(meta.gltfRootId);
      if (rootNode && this.#nodeMeta.isLocked(rootNode)) return true;
    }
    return false;
  }

  #resolveDropTarget(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement
  ): { nextParentId: string | null; insertIndex?: number } | null {
    const scene = this.#viewport.scene;
    const sourceNode = this.#idMap.getObject<RedGPU.Display.Mesh>(sourceId);
    if (
      !scene ||
      !sourceNode ||
      this.#viewport.isGltfInternalSubmesh(sourceNode) ||
      this.#nodeMeta.isLocked(sourceNode)
    ) {
      return null;
    }

    const prevParent = this.#viewport.findParentContainer(sourceNode);
    if (!prevParent) return null;

    const hierarchySource = sourceNode as unknown as HierarchyNodeLike;
    const sceneContainer = scene as unknown as SceneContainerLike<HierarchyNodeLike>;

    if (targetId === null) {
      if (!canReparent(hierarchySource, sceneContainer)) return null;
      if ((prevParent as unknown) === (scene as unknown)) {
        const prevIndex = prevParent.children.indexOf(sourceNode);
        if (prevIndex >= scene.children.length - 1) return null;
        return { nextParentId: null, insertIndex: scene.children.length };
      }
      return { nextParentId: null, insertIndex: undefined };
    }

    if (sourceId === targetId) return null;
    const targetNode = this.#idMap.getObject<RedGPU.Display.Mesh>(targetId);
    if (!targetNode || this.#viewport.isGltfInternalSubmesh(targetNode)) return null;

    if (placement === DROP_PLACEMENT.INSIDE) {
      if ((prevParent as unknown) === (targetNode as unknown)) return null;
      if (!canReparent(hierarchySource, targetNode as unknown as SceneContainerLike<HierarchyNodeLike>)) {
        return null;
      }
      return { nextParentId: targetId, insertIndex: undefined };
    }

    const targetParent = this.#viewport.findParentContainer(targetNode);
    if (!targetParent) return null;
    if (!canReparent(hierarchySource, targetParent as unknown as SceneContainerLike<HierarchyNodeLike>)) {
      return null;
    }

    const targetIndex = targetParent.children.indexOf(targetNode);
    if (targetIndex === -1) return null;

    const rawInsertIndex =
      placement === DROP_PLACEMENT.BEFORE ? targetIndex : targetIndex + 1;

    if ((prevParent as unknown) === (targetParent as unknown)) {
      const prevIndex = prevParent.children.indexOf(sourceNode);
      const adjusted = prevIndex < rawInsertIndex ? rawInsertIndex - 1 : rawInsertIndex;
      if (adjusted === prevIndex) return null;
    }

    const isSceneRoot = (targetParent as unknown) === (scene as unknown);
    const nextParentId = isSceneRoot ? null : this.#idMap.getId(targetParent as object);
    if (!isSceneRoot && !nextParentId) return null;

    return { nextParentId, insertIndex: rawInsertIndex };
  }

  #clearAutoSaveTimer(): void {
    if (this.#autoSaveTimer !== null) {
      clearTimeout(this.#autoSaveTimer);
      this.#autoSaveTimer = null;
    }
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
      id: 'duplicate-selected',
      key: 'd',
      ctrlOrMeta: true,
      handler: () => {
        this.duplicateSelectedObjects();
      },
    });
    this.#keymap.register({
      id: 'group-selected',
      key: 'g',
      ctrlOrMeta: true,
      handler: () => {
        this.groupSelectedObjects();
      },
    });
    this.#keymap.register({
      id: 'save-snapshot',
      key: 's',
      ctrlOrMeta: true,
      handler: () => {
        void this.saveAutoSnapshot();
      },
    });
    this.#keymap.register({
      id: 'rename-selected',
      key: 'F2',
      handler: () => {
        const primaryId = this.#state.primarySelectedId;
        if (!primaryId) return;
        const target = this.#idMap.getObject(primaryId);
        if (
          !target ||
          this.#viewport.isGltfInternalSubmesh(target) ||
          this.#isEffectivelyLocked(target)
        ) {
          return;
        }
        this.#eventBus.emit(EDITOR_EVENT.RENAME_REQUESTED, { targetId: primaryId });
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
