import type * as RedGPU from 'redgpu';
import { AssetBlobStore } from './assets/AssetBlobStore';
import { AssetFolderStore, type AssetFolder } from './assets/AssetFolderStore';
import { AssetImporter, type AssetImportSource } from './assets/AssetImporter';
import { ASSET_KIND, AssetRegistry, type AssetEntry } from './core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from './core/EditorEventBus';
import { EditorObjectIdMap } from './core/EditorObjectIdMap';
import { EditorState } from './core/EditorState';
import { HistoryManager } from './core/HistoryManager';
import { KeymapManager } from './core/KeymapManager';
import {
  PBR_TEXTURE_CHANNELS,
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
  ViewportLayout,
} from './core/RenderDiagnosticsTypes';
import type {
  CustomShaderSnapshot,
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
  LakeSnapshot,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
  WindSnapshot,
} from './core/RuntimeSimulationTypes';
import { SceneNodeMeta } from './core/SceneNodeMeta';
import type { BatchTransformItem } from './core/commands/BatchTransformCommand';
import type { LayerOrder2DAction } from './core/commands/Reorder2DLayerCommand';
import type { DropPlacement } from './core/commands/ReparentCommand';
import type { TransformSnapshot } from './core/commands/SetTransformCommand';
import type { EditorControllerContext } from './controllers/EditorControllerContext';
import { LookDevController } from './controllers/LookDevController';
import { MaterialAssetController } from './controllers/MaterialAssetController';
import { SceneGraphController } from './controllers/SceneGraphController';
import { ScenePersistenceController } from './controllers/ScenePersistenceController';
import { UI2DController } from './controllers/UI2DController';
import { registerDefaultKeymaps } from './controllers/registerDefaultKeymaps';
import {
  loadViewportPrefs,
  saveViewportPrefs,
  type ViewportPrefsSnapshot,
} from './serialization/ViewportPrefsStore';
import { PREVIEW_BACKDROP, type PreviewBackdrop } from './viewport/OffscreenPreviewRenderer';
import { ViewportBridge } from './viewport/ViewportBridge';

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
  #nodeMeta: SceneNodeMeta;
  #viewport: ViewportBridge;

  #sceneGraph: SceneGraphController;
  #ui2d: UI2DController;
  #lookDev: LookDevController;
  #materials: MaterialAssetController;
  #persistence: ScenePersistenceController;

  #viewportPrefs: ViewportPrefsSnapshot;
  #applyingViewportPrefs: boolean = false;
  #renderingGltfThumbIds: Set<string> = new Set();
  #activeGltfInstantiateCount: number = 0;
  #gltfThumbTimer: ReturnType<typeof setTimeout> | null = null;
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
    this.#nodeMeta = new SceneNodeMeta();
    this.#assetImporter.setWarningHandler((message) => {
      console.warn(`[Asset] ${message}`);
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

    this.#persistence = new ScenePersistenceController(controllerCtx, {
      applyEnvironmentInternal: (assetId) => this.#lookDev.applyEnvironmentInternal(assetId),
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
    });

    this.#viewport.setBatchTransformHandler((items, mergeKey) => {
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
      onSaveSnapshot: () => {
        void this.saveAutoSnapshot();
      },
      onRemoveSelected: () => {
        this.removeSelectedObjects();
      },
      onFocusSelected: () => {
        this.focusSelectedObjects();
      },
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

  get viewport(): ViewportBridge {
    return this.#viewport;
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

  async importAssetFiles(files: ArrayLike<File> | AssetImportSource[]): Promise<AssetEntry[]> {
    return this.#assetImporter.importFiles(files);
  }

  async instantiateGltfAsset(
    assetId: string,
    worldPosition?: { x: number; y: number; z: number } | null
  ): Promise<string | null> {
    this.#activeGltfInstantiateCount += 1;
    try {
      return await this.#sceneGraph.instantiateGltfAsset(assetId, worldPosition);
    } finally {
      this.#activeGltfInstantiateCount = Math.max(0, this.#activeGltfInstantiateCount - 1);
      if (this.#activeGltfInstantiateCount === 0) {
        this.#schedulePendingGltfThumbnails(150);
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
    const entry = this.assetRegistry.get(assetId);
    if (!entry) return false;
    const trimmed = nextName.trim();
    if (!trimmed || trimmed === entry.name) return false;
    entry.name = trimmed;
    void this.#assetImporter.updateAssetName(assetId, trimmed);
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update', assetId });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: assetId,
      property: 'name',
      source: 'assetBrowser',
    });
    return true;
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

  getLakeState(nodeId: string): LakeSnapshot | null {
    return this.#lookDev.getLakeState(nodeId);
  }

  setLakeState(nodeId: string, patch: Partial<LakeSnapshot>, mergeKey?: string): boolean {
    return this.#lookDev.setLakeState(nodeId, patch, mergeKey);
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
    const deleted = await this.#assetImporter.deleteUnusedAsset(assetId);
    if (deleted) {
      this.#assetFolders.removeAssetMapping(assetId);
      this.#viewport.evictTextureCache([assetId]);
      if (this.#state.selectedAssetId === assetId) {
        this.#state.setSelectedAsset(null);
      }
    }
    return deleted;
  }

  async forceDeleteAsset(assetId: string): Promise<boolean> {
    const entry = this.#assetRegistry.get(assetId);
    if (!entry) return false;

    if (entry.refCount > 0) {
      if (entry.kind === ASSET_KIND.HDR) {
        if (this.#viewport.environmentAssetId === assetId) {
          this.applyEnvironmentAsset(null);
        }
      } else if (entry.kind === ASSET_KIND.GLTF) {
        const refIds = this.findAssetReferenceNodeIds(assetId);
        if (refIds.length > 0) {
          this.#sceneGraph.removeObjectsByIds(refIds);
        }
      } else if (entry.kind === ASSET_KIND.MATERIAL) {
        const refIds = this.findAssetReferenceNodeIds(assetId);
        if (refIds.length > 0) {
          this.assignSharedMaterial(refIds, null);
        }
      } else if (entry.kind === ASSET_KIND.TEXTURE) {
        const sharedMaterials = this.listSharedMaterials();
        for (let i = 0; i < sharedMaterials.length; i += 1) {
          const shared = sharedMaterials[i];
          const pbr = this.getSharedMaterialPbrState(shared.id);
          if (!pbr) continue;
          const patch: Partial<PBRMaterialSnapshot> = {};
          let dirty = false;
          for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
            const ch = PBR_TEXTURE_CHANNELS[c];
            if (pbr[ch] === assetId) {
              patch[ch] = null;
              dirty = true;
            }
          }
          if (dirty) {
            this.setSharedMaterialPbrState(shared.id, patch);
          }
        }

        const refIds = this.findAssetReferenceNodeIds(assetId);
        for (let i = 0; i < refIds.length; i += 1) {
          const nodeId = refIds[i];
          const pbr = this.getPBRMaterialState(nodeId);
          if (pbr) {
            const patch: Partial<PBRMaterialSnapshot> = {};
            let dirty = false;
            for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
              const ch = PBR_TEXTURE_CHANNELS[c];
              if (pbr[ch] === assetId) {
                patch[ch] = null;
                dirty = true;
              }
            }
            if (dirty) {
              this.setPBRMaterialState(nodeId, patch);
            }
          }
          const sp3d = this.getSprite3DState(nodeId);
          if (sp3d && sp3d.textureAssetId === assetId) {
            this.setSprite3DState(nodeId, { textureAssetId: null });
          }
          const ss3d = this.getSpriteSheet3DState(nodeId);
          if (ss3d && ss3d.textureAssetId === assetId) {
            this.setSpriteSheet3DState(nodeId, { textureAssetId: null });
          }
          const particle = this.getParticleEmitterState(nodeId);
          if (particle && particle.textureAssetId === assetId) {
            this.setParticleEmitterState(nodeId, { textureAssetId: null });
          }
          const sp2d = this.getSprite2DState(nodeId);
          if (sp2d && sp2d.textureAssetId === assetId) {
            this.setSprite2DState(nodeId, { textureAssetId: null });
          }
          const ss2d = this.getSpriteSheet2DState(nodeId);
          if (ss2d && ss2d.textureAssetId === assetId) {
            this.setSpriteSheet2DState(nodeId, { textureAssetId: null });
          }
        }
      }

      this.#viewport.syncLibraryAssetRefCounts();
      if ((this.#assetRegistry.get(assetId)?.refCount ?? 0) > 0) {
        this.#assetRegistry.setRefCount(assetId, 0);
      }
    }

    return this.deleteUnusedAsset(assetId);
  }

  async purgeUnusedAssets(): Promise<string[]> {
    const purgedIds = await this.#assetImporter.purgeUnusedIds();
    if (purgedIds.length > 0) {
      for (let i = 0; i < purgedIds.length; i += 1) {
        this.#assetFolders.removeAssetMapping(purgedIds[i]);
      }
      this.#viewport.evictTextureCache(purgedIds);
      if (this.#state.selectedAssetId && purgedIds.includes(this.#state.selectedAssetId)) {
        this.#state.setSelectedAsset(null);
      }
    }
    return purgedIds;
  }

  // --- Virtual Asset Folders & Scene Reference Tracking ---

  listAssetFolders(): AssetFolder[] {
    return this.#assetFolders.listFolders();
  }

  getAssetFolderPath(folderId: string | null): AssetFolder[] {
    return this.#assetFolders.getFolderPath(folderId);
  }

  getAssetDescendantFolderIds(folderId: string): Set<string> {
    return this.#assetFolders.getDescendantFolderIds(folderId);
  }

  getAssetFolderId(assetId: string): string | null {
    return this.#assetFolders.getAssetFolderId(assetId);
  }

  createAssetFolder(name: string, parentId: string | null = null): AssetFolder {
    return this.#assetFolders.createFolder(name, parentId);
  }

  renameAssetFolder(folderId: string, nextName: string): boolean {
    return this.#assetFolders.renameFolder(folderId, nextName);
  }

  moveAssetFolder(folderId: string, nextParentId: string | null): boolean {
    return this.#assetFolders.moveFolder(folderId, nextParentId);
  }

  deleteAssetFolder(folderId: string): boolean {
    return this.#assetFolders.deleteFolder(folderId);
  }

  setAssetFolder(assetId: string, folderId: string | null): boolean {
    const changed = this.#assetFolders.setAssetFolder(assetId, folderId);
    if (changed) {
      void this.#assetImporter.updateAssetFolder(assetId, folderId);
    }
    return changed;
  }

  findAssetReferenceNodeIds(assetId: string): string[] {
    return this.#viewport.findAssetReferenceNodeIds(assetId);
  }

  selectAssetReferences(assetId: string): number {
    const nodeIds = this.#viewport.findAssetReferenceNodeIds(assetId);
    if (nodeIds.length > 0) {
      this.#state.setSelection(nodeIds);
      this.#eventBus.emit(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, { panelId: 'hierarchy' });
      return nodeIds.length;
    }
    if (this.#viewport.environmentAssetId === assetId) {
      this.#eventBus.emit(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, { panelId: 'environment' });
      return 1;
    }
    return 0;
  }

  // --- Scene Persistence & Lifecycle ---

  exportSceneJson(): string {
    return this.#persistence.exportSceneJson();
  }

  importSceneJson(rawJson: string): void {
    this.#persistence.importSceneJson(rawJson);
  }

  async importSceneJsonAsync(rawJson: string): Promise<void> {
    await this.#persistence.importSceneJsonAsync(rawJson);
  }

  populateDefaultScene(options?: { includeBox?: boolean }): void {
    this.#persistence.populateDefaultScene(options);
  }

  async newScene(): Promise<void> {
    return this.#persistence.newScene();
  }

  async saveAutoSnapshot(): Promise<number | null> {
    return this.#persistence.saveAutoSnapshot();
  }

  async restoreAutoSnapshot(): Promise<boolean> {
    return this.#persistence.restoreAutoSnapshot();
  }

  dispose(): void {
    if (this.#gltfThumbTimer !== null) {
      clearTimeout(this.#gltfThumbTimer);
      this.#gltfThumbTimer = null;
    }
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
      this.#eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, ({ property }) => {
        if (property === 'environment' || property === 'environmentAsset') {
          scheduleEnvThumbRefresh();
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
