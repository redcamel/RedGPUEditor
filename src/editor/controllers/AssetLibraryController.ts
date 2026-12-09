import type { AssetFolder, AssetFolderStore } from '../assets/AssetFolderStore';
import { ASSET_KIND, type AssetEntry } from '../core/AssetRegistry';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import { PBR_TEXTURE_CHANNELS, type PBRMaterialSnapshot } from '../core/LookDevTypes';
import type { ParticleEmitterSnapshot } from '../core/ParticleTypes';
import type { Sprite3DSnapshot, SpriteSheet3DSnapshot } from '../core/RuntimeSimulationTypes';
import type { Sprite2DSnapshot, SpriteSheet2DSnapshot } from '../core/UI2DTypes';
import type { EditorControllerContext } from './EditorControllerContext';

export interface AssetLibraryControllerDeps {
  applyEnvironmentAsset: (hdrAssetId: string | null) => boolean;
  removeObjectsByIds: (ids: string[]) => void;
  assignSharedMaterial: (nodeIds: string[], sharedMaterialId: string | null) => boolean;
  listSharedMaterials: () => AssetEntry[];
  getSharedMaterialPbrState: (sharedMaterialId: string) => PBRMaterialSnapshot | null;
  setSharedMaterialPbrState: (
    sharedMaterialId: string,
    patch: Partial<PBRMaterialSnapshot>
  ) => boolean;
  getPBRMaterialState: (nodeId: string) => PBRMaterialSnapshot | null;
  setPBRMaterialState: (nodeId: string, patch: Partial<PBRMaterialSnapshot>) => boolean;
  getSprite3DState: (nodeId: string) => Sprite3DSnapshot | null;
  setSprite3DState: (nodeId: string, patch: Partial<Sprite3DSnapshot>) => boolean;
  getSpriteSheet3DState: (nodeId: string) => SpriteSheet3DSnapshot | null;
  setSpriteSheet3DState: (nodeId: string, patch: Partial<SpriteSheet3DSnapshot>) => boolean;
  getParticleEmitterState: (nodeId: string) => ParticleEmitterSnapshot | null;
  setParticleEmitterState: (nodeId: string, patch: Partial<ParticleEmitterSnapshot>) => boolean;
  getSprite2DState: (nodeId: string) => Sprite2DSnapshot | null;
  setSprite2DState: (nodeId: string, patch: Partial<Sprite2DSnapshot>) => boolean;
  getSpriteSheet2DState: (nodeId: string) => SpriteSheet2DSnapshot | null;
  setSpriteSheet2DState: (nodeId: string, patch: Partial<SpriteSheet2DSnapshot>) => boolean;
}

export class AssetLibraryController {
  #ctx: EditorControllerContext;
  #assetFolders: AssetFolderStore;
  #deps: AssetLibraryControllerDeps;

  constructor(
    ctx: EditorControllerContext,
    assetFolders: AssetFolderStore,
    deps: AssetLibraryControllerDeps
  ) {
    this.#ctx = ctx;
    this.#assetFolders = assetFolders;
    this.#deps = deps;
  }

  renameAsset(assetId: string, nextName: string): boolean {
    const entry = this.#ctx.assetRegistry.get(assetId);
    if (!entry) return false;
    const trimmed = nextName.trim();
    if (!trimmed || trimmed === entry.name) return false;
    entry.name = trimmed;
    void this.#ctx.assetImporter.updateAssetName(assetId, trimmed);
    this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update', assetId });
    this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: assetId,
      property: 'name',
      source: 'assetBrowser',
    });
    return true;
  }

  async deleteUnusedAsset(assetId: string): Promise<boolean> {
    const deleted = await this.#ctx.assetImporter.deleteUnusedAsset(assetId);
    if (deleted) {
      this.#assetFolders.removeAssetMapping(assetId);
      this.#ctx.viewport.evictTextureCache([assetId]);
      if (this.#ctx.state.selectedAssetId === assetId) {
        this.#ctx.state.setSelectedAsset(null);
      }
    }
    return deleted;
  }

  async forceDeleteAsset(assetId: string): Promise<boolean> {
    const entry = this.#ctx.assetRegistry.get(assetId);
    if (!entry) return false;

    if (entry.refCount > 0) {
      if (entry.kind === ASSET_KIND.HDR) {
        if (this.#ctx.viewport.environmentAssetId === assetId) {
          this.#deps.applyEnvironmentAsset(null);
        }
      } else if (entry.kind === ASSET_KIND.GLTF) {
        const refIds = this.findAssetReferenceNodeIds(assetId);
        if (refIds.length > 0) {
          this.#deps.removeObjectsByIds(refIds);
        }
      } else if (entry.kind === ASSET_KIND.MATERIAL) {
        const refIds = this.findAssetReferenceNodeIds(assetId);
        if (refIds.length > 0) {
          this.#deps.assignSharedMaterial(refIds, null);
        }
      } else if (entry.kind === ASSET_KIND.TEXTURE) {
        this.#detachTextureReferences(assetId);
      }

      this.#ctx.viewport.syncLibraryAssetRefCounts();
      if ((this.#ctx.assetRegistry.get(assetId)?.refCount ?? 0) > 0) {
        this.#ctx.assetRegistry.setRefCount(assetId, 0);
      }
    }

    return this.deleteUnusedAsset(assetId);
  }

  async purgeUnusedAssets(): Promise<string[]> {
    const purgedIds = await this.#ctx.assetImporter.purgeUnusedIds();
    if (purgedIds.length > 0) {
      for (let i = 0; i < purgedIds.length; i += 1) {
        this.#assetFolders.removeAssetMapping(purgedIds[i]);
      }
      this.#ctx.viewport.evictTextureCache(purgedIds);
      if (this.#ctx.state.selectedAssetId && purgedIds.includes(this.#ctx.state.selectedAssetId)) {
        this.#ctx.state.setSelectedAsset(null);
      }
    }
    return purgedIds;
  }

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
      void this.#ctx.assetImporter.updateAssetFolder(assetId, folderId);
    }
    return changed;
  }

  findAssetReferenceNodeIds(assetId: string): string[] {
    return this.#ctx.viewport.findAssetReferenceNodeIds(assetId);
  }

  selectAssetReferences(assetId: string): number {
    const nodeIds = this.#ctx.viewport.findAssetReferenceNodeIds(assetId);
    if (nodeIds.length > 0) {
      this.#ctx.state.setSelection(nodeIds);
      this.#ctx.eventBus.emit(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, { panelId: 'hierarchy' });
      return nodeIds.length;
    }
    if (this.#ctx.viewport.environmentAssetId === assetId) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, { panelId: 'environment' });
      return 1;
    }
    return 0;
  }

  #detachTextureReferences(assetId: string): void {
    const sharedMaterials = this.#deps.listSharedMaterials();
    for (let i = 0; i < sharedMaterials.length; i += 1) {
      const shared = sharedMaterials[i];
      const pbr = this.#deps.getSharedMaterialPbrState(shared.id);
      if (!pbr) continue;
      const patch = this.#buildTextureClearPatch(pbr, assetId);
      if (patch) {
        this.#deps.setSharedMaterialPbrState(shared.id, patch);
      }
    }

    const refIds = this.findAssetReferenceNodeIds(assetId);
    for (let i = 0; i < refIds.length; i += 1) {
      const nodeId = refIds[i];
      const pbr = this.#deps.getPBRMaterialState(nodeId);
      if (pbr) {
        const patch = this.#buildTextureClearPatch(pbr, assetId);
        if (patch) {
          this.#deps.setPBRMaterialState(nodeId, patch);
        }
      }
      const sp3d = this.#deps.getSprite3DState(nodeId);
      if (sp3d && sp3d.textureAssetId === assetId) {
        this.#deps.setSprite3DState(nodeId, { textureAssetId: null });
      }
      const ss3d = this.#deps.getSpriteSheet3DState(nodeId);
      if (ss3d && ss3d.textureAssetId === assetId) {
        this.#deps.setSpriteSheet3DState(nodeId, { textureAssetId: null });
      }
      const particle = this.#deps.getParticleEmitterState(nodeId);
      if (particle && particle.textureAssetId === assetId) {
        this.#deps.setParticleEmitterState(nodeId, { textureAssetId: null });
      }
      const sp2d = this.#deps.getSprite2DState(nodeId);
      if (sp2d && sp2d.textureAssetId === assetId) {
        this.#deps.setSprite2DState(nodeId, { textureAssetId: null });
      }
      const ss2d = this.#deps.getSpriteSheet2DState(nodeId);
      if (ss2d && ss2d.textureAssetId === assetId) {
        this.#deps.setSpriteSheet2DState(nodeId, { textureAssetId: null });
      }
    }
  }

  #buildTextureClearPatch(
    pbr: PBRMaterialSnapshot,
    assetId: string
  ): Partial<PBRMaterialSnapshot> | null {
    const patch: Partial<PBRMaterialSnapshot> = {};
    let dirty = false;
    for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
      const ch = PBR_TEXTURE_CHANNELS[c];
      if (pbr[ch] === assetId) {
        patch[ch] = null;
        dirty = true;
      }
    }
    return dirty ? patch : null;
  }
}
