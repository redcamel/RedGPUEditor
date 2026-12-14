import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../core/AssetRegistry';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import {
  PBR_TEXTURE_CHANNELS,
  createDefaultEnvironmentSnapshot,
  isExternalTextureAssetId,
} from '../core/LookDevTypes';
import {
  NODE_KIND,
  type MeshRenderStateSnapshot,
  type NodeKind,
} from '../core/PrimitiveTypes';
import { createDefaultPostEffectSnapshot } from '../core/RenderDiagnosticsTypes';
import {
  createDefaultWindSnapshot,
  type GltfSubnodeOverride,
} from '../core/RuntimeSimulationTypes';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import { AutoSaveStore } from '../serialization/AutoSaveStore';
import {
  deserializeScene,
  type DeserializedNodeFactory,
} from '../serialization/SceneDeserializer';
import { serializeScene } from '../serialization/SceneSerializer';
import type { SerializedSharedMaterial } from '../serialization/SceneSchema';
import type { ViewportBridge } from '../viewport/ViewportBridge';
import type { UI2DNodeObject } from '../viewport/Viewport2DNodeHelper';
import { asSerializableNodeList } from '../viewport/redgpuInternalTypes';
import type { EditorControllerContext } from './EditorControllerContext';

const AUTOSAVE_DEBOUNCE_MS = 1500;

export function collectReferencedAssetIdsFromSceneJson(rawJson: string): string[] {
  const ids = new Set<string>();
  const addId = (value: unknown): void => {
    if (typeof value === 'string' && value.length > 0) {
      ids.add(value);
    }
  };
  const addTextureId = (value: unknown): void => {
    if (typeof value === 'string' && isExternalTextureAssetId(value)) {
      ids.add(value);
    }
  };
  const walkPbr = (pbr: unknown): void => {
    if (!pbr || typeof pbr !== 'object') return;
    const rec = pbr as Record<string, unknown>;
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      addTextureId(rec[PBR_TEXTURE_CHANNELS[i]]);
    }
    const customShader = rec.customShader as { uniforms?: unknown } | undefined;
    if (customShader && Array.isArray(customShader.uniforms)) {
      for (let i = 0; i < customShader.uniforms.length; i += 1) {
        const entry = customShader.uniforms[i] as { kind?: unknown; value?: unknown } | undefined;
        if (entry && entry.kind === 'texture') {
          addTextureId(entry.value);
        }
      }
    }
  };
  const walkObject = (obj: unknown): void => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i += 1) {
        walkObject(obj[i]);
      }
      return;
    }
    const rec = obj as Record<string, unknown>;
    addId(rec.modelAssetId);
    addTextureId(rec.textureAssetId);
    if (rec.pbr && typeof rec.pbr === 'object') {
      walkPbr(rec.pbr);
    }
    if (rec.gltfSubnodeOverrides && typeof rec.gltfSubnodeOverrides === 'object') {
      const overrides = Object.values(rec.gltfSubnodeOverrides as Record<string, unknown>);
      for (let i = 0; i < overrides.length; i += 1) {
        walkObject(overrides[i]);
      }
    }
    if (Array.isArray(rec.children)) walkObject(rec.children);
    if (rec.sprite && typeof rec.sprite === 'object') walkObject(rec.sprite);
    if (rec.spriteSheet && typeof rec.spriteSheet === 'object') walkObject(rec.spriteSheet);
    if (rec.particle && typeof rec.particle === 'object') walkObject(rec.particle);
    if (rec.sprite2D && typeof rec.sprite2D === 'object') walkObject(rec.sprite2D);
    if (rec.spriteSheet2D && typeof rec.spriteSheet2D === 'object') {
      walkObject(rec.spriteSheet2D);
    }
  };

  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return [];
    addId(parsed.environmentAssetId);

    const assets = parsed.assets as Record<string, unknown> | undefined;
    if (assets && typeof assets === 'object') {
      if (assets.textures && typeof assets.textures === 'object') {
        const texKeys = Object.keys(assets.textures as Record<string, unknown>);
        for (let i = 0; i < texKeys.length; i += 1) {
          addTextureId(texKeys[i]);
        }
      }
      if (assets.gltfModels && typeof assets.gltfModels === 'object') {
        const gltfKeys = Object.keys(assets.gltfModels as Record<string, unknown>);
        for (let i = 0; i < gltfKeys.length; i += 1) {
          addId(gltfKeys[i]);
        }
      }
      if (assets.materials && typeof assets.materials === 'object') {
        walkObject(Object.values(assets.materials as Record<string, unknown>));
      }
    }

    if (parsed.sharedMaterials && typeof parsed.sharedMaterials === 'object') {
      walkObject(Object.values(parsed.sharedMaterials as Record<string, unknown>));
    }
    walkObject(parsed.nodes);
    walkObject(parsed.ui2dNodes);
  } catch {
    return [];
  }
  return Array.from(ids);
}

export interface ScenePersistenceDeps {
  applyEnvironmentInternal: (assetId: string | null) => boolean;
  applyTransformSnapshot: (node: TransformSnapshot, transform: TransformSnapshot) => void;
  getSharedMaterialInfo: (id: string) => SerializedSharedMaterial | null;
  restoreSharedMaterial: (material: SerializedSharedMaterial) => void;
}

export class ScenePersistenceController {
  #ctx: EditorControllerContext;
  #deps: ScenePersistenceDeps;
  #autoSaveStore: AutoSaveStore;
  #autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  #lastSavedAt: number | null = null;
  #isDirty: boolean = false;
  #suppressAutoSave: boolean = false;
  #pendingAsyncRestores: number = 0;
  #unsubscribers: Array<() => void> = [];

  constructor(ctx: EditorControllerContext, deps: ScenePersistenceDeps) {
    this.#ctx = ctx;
    this.#deps = deps;
    this.#autoSaveStore = new AutoSaveStore();
    this.#bindAutoSaveListeners();
  }

  get lastSavedAt(): number | null {
    return this.#lastSavedAt;
  }

  get isDirty(): boolean {
    return this.#isDirty;
  }

  #setDirty(next: boolean): void {
    if (this.#isDirty === next) return;
    this.#isDirty = next;
    this.#ctx.eventBus.emit(EDITOR_EVENT.DIRTY_CHANGED, { isDirty: next });
  }

  setAutoSaveSuppressed(suppressed: boolean): void {
    this.#suppressAutoSave = suppressed;
  }

  exportSceneJson(): string {
    const children = asSerializableNodeList(this.#ctx.viewport.getUserSceneChildren());
    const serialized = serializeScene(children, {
      sceneId: this.#ctx.state.sceneId,
      environmentAssetId: this.#ctx.viewport.environmentAssetId,
      environment: this.#ctx.viewport.getEnvironmentState(),
      postEffect: this.#ctx.viewport.getPostEffectState(),
      wind: this.#ctx.viewport.getWindState(),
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

  importSceneJson(rawJson: string): void {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return;

    const pendingGltfRestores: Array<() => Promise<void>> = [];
    const pendingShaderRestores: Array<() => Promise<void>> = [];
    this.#clearAutoSaveTimer();
    this.#suppressAutoSave = true;
    try {
      this.#clearUserScene();

      deserializeScene<RedGPU.Display.Mesh>(rawJson, {
        createNode: (params) =>
          this.#createImported3DNode(params, scene, pendingGltfRestores, pendingShaderRestores),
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
      });

      this.#ctx.syncAssetUsage();
      this.#ctx.eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#ctx.state.sceneId });
      this.#ctx.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
      this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
    } finally {
      this.#suppressAutoSave = false;
    }

    this.#runPendingAsyncRestores(scene, pendingGltfRestores, pendingShaderRestores);
  }

  #createImported3DNode(
    params: Parameters<DeserializedNodeFactory<RedGPU.Display.Mesh>['createNode']>[0],
    scene: RedGPU.Display.Scene,
    pendingGltfRestores: Array<() => Promise<void>>,
    pendingShaderRestores: Array<() => Promise<void>>
  ): RedGPU.Display.Mesh | null {
    const {
      id,
      name,
      nodeKind,
      visible,
      locked,
      scaleLocked,
      transform,
      primitiveKind,
      colorHex,
      pbr,
      sharedMaterialId,
      light,
      camera,
      sprite,
      spriteSheet,
      textField,
      particle,
      customShader,
      meshRenderState,
      modelAssetId,
      gltfSubnodeOverrides,
    } = params;
    const resolvedKind: NodeKind = nodeKind ?? primitiveKind ?? NODE_KIND.BOX;
    if (resolvedKind === NODE_KIND.GLTF_MODEL && modelAssetId) {
      const groupContainer = this.#ctx.viewport.createSceneNode(NODE_KIND.GROUP, {
        id,
        name,
        visible,
        locked,
        scaleLocked,
      });
      if (!groupContainer) return null;
      this.#deps.applyTransformSnapshot(groupContainer.node, transform);
      pendingGltfRestores.push(async () => {
        await this.#replacePlaceholderWithGltfAsync(
          groupContainer.node,
          id,
          name,
          modelAssetId,
          transform,
          visible,
          locked,
          scaleLocked,
          meshRenderState,
          gltfSubnodeOverrides
        );
      });
      return groupContainer.node;
    }

    const created = this.#ctx.viewport.createSceneNode(resolvedKind, {
      id,
      name,
      colorHex,
      visible,
      locked,
      scaleLocked,
      sharedMaterialId,
      pbrState: pbr,
      lightState: light,
      cameraState: camera,
      spriteState: sprite,
      spriteSheetState: spriteSheet,
      textFieldState: textField,
      particleState: particle,
      customShaderState: customShader,
      meshRenderState,
    });
    if (!created) return null;
    this.#deps.applyTransformSnapshot(created.node, transform);
    if (customShader?.enabled) {
      pendingShaderRestores.push(async () => {
        if (this.#ctx.viewport.scene === scene) {
          await this.#ctx.viewport.applyCustomShaderStateAsync(created.node, customShader);
        }
      });
    }
    return created.node;
  }

  #runPendingAsyncRestores(
    scene: RedGPU.Display.Scene,
    pendingGltfRestores: Array<() => Promise<void>>,
    pendingShaderRestores: Array<() => Promise<void>>
  ): void {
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
        .finally(() => {
          this.#pendingAsyncRestores = Math.max(0, this.#pendingAsyncRestores - 1);
        });
    }

    if (pendingShaderRestores.length > 0) {
      this.#pendingAsyncRestores += 1;
      void Promise.all(pendingShaderRestores.map((task) => task())).finally(() => {
        this.#pendingAsyncRestores = Math.max(0, this.#pendingAsyncRestores - 1);
      });
    }
  }

  populateDefaultScene(options?: { includeBox?: boolean }): void {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return;

    const dirCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.DIRECTIONAL_LIGHT, {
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
      const boxCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.BOX, {
        name: 'Box_1',
      });
      if (boxCreated) {
        scene.addChild(boxCreated.node);
        this.#ctx.state.setSelection([boxCreated.id]);
      }
    }

    this.#ctx.syncAssetUsage();
    this.#ctx.eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#ctx.state.sceneId });
    this.#ctx.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
    this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
  }

  async newScene(): Promise<void> {
    this.#clearAutoSaveTimer();
    this.#suppressAutoSave = true;
    try {
      this.#clearUserScene();
      await this.#autoSaveStore.clear();
      this.#lastSavedAt = null;
      this.#setDirty(false);
      this.#ctx.eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: null });
      this.populateDefaultScene({ includeBox: false });
    } finally {
      this.#suppressAutoSave = false;
    }
  }

  async saveAutoSnapshot(): Promise<number | null> {
    if (!this.#ctx.viewport.scene || this.#pendingAsyncRestores > 0) return null;
    this.#clearAutoSaveTimer();
    const json = this.exportSceneJson();
    const record = await this.#autoSaveStore.save(json);
    this.#lastSavedAt = record.savedAt;
    this.#setDirty(false);
    this.#ctx.eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
    return record.savedAt;
  }

  async restoreAutoSnapshot(): Promise<boolean> {
    if (!this.#ctx.viewport.scene) return false;
    try {
      await this.#ctx.assetImporter.hydrateFromBlobStore();
      const record = await this.#autoSaveStore.load();
      if (!record) return false;
      const referencedIds = collectReferencedAssetIdsFromSceneJson(record.sceneJson);
      if (referencedIds.length > 0) {
        await this.#ctx.assetImporter.preloadAssetBuffers(referencedIds);
      }
      this.importSceneJson(record.sceneJson);
      this.#lastSavedAt = record.savedAt;
      this.#setDirty(false);
      this.#ctx.eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
      return true;
    } catch {
      return false;
    }
  }

  async importSceneJsonAsync(rawJson: string): Promise<void> {
    const referencedIds = collectReferencedAssetIdsFromSceneJson(rawJson);
    if (referencedIds.length > 0) {
      await this.#ctx.assetImporter.preloadAssetBuffers(referencedIds);
    }
    this.importSceneJson(rawJson);
  }

  dispose(): void {
    this.#clearAutoSaveTimer();
    for (let i = 0; i < this.#unsubscribers.length; i += 1) {
      this.#unsubscribers[i]();
    }
    this.#unsubscribers.length = 0;
  }

  async #replacePlaceholderWithGltfAsync(
    placeholder: RedGPU.Display.Mesh,
    id: string,
    name: string,
    modelAssetId: string,
    transform: TransformSnapshot,
    visible: boolean,
    locked: boolean,
    scaleLocked: boolean,
    meshRenderState?: Partial<MeshRenderStateSnapshot>,
    gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>
  ): Promise<void> {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return;
    const acquired = await this.#ctx.assetImporter.acquireObjectUrlAsync(modelAssetId);
    if (!acquired) return;
    const initialParent = this.#ctx.viewport.findParentContainer(placeholder);
    if (!initialParent) return;

    let created: Awaited<ReturnType<ViewportBridge['instantiateGltfAsset']>> = null;
    try {
      created = await this.#ctx.viewport.instantiateGltfAsset({
        assetId: modelAssetId,
        url: acquired.taggedUrl,
        name,
        id,
        visible,
        locked,
        scaleLocked,
        meshRenderState,
        gltfSubnodeOverrides,
      });
    } catch {
      return;
    }
    if (!created) return;

    const currentParent =
      this.#ctx.viewport.scene === scene ? this.#ctx.viewport.findParentContainer(placeholder) : null;
    if (!currentParent) {
      this.#ctx.viewport.releaseMeshAssets(created.node);
      this.#ctx.idMap.unregisterObject(created.node);
      return;
    }

    const indexInParent = currentParent.children.indexOf(placeholder);
    const existingChildren = this.#ctx.viewport.getUserSceneChildren(placeholder);
    for (let i = 0; i < existingChildren.length; i += 1) {
      placeholder.removeChild(existingChildren[i]);
    }

    this.#ctx.idMap.unregisterObject(placeholder);
    this.#ctx.viewport.releaseMeshAssets(placeholder);
    currentParent.removeChild(placeholder);

    this.#deps.applyTransformSnapshot(created.node, transform);
    if (typeof currentParent.addChildAt === 'function' && indexInParent >= 0) {
      currentParent.addChildAt(created.node, indexInParent);
    } else {
      currentParent.addChild(created.node);
    }

    for (let i = 0; i < existingChildren.length; i += 1) {
      created.node.addChild(existingChildren[i]);
    }
    this.#ctx.syncAssetUsage();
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
      this.#setDirty(true);
      this.#clearAutoSaveTimer();
      this.#autoSaveTimer = setTimeout(() => {
        this.#autoSaveTimer = null;
        void this.saveAutoSnapshot();
      }, AUTOSAVE_DEBOUNCE_MS);
    };

    this.#unsubscribers.push(
      this.#ctx.eventBus.on(EDITOR_EVENT.HISTORY_CHANGED, schedule),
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
