import type * as RedGPU from 'redgpu';
import { AssetBlobStore } from './assets/AssetBlobStore';
import { AssetImporter, type AssetImportSource } from './assets/AssetImporter';
import { ASSET_KIND, AssetRegistry, type AssetEntry } from './core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from './core/EditorEventBus';
import { EditorObjectIdMap } from './core/EditorObjectIdMap';
import { EditorState } from './core/EditorState';
import { HistoryManager } from './core/HistoryManager';
import { KeymapManager } from './core/KeymapManager';
import type {
  EmbeddedPbrTextureLabels,
  EnvironmentSnapshot,
  LightSnapshot,
  PBRMaterialSnapshot,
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
import {
  areSprite2DEqual,
  areSpriteSheet2DEqual,
  areTextField2DEqual,
  areTransform2DEqual,
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
  type Sprite2DSnapshot,
  type SpriteSheet2DSnapshot,
  type TextField2DSnapshot,
  type Transform2DSnapshot,
} from './core/UI2DTypes';
import {
  BatchTransform2DCommand,
  type BatchTransform2DItem,
} from './core/commands/BatchTransform2DCommand';
import { SetTransform2DCommand } from './core/commands/SetTransform2DCommand';
import {
  SetSprite2DPropertyCommand,
  SetSpriteSheet2DPropertyCommand,
  SetTextField2DPropertyCommand,
} from './core/commands/SetUI2DPropertyCommand';
import { AddObjectCommand } from './core/commands/AddObjectCommand';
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
import type { DropPlacement } from './core/commands/ReparentCommand';
import type { TransformSnapshot } from './core/commands/SetTransformCommand';
import type { EditorControllerContext } from './controllers/EditorControllerContext';
import { LookDevController } from './controllers/LookDevController';
import { MaterialAssetController } from './controllers/MaterialAssetController';
import { SceneGraphController } from './controllers/SceneGraphController';
import { ScenePersistenceController } from './controllers/ScenePersistenceController';
import { registerDefaultKeymaps } from './controllers/registerDefaultKeymaps';
import { ConsoleLogStore } from './diagnostics/ConsoleLogStore';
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
  #assetImporter: AssetImporter;
  #nodeMeta: SceneNodeMeta;
  #consoleStore: ConsoleLogStore;
  #viewport: ViewportBridge;

  #sceneGraph: SceneGraphController;
  #lookDev: LookDevController;
  #materials: MaterialAssetController;
  #persistence: ScenePersistenceController;

  #viewportPrefs: ViewportPrefsSnapshot;
  #applyingViewportPrefs: boolean = false;
  #renderingGltfThumbIds: Set<string> = new Set();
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
    this.#consoleStore = new ConsoleLogStore(this.#eventBus);
    this.#viewport = new ViewportBridge(
      this.#eventBus,
      this.#state,
      this.#idMap,
      this.#assetRegistry,
      this.#nodeMeta
    );
    this.#viewport.setConsoleStore(this.#consoleStore);

    const controllerCtx: EditorControllerContext = {
      eventBus: this.#eventBus,
      state: this.#state,
      history: this.#history,
      idMap: this.#idMap,
      assetRegistry: this.#assetRegistry,
      assetImporter: this.#assetImporter,
      nodeMeta: this.#nodeMeta,
      consoleStore: this.#consoleStore,
      viewport: this.#viewport,
      syncAssetUsage: (emitAlways) => this.#syncAssetUsage(emitAlways),
      handleNodeDetached: (node) => this.#handleNodeDetached(node),
      unregisterSubtreeIds: (node, explicitId) => this.#unregisterSubtreeIds(node, explicitId),
      isEffectivelyLocked: (node) => this.#isEffectivelyLocked(node),
    };

    this.#sceneGraph = new SceneGraphController(controllerCtx);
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
      if (!acquired) return null;
      return { rawUrl: acquired.rawUrl, mimeType: acquired.mimeType };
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
    });
    this.#viewport.setOnCommitTransform2D((nodeId, patch, mergeKey) => {
      this.setTransform2DState(nodeId, patch, mergeKey);
    });
    this.#viewport.setOnCommitBatchTransform2D((entries, mergeKey) => {
      this.setBatchTransform2DState(entries, mergeKey);
    });
    this.#viewport.setOnCommitSprite2D((nodeId, patch, mergeKey) => {
      this.setSprite2DState(nodeId, patch, mergeKey);
    });
    this.#bindViewportPrefsPersistence();
    this.#eventUnsubscribers.push(
      this.#viewport.onReady(() => {
        void this.#renderPendingGltfThumbnails();
      }),
      this.#eventBus.on(EDITOR_EVENT.ASSETS_CHANGED, ({ reason }) => {
        if (reason === 'import' || reason === 'reset') {
          void this.#renderPendingGltfThumbnails();
        }
      })
    );
  }

  async #renderGltfThumbnail(assetId: string): Promise<boolean> {
    if (!this.#viewport.isReady || this.#renderingGltfThumbIds.has(assetId)) return false;
    const entry = this.#assetRegistry.get(assetId);
    if (!entry || entry.kind !== ASSET_KIND.GLTF) return false;
    const acquired = this.#assetImporter.acquireObjectUrl(assetId);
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

  get consoleStore(): ConsoleLogStore {
    return this.#consoleStore;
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
    return this.#sceneGraph.instantiateGltfAsset(assetId, worldPosition);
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

  clearConsoleLogs(): void {
    this.#consoleStore.clear();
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
    return this.#viewport.ui2d.root2DChildren;
  }

  getUI2DOverlayVisible(): boolean {
    return this.#viewport.ui2d.showOverlay;
  }

  setUI2DOverlayVisible(visible: boolean): void {
    this.#viewport.ui2d.setShowOverlay(visible);
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#state.sceneId,
      property: 'ui2dOverlay',
    });
  }

  add2DNode(kind: NodeKind, parentId: string | null = null): string | null {
    const created = this.#viewport.ui2d.create2DNode(kind);
    if (!created) return null;

    const parentNode = parentId
      ? this.#idMap.getObject<UI2DNodeObject>(parentId) ?? null
      : null;

    const parentContainer = {
      children: [] as UI2DNodeObject[],
      addChild: (child: UI2DNodeObject) => {
        this.#viewport.ui2d.attach2DNode(parentNode, child);
      },
      removeChild: (child: UI2DNodeObject) => {
        this.#viewport.ui2d.detach2DNode(child);
      },
    };

    this.#history.execute(
      new AddObjectCommand<UI2DNodeObject>({
        parent: parentContainer,
        object: created.node,
        objectId: created.id,
        eventBus: this.#eventBus,
        onAttach: () => {
          this.#syncAssetUsage(true);
        },
        onDetach: (detached) => {
          this.#handleNodeDetached(detached);
        },
        onPermanentDiscard: (node, id) => {
          this.#viewport.ui2d.dispose2DSubtree(node);
          this.#unregisterSubtreeIds(node, id);
        },
      })
    );
    this.#state.setSelection([created.id]);
    return created.id;
  }

  getTransform2DState(nodeId: string): Transform2DSnapshot | null {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#viewport.ui2d.getTransform2DState(node);
  }

  setTransform2DState(
    nodeId: string,
    patch: Partial<Transform2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node || this.#isEffectivelyLocked(node)) return false;
    const prev = this.#viewport.ui2d.getTransform2DState(node);
    if (!prev) return false;
    const next = cloneTransform2DSnapshot({ ...prev, ...patch });
    if (areTransform2DEqual(prev, next)) return false;
    this.#history.execute(
      new SetTransform2DCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => this.#viewport.ui2d.applyTransform2DState(target, state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  setBatchTransform2DState(
    entries: BatchTransform2DPatchEntry[],
    mergeKey?: string
  ): boolean {
    const items: BatchTransform2DItem[] = [];
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const node = this.#idMap.getObject<object>(entry.nodeId);
      if (!node || this.#isEffectivelyLocked(node)) continue;
      const prev = this.#viewport.ui2d.getTransform2DState(node);
      if (!prev) continue;
      const next = cloneTransform2DSnapshot({ ...prev, ...entry.patch });
      if (areTransform2DEqual(prev, next)) continue;
      items.push({ node, nodeId: entry.nodeId, prev, next });
    }
    if (items.length === 0) return false;
    this.#history.execute(
      new BatchTransform2DCommand({
        items,
        applyFn: (target, state) => this.#viewport.ui2d.applyTransform2DState(target, state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getSprite2DState(nodeId: string): Sprite2DSnapshot | null {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#viewport.ui2d.getSprite2DState(node);
  }

  setSprite2DState(
    nodeId: string,
    patch: Partial<Sprite2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node || this.#isEffectivelyLocked(node)) return false;
    const prev = this.#viewport.ui2d.getSprite2DState(node);
    if (!prev) return false;
    const next = cloneSprite2DSnapshot({ ...prev, ...patch });
    if (areSprite2DEqual(prev, next)) return false;
    this.#history.execute(
      new SetSprite2DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => {
          const beforeTex = this.#viewport.ui2d.getSprite2DState(target)?.textureAssetId ?? null;
          const ok = this.#viewport.ui2d.applySprite2DState(target, state);
          if (ok && beforeTex !== state.textureAssetId) {
            this.#syncAssetUsage(true);
          }
          return ok;
        },
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getSpriteSheet2DState(nodeId: string): SpriteSheet2DSnapshot | null {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#viewport.ui2d.getSpriteSheet2DState(node);
  }

  setSpriteSheet2DState(
    nodeId: string,
    patch: Partial<SpriteSheet2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node || this.#isEffectivelyLocked(node)) return false;
    const prev = this.#viewport.ui2d.getSpriteSheet2DState(node);
    if (!prev) return false;
    const next = cloneSpriteSheet2DSnapshot({ ...prev, ...patch });
    if (areSpriteSheet2DEqual(prev, next)) return false;
    this.#history.execute(
      new SetSpriteSheet2DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => {
          const beforeTex =
            this.#viewport.ui2d.getSpriteSheet2DState(target)?.textureAssetId ?? null;
          const ok = this.#viewport.ui2d.applySpriteSheet2DState(target, state);
          if (ok && beforeTex !== state.textureAssetId) {
            this.#syncAssetUsage(true);
          }
          return ok;
        },
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  controlSpriteSheet2DPlayback(nodeId: string, action: 'play' | 'pause' | 'stop'): boolean {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node) return false;
    const ok = this.#viewport.ui2d.controlSpriteSheet2DPlayback(node, action);
    if (ok) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'spriteSheet2d',
      });
    }
    return ok;
  }

  getSpriteSheet2DPlaybackState(nodeId: string): 'play' | 'pause' | 'stop' | null {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#viewport.ui2d.getSpriteSheet2DPlaybackState(node);
  }

  getTextField2DState(nodeId: string): TextField2DSnapshot | null {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#viewport.ui2d.getTextField2DState(node);
  }

  setTextField2DState(
    nodeId: string,
    patch: Partial<TextField2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#idMap.getObject<object>(nodeId);
    if (!node || this.#isEffectivelyLocked(node)) return false;
    const prev = this.#viewport.ui2d.getTextField2DState(node);
    if (!prev) return false;
    const next = cloneTextField2DSnapshot({ ...prev, ...patch });
    if (areTextField2DEqual(prev, next)) return false;
    this.#history.execute(
      new SetTextField2DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => this.#viewport.ui2d.applyTextField2DState(target, state),
        eventBus: this.#eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getAssetObjectUrl(assetId: string | null): string | null {
    if (!assetId) return null;
    return this.#assetImporter.acquireObjectUrl(assetId)?.rawUrl ?? null;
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
      this.#viewport.evictTextureCache([assetId]);
      if (this.#state.selectedAssetId === assetId) {
        this.#state.setSelectedAsset(null);
      }
    }
    return deleted;
  }

  // --- Scene Persistence & Lifecycle ---

  exportSceneJson(): string {
    return this.#persistence.exportSceneJson();
  }

  importSceneJson(rawJson: string): void {
    this.#persistence.importSceneJson(rawJson);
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
