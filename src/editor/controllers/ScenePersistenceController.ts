import type * as RedGPU from 'redgpu';
import type { AnimationClip } from '../core/AnimationTypes';
import { ASSET_KIND } from '../core/AssetRegistry';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import {
  createDefaultEnvironmentSnapshot,
  type ToneMappingModeValue,
} from '../core/LookDevTypes';
import {
  DEFAULT_SCENE_NAME,
  SCENE_TEMPLATE_ID,
  getSceneTemplateById,
  resolveNewSceneOptions,
  sanitizeSceneFilename,
  type NewSceneOptions,
} from '../core/SceneTemplateCatalog';
import {
  createDefaultPostEffectSnapshot,
  type AAMode,
} from '../core/RenderDiagnosticsTypes';
import { createDefaultWindSnapshot } from '../core/RuntimeSimulationTypes';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import { AutoSaveStore, type RecentFileRecord } from '../serialization/AutoSaveStore';
import {
  isFileSystemAccessSupported,
  isLocalFileHandleLike,
  isRedgpuPackageFilename,
  openLocalSceneFilePicker,
  readLocalSceneFileHandle,
  saveLocalSceneFilePicker,
  stripSceneFileExtension,
  writeToLocalFileHandle,
  type LocalFileHandleLike,
  type LocalFileWritableData,
  type LocalSceneFileContent,
} from '../serialization/LocalSceneFileBridge';
import {
  arrayBufferToBase64,
  buildStandaloneHtmlBlob,
  buildStaticWebBundleZipBlob,
} from '../serialization/WebProjectExporter';
import type { RuntimeCameraConfig, SerializedScene } from '../serialization/SceneSchema';
import {
  packRedgpuProjectPackage,
  unpackRedgpuProjectPackage,
  type PackableProjectAsset,
} from '../serialization/RedgpuProjectPackage';
import { collectReferencedAssetIdsFromSceneJson } from '../serialization/SceneAssetRefCollector';
import { deserializeScene } from '../serialization/SceneDeserializer';
import { serializeScene } from '../serialization/SceneSerializer';
import type { SerializedSharedMaterial } from '../serialization/SceneSchema';
import type { UI2DNodeObject } from '../viewport/Viewport2DNodeHelper';
import { asSerializableNodeList } from '../viewport/redgpuInternalTypes';
import type { EditorControllerContext } from './EditorControllerContext';
import { SceneNodeHydrator } from './SceneNodeHydrator';

const AUTOSAVE_DEBOUNCE_MS = 1500;

export interface ScenePersistenceDeps {
  applyEnvironmentInternal: (assetId: string | null) => boolean;
  applyEnvironmentPreset: (presetId: string) => boolean;
  applyRenderingPreset: (presetId: string) => boolean;
  applyToneMappingMode?: (mode: ToneMappingModeValue) => void;
  applyAAMode?: (mode: AAMode) => void;
  seedUI2DStarter?: () => void;
  seedStarterAnimation?: (nodeId: string) => void;
  applyTransformSnapshot: (node: TransformSnapshot, transform: TransformSnapshot) => void;
  getSharedMaterialInfo: (id: string) => SerializedSharedMaterial | null;
  restoreSharedMaterial: (material: SerializedSharedMaterial) => void;
  exportAnimations?: () => { animations: AnimationClip[]; activeAnimationId: string };
  restoreAnimations?: (animations: AnimationClip[], activeAnimationId?: string) => void;
  resetAnimations?: () => void;
}

export interface PublishWebOptions {
  autoPlayAnimation?: boolean;
  useCurrentCameraView?: boolean;
  preventUnderFloor?: boolean;
  lockCameraControls?: boolean;
  minDistance?: number;
  maxDistance?: number;
}

export interface ImportSceneJsonOptions {
  fallbackSceneName?: string;
  saveSnapshotAfterRestore?: boolean;
}

export type SaveSceneResult =
  | { status: 'saved-file'; fileName: string }
  | { status: 'saved-autosave' }
  | { status: 'fallback-autosave'; fileName: string; reason: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

export type SaveSceneAsResult =
  | { status: 'saved-file'; fileName: string }
  | { status: 'cancelled' }
  | { status: 'unsupported'; payload: LocalFileWritableData; suggestedName: string }
  | { status: 'error'; message: string };

export type OpenLocalSceneResult =
  | { status: 'opened'; fileName: string }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string };

export class ScenePersistenceController {
  #ctx: EditorControllerContext;
  #deps: ScenePersistenceDeps;
  #hydrator: SceneNodeHydrator;
  #autoSaveStore: AutoSaveStore;
  #autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  #lastSavedAt: number | null = null;
  #localFileHandle: LocalFileHandleLike | null = null;
  #pendingLaunchHandle: LocalFileHandleLike | null = null;
  #isAutoSaveDirty: boolean = false;
  #isFileDirty: boolean = false;
  #isDirty: boolean = false;
  #suppressAutoSave: boolean = false;
  #pendingAsyncRestores: number = 0;
  #pendingSnapshotAfterRestore: boolean = false;
  #unsubscribers: Array<() => void> = [];

  constructor(ctx: EditorControllerContext, deps: ScenePersistenceDeps) {
    this.#ctx = ctx;
    this.#deps = deps;
    this.#hydrator = new SceneNodeHydrator(ctx, {
      applyTransformSnapshot: deps.applyTransformSnapshot,
    });
    this.#autoSaveStore = new AutoSaveStore();
    this.#bindAutoSaveListeners();
  }

  get lastSavedAt(): number | null {
    return this.#lastSavedAt;
  }

  get isDirty(): boolean {
    return this.#isDirty;
  }

  get currentFileName(): string | null {
    return this.#localFileHandle?.name ?? null;
  }

  get hasLocalFileHandle(): boolean {
    return this.#localFileHandle !== null;
  }

  #syncDirty(): void {
    const next = this.#localFileHandle
      ? this.#isFileDirty || this.#isAutoSaveDirty
      : this.#isAutoSaveDirty;
    if (this.#isDirty === next) return;
    this.#isDirty = next;
    this.#ctx.eventBus.emit(EDITOR_EVENT.DIRTY_CHANGED, { isDirty: next });
  }

  #markEdited(): void {
    this.#isAutoSaveDirty = true;
    if (this.#localFileHandle) {
      this.#isFileDirty = true;
    }
    this.#syncDirty();
  }

  #setLocalFileHandle(handle: LocalFileHandleLike | null): void {
    const prevName = this.#localFileHandle?.name ?? null;
    const prevHas = this.#localFileHandle !== null;
    this.#localFileHandle = handle;
    const nextName = handle?.name ?? null;
    const nextHas = handle !== null;
    if (prevName !== nextName || prevHas !== nextHas) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.LOCAL_FILE_CHANGED, {
        fileName: nextName,
        hasHandle: nextHas,
      });
    }
    this.#syncDirty();
  }

  async clearLocalFileHandle(): Promise<void> {
    this.#isFileDirty = false;
    this.#setLocalFileHandle(null);
    await this.#autoSaveStore.clearFileHandle();
  }

  setAutoSaveSuppressed(suppressed: boolean): void {
    this.#suppressAutoSave = suppressed;
  }

  exportSceneJson(): string {
    const children = asSerializableNodeList(this.#ctx.viewport.getUserSceneChildren());
    const exportedAnim = this.#deps.exportAnimations?.();
    const serialized = serializeScene(children, {
      sceneId: this.#ctx.state.sceneId,
      sceneName: this.#ctx.state.sceneName,
      environmentAssetId: this.#ctx.viewport.environmentAssetId,
      environment: this.#ctx.viewport.getEnvironmentState(),
      postEffect: this.#ctx.viewport.getPostEffectState(),
      wind: this.#ctx.viewport.getWindState(),
      animations: exportedAnim?.animations ?? null,
      activeAnimationId: exportedAnim?.activeAnimationId ?? null,
      getNodeId: (node) => this.#ctx.idMap.register(node),
      getNodeMetadata: (node) => this.#ctx.viewport.getNodeMetadata(node),
      getNodeFlags: (node) => this.#ctx.nodeMeta.getFlags(node),
      getAssetInfo: (id) => {
        const entry = this.#ctx.assetRegistry.get(id);
        if (!entry) return null;
        return {
          name: entry.name,
          mimeType:
            typeof entry.metadata?.mimeType === 'string' ? entry.metadata.mimeType : undefined,
        };
      },
      getSharedMaterial: (id) => this.#deps.getSharedMaterialInfo(id),
      listSharedMaterials: () => {
        const entries = this.#ctx.assetRegistry.listByKind(ASSET_KIND.MATERIAL);
        const list: SerializedSharedMaterial[] = [];
        for (let i = 0; i < entries.length; i += 1) {
          const entry = entries[i];
          if (entry.metadata?.shared !== true) continue;
          const info = this.#deps.getSharedMaterialInfo(entry.id);
          if (info) list.push(info);
        }
        return list;
      },
      shouldSkipChild: (node) => this.#ctx.viewport.isGltfInternalSubmesh(node),
      getGltfSubnodeOverrides: (node) => this.#ctx.viewport.getGltfSubnodeOverrides(node),
      root2DChildren: asSerializableNodeList(this.#ctx.viewport.ui2d.root2DChildren),
    });
    return JSON.stringify(serialized, null, 2);
  }

  importSceneJson(rawJson: string, options?: ImportSceneJsonOptions): void {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return;

    const pendingGltfRestores: Array<() => Promise<void>> = [];
    const pendingShaderRestores: Array<() => Promise<void>> = [];
    this.#clearAutoSaveTimer();
    this.#suppressAutoSave = true;
    try {
      this.#clearUserScene();
      let importedSceneName: string | null = null;

      deserializeScene<RedGPU.Display.Mesh>(rawJson, {
        createNode: (params) =>
          this.#hydrator.createImported3DNode(
            params,
            scene,
            pendingGltfRestores,
            pendingShaderRestores
          ),
        attachChild: (parent, child) => {
          if (parent) {
            parent.addChild(child);
          } else {
            scene.addChild(child);
          }
        },
        createNode2D: (params) => {
          const created = this.#ctx.viewport.ui2d.create2DNode(params.nodeKind, {
            id: params.id,
            name: params.name,
            visible: params.visible,
            locked: params.locked,
            transform2D: params.transform2D,
            sprite2D: params.sprite2D,
            spriteSheet2D: params.spriteSheet2D,
            textField2D: params.textField2D,
          });
          return created?.node ?? null;
        },
        attachChild2D: (parent, child) => {
          this.#ctx.viewport.ui2d.attach2DNode(
            (parent as UI2DNodeObject | null) ?? null,
            child as UI2DNodeObject
          );
        },
        restoreSharedMaterial: (material) => {
          this.#deps.restoreSharedMaterial(material);
        },
        applySceneName: (sceneName) => {
          importedSceneName = sceneName;
        },
        applyEnvironment: (environmentAssetId) => {
          if (environmentAssetId) {
            this.#deps.applyEnvironmentInternal(environmentAssetId);
          }
        },
        applyEnvironmentState: (environment) => {
          this.#ctx.viewport.applyEnvironmentState(environment);
        },
        applyPostEffectState: (postEffect) => {
          this.#ctx.viewport.applyPostEffectState(postEffect);
        },
        applyWindState: (wind) => {
          this.#ctx.viewport.applyWindState(wind);
        },
        applyAnimations: (animations, activeAnimationId) => {
          this.#deps.restoreAnimations?.(animations, activeAnimationId);
        },
      });

      const resolvedSceneName =
        importedSceneName ??
        (options?.fallbackSceneName && options.fallbackSceneName.trim().length > 0
          ? options.fallbackSceneName.trim()
          : DEFAULT_SCENE_NAME);
      this.#ctx.state.setSceneName(resolvedSceneName);
      this.#ctx.syncAssetUsage();
      this.#ctx.eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#ctx.state.sceneId });
      this.#ctx.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
      this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
    } finally {
      this.#suppressAutoSave = false;
    }

    this.#runPendingAsyncRestores(
      scene,
      pendingGltfRestores,
      pendingShaderRestores,
      options?.saveSnapshotAfterRestore === true
    );
  }

  #runPendingAsyncRestores(
    scene: RedGPU.Display.Scene,
    pendingGltfRestores: Array<() => Promise<void>>,
    pendingShaderRestores: Array<() => Promise<void>>,
    saveSnapshotAfterRestore: boolean = false
  ): void {
    if (saveSnapshotAfterRestore) {
      this.#pendingSnapshotAfterRestore = true;
    }

    const onRestoreBatchSettled = () => {
      this.#pendingAsyncRestores = Math.max(0, this.#pendingAsyncRestores - 1);
      if (this.#pendingAsyncRestores === 0 && this.#pendingSnapshotAfterRestore) {
        this.#pendingSnapshotAfterRestore = false;
        void this.saveAutoSnapshot();
      }
    };

    if (pendingGltfRestores.length > 0) {
      this.#pendingAsyncRestores += 1;
      void Promise.all(pendingGltfRestores.map((task) => task()))
        .then(() => {
          if (this.#ctx.viewport.scene === scene) {
            this.#ctx.viewport.syncLibraryAssetRefCounts();
            this.#ctx.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
            this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
          }
        })
        .finally(onRestoreBatchSettled);
    }

    if (pendingShaderRestores.length > 0) {
      this.#pendingAsyncRestores += 1;
      void Promise.all(pendingShaderRestores.map((task) => task())).finally(onRestoreBatchSettled);
    }

    if (
      pendingGltfRestores.length === 0 &&
      pendingShaderRestores.length === 0 &&
      this.#pendingSnapshotAfterRestore
    ) {
      this.#pendingSnapshotAfterRestore = false;
      void this.saveAutoSnapshot();
    }
  }

  populateDefaultScene(options?: { includeBox?: boolean }): void {
    this.#hydrator.populateDefaultScene(options);
  }

  async newScene(options?: Partial<NewSceneOptions>): Promise<void> {
    const resolved = options
      ? resolveNewSceneOptions(options)
      : resolveNewSceneOptions({ templateId: SCENE_TEMPLATE_ID.EMPTY_3D });
    const template = getSceneTemplateById(resolved.templateId);

    this.#clearAutoSaveTimer();
    this.#suppressAutoSave = true;
    try {
      await this.#autoSaveStore.clear();
      await this.clearLocalFileHandle();
      this.#deps.resetAnimations?.();
      this.#clearUserScene();
      this.#lastSavedAt = null;
      this.#isAutoSaveDirty = false;
      this.#isFileDirty = false;
      this.#syncDirty();
      this.#ctx.eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: null });

      const scene = this.#ctx.viewport.scene;
      if (scene) {
        const starterNodeId = this.#hydrator.populateTemplateSceneNodes(scene, template, resolved);
        if (options) {
          this.#deps.applyEnvironmentPreset(resolved.environmentPresetId);
          this.#deps.applyRenderingPreset(resolved.renderingPresetId);
          this.#deps.applyToneMappingMode?.(resolved.toneMappingMode);
          this.#deps.applyAAMode?.(resolved.aaMode);
          if (template.includeUI2DStarter) {
            this.#deps.seedUI2DStarter?.();
          }
          if (template.includeStarterAnimation && starterNodeId) {
            this.#deps.seedStarterAnimation?.(starterNodeId);
          }
          this.#ctx.history.clear();
        }
      }

      this.#ctx.state.setSceneName(resolved.sceneName);
      this.#ctx.syncAssetUsage();
      this.#ctx.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
      this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
    } finally {
      this.#suppressAutoSave = false;
    }

    await this.saveAutoSnapshot();
  }

  async saveAutoSnapshot(): Promise<number | null> {
    if (!this.#ctx.viewport.scene || this.#pendingAsyncRestores > 0) return null;
    this.#clearAutoSaveTimer();
    const json = this.exportSceneJson();
    const record = await this.#autoSaveStore.save(json);
    this.#lastSavedAt = record.savedAt;
    this.#isAutoSaveDirty = false;
    this.#syncDirty();
    this.#ctx.eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
    return record.savedAt;
  }

  async exportProjectPackageBlob(): Promise<Blob> {
    const sceneJson = this.exportSceneJson();
    const assetIds = collectReferencedAssetIdsFromSceneJson(sceneJson);
    const packedAssets: PackableProjectAsset[] = [];

    const taskId =
      assetIds.length > 0
        ? this.#ctx.tasks.begin({
            category: 'scene',
            label: 'Packaging .redgpu',
            completed: 0,
            total: assetIds.length,
          })
        : null;

    try {
      for (let i = 0; i < assetIds.length; i += 1) {
        const assetId = assetIds[i];
        const exported = await this.#ctx.assetImporter.exportAssetForPackage(assetId);
        if (exported) {
          packedAssets.push(exported);
        }
        if (taskId) {
          this.#ctx.tasks.update(taskId, {
            completed: i + 1,
            detail: exported?.name,
          });
        }
      }
      return packRedgpuProjectPackage(sceneJson, packedAssets);
    } finally {
      if (taskId) {
        this.#ctx.tasks.end(taskId);
      }
    }
  }

  async #collectWebExportPayload(options?: PublishWebOptions): Promise<{
    sceneName: string;
    sceneJson: string;
    packedAssets: PackableProjectAsset[];
    standaloneBundleSource: string;
    logoBuffer: ArrayBuffer | null;
  }> {
    const rawSceneJson = this.exportSceneJson();
    const sceneJson = this.#injectRuntimeCameraConfig(rawSceneJson, options);
    const assetIds = collectReferencedAssetIdsFromSceneJson(sceneJson);
    const packedAssets: PackableProjectAsset[] = [];

    for (let i = 0; i < assetIds.length; i += 1) {
      const exported = await this.#ctx.assetImporter.exportAssetForPackage(assetIds[i]);
      if (exported) packedAssets.push(exported);
    }

    let standaloneBundleSource = '';
    let logoBuffer: ArrayBuffer | null = null;
    await Promise.all([
      fetch('/runtime/redgpu-standalone-bundle.js', { cache: 'no-store' })
        .then(async (res) => {
          if (res.ok) standaloneBundleSource = await res.text();
        })
        .catch(() => {
          standaloneBundleSource = '// Build standalone runtime via `npm run build:runtime`\n';
        }),
      fetch('/icons/logo-512.webp')
        .then(async (res) => {
          if (!res.ok) return;
          const buf = await res.arrayBuffer();
          if (buf.byteLength > 0) logoBuffer = buf;
        })
        .catch(() => undefined),
    ]);

    return {
      sceneName: this.#ctx.state.sceneName,
      sceneJson,
      packedAssets,
      standaloneBundleSource,
      logoBuffer,
    };
  }

  #injectRuntimeCameraConfig(rawSceneJson: string, options?: PublishWebOptions): string {
    const useCurrentView = options?.useCurrentCameraView ?? true;
    const pose = useCurrentView ? this.#ctx.viewport.getCameraPose() : null;
    const minDistance =
      typeof options?.minDistance === 'number' && Number.isFinite(options.minDistance)
        ? Math.max(0.1, options.minDistance)
        : 0.5;
    const maxDistance =
      typeof options?.maxDistance === 'number' && Number.isFinite(options.maxDistance)
        ? Math.max(minDistance, options.maxDistance)
        : 500;
    const preventUnderFloor = options?.preventUnderFloor ?? true;
    const minTilt = -89;
    const maxTilt = preventUnderFloor ? -2 : 89;

    const rawDistance = pose ? pose.distance : 12;
    const rawTilt = pose ? pose.tilt : -28;
    const runtimeCamera: RuntimeCameraConfig = {
      centerX: pose ? pose.centerX : 0,
      centerY: pose ? pose.centerY : 0,
      centerZ: pose ? pose.centerZ : 0,
      distance: Math.max(minDistance, Math.min(maxDistance, rawDistance)),
      pan: pose ? pose.pan : 35,
      tilt: Math.max(minTilt, Math.min(maxTilt, rawTilt)),
      minDistance,
      maxDistance,
      minTilt,
      maxTilt,
      ...(options?.lockCameraControls ? { lockControls: true } : {}),
    };

    try {
      const parsed = JSON.parse(rawSceneJson) as SerializedScene;
      parsed.runtimeCamera = runtimeCamera;
      return JSON.stringify(parsed);
    } catch {
      return rawSceneJson;
    }
  }

  async exportStandaloneHtmlBlob(
    options?: PublishWebOptions
  ): Promise<{ blob: Blob; filename: string; assetCount: number }> {
    const payload = await this.#collectWebExportPayload(options);
    const logoDataUrl = payload.logoBuffer
      ? `data:image/webp;base64,${arrayBufferToBase64(payload.logoBuffer)}`
      : undefined;

    const blob = buildStandaloneHtmlBlob({
      sceneName: payload.sceneName,
      sceneJson: payload.sceneJson,
      assets: payload.packedAssets,
      standaloneBundleSource: payload.standaloneBundleSource,
      autoPlayAnimation: options?.autoPlayAnimation,
      logoDataUrl,
    });
    const filename = `${sanitizeSceneFilename(payload.sceneName)}.html`;
    return { blob, filename, assetCount: payload.packedAssets.length };
  }

  async exportStaticWebBundleZipBlob(
    options?: PublishWebOptions
  ): Promise<{ blob: Blob; filename: string; assetCount: number }> {
    const payload = await this.#collectWebExportPayload(options);
    const blob = await buildStaticWebBundleZipBlob({
      sceneName: payload.sceneName,
      sceneJson: payload.sceneJson,
      assets: payload.packedAssets,
      standaloneBundleSource: payload.standaloneBundleSource,
      autoPlayAnimation: options?.autoPlayAnimation,
      logoBuffer: payload.logoBuffer,
    });
    const filename = `${sanitizeSceneFilename(payload.sceneName)}-web.zip`;
    return { blob, filename, assetCount: payload.packedAssets.length };
  }

  async importProjectPackageAsync(buffer: ArrayBuffer, packageName?: string): Promise<void> {
    const taskId = this.#ctx.tasks.begin({
      category: 'scene',
      label: 'Opening .redgpu',
      detail: packageName,
    });
    try {
      const unpacked = await unpackRedgpuProjectPackage(buffer, packageName);
      let newlyRestoredCount = 0;
      for (let i = 0; i < unpacked.assets.length; i += 1) {
        const added = await this.#ctx.assetImporter.restoreAssetFromPackage(unpacked.assets[i]);
        if (added) newlyRestoredCount += 1;
      }
      if (newlyRestoredCount > 0) {
        this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'import' });
      }
      await this.importSceneJsonAsync(unpacked.sceneJson, {
        fallbackSceneName: packageName ? stripSceneFileExtension(packageName) : undefined,
        saveSnapshotAfterRestore: true,
      });
    } finally {
      this.#ctx.tasks.end(taskId);
    }
  }

  async saveScene(): Promise<SaveSceneResult> {
    if (!this.#ctx.viewport.scene) {
      return { status: 'error', message: 'Scene is not initialized.' };
    }

    const handle = this.#localFileHandle;
    if (handle) {
      const writeResult = await writeToLocalFileHandle(handle, () =>
        isRedgpuPackageFilename(handle.name)
          ? this.exportProjectPackageBlob()
          : this.exportSceneJson()
      );
      if (writeResult.status === 'ok') {
        this.#isFileDirty = false;
        await this.saveAutoSnapshot();
        return { status: 'saved-file', fileName: handle.name };
      }

      await this.saveAutoSnapshot();
      const reason =
        writeResult.status === 'denied' ? 'Write permission denied' : writeResult.message;
      return { status: 'fallback-autosave', fileName: handle.name, reason };
    }

    if (isFileSystemAccessSupported()) {
      const saveAsResult = await this.saveSceneAs();
      if (saveAsResult.status === 'saved-file') {
        return saveAsResult;
      }
      if (saveAsResult.status === 'cancelled') {
        await this.saveAutoSnapshot();
        return { status: 'cancelled' };
      }
      if (saveAsResult.status === 'error') {
        await this.saveAutoSnapshot();
        return saveAsResult;
      }
    }

    await this.saveAutoSnapshot();
    return { status: 'saved-autosave' };
  }

  async saveSceneAs(): Promise<SaveSceneAsResult> {
    if (!this.#ctx.viewport.scene) {
      return { status: 'error', message: 'Scene is not initialized.' };
    }

    const suggestedName = `${sanitizeSceneFilename(this.#ctx.state.sceneName)}.redgpu`;
    const result = await saveLocalSceneFilePicker(undefined, suggestedName, (chosenName) =>
      isRedgpuPackageFilename(chosenName)
        ? this.exportProjectPackageBlob()
        : this.exportSceneJson()
    );

    if (result.status === 'ok') {
      this.#isFileDirty = false;
      this.#setLocalFileHandle(result.handle);
      await this.#autoSaveStore.saveFileHandle(result.handle);
      await this.#autoSaveStore.saveRecentFile(result.handle.name, result.handle);
      await this.saveAutoSnapshot();
      return { status: 'saved-file', fileName: result.name };
    }

    if (result.status === 'unsupported') {
      const payload = await this.exportProjectPackageBlob();
      await this.saveAutoSnapshot();
      return { status: 'unsupported', payload, suggestedName };
    }

    if (result.status === 'cancelled') {
      return { status: 'cancelled' };
    }

    return { status: 'error', message: result.message };
  }

  async openLocalSceneFile(): Promise<OpenLocalSceneResult> {
    if (!this.#ctx.viewport.scene) {
      return { status: 'error', message: 'Scene is not initialized.' };
    }

    const result = await openLocalSceneFilePicker(undefined);
    if (result.status === 'unsupported') {
      return { status: 'unsupported' };
    }
    if (result.status === 'cancelled') {
      return { status: 'cancelled' };
    }
    if (result.status === 'error') {
      return { status: 'error', message: result.message };
    }

    return this.#loadAndAttachLocalFile(
      result.handle,
      result.format === 'package'
        ? { format: 'package', buffer: result.buffer }
        : { format: 'json', text: result.text }
    );
  }

  async openFromLocalFileHandle(handle: LocalFileHandleLike): Promise<OpenLocalSceneResult> {
    if (!this.#ctx.viewport.scene) {
      return { status: 'error', message: 'Scene is not initialized.' };
    }
    try {
      if (typeof handle.queryPermission === 'function') {
        const state = await handle.queryPermission({ mode: 'read' });
        if (state !== 'granted' && typeof handle.requestPermission === 'function') {
          const requested = await handle.requestPermission({ mode: 'read' });
          if (requested !== 'granted') {
            return { status: 'cancelled' };
          }
        }
      }
      const content = await readLocalSceneFileHandle(handle);
      return await this.#loadAndAttachLocalFile(handle, content);
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async listRecentFiles(): Promise<RecentFileRecord[]> {
    return this.#autoSaveStore.loadRecentFiles();
  }

  async removeRecentFile(name: string): Promise<RecentFileRecord[]> {
    return this.#autoSaveStore.removeRecentFile(name);
  }

  async clearRecentFiles(): Promise<void> {
    await this.#autoSaveStore.clearRecentFiles();
  }

  async #loadAndAttachLocalFile(
    handle: LocalFileHandleLike,
    content: LocalSceneFileContent
  ): Promise<OpenLocalSceneResult> {
    try {
      if (content.format === 'package') {
        await this.importProjectPackageAsync(content.buffer, handle.name);
      } else {
        await this.importSceneJsonAsync(content.text, {
          fallbackSceneName: stripSceneFileExtension(handle.name),
          saveSnapshotAfterRestore: true,
        });
      }
      this.#isFileDirty = false;
      this.#setLocalFileHandle(handle);
      await this.#autoSaveStore.saveFileHandle(handle);
      await this.#autoSaveStore.saveRecentFile(handle.name, handle);
      return { status: 'opened', fileName: handle.name };
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async enqueueLaunchFileHandle(
    handle: LocalFileHandleLike
  ): Promise<OpenLocalSceneResult | null> {
    if (this.#ctx.viewport.scene) {
      return this.openFromLocalFileHandle(handle);
    }
    this.#pendingLaunchHandle = handle;
    return null;
  }

  async restoreAutoSnapshot(): Promise<boolean> {
    if (!this.#ctx.viewport.scene) return false;
    try {
      await this.#ctx.assetImporter.hydrateFromBlobStore();
      if (this.#pendingLaunchHandle) {
        const pending = this.#pendingLaunchHandle;
        this.#pendingLaunchHandle = null;
        const launched = await this.openFromLocalFileHandle(pending);
        if (launched.status === 'opened') {
          return true;
        }
      }
      const [record, storedHandle] = await Promise.all([
        this.#autoSaveStore.load(),
        this.#autoSaveStore.loadFileHandle(),
      ]);
      if (!record) return false;
      const referencedIds = collectReferencedAssetIdsFromSceneJson(record.sceneJson);
      if (referencedIds.length > 0) {
        await this.#ctx.assetImporter.preloadAssetBuffers(referencedIds);
      }
      this.importSceneJson(record.sceneJson);
      this.#lastSavedAt = record.savedAt;
      this.#isAutoSaveDirty = false;
      this.#isFileDirty = false;
      this.#setLocalFileHandle(isLocalFileHandleLike(storedHandle) ? storedHandle : null);
      this.#ctx.eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
      return true;
    } catch {
      return false;
    }
  }

  async importSceneJsonAsync(rawJson: string, options?: ImportSceneJsonOptions): Promise<void> {
    const referencedIds = collectReferencedAssetIdsFromSceneJson(rawJson);
    if (referencedIds.length > 0) {
      await this.#ctx.assetImporter.preloadAssetBuffers(referencedIds);
    }
    this.importSceneJson(rawJson, options);
  }

  dispose(): void {
    this.#clearAutoSaveTimer();
    for (let i = 0; i < this.#unsubscribers.length; i += 1) {
      this.#unsubscribers[i]();
    }
    this.#unsubscribers.length = 0;
  }

  #clearUserScene(): void {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return;

    this.#ctx.history.clear();
    this.#ctx.state.clearSelection();
    this.#ctx.viewport.ui2d.clearAll2DNodes();
    this.#ctx.viewport.setPipCameraNode(null);
    this.#ctx.viewport.applyEnvironmentAsset(null);
    this.#ctx.viewport.applyEnvironmentState(createDefaultEnvironmentSnapshot());
    this.#ctx.viewport.applyPostEffectState(createDefaultPostEffectSnapshot());
    this.#ctx.viewport.applyWindState(createDefaultWindSnapshot());

    this.#ctx.viewport.clearRenderCastingLists();
    const existingChildren = this.#ctx.viewport.getUserSceneChildren();
    for (let i = 0; i < existingChildren.length; i += 1) {
      const child = existingChildren[i];
      if (scene.children.includes(child)) {
        scene.removeChild(child);
      }
      this.#ctx.viewport.releaseMeshAssets(child);
      this.#ctx.unregisterSubtreeIds(child);
    }

    const materialEntries = this.#ctx.assetRegistry.listByKind(ASSET_KIND.MATERIAL);
    for (let i = 0; i < materialEntries.length; i += 1) {
      const entry = materialEntries[i];
      if (entry.metadata?.shared === true) {
        this.#ctx.assetRegistry.remove(entry.id);
      }
    }

    this.#ctx.syncAssetUsage();
  }

  #bindAutoSaveListeners(): void {
    const schedule = () => {
      if (this.#suppressAutoSave || this.#pendingAsyncRestores > 0 || !this.#ctx.viewport.scene) {
        return;
      }
      this.#markEdited();
      this.#clearAutoSaveTimer();
      this.#autoSaveTimer = setTimeout(() => {
        this.#autoSaveTimer = null;
        void this.saveAutoSnapshot();
      }, AUTOSAVE_DEBOUNCE_MS);
    };

    this.#unsubscribers.push(
      this.#ctx.eventBus.on(EDITOR_EVENT.HISTORY_CHANGED, schedule),
      this.#ctx.eventBus.on(EDITOR_EVENT.SCENE_NAME_CHANGED, schedule),
      this.#ctx.eventBus.on(EDITOR_EVENT.HIERARCHY_CHANGED, (payload) => {
        if (payload.reason !== 'reset') {
          schedule();
        }
      }),
      this.#ctx.eventBus.on(EDITOR_EVENT.ASSETS_CHANGED, (payload) => {
        if (payload.reason === 'update') {
          schedule();
        }
      })
    );
  }

  #clearAutoSaveTimer(): void {
    if (this.#autoSaveTimer !== null) {
      clearTimeout(this.#autoSaveTimer);
      this.#autoSaveTimer = null;
    }
  }
}
