import type * as RedGPU from 'redgpu';
import { AssetBlobStore } from './assets/AssetBlobStore';
import { AssetFolderStore, type AssetFolder } from './assets/AssetFolderStore';
import { AssetImporter, type AssetImportSource } from './assets/AssetImporter';
import { ANIMATION_PROPERTY } from './core/AnimationTypes';
import { ASSET_KIND, AssetRegistry, type AssetEntry } from './core/AssetRegistry';
import {
  BackgroundTaskTracker,
  type BeginTaskOptions,
  type UpdateTaskPatch,
} from './core/BackgroundTaskTracker';
import {
  EDITOR_EVENT,
  EditorEventBus,
  type EditorNotificationLevel,
  type EditorTaskSnapshot,
} from './core/EditorEventBus';
import { EditorObjectIdMap } from './core/EditorObjectIdMap';
import { EditorState } from './core/EditorState';
import { HistoryManager } from './core/HistoryManager';
import { KeymapManager } from './core/KeymapManager';
import {
  MATERIAL_TYPE,
  type EmbeddedPbrTextureLabels,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from './core/LookDevTypes';
import type {
  GeneralPostEffectDropPosition,
  GeneralPostEffectKind,
  GeneralPostEffectParamValue,
} from './core/PostEffectCatalog';
import {
  NODE_KIND,
  is2DNodeKind,
  isGltfSubnodeMetadata,
  type MeshRenderStateSnapshot,
  type NodeKind,
} from './core/PrimitiveTypes';
import type { ParticleEmitterSnapshot } from './core/ParticleTypes';
import type {
  Sprite2DSnapshot,
  SpriteSheet2DSnapshot,
  TextField2DSnapshot,
  Transform2DSnapshot,
} from './core/UI2DTypes';
import type { ParticlePlaybackAction } from './viewport/ViewportParticleNodeHelper';
import type { BatchTransform2DPatchEntry } from './viewport/Viewport2DGizmo';
import type { UI2DNodeObject } from './viewport/Viewport2DNodeHelper';
import type {
  CameraSnapshot,
  PerformanceMetricsSnapshot,
  PostEffectSnapshot,
  ShadingMode,
  ViewGizmoStyle,
  ViewportLayout,
} from './core/RenderDiagnosticsTypes';
import type {
  CustomShaderSnapshot,
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
  WindSnapshot,
} from './core/RuntimeSimulationTypes';
import { normalizeSceneName, type NewSceneOptions } from './core/SceneTemplateCatalog';
import { SceneNodeMeta } from './core/SceneNodeMeta';
import type { BatchTransformItem } from './core/commands/BatchTransformCommand';
import type { LayerOrder2DAction } from './core/commands/Reorder2DLayerCommand';
import type { DropPlacement } from './core/commands/ReparentCommand';
import { SetSceneNameCommand } from './core/commands/SetSceneNameCommand';
import type { TransformSnapshot } from './core/commands/SetTransformCommand';
import { AssetLibraryController } from './controllers/AssetLibraryController';
import type { EditorControllerContext } from './controllers/EditorControllerContext';
import { LookDevController } from './controllers/LookDevController';
import { MaterialAssetController } from './controllers/MaterialAssetController';
import { SceneGraphController } from './controllers/SceneGraphController';
import {
  ScenePersistenceController,
  type ImportSceneJsonOptions,
  type OpenLocalSceneResult,
  type SaveSceneAsResult,
  type SaveSceneResult,
} from './controllers/ScenePersistenceController';
import {
  SceneWebPublishController,
  type PublishWebOptions,
} from './controllers/SceneWebPublishController';
import { TimelineController } from './controllers/TimelineController';
import { UI2DController } from './controllers/UI2DController';
import { registerDefaultKeymaps } from './controllers/registerDefaultKeymaps';
import type { RecentFileRecord } from './serialization/AutoSaveStore';
import type { LocalFileHandleLike } from './serialization/LocalSceneFileBridge';
import {
  loadViewportPrefs,
  saveViewportPrefs,
  type ViewportPrefsSnapshot,
} from './serialization/ViewportPrefsStore';
import { PREVIEW_BACKDROP, type PreviewBackdrop } from './viewport/OffscreenPreviewRenderer';
import { ViewportBridge } from './viewport/ViewportBridge';
import { McpManager } from './mcp/McpManager';
import packageJson from '../../package.json';

const GLTF_THUMBNAIL_VERSION = 2;

export class EditorApp {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #history: HistoryManager;
  #keymap: KeymapManager;
  #idMap: EditorObjectIdMap;
  #assetRegistry: AssetRegistry;
  #assetBlobStore: AssetBlobStore;
  #assetFolders: AssetFolderStore;
  #assetImporter: AssetImporter;
  #tasks: BackgroundTaskTracker;
  #nodeMeta: SceneNodeMeta;
  #viewport: ViewportBridge;

  #sceneGraph: SceneGraphController;
  #ui2d: UI2DController;
  #lookDev: LookDevController;
  #materials: MaterialAssetController;
  #assetLibrary: AssetLibraryController;
  #persistence: ScenePersistenceController;
  #webPublish: SceneWebPublishController;
  #timeline: TimelineController;
  #mcp: McpManager;

  #viewportPrefs: ViewportPrefsSnapshot;
  #applyingViewportPrefs: boolean = false;
  #renderingGltfThumbIds: Set<string> = new Set();
  #activeGltfInstantiateCount: number = 0;
  #gltfThumbTimer: ReturnType<typeof setTimeout> | null = null;
  #activeShaderEditorTarget: { assetId: string | null; nodeId: string | null } = {
    assetId: null,
    nodeId: null,
  };
  #eventUnsubscribers: Array<() => void> = [];

  constructor() {
    this.#eventBus = new EditorEventBus();
    this.#state = new EditorState(this.#eventBus);
    this.#history = new HistoryManager(this.#eventBus);
    this.#keymap = new KeymapManager();
    this.#idMap = new EditorObjectIdMap();
    this.#assetRegistry = new AssetRegistry();
    this.#assetBlobStore = new AssetBlobStore();
    this.#assetFolders = new AssetFolderStore(this.#eventBus);
    this.#assetImporter = new AssetImporter(
      this.#assetRegistry,
      this.#assetBlobStore,
      this.#eventBus
    );
    this.#tasks = new BackgroundTaskTracker(this.#eventBus);
    this.#nodeMeta = new SceneNodeMeta();
    this.#assetImporter.setWarningHandler((message) => {
      console.warn(`[Asset] ${message}`);
      this.notify('warn', message, 'Asset');
    });
    this.#viewport = new ViewportBridge(
      this.#eventBus,
      this.#state,
      this.#idMap,
      this.#assetRegistry,
      this.#nodeMeta
    );

    const controllerCtx: EditorControllerContext = {
      eventBus: this.#eventBus,
      state: this.#state,
      history: this.#history,
      idMap: this.#idMap,
      assetRegistry: this.#assetRegistry,
      assetImporter: this.#assetImporter,
      tasks: this.#tasks,
      nodeMeta: this.#nodeMeta,
      viewport: this.#viewport,
      syncAssetUsage: (emitAlways) => this.#syncAssetUsage(emitAlways),
      handleNodeDetached: (node) => this.#handleNodeDetached(node),
      unregisterSubtreeIds: (node, explicitId) => this.#unregisterSubtreeIds(node, explicitId),
      isEffectivelyLocked: (node) => this.#isEffectivelyLocked(node),
    };

    this.#sceneGraph = new SceneGraphController(controllerCtx);
    this.#ui2d = new UI2DController(controllerCtx);
    this.#lookDev = new LookDevController(controllerCtx);
    this.#materials = new MaterialAssetController(controllerCtx);
    this.#assetLibrary = new AssetLibraryController(controllerCtx, this.#assetFolders, {
      applyEnvironmentAsset: (id) => this.applyEnvironmentAsset(id),
      removeObjectsByIds: (ids) => this.#sceneGraph.removeObjectsByIds(ids),
      assignSharedMaterial: (nodeIds, sid) => this.assignSharedMaterial(nodeIds, sid),
      listSharedMaterials: () => this.listSharedMaterials(),
      getSharedMaterialPbrState: (sid) => this.getSharedMaterialPbrState(sid),
      setSharedMaterialPbrState: (sid, patch) => this.setSharedMaterialPbrState(sid, patch),
      getPBRMaterialState: (nid) => this.getPBRMaterialState(nid),
      setPBRMaterialState: (nid, patch) => this.setPBRMaterialState(nid, patch),
      getSprite3DState: (nid) => this.getSprite3DState(nid),
      setSprite3DState: (nid, patch) => this.setSprite3DState(nid, patch),
      getSpriteSheet3DState: (nid) => this.getSpriteSheet3DState(nid),
      setSpriteSheet3DState: (nid, patch) => this.setSpriteSheet3DState(nid, patch),
      getParticleEmitterState: (nid) => this.getParticleEmitterState(nid),
      setParticleEmitterState: (nid, patch) => this.setParticleEmitterState(nid, patch),
      getSprite2DState: (nid) => this.getSprite2DState(nid),
      setSprite2DState: (nid, patch) => this.setSprite2DState(nid, patch),
      getSpriteSheet2DState: (nid) => this.getSpriteSheet2DState(nid),
      setSpriteSheet2DState: (nid, patch) => this.setSpriteSheet2DState(nid, patch),
    });

    this.#persistence = new ScenePersistenceController(controllerCtx, {
      applyEnvironmentInternal: (assetId) => this.#lookDev.applyEnvironmentInternal(assetId),
      applyEnvironmentPreset: (presetId) => this.#lookDev.applyEnvironmentPreset(presetId),
      applyRenderingPreset: (presetId) => this.#lookDev.applyRenderingPreset(presetId),
      applyToneMappingMode: (toneMappingMode) => {
        this.#lookDev.setEnvironmentState({ toneMappingMode });
      },
      applyAAMode: (aaMode) => {
        this.#lookDev.setPostEffectState({ aaMode });
      },
      seedUI2DStarter: () => {
        this.add2DNode(NODE_KIND.TEXT_FIELD_2D);
      },
      seedStarterAnimation: (nodeId) => {
        this.#timeline.updateClipMeta({ duration: 2, loop: true });
        this.#timeline.upsertKeyframe(nodeId, ANIMATION_PROPERTY.POS_Y, 0, 0.5);
        this.#timeline.upsertKeyframe(nodeId, ANIMATION_PROPERTY.POS_Y, 1, 1.35);
        this.#timeline.upsertKeyframe(nodeId, ANIMATION_PROPERTY.POS_Y, 2, 0.5);
        this.#timeline.upsertKeyframe(nodeId, ANIMATION_PROPERTY.ROT_Y, 0, 0);
        this.#timeline.upsertKeyframe(nodeId, ANIMATION_PROPERTY.ROT_Y, 2, 360);
      },
      applyTransformSnapshot: (node, transform) =>
        this.#sceneGraph.applyTransformSnapshot(node, transform),
      getSharedMaterialInfo: (id) => {
        const entry = this.#assetRegistry.get(id);
        const pbr = this.#materials.getSharedMaterialPbrState(id);
        if (!entry || !pbr) return null;
        const previewBackdrop = this.#materials.getSharedMaterialBackdrop(id);
        return {
          id: entry.id,
          name: entry.name,
          pbr,
          ...(previewBackdrop !== PREVIEW_BACKDROP.CHECKER ? { previewBackdrop } : {}),
        };
      },
      restoreSharedMaterial: (material) => {
        this.#materials.createSharedMaterial(
          material.name,
          material.pbr,
          material.id,
          material.previewBackdrop
        );
      },
      exportAnimations: () => this.#timeline.exportClips(),
      restoreAnimations: (animations, activeAnimationId) => {
        this.#timeline.restoreClips(animations, activeAnimationId);
      },
      resetAnimations: () => {
        this.#timeline.reset();
      },
    });
    this.#timeline = new TimelineController(controllerCtx);
    this.#viewport.setOnBeforeRender((dtSec) => {
      this.#timeline.tick(dtSec);
    });

    this.#webPublish = new SceneWebPublishController({
      exportSceneJson: () => this.#persistence.exportSceneJson(),
      getSceneName: () => this.#state.sceneName,
      getCameraPose: () => this.#viewport.getCameraPose(),
      exportAssetForPackage: (assetId) => this.#assetImporter.exportAssetForPackage(assetId),
    });

    this.#viewport.setBatchTransformHandler((items, mergeKey) => {
      if (this.#timeline.isPlaying) {
        this.#timeline.pause();
      }
      this.applyBatchTransform(items, mergeKey, 'gizmo');
    });
    this.#viewport.setGizmoDuplicateHandler(() => this.#sceneGraph.handleGizmoDuplicateForDrag());
    this.#eventUnsubscribers.push(
      this.#viewport.onGizmoDragFeedback((active) => {
        if (!active) {
          this.#sceneGraph.clearAltDragBaseline();
        }
      }),
      this.#eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, ({ selectedIds }) => {
        this.#sceneGraph.handleSelectionChanged(selectedIds);
      })
    );
    this.#viewport.setTextureSourceResolver((assetId) => {
      const acquired = this.#assetImporter.acquireObjectUrl(assetId);
      if (acquired) {
        return { rawUrl: acquired.rawUrl, mimeType: acquired.mimeType };
      }
      if (this.#assetRegistry.get(assetId)) {
        void this.#assetImporter.ensureAssetBuffer(assetId).then((loaded) => {
          if (loaded) {
            this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update', assetId });
          }
        });
      }
      return null;
    });

    this.#viewportPrefs = loadViewportPrefs();
    this.#state.setGizmoMode(this.#viewportPrefs.gizmoMode);
    this.#state.setTransformSpace(this.#viewportPrefs.transformSpace);
    this.#state.setSnapEnabled(this.#viewportPrefs.snapEnabled);
    this.#applySavedViewportPrefs(true);

    registerDefaultKeymaps({
      keymap: this.#keymap,
      history: this.#history,
      state: this.#state,
      idMap: this.#idMap,
      viewport: this.#viewport,
      eventBus: this.#eventBus,
      isEffectivelyLocked: (node) => this.#isEffectivelyLocked(node),
      onDuplicateSelected: () => {
        this.duplicateSelectedObjects();
      },
      onGroupSelected: () => {
        this.groupSelectedObjects();
      },
      onOpenScene: () => {
        this.#eventBus.emit(EDITOR_EVENT.LOCAL_FILE_ACTION_REQUESTED, { action: 'open' });
      },
      onSaveScene: () => {
        this.#eventBus.emit(EDITOR_EVENT.LOCAL_FILE_ACTION_REQUESTED, { action: 'save' });
      },
      onSaveSceneAs: () => {
        this.#eventBus.emit(EDITOR_EVENT.LOCAL_FILE_ACTION_REQUESTED, { action: 'saveAs' });
      },
      onRemoveSelected: () => {
        this.removeSelectedObjects();
      },
      onFocusSelected: () => {
        this.focusSelectedObjects();
      },
      onToggleVisibility: () => {
        this.toggleSelectedVisibility();
      },
      onToggleTimelinePlay: () => {
        if (!this.#timeline.hasAnyKeyframes() && !this.#timeline.isPlaying) return false;
        this.#timeline.togglePlayPause();
        return true;
      },
      onJumpTimelineKey: (direction) => this.#timeline.jumpToAdjacentKeyframe(direction),
      onNudge2D: (dx, dy) => this.#ui2d.nudgeSelectedNodes(dx, dy),
      onReorder2D: (action) => this.#ui2d.reorderNodes(action),
    });
    this.#viewport.setOnCommitTransform2D((nodeId, patch, mergeKey) => {
      this.setTransform2DState(nodeId, patch, mergeKey);
    });
    this.#viewport.setOnCommitBatchTransform2D((entries, mergeKey) => {
      this.setBatchTransform2DState(entries, mergeKey);
    });
    this.#viewport.setOnCommitResizeSprite2D((nodeId, transformPatch, spritePatch, mergeKey) => {
      this.#ui2d.resizeSprite2D(nodeId, transformPatch, spritePatch, mergeKey);
    });
    this.#viewport.setOnDuplicate2DForDrag(
      () => this.#ui2d.duplicateSelectedNodes(0, true).length > 0
    );
    this.#bindViewportPrefsPersistence();
    this.#eventUnsubscribers.push(
      this.#viewport.onReady(() => {
        this.#schedulePendingGltfThumbnails(100);
      }),
      this.#eventBus.on(EDITOR_EVENT.ASSETS_CHANGED, ({ reason }) => {
        if (reason === 'import' || reason === 'reset') {
          this.#schedulePendingGltfThumbnails(200);
        }
      })
    );

    this.#mcp = new McpManager({
      editorVersion: packageJson.version,
      getSceneName: () => this.#state.sceneName,
      host: {
        exportSceneJson: () => this.exportSceneJson(),
        getSelectedIds: () => this.#state.selectedIds,
        setSelection: (ids) => {
          this.#state.setSelection(ids);
        },
        getObjectTransform: (id) => this.getObjectTransform(id),
        setObjectTransform: (id, next) => {
          const prev = this.getObjectTransform(id);
          if (!prev) return false;
          return this.setObjectTransform(id, prev, next);
        },
        getPBRMaterialState: (id) => this.getPBRMaterialState(id),
        setPBRMaterialState: (id, next) => this.setPBRMaterialState(id, next),
        getLightState: (id) => this.getLightState(id),
        setLightState: (id, patch) => this.setLightState(id, patch),
        getCameraState: (id) => this.getCameraState(id),
        getEnvironmentState: () => this.getEnvironmentState(),
        setEnvironmentState: (patch) => this.setEnvironmentState(patch),
        applyEnvironmentPreset: (presetId) => this.applyEnvironmentPreset(presetId),
        getPostEffectState: () => this.getPostEffectState(),
        setPostEffectState: (patch) => this.setPostEffectState(patch),
        applyRenderingPreset: (presetId) => this.applyRenderingPreset(presetId),
        setShadingMode: (mode) => {
          this.setShadingMode(mode);
        },
        listAssets: () => this.#assetRegistry.listByKind(),
        addNode: (kind, parentId) => this.addNode(kind, parentId),
        renameObject: (nodeId, nextName) => this.renameObject(nodeId, nextName),
        removeSelectedObjects: () => {
          this.removeSelectedObjects();
        },
        reparentRelative: (sourceId, targetId, placement, keepWorldTransform) =>
          this.reparentRelative(sourceId, targetId, placement, keepWorldTransform),
        setNodeVisibility: (nodeId, visible) => this.setNodeVisibility(nodeId, visible),
        importAssetFiles: (files) => this.importAssetFiles(files),
        instantiateGltfAsset: (assetId) => this.instantiateGltfAsset(assetId),
        captureViewportScreenshot: (maxWidth) => this.captureViewportScreenshot(maxWidth),
        undo: () => this.#history.undo(),
        redo: () => this.#history.redo(),
      },
    });
  }

  #schedulePendingGltfThumbnails(delayMs: number = 200): void {
    if (this.#gltfThumbTimer !== null) {
      clearTimeout(this.#gltfThumbTimer);
    }
    this.#gltfThumbTimer = setTimeout(() => {
      this.#gltfThumbTimer = null;
      if (this.#activeGltfInstantiateCount > 0) return;
      void this.#renderPendingGltfThumbnails();
    }, delayMs);
  }

  async #renderGltfThumbnail(assetId: string): Promise<boolean> {
    if (!this.#viewport.isReady || this.#renderingGltfThumbIds.has(assetId)) return false;
    const entry = this.#assetRegistry.get(assetId);
    if (!entry || entry.kind !== ASSET_KIND.GLTF) return false;
    const acquired = await this.#assetImporter.acquireObjectUrlAsync(assetId);
    if (!acquired) return false;

    this.#renderingGltfThumbIds.add(assetId);
    try {
      const rendered = await this.#viewport.renderGltfPreview(acquired.taggedUrl);
      if (rendered) {
        await this.#assetImporter.updateAssetThumbnail(
          assetId,
          rendered,
          GLTF_THUMBNAIL_VERSION
        );
        return true;
      }
      return false;
    } finally {
      this.#renderingGltfThumbIds.delete(assetId);
    }
  }

  async #renderPendingGltfThumbnails(): Promise<void> {
    if (!this.#viewport.isReady) return;
    const gltfEntries = this.#assetRegistry.listByKind(ASSET_KIND.GLTF);
    for (let i = 0; i < gltfEntries.length; i += 1) {
      const entry = gltfEntries[i];
      if (this.#renderingGltfThumbIds.has(entry.id)) continue;
      const thumb = entry.metadata?.thumbnailDataUrl;
      const version = entry.metadata?.thumbnailVersion;
      if (
        typeof thumb === 'string' &&
        thumb.startsWith('data:image/jpeg') &&
        version === GLTF_THUMBNAIL_VERSION
      ) {
        continue;
      }
      await this.#renderGltfThumbnail(entry.id);
    }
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

  get lastSavedAt(): number | null {
    return this.#persistence.lastSavedAt;
  }

  get isDirty(): boolean {
    return this.#persistence.isDirty;
  }

  get viewport(): ViewportBridge {
    return this.#viewport;
  }

  get timeline(): TimelineController {
    return this.#timeline;
  }

  get mcp(): McpManager {
    return this.#mcp;
  }

  captureViewportScreenshot(maxWidth: number = 640): Promise<string | null> {
    return this.#viewport.requestScreenshot(maxWidth);
  }

  notify(
    level: EditorNotificationLevel,
    message: string,
    source?: string,
    durationMs?: number
  ): void {
    this.#eventBus.emit(EDITOR_EVENT.NOTIFICATION, {
      level,
      message,
      source,
      durationMs,
    });
  }

  // --- Scene Graph & Transform ---

  addNode(kind: NodeKind, parentId?: string | null): string | null {
    if (is2DNodeKind(kind)) {
      const parentObj = parentId ? this.#idMap.getObject<object>(parentId) : null;
      const parentMeta = parentObj ? this.#viewport.getNodeMetadata(parentObj) : null;
      const valid2DParentId =
        parentId && is2DNodeKind(parentMeta?.nodeKind) ? parentId : null;
      return this.add2DNode(kind, valid2DParentId);
    }
    return this.#sceneGraph.addNode(kind, parentId);
  }

  groupSelectedObjects(): string | null {
    const kind = this.#ui2d.classifySelection();
    if (kind === 'mixed' || kind === 'none') return null;
    if (kind === '2d') return this.#ui2d.groupSelected2DObjects();
    return this.#sceneGraph.groupSelectedObjects();
  }

  resetSelectedTransforms(): boolean {
    return this.#sceneGraph.resetSelectedTransforms();
  }

  removeSelectedObjects(): void {
    this.#sceneGraph.removeSelectedObjects();
  }

  canDropRelative(sourceId: string, targetId: string | null, placement: DropPlacement): boolean {
    return this.#sceneGraph.canDropRelative(sourceId, targetId, placement);
  }

  reparentRelative(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement,
    keepWorldTransform: boolean = true
  ): boolean {
    return this.#sceneGraph.reparentRelative(sourceId, targetId, placement, keepWorldTransform);
  }

  renameObject(nodeId: string, nextName: string): boolean {
    return this.#sceneGraph.renameObject(nodeId, nextName);
  }

  duplicateSelectedObjects(
    offsetX?: number,
    preserveSelectionOnAsync: boolean = false
  ): string[] {
    const selKind = this.#ui2d.classifySelection();
    if (selKind === '2d') {
      return this.#ui2d.duplicateSelectedNodes(offsetX === 0 ? 0 : 20);
    }
    return this.#sceneGraph.duplicateSelectedObjects(offsetX, preserveSelectionOnAsync);
  }

  setNodeVisibility(nodeId: string, visible: boolean): boolean {
    return this.#sceneGraph.setNodeVisibility(nodeId, visible);
  }

  setBatchNodeVisibility(nodeIds: string[], visible: boolean): boolean {
    return this.#sceneGraph.setBatchNodeVisibility(nodeIds, visible);
  }

  toggleSelectedVisibility(): boolean {
    const ids = this.#state.selectedIds;
    if (ids.length === 0) return false;
    let anyVisible = false;
    for (let i = 0; i < ids.length; i += 1) {
      const obj = this.#idMap.getObject(ids[i]);
      if (obj && this.#nodeMeta.getFlags(obj).visible) {
        anyVisible = true;
        break;
      }
    }
    return this.setBatchNodeVisibility(ids, !anyVisible);
  }

  setNodeLocked(nodeId: string, locked: boolean): boolean {
    return this.#sceneGraph.setNodeLocked(nodeId, locked);
  }

  setObjectTransform(
    id: string,
    prev: TransformSnapshot,
    next: TransformSnapshot,
    mergeKey?: string,
    source?: string
  ): boolean {
    return this.#sceneGraph.setObjectTransform(id, prev, next, mergeKey, source);
  }

  applyBatchTransform(items: BatchTransformItem[], mergeKey?: string, source?: string): void {
    this.#sceneGraph.applyBatchTransform(items, mergeKey, source);
  }

  applyBatchTransformUpdates(
    updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }>,
    mergeKey?: string,
    source?: string
  ): void {
    this.#sceneGraph.applyBatchTransformUpdates(updates, mergeKey, source);
  }

  setNodesScaleLocked(nodeIds: string[], locked: boolean): void {
    this.#sceneGraph.setNodesScaleLocked(nodeIds, locked);
  }

  getObjectTransform(id: string): TransformSnapshot | null {
    return this.#sceneGraph.getObjectTransform(id);
  }

  focusSelectedObjects(): void {
    this.#viewport.focusOnSelection();
  }

  beginBackgroundTask(options: BeginTaskOptions): string {
    return this.#tasks.begin(options);
  }

  updateBackgroundTask(taskId: string, patch: UpdateTaskPatch): void {
    this.#tasks.update(taskId, patch);
  }

  endBackgroundTask(taskId: string): void {
    this.#tasks.end(taskId);
  }

  listBackgroundTasks(): EditorTaskSnapshot[] {
    return this.#tasks.list();
  }

  async importAssetFiles(files: ArrayLike<File> | AssetImportSource[]): Promise<AssetEntry[]> {
    const taskId = this.#tasks.begin({
      category: 'asset',
      label: 'Importing assets',
      total: files.length > 0 ? files.length : null,
    });
    try {
      const imported = await this.#assetImporter.importFiles(files, (info) => {
        if (info.phase === 'reading') {
          this.#tasks.update(taskId, {
            label: 'Reading files',
            detail: info.currentName,
            completed: info.completed,
            total: info.total,
          });
        } else if (info.phase === 'unzipping') {
          this.#tasks.update(taskId, {
            label: 'Extracting archive',
            detail: undefined,
            completed: 0,
            total: null,
          });
        } else if (info.phase === 'packing') {
          this.#tasks.update(taskId, {
            label: 'Packing GLTF assets',
            detail: undefined,
            completed: 0,
            total: null,
          });
        } else {
          this.#tasks.update(taskId, {
            label: 'Importing assets',
            detail: info.currentName,
            completed: info.completed,
            total: info.total,
          });
        }
      });
      if (imported.length > 0) {
        this.notify(
          'success',
          imported.length === 1
            ? `Imported "${imported[0].name}"`
            : `Imported ${imported.length} assets`,
          'Assets'
        );
      }
      return imported;
    } finally {
      this.#tasks.end(taskId);
    }
  }

  async instantiateGltfAsset(
    assetId: string,
    worldPosition?: { x: number; y: number; z: number } | null,
    options?: { trackProgress?: boolean }
  ): Promise<string | null> {
    const shouldTrack = options?.trackProgress !== false;
    const entry = shouldTrack ? this.#assetRegistry.get(assetId) : null;
    const taskId = shouldTrack
      ? this.#tasks.begin({
          category: 'scene',
          label: 'Loading GLTF',
          detail: entry?.name,
        })
      : null;
    this.#activeGltfInstantiateCount += 1;
    try {
      return await this.#sceneGraph.instantiateGltfAsset(assetId, worldPosition);
    } finally {
      if (taskId) {
        this.#tasks.end(taskId);
      }
      this.#activeGltfInstantiateCount = Math.max(0, this.#activeGltfInstantiateCount - 1);
      if (this.#activeGltfInstantiateCount === 0) {
        this.#schedulePendingGltfThumbnails(150);
      }
    }
  }

  async instantiateGltfAssetBatch(
    gltfIds: string[],
    basePosition?: { x: number; y: number; z: number } | null,
    spacing: number = 1.5
  ): Promise<string[]> {
    const createdIds: string[] = [];
    const total = gltfIds.length;
    const useBatchTask = total > 1;
    const batchTaskId = useBatchTask
      ? this.#tasks.begin({
          category: 'scene',
          label: 'Loading GLTF',
          completed: 0,
          total,
        })
      : null;

    try {
      for (let i = 0; i < total; i += 1) {
        if (batchTaskId) {
          const entry = this.#assetRegistry.get(gltfIds[i]);
          this.#tasks.update(batchTaskId, {
            detail: entry?.name,
            completed: i,
            total,
          });
        }
        const pos = basePosition
          ? total <= 1
            ? { x: basePosition.x, y: basePosition.y, z: basePosition.z }
            : {
                x: basePosition.x + (i - (total - 1) / 2) * spacing,
                y: basePosition.y,
                z: basePosition.z,
              }
          : null;
        const createdId = await this.instantiateGltfAsset(gltfIds[i], pos, {
          trackProgress: !useBatchTask,
        });
        if (createdId) {
          createdIds.push(createdId);
        }
      }
      if (createdIds.length > 1) {
        this.#state.setSelection(createdIds);
      }
      return createdIds;
    } finally {
      if (batchTaskId) {
        this.#tasks.end(batchTaskId);
      }
    }
  }

  // --- LookDev, Rendering, Simulation & Shaders ---

  applyEnvironmentAsset(hdrAssetId: string | null): boolean {
    return this.#lookDev.applyEnvironmentAsset(hdrAssetId);
  }

  listSharedMaterials(): AssetEntry[] {
    return this.#materials.listSharedMaterials();
  }

  createSharedMaterial(
    name?: string,
    initialPbr?: PBRMaterialSnapshot,
    previewBackdrop?: PreviewBackdrop
  ): AssetEntry {
    return this.#materials.createSharedMaterial(name, initialPbr, undefined, previewBackdrop);
  }

  duplicateSharedMaterial(sharedMaterialId: string): AssetEntry | null {
    const entry = this.assetRegistry.get(sharedMaterialId);
    const pbr = this.#materials.getSharedMaterialPbrState(sharedMaterialId);
    if (!entry || !pbr) return null;
    const backdrop = this.#materials.getSharedMaterialBackdrop(sharedMaterialId);
    return this.#materials.createSharedMaterial(`${entry.name}_Copy`, pbr, undefined, backdrop);
  }

  renameAsset(assetId: string, nextName: string): boolean {
    return this.#assetLibrary.renameAsset(assetId, nextName);
  }

  getNodeSharedMaterialId(nodeId: string): string | null {
    return this.#materials.getNodeSharedMaterialId(nodeId);
  }

  getSharedMaterialPbrState(sharedMaterialId: string): PBRMaterialSnapshot | null {
    return this.#materials.getSharedMaterialPbrState(sharedMaterialId);
  }

  setSharedMaterialPbrState(
    sharedMaterialId: string,
    patch: Partial<PBRMaterialSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#materials.setSharedMaterialPbrState(sharedMaterialId, patch, mergeKey);
  }

  inspectMaterialAsset(sharedMaterialId: string): boolean {
    const pbr = this.#materials.getSharedMaterialPbrState(sharedMaterialId);
    if (!pbr) return false;
    this.#state.setSelectedAsset(sharedMaterialId);
    this.#eventBus.emit(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, { panelId: 'inspector' });
    return true;
  }

  saveNodesMaterialAsShared(nodeIds: string[], name?: string): string | null {
    return this.#materials.saveNodesMaterialAsShared(nodeIds, name);
  }

  assignSharedMaterial(nodeIds: string[], sharedMaterialId: string | null): boolean {
    return this.#materials.assignSharedMaterial(nodeIds, sharedMaterialId);
  }

  getPBRMaterialState(nodeId: string): PBRMaterialSnapshot | null {
    return this.#materials.getPBRMaterialState(nodeId);
  }

  getMaterialName(nodeId: string): string | null {
    return this.#materials.getMaterialName(nodeId);
  }

  getSharedMaterialBackdrop(sharedMaterialId: string): PreviewBackdrop {
    return this.#materials.getSharedMaterialBackdrop(sharedMaterialId);
  }

  setSharedMaterialBackdrop(sharedMaterialId: string, backdrop: PreviewBackdrop): boolean {
    return this.#materials.setSharedMaterialBackdrop(sharedMaterialId, backdrop);
  }

  renderMaterialPreview(
    state: PBRMaterialSnapshot,
    nodeId?: string | null,
    sharedMaterialId?: string | null,
    backdrop?: PreviewBackdrop
  ): Promise<string | null> {
    const sourceNode = nodeId ? this.idMap.getObject(nodeId) ?? null : null;
    const sharedId =
      sharedMaterialId ?? (nodeId ? this.#materials.getNodeSharedMaterialId(nodeId) : null);
    const effectiveBackdrop =
      backdrop ??
      (sharedId ? this.#materials.getSharedMaterialBackdrop(sharedId) : PREVIEW_BACKDROP.CHECKER);
    return this.viewport.renderMaterialPreview(state, sourceNode, effectiveBackdrop).then((dataUrl) => {
      if (dataUrl && sharedId) {
        this.#materials.applySharedMaterialThumbnail(sharedId, dataUrl);
      }
      return dataUrl;
    });
  }

  setPBRMaterialState(
    nodeId: string,
    patch: Partial<PBRMaterialSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#materials.setPBRMaterialState(nodeId, patch, mergeKey);
  }

  setBatchPBRMaterialState(
    nodeIds: string[],
    patch: Partial<PBRMaterialSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#materials.setBatchPBRMaterialState(nodeIds, patch, mergeKey);
  }

  isMeshRenderTarget(nodeId: string): boolean {
    return this.#materials.isMeshRenderTarget(nodeId);
  }

  hasMeshMaterial(nodeId: string): boolean {
    return this.#materials.hasMeshMaterial(nodeId);
  }

  getMeshRenderState(nodeId: string): MeshRenderStateSnapshot | null {
    return this.#materials.getMeshRenderState(nodeId);
  }

  setMeshRenderState(
    nodeId: string,
    patch: Partial<MeshRenderStateSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#materials.setMeshRenderState(nodeId, patch, mergeKey);
  }

  setBatchMeshRenderState(
    nodeIds: string[],
    patch: Partial<MeshRenderStateSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#materials.setBatchMeshRenderState(nodeIds, patch, mergeKey);
  }

  getLightState(nodeId: string): LightSnapshot | null {
    return this.#lookDev.getLightState(nodeId);
  }

  setLightState(nodeId: string, patch: Partial<LightSnapshot>, mergeKey?: string): boolean {
    return this.#lookDev.setLightState(nodeId, patch, mergeKey);
  }

  getEnvironmentState(): EnvironmentSnapshot {
    return this.#lookDev.getEnvironmentState();
  }

  setEnvironmentState(patch: Partial<EnvironmentSnapshot>, mergeKey?: string): boolean {
    return this.#lookDev.setEnvironmentState(patch, mergeKey);
  }

  applyEnvironmentPreset(presetId: string): boolean {
    return this.#lookDev.applyEnvironmentPreset(presetId);
  }

  getPrimaryDirectionalLightId(): string | null {
    return this.#lookDev.getPrimaryDirectionalLightId();
  }

  applyRenderingPreset(presetId: string): boolean {
    return this.#lookDev.applyRenderingPreset(presetId);
  }

  getPostEffectState(): PostEffectSnapshot {
    return this.#lookDev.getPostEffectState();
  }

  setPostEffectState(patch: Partial<PostEffectSnapshot>, mergeKey?: string): boolean {
    return this.#lookDev.setPostEffectState(patch, mergeKey);
  }

  addGeneralPostEffect(kind: GeneralPostEffectKind): string {
    return this.#lookDev.addGeneralPostEffect(kind);
  }

  removeGeneralPostEffect(effectId: string): boolean {
    return this.#lookDev.removeGeneralPostEffect(effectId);
  }

  moveGeneralPostEffect(effectId: string, direction: -1 | 1): boolean {
    return this.#lookDev.moveGeneralPostEffect(effectId, direction);
  }

  reorderGeneralPostEffect(
    sourceId: string,
    targetId: string,
    position: GeneralPostEffectDropPosition
  ): boolean {
    return this.#lookDev.reorderGeneralPostEffect(sourceId, targetId, position);
  }

  toggleGeneralPostEffect(effectId: string, enabled: boolean): boolean {
    return this.#lookDev.toggleGeneralPostEffect(effectId, enabled);
  }

  updateGeneralPostEffectParam(
    effectId: string,
    key: string,
    value: GeneralPostEffectParamValue,
    mergeKey?: string
  ): boolean {
    return this.#lookDev.updateGeneralPostEffectParam(effectId, key, value, mergeKey);
  }

  resetGeneralPostEffect(effectId: string): boolean {
    return this.#lookDev.resetGeneralPostEffect(effectId);
  }

  getCameraState(nodeId: string): CameraSnapshot | null {
    return this.#lookDev.getCameraState(nodeId);
  }

  setCameraState(nodeId: string, patch: Partial<CameraSnapshot>, mergeKey?: string): boolean {
    return this.#lookDev.setCameraState(nodeId, patch, mergeKey);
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

  getViewGizmoStyle(): ViewGizmoStyle {
    return this.#viewport.viewGizmoStyle;
  }

  setViewGizmoStyle(style: ViewGizmoStyle): void {
    this.#viewport.setViewGizmoStyle(style);
  }

  getViewportLayout(): ViewportLayout {
    return this.#viewport.viewportLayout;
  }

  setViewportLayout(layout: ViewportLayout): void {
    this.#viewport.setViewportLayout(layout);
  }

  getPipCameraNodeId(): string | null {
    return this.#viewport.pipCameraNodeId;
  }

  setPipCameraNode(nodeId: string | null): void {
    this.#viewport.setPipCameraNode(nodeId);
  }

  getWindState(): WindSnapshot {
    return this.#lookDev.getWindState();
  }

  setWindState(patch: Partial<WindSnapshot>, mergeKey?: string): boolean {
    return this.#lookDev.setWindState(patch, mergeKey);
  }

  getSprite3DState(nodeId: string): Sprite3DSnapshot | null {
    return this.#lookDev.getSprite3DState(nodeId);
  }

  setSprite3DState(
    nodeId: string,
    patch: Partial<Sprite3DSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#lookDev.setSprite3DState(nodeId, patch, mergeKey);
  }

  getSpriteSheet3DState(nodeId: string): SpriteSheet3DSnapshot | null {
    return this.#lookDev.getSpriteSheet3DState(nodeId);
  }

  setSpriteSheet3DState(
    nodeId: string,
    patch: Partial<SpriteSheet3DSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#lookDev.setSpriteSheet3DState(nodeId, patch, mergeKey);
  }

  controlSpriteSheetPlayback(nodeId: string, action: 'play' | 'pause' | 'stop'): boolean {
    return this.#lookDev.controlSpriteSheetPlayback(nodeId, action);
  }

  getSpriteSheetPlaybackState(nodeId: string): 'play' | 'pause' | 'stop' | null {
    return this.#lookDev.getSpriteSheetPlaybackState(nodeId);
  }

  getTextField3DState(nodeId: string): TextField3DSnapshot | null {
    return this.#lookDev.getTextField3DState(nodeId);
  }

  setTextField3DState(
    nodeId: string,
    patch: Partial<TextField3DSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#lookDev.setTextField3DState(nodeId, patch, mergeKey);
  }

  getTextField3DPixelSize(nodeId: string): number | null {
    return this.#lookDev.getTextField3DPixelSize(nodeId);
  }

  getParticleEmitterState(nodeId: string): ParticleEmitterSnapshot | null {
    return this.#lookDev.getParticleEmitterState(nodeId);
  }

  setParticleEmitterState(
    nodeId: string,
    patch: Partial<ParticleEmitterSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#lookDev.setParticleEmitterState(nodeId, patch, mergeKey);
  }

  applyParticlePreset(nodeId: string, presetId: string): boolean {
    return this.#lookDev.applyParticlePreset(nodeId, presetId);
  }

  controlParticlePlayback(nodeId: string, action: ParticlePlaybackAction): boolean {
    return this.#lookDev.controlParticlePlayback(nodeId, action);
  }

  burstParticleEmitter(nodeId: string, count: number): boolean {
    return this.#lookDev.burstParticleEmitter(nodeId, count);
  }

  getParticlePlaybackState(nodeId: string): boolean | null {
    return this.#lookDev.getParticlePlaybackState(nodeId);
  }

  // --- View2D UI Overlay (v0.0.18) ---

  getRoot2DChildren(): UI2DNodeObject[] {
    return this.#ui2d.getRoot2DChildren();
  }

  getUI2DOverlayVisible(): boolean {
    return this.#ui2d.getOverlayVisible();
  }

  setUI2DOverlayVisible(visible: boolean): void {
    this.#ui2d.setOverlayVisible(visible);
  }

  add2DNode(kind: NodeKind, parentId: string | null = null): string | null {
    return this.#ui2d.addNode(kind, parentId);
  }

  getTransform2DState(nodeId: string): Transform2DSnapshot | null {
    return this.#ui2d.getTransformState(nodeId);
  }

  setTransform2DState(
    nodeId: string,
    patch: Partial<Transform2DSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#ui2d.setTransformState(nodeId, patch, mergeKey);
  }

  setBatchTransform2DState(
    entries: BatchTransform2DPatchEntry[],
    mergeKey?: string
  ): boolean {
    return this.#ui2d.setBatchTransformState(entries, mergeKey);
  }

  getSprite2DState(nodeId: string): Sprite2DSnapshot | null {
    return this.#ui2d.getSpriteState(nodeId);
  }

  setSprite2DState(
    nodeId: string,
    patch: Partial<Sprite2DSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#ui2d.setSpriteState(nodeId, patch, mergeKey);
  }

  getSpriteSheet2DState(nodeId: string): SpriteSheet2DSnapshot | null {
    return this.#ui2d.getSpriteSheetState(nodeId);
  }

  setSpriteSheet2DState(
    nodeId: string,
    patch: Partial<SpriteSheet2DSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#ui2d.setSpriteSheetState(nodeId, patch, mergeKey);
  }

  controlSpriteSheet2DPlayback(nodeId: string, action: 'play' | 'pause' | 'stop'): boolean {
    return this.#ui2d.controlSpriteSheetPlayback(nodeId, action);
  }

  getSpriteSheet2DPlaybackState(nodeId: string): 'play' | 'pause' | 'stop' | null {
    return this.#ui2d.getSpriteSheetPlaybackState(nodeId);
  }

  getTextField2DState(nodeId: string): TextField2DSnapshot | null {
    return this.#ui2d.getTextFieldState(nodeId);
  }

  setTextField2DState(
    nodeId: string,
    patch: Partial<TextField2DSnapshot>,
    mergeKey?: string
  ): boolean {
    return this.#ui2d.setTextFieldState(nodeId, patch, mergeKey);
  }

  reorder2DNodes(action: LayerOrder2DAction, targetIds?: string[]): boolean {
    return this.#ui2d.reorderNodes(action, targetIds);
  }

  getAssetObjectUrl(assetId: string | null): string | null {
    if (!assetId) return null;
    return this.#assetImporter.acquireObjectUrl(assetId)?.rawUrl ?? null;
  }

  async preloadAssetBuffer(assetId: string): Promise<boolean> {
    return this.#assetImporter.ensureAssetBuffer(assetId);
  }

  getCustomShaderState(nodeId: string): CustomShaderSnapshot | null {
    return this.#lookDev.getCustomShaderState(nodeId);
  }

  async compileCustomShader(
    nodeId: string,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    return this.#lookDev.compileCustomShader(nodeId, nextState);
  }

  setCustomShaderUniform(nodeId: string, name: string, value: number | number[]): boolean {
    return this.#lookDev.setCustomShaderUniform(nodeId, name, value);
  }

  getActiveShaderEditorTarget(): { assetId: string | null; nodeId: string | null } {
    return {
      assetId: this.#activeShaderEditorTarget.assetId,
      nodeId: this.#activeShaderEditorTarget.nodeId,
    };
  }

  openShaderEditor(target: { assetId?: string | null; nodeId?: string | null }): void {
    const next = {
      assetId: target.assetId ?? null,
      nodeId: target.nodeId ?? null,
    };
    this.#activeShaderEditorTarget = next;
    this.#eventBus.emit(EDITOR_EVENT.SHADER_EDITOR_OPEN_REQUESTED, next);
  }

  async compileSharedShaderMaterial(
    assetId: string,
    nextShader: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    const existing = this.#materials.getSharedMaterialPbrState(assetId);
    if (!existing) {
      return { ok: false, error: 'Shared shader material asset not found.' };
    }
    const normalized: CustomShaderSnapshot = {
      ...nextShader,
      enabled: true,
    };
    const result = await this.#viewport.validateCustomShaderAsync(assetId, normalized);
    if (!result.ok) {
      return result;
    }
    this.#materials.setSharedMaterialPbrState(assetId, {
      materialType: MATERIAL_TYPE.SHADER,
      customShader: normalized,
    });
    return { ok: true, error: null };
  }

  // --- GLTF Inspection & Asset Maintenance ---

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

  getEmbeddedPbrTextureLabels(nodeId: string): EmbeddedPbrTextureLabels {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#viewport.getEmbeddedPbrTextureLabels(node) : {};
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

  async deleteUnusedAsset(assetId: string): Promise<boolean> {
    return this.#assetLibrary.deleteUnusedAsset(assetId);
  }

  async forceDeleteAsset(assetId: string): Promise<boolean> {
    return this.#assetLibrary.forceDeleteAsset(assetId);
  }

  async purgeUnusedAssets(): Promise<string[]> {
    return this.#assetLibrary.purgeUnusedAssets();
  }

  // --- Virtual Asset Folders & Scene Reference Tracking ---

  listAssetFolders(): AssetFolder[] {
    return this.#assetLibrary.listAssetFolders();
  }

  getAssetFolderPath(folderId: string | null): AssetFolder[] {
    return this.#assetLibrary.getAssetFolderPath(folderId);
  }

  getAssetDescendantFolderIds(folderId: string): Set<string> {
    return this.#assetLibrary.getAssetDescendantFolderIds(folderId);
  }

  getAssetFolderId(assetId: string): string | null {
    return this.#assetLibrary.getAssetFolderId(assetId);
  }

  createAssetFolder(name: string, parentId: string | null = null): AssetFolder {
    return this.#assetLibrary.createAssetFolder(name, parentId);
  }

  renameAssetFolder(folderId: string, nextName: string): boolean {
    return this.#assetLibrary.renameAssetFolder(folderId, nextName);
  }

  moveAssetFolder(folderId: string, nextParentId: string | null): boolean {
    return this.#assetLibrary.moveAssetFolder(folderId, nextParentId);
  }

  deleteAssetFolder(folderId: string): boolean {
    return this.#assetLibrary.deleteAssetFolder(folderId);
  }

  setAssetFolder(assetId: string, folderId: string | null): boolean {
    return this.#assetLibrary.setAssetFolder(assetId, folderId);
  }

  findAssetReferenceNodeIds(assetId: string): string[] {
    return this.#assetLibrary.findAssetReferenceNodeIds(assetId);
  }

  selectAssetReferences(assetId: string): number {
    return this.#assetLibrary.selectAssetReferences(assetId);
  }

  // --- Scene Persistence & Lifecycle ---

  exportSceneJson(): string {
    return this.#persistence.exportSceneJson();
  }

  importSceneJson(rawJson: string, options?: ImportSceneJsonOptions): void {
    this.#persistence.importSceneJson(rawJson, options);
  }

  async importSceneJsonAsync(rawJson: string, options?: ImportSceneJsonOptions): Promise<void> {
    await this.#persistence.importSceneJsonAsync(rawJson, options);
  }

  async exportProjectPackageBlob(): Promise<Blob> {
    return this.#persistence.exportProjectPackageBlob();
  }

  async exportStandaloneHtmlBlob(
    options?: PublishWebOptions
  ): Promise<{ blob: Blob; filename: string; assetCount: number }> {
    return this.#webPublish.exportStandaloneHtmlBlob(options);
  }

  async exportStaticWebBundleZipBlob(
    options?: PublishWebOptions
  ): Promise<{ blob: Blob; filename: string; assetCount: number }> {
    return this.#webPublish.exportStaticWebBundleZipBlob(options);
  }

  async importProjectPackageAsync(buffer: ArrayBuffer, packageName?: string): Promise<void> {
    await this.#persistence.importProjectPackageAsync(buffer, packageName);
  }

  populateDefaultScene(options?: { includeBox?: boolean }): void {
    this.#persistence.populateDefaultScene(options);
  }

  get sceneName(): string {
    return this.#state.sceneName;
  }

  setSceneName(name: string): void {
    const nextName = normalizeSceneName(name);
    const prevName = this.#state.sceneName;
    if (nextName === prevName) return;
    this.#history.execute(new SetSceneNameCommand(this.#state, prevName, nextName));
  }

  get currentFileName(): string | null {
    return this.#persistence.currentFileName;
  }

  get hasLocalFileHandle(): boolean {
    return this.#persistence.hasLocalFileHandle;
  }

  async newScene(options?: Partial<NewSceneOptions>): Promise<void> {
    return this.#persistence.newScene(options);
  }

  async openLocalSceneFile(): Promise<OpenLocalSceneResult> {
    return this.#persistence.openLocalSceneFile();
  }

  async openFromLocalFileHandle(handle: LocalFileHandleLike): Promise<OpenLocalSceneResult> {
    return this.#persistence.openFromLocalFileHandle(handle);
  }

  async enqueueLaunchFileHandle(
    handle: LocalFileHandleLike
  ): Promise<OpenLocalSceneResult | null> {
    return this.#persistence.enqueueLaunchFileHandle(handle);
  }

  async saveScene(): Promise<SaveSceneResult> {
    return this.#persistence.saveScene();
  }

  async saveSceneAs(): Promise<SaveSceneAsResult> {
    return this.#persistence.saveSceneAs();
  }

  async clearLocalFileHandle(): Promise<void> {
    return this.#persistence.clearLocalFileHandle();
  }

  async listRecentFiles(): Promise<RecentFileRecord[]> {
    return this.#persistence.listRecentFiles();
  }

  async removeRecentFile(name: string): Promise<RecentFileRecord[]> {
    return this.#persistence.removeRecentFile(name);
  }

  async clearRecentFiles(): Promise<void> {
    return this.#persistence.clearRecentFiles();
  }

  async saveAutoSnapshot(): Promise<number | null> {
    return this.#persistence.saveAutoSnapshot();
  }

  async restoreAutoSnapshot(): Promise<boolean> {
    return this.#persistence.restoreAutoSnapshot();
  }

  dispose(): void {
    this.#mcp.dispose();
    if (this.#gltfThumbTimer !== null) {
      clearTimeout(this.#gltfThumbTimer);
      this.#gltfThumbTimer = null;
    }
    this.#timeline.dispose();
    this.#persistence.dispose();
    this.#materials.dispose();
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

  // --- Internal Coordination Helpers ---

  #handleNodeDetached(node: object): void {
    this.#viewport.detachLightsForSubtree(node);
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

  #persistViewportPrefs(): void {
    if (this.#applyingViewportPrefs) return;
    saveViewportPrefs(this.#viewportPrefs);
  }

  #applySavedViewportPrefs(includeCameraPose: boolean = false): void {
    this.#applyingViewportPrefs = true;
    try {
      const prefs = this.#viewportPrefs;
      this.#viewport.setShowGrid(prefs.showGrid);
      this.#viewport.setShowAxis(prefs.showAxis);
      this.#viewport.setShowViewCube(prefs.showViewCube);
      this.#viewport.setViewGizmoStyle(prefs.viewGizmoStyle);
      this.#viewport.setShadingMode(prefs.shadingMode);
      this.#viewport.setViewportLayout(prefs.viewportLayout);
      if (includeCameraPose && prefs.cameraPose) {
        this.#viewport.setCameraPose(prefs.cameraPose);
      }
    } finally {
      this.#applyingViewportPrefs = false;
    }
  }

  #bindViewportPrefsPersistence(): void {
    let envThumbTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleEnvThumbRefresh = () => {
      if (envThumbTimer !== null) {
        clearTimeout(envThumbTimer);
      }
      envThumbTimer = setTimeout(() => {
        envThumbTimer = null;
        this.#materials.refreshAllSharedMaterialThumbnails();
      }, 150);
    };

    let cameraPoseTimer: ReturnType<typeof setTimeout> | null = null;
    let cameraPoseDirty = false;
    const flushCameraPose = () => {
      if (cameraPoseTimer !== null) {
        clearTimeout(cameraPoseTimer);
        cameraPoseTimer = null;
      }
      if (!cameraPoseDirty) return;
      cameraPoseDirty = false;
      this.#persistViewportPrefs();
    };
    const scheduleCameraPosePersist = () => {
      cameraPoseDirty = true;
      if (cameraPoseTimer !== null) {
        clearTimeout(cameraPoseTimer);
      }
      cameraPoseTimer = setTimeout(() => {
        cameraPoseTimer = null;
        if (!cameraPoseDirty) return;
        cameraPoseDirty = false;
        this.#persistViewportPrefs();
      }, 300);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', flushCameraPose);
    }

    this.#eventUnsubscribers.push(
      () => {
        if (envThumbTimer !== null) {
          clearTimeout(envThumbTimer);
          envThumbTimer = null;
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('pagehide', flushCameraPose);
        }
        flushCameraPose();
      },
      this.#viewport.onCameraPoseChange((cx, cy, cz, pan, tilt, distance) => {
        const target = this.#viewportPrefs.cameraPose;
        if (target) {
          target.centerX = cx;
          target.centerY = cy;
          target.centerZ = cz;
          target.pan = pan;
          target.tilt = tilt;
          target.distance = distance;
        } else {
          this.#viewportPrefs.cameraPose = {
            centerX: cx,
            centerY: cy,
            centerZ: cz,
            pan,
            tilt,
            distance,
          };
        }
        scheduleCameraPosePersist();
      }),
      this.#eventBus.on(EDITOR_EVENT.SCENE_CHANGED, ({ sceneId }) => {
        if (sceneId === 'editor-scene-1' && this.#viewport.isReady) {
          this.#applySavedViewportPrefs();
        }
        if (this.#viewport.isReady) {
          this.#materials.refreshAllSharedMaterialThumbnails();
        }
      }),
      this.#eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, ({ targetId, property, source }) => {
        if (property === 'environment' || property === 'environmentAsset') {
          scheduleEnvThumbRefresh();
        }
        if (source !== 'timeline' && targetId) {
          this.#timeline.invalidateBasePose(targetId);
          this.#timeline.recordAutoKeyFromPropertyChange(targetId, property, source);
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
        this.#viewportPrefs.viewGizmoStyle = cfg.viewGizmoStyle;
        this.#viewportPrefs.viewportLayout = cfg.layout;
        this.#persistViewportPrefs();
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
}
