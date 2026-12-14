import type * as RedGPU from 'redgpu';
import { ASSET_KIND, type AssetEntry } from '../core/AssetRegistry';
import { asAssetResource, getNodeMaterialName } from '../viewport/redgpuInternalTypes';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import {
  PBR_TEXTURE_CHANNELS,
  PBR_TEXTURE_NONE,
  clonePBRMaterialSnapshot,
  createDefaultPBRMaterialSnapshot,
  isExternalTextureAssetId,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import type { MeshRenderStateSnapshot } from '../core/PrimitiveTypes';
import {
  BatchMaterialPropertyCommand,
  BatchMeshRenderStateCommand,
  type BatchMaterialPropertyItem,
  type BatchMeshRenderStateItem,
} from '../core/commands/BatchPropertyCommands';
import { SetMaterialPropertyCommand } from '../core/commands/SetMaterialPropertyCommand';
import { SetMeshRenderStateCommand } from '../core/commands/SetMeshRenderStateCommand';
import {
  AssignSharedMaterialCommand,
  SetSharedMaterialPropertyCommand,
  type AssignSharedMaterialItem,
} from '../core/commands/SharedMaterialCommands';
import {
  PREVIEW_BACKDROP,
  type PreviewBackdrop,
} from '../viewport/OffscreenPreviewRenderer';
import type { EditorControllerContext } from './EditorControllerContext';

function normalizePreviewBackdrop(value: unknown): PreviewBackdrop {
  if (
    value === PREVIEW_BACKDROP.BLACK ||
    value === PREVIEW_BACKDROP.WHITE ||
    value === PREVIEW_BACKDROP.CHECKER
  ) {
    return value;
  }
  return PREVIEW_BACKDROP.CHECKER;
}

export class MaterialAssetController {
  #ctx: EditorControllerContext;
  #thumbTimerByAssetId: Map<string, ReturnType<typeof setTimeout>> = new Map();
  #batchRefreshToken: number = 0;
  #disposed: boolean = false;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
  }

  dispose(): void {
    this.#disposed = true;
    this.#batchRefreshToken += 1;
    for (const timer of this.#thumbTimerByAssetId.values()) {
      clearTimeout(timer);
    }
    this.#thumbTimerByAssetId.clear();
  }

  listSharedMaterials(): AssetEntry[] {
    return this.#ctx.assetRegistry
      .listByKind(ASSET_KIND.MATERIAL)
      .filter((entry) => entry.metadata?.shared === true);
  }

  getSharedMaterialPbrState(sharedMaterialId: string): PBRMaterialSnapshot | null {
    const entry = this.#ctx.assetRegistry.get<PBRMaterialSnapshot>(sharedMaterialId);
    if (!entry || entry.kind !== ASSET_KIND.MATERIAL || entry.metadata?.shared !== true) {
      return null;
    }
    return clonePBRMaterialSnapshot(entry.resource);
  }

  getSharedMaterialBackdrop(sharedMaterialId: string): PreviewBackdrop {
    const entry = this.#ctx.assetRegistry.get(sharedMaterialId);
    if (!entry || entry.kind !== ASSET_KIND.MATERIAL || entry.metadata?.shared !== true) {
      return PREVIEW_BACKDROP.CHECKER;
    }
    return normalizePreviewBackdrop(entry.metadata?.previewBackdrop);
  }

  setSharedMaterialBackdrop(sharedMaterialId: string, backdrop: PreviewBackdrop): boolean {
    const entry = this.#ctx.assetRegistry.get<PBRMaterialSnapshot>(sharedMaterialId);
    if (!entry || entry.kind !== ASSET_KIND.MATERIAL || entry.metadata?.shared !== true) {
      return false;
    }
    const nextBackdrop = normalizePreviewBackdrop(backdrop);
    if (normalizePreviewBackdrop(entry.metadata?.previewBackdrop) === nextBackdrop) {
      return false;
    }
    entry.metadata = {
      ...entry.metadata,
      previewBackdrop: nextBackdrop,
    };
    this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
      reason: 'update',
      assetId: sharedMaterialId,
    });
    this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: sharedMaterialId,
      property: 'previewBackdrop',
      source: 'inspector',
    });
    this.#scheduleSharedMaterialThumbnail(sharedMaterialId, clonePBRMaterialSnapshot(entry.resource), 0);
    return true;
  }

  createSharedMaterial(
    name?: string,
    initialPbr?: PBRMaterialSnapshot,
    explicitId?: string,
    previewBackdrop?: PreviewBackdrop
  ): AssetEntry {
    const resolvedBackdrop = normalizePreviewBackdrop(previewBackdrop);
    if (explicitId) {
      const existing = this.#ctx.assetRegistry.get(explicitId);
      if (existing && existing.kind === ASSET_KIND.MATERIAL && existing.metadata?.shared === true) {
        if (initialPbr) {
          const cloned = clonePBRMaterialSnapshot(initialPbr);
          existing.resource = asAssetResource(cloned);
          existing.metadata = {
            ...existing.metadata,
            baseColorHex: cloned.baseColorHex,
            materialType: cloned.materialType,
            ...(previewBackdrop ? { previewBackdrop: resolvedBackdrop } : {}),
          };
          this.#scheduleSharedMaterialThumbnail(existing.id, cloned);
        }
        return existing;
      }
    }

    const pbr = initialPbr
      ? clonePBRMaterialSnapshot(initialPbr)
      : createDefaultPBRMaterialSnapshot('#5b8def');
    const existingCount = this.listSharedMaterials().length;
    const resolvedName = name?.trim() || `Material_${existingCount + 1}`;
    const id = this.#ctx.assetRegistry.register(ASSET_KIND.MATERIAL, pbr, {
      id: explicitId,
      name: resolvedName,
      initialRefCount: 0,
      keepAliveWhenUnused: true,
      metadata: {
        shared: true,
        baseColorHex: pbr.baseColorHex,
        materialType: pbr.materialType,
        previewBackdrop: resolvedBackdrop,
        createdAt: Date.now(),
      },
    });
    const entry = this.#ctx.assetRegistry.get(id);
    this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    this.#scheduleSharedMaterialThumbnail(id, pbr);
    return (
      entry ?? {
        id,
        kind: ASSET_KIND.MATERIAL,
        name: resolvedName,
        resource: asAssetResource(pbr),
        refCount: 0,
        keepAliveWhenUnused: true,
        metadata: { shared: true, baseColorHex: pbr.baseColorHex, materialType: pbr.materialType },
      }
    );
  }

  getNodeSharedMaterialId(nodeId: string): string | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getSharedMaterialId(node) : null;
  }

  saveNodesMaterialAsShared(nodeIds: string[], name?: string): string | null {
    if (nodeIds.length === 0) return null;
    let primaryNode: RedGPU.Display.Mesh | null = null;
    let primaryPbr: PBRMaterialSnapshot | null = null;
    for (let i = 0; i < nodeIds.length; i += 1) {
      const candidate = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeIds[i]);
      if (
        !candidate ||
        this.#ctx.isEffectivelyLocked(candidate) ||
        this.#ctx.viewport.isGltfInternalSubmesh(candidate)
      ) {
        continue;
      }
      const pbr = this.#ctx.viewport.getPBRMaterialState(candidate);
      if (pbr) {
        primaryNode = candidate;
        primaryPbr = pbr;
        break;
      }
    }
    if (!primaryNode || !primaryPbr) return null;

    const baseName = name?.trim() || `${primaryNode.name || 'Material'}_Mat`;
    const created = this.createSharedMaterial(baseName, primaryPbr);
    const assigned = this.assignSharedMaterial(nodeIds, created.id);
    if (!assigned) {
      this.#ctx.assetRegistry.remove(created.id);
      this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
      return null;
    }
    return created.id;
  }

  assignSharedMaterial(nodeIds: string[], sharedMaterialId: string | null): boolean {
    const sharedPbr = sharedMaterialId ? this.getSharedMaterialPbrState(sharedMaterialId) : null;
    if (sharedMaterialId && !sharedPbr) return false;

    const items: AssignSharedMaterialItem[] = [];
    const gltfSubmeshIds: string[] = [];
    for (let i = 0; i < nodeIds.length; i += 1) {
      const nodeId = nodeIds[i];
      const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
      if (!node || this.#ctx.isEffectivelyLocked(node)) {
        continue;
      }
      if (this.#ctx.viewport.isGltfInternalSubmesh(node)) {
        if (sharedPbr && this.#ctx.viewport.getPBRMaterialState(node)) {
          gltfSubmeshIds.push(nodeId);
        }
        continue;
      }
      const prevPbr = this.#ctx.viewport.getPBRMaterialState(node);
      if (!prevPbr) continue;
      const prevSharedId = this.#ctx.viewport.getSharedMaterialId(node);
      if (prevSharedId === sharedMaterialId) continue;

      items.push({
        node,
        nodeId,
        prevSharedMaterialId: prevSharedId,
        prevPbrState: prevPbr,
        nextSharedMaterialId: sharedMaterialId,
        nextPbrState: sharedPbr ? clonePBRMaterialSnapshot(sharedPbr) : prevPbr,
      });
    }

    let applied = false;
    if (items.length > 0) {
      this.#ctx.history.execute(
        new AssignSharedMaterialCommand({
          items,
          applyBinding: (target, nextSharedId, pbrState) =>
            this.#ctx.viewport.setSharedMaterialBinding(
              target as RedGPU.Display.Mesh,
              nextSharedId,
              pbrState
            ),
          syncAssetUsage: () => this.#ctx.syncAssetUsage(),
          eventBus: this.#ctx.eventBus,
        })
      );
      applied = true;
    }

    if (gltfSubmeshIds.length > 0 && sharedPbr) {
      const gltfOverride = clonePBRMaterialSnapshot(sharedPbr);
      for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
        const ch = PBR_TEXTURE_CHANNELS[i];
        if (gltfOverride[ch] === null) {
          gltfOverride[ch] = PBR_TEXTURE_NONE;
        }
      }
      if (this.setBatchPBRMaterialState(gltfSubmeshIds, gltfOverride)) {
        applied = true;
      }
    }

    return applied;
  }

  #applySharedMaterialState(sharedMaterialId: string, nextState: PBRMaterialSnapshot): string[] {
    const entry = this.#ctx.assetRegistry.get<PBRMaterialSnapshot>(sharedMaterialId);
    if (!entry || entry.kind !== ASSET_KIND.MATERIAL || entry.metadata?.shared !== true) {
      return [];
    }
    const cloned = clonePBRMaterialSnapshot(nextState);
    entry.resource = cloned;
    entry.metadata = {
      ...entry.metadata,
      shared: true,
      baseColorHex: cloned.baseColorHex,
      materialType: cloned.materialType,
    };
    this.#scheduleSharedMaterialThumbnail(sharedMaterialId, cloned);
    return this.#ctx.viewport.syncSharedMaterialToScene(sharedMaterialId, cloned);
  }

  applySharedMaterialThumbnail(sharedMaterialId: string, dataUrl: string): void {
    const prevTimer = this.#thumbTimerByAssetId.get(sharedMaterialId);
    if (prevTimer !== undefined) {
      clearTimeout(prevTimer);
      this.#thumbTimerByAssetId.delete(sharedMaterialId);
    }
    const entry = this.#ctx.assetRegistry.get<PBRMaterialSnapshot>(sharedMaterialId);
    if (!entry || entry.kind !== ASSET_KIND.MATERIAL) return;
    if (entry.metadata?.thumbnailDataUrl === dataUrl) return;
    entry.metadata = {
      ...entry.metadata,
      thumbnailDataUrl: dataUrl,
    };
    this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
  }

  refreshAllSharedMaterialThumbnails(delayMs: number = 120): void {
    if (this.#disposed || !this.#ctx.viewport.isReady) return;
    const sharedList = this.listSharedMaterials();
    if (sharedList.length === 0) return;

    const token = this.#batchRefreshToken + 1;
    this.#batchRefreshToken = token;

    for (const timer of this.#thumbTimerByAssetId.values()) {
      clearTimeout(timer);
    }
    this.#thumbTimerByAssetId.clear();

    void (async () => {
      if (delayMs > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      }
      for (let i = 0; i < sharedList.length; i += 1) {
        if (this.#disposed || this.#batchRefreshToken !== token || !this.#ctx.viewport.isReady) {
          return;
        }
        const entry = sharedList[i];
        const pbr = this.getSharedMaterialPbrState(entry.id);
        if (!pbr) continue;
        const backdrop = this.getSharedMaterialBackdrop(entry.id);
        let dataUrl = await this.#ctx.viewport.renderMaterialPreview(pbr, null, backdrop);
        if (
          !dataUrl &&
          !this.#disposed &&
          this.#batchRefreshToken === token &&
          this.#ctx.viewport.isReady
        ) {
          await new Promise<void>((resolve) => setTimeout(resolve, 120));
          if (this.#disposed || this.#batchRefreshToken !== token || !this.#ctx.viewport.isReady) {
            return;
          }
          dataUrl = await this.#ctx.viewport.renderMaterialPreview(pbr, null, backdrop);
        }
        if (this.#disposed || this.#batchRefreshToken !== token) {
          return;
        }
        if (dataUrl) {
          this.applySharedMaterialThumbnail(entry.id, dataUrl);
        }
      }
    })();
  }

  #scheduleSharedMaterialThumbnail(
    assetId: string,
    pbr: PBRMaterialSnapshot,
    delayMs: number = 180
  ): void {
    const prevTimer = this.#thumbTimerByAssetId.get(assetId);
    if (prevTimer !== undefined) {
      clearTimeout(prevTimer);
    }
    const timer = setTimeout(() => {
      this.#thumbTimerByAssetId.delete(assetId);
      const backdrop = this.getSharedMaterialBackdrop(assetId);
      void this.#ctx.viewport.renderMaterialPreview(pbr, null, backdrop).then((dataUrl) => {
        if (dataUrl) {
          this.applySharedMaterialThumbnail(assetId, dataUrl);
        } else {
          this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
        }
      });
    }, delayMs);
    this.#thumbTimerByAssetId.set(assetId, timer);
  }

  getPBRMaterialState(nodeId: string): PBRMaterialSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.getPBRMaterialState(node);
  }

  getMaterialName(nodeId: string): string | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    const meta = this.#ctx.viewport.getNodeMetadata(node);
    const pbrMatName = meta?.pbrState?.materialName?.trim();
    if (pbrMatName) return pbrMatName;
    const matName = getNodeMaterialName(node);
    if (matName) return matName;
    const gltfMatName = meta?.gltfMaterialName?.trim();
    return gltfMatName || null;
  }

  setSharedMaterialPbrState(
    sharedMaterialId: string,
    patch: Partial<PBRMaterialSnapshot>,
    mergeKey?: string
  ): boolean {
    const prevShared = this.getSharedMaterialPbrState(sharedMaterialId);
    if (!prevShared) return false;

    const nextShared = clonePBRMaterialSnapshot({ ...prevShared, ...patch });
    let hasAssetChange = false;
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const channel = PBR_TEXTURE_CHANNELS[i];
      const texId = nextShared[channel];
      if (isExternalTextureAssetId(texId)) {
        const entry = this.#ctx.assetRegistry.get(texId);
        if (!entry || entry.kind !== ASSET_KIND.TEXTURE) return false;
      }
      if (prevShared[channel] !== nextShared[channel]) {
        hasAssetChange = true;
      }
    }

    this.#ctx.history.execute(
      new SetSharedMaterialPropertyCommand({
        sharedMaterialId,
        prev: prevShared,
        next: nextShared,
        applySharedState: (id, state) => this.#applySharedMaterialState(id, state),
        syncAssetUsage: () => this.#ctx.syncAssetUsage(),
        eventBus: this.#ctx.eventBus,
        mergeKey,
        emitAssetsChanged: hasAssetChange,
      })
    );
    return true;
  }

  setPBRMaterialState(
    nodeId: string,
    patch: Partial<PBRMaterialSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.isEffectivelyLocked(node)) return false;

    const sharedId = this.#ctx.viewport.getSharedMaterialId(node);
    if (sharedId) {
      return this.setSharedMaterialPbrState(sharedId, patch, mergeKey);
    }

    const prev = this.#ctx.viewport.getPBRMaterialState(node);
    if (!prev) return false;

    const next = clonePBRMaterialSnapshot({ ...prev, ...patch });
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const texId = next[PBR_TEXTURE_CHANNELS[i]];
      if (isExternalTextureAssetId(texId)) {
        const entry = this.#ctx.assetRegistry.get(texId);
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

    this.#ctx.history.execute(
      new SetMaterialPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#ctx.viewport.applyPBRMaterialState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
        emitAssetsChanged: hasAssetChange,
      })
    );
    return true;
  }

  setBatchPBRMaterialState(
    nodeIds: string[],
    patch: Partial<PBRMaterialSnapshot>,
    mergeKey?: string
  ): boolean {
    if (nodeIds.length === 1) {
      return this.setPBRMaterialState(nodeIds[0], patch, mergeKey);
    }

    let commonSharedId: string | null | undefined = undefined;
    let firstUnlockedNodeId: string | null = null;
    for (let i = 0; i < nodeIds.length; i += 1) {
      const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeIds[i]);
      if (!node || this.#ctx.isEffectivelyLocked(node)) continue;
      if (firstUnlockedNodeId === null) {
        firstUnlockedNodeId = nodeIds[i];
      }
      const sid = this.#ctx.viewport.getSharedMaterialId(node);
      if (commonSharedId === undefined) {
        commonSharedId = sid;
      } else if (commonSharedId !== sid) {
        commonSharedId = null;
        break;
      }
    }
    if (commonSharedId && firstUnlockedNodeId) {
      return this.setPBRMaterialState(firstUnlockedNodeId, patch, mergeKey);
    }

    const items: BatchMaterialPropertyItem[] = [];
    const seenSharedIds = new Set<string>();
    let hasTextureChange = false;
    let hasSharedInBatch = false;

    for (let i = 0; i < nodeIds.length; i += 1) {
      const nodeId = nodeIds[i];
      const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
      if (!node || this.#ctx.isEffectivelyLocked(node)) continue;

      const sid = this.#ctx.viewport.getSharedMaterialId(node);
      if (sid) {
        if (seenSharedIds.has(sid)) continue;
        seenSharedIds.add(sid);
        hasSharedInBatch = true;
      }

      const prev = sid
        ? (this.getSharedMaterialPbrState(sid) ?? this.#ctx.viewport.getPBRMaterialState(node))
        : this.#ctx.viewport.getPBRMaterialState(node);
      if (!prev) continue;

      const next = clonePBRMaterialSnapshot({ ...prev, ...patch });
      let invalidTex = false;
      for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
        const channel = PBR_TEXTURE_CHANNELS[c];
        const texId = next[channel];
        if (isExternalTextureAssetId(texId)) {
          const entry = this.#ctx.assetRegistry.get(texId);
          if (!entry || entry.kind !== ASSET_KIND.TEXTURE) {
            invalidTex = true;
            break;
          }
        }
        if (prev[channel] !== next[channel]) {
          hasTextureChange = true;
        }
      }
      if (invalidTex) continue;

      items.push({ node, nodeId, prev, next });
    }

    if (items.length === 0) return false;

    this.#ctx.history.execute(
      new BatchMaterialPropertyCommand({
        items,
        applyFn: (target, state) => {
          const mesh = target as RedGPU.Display.Mesh;
          const sid = this.#ctx.viewport.getSharedMaterialId(mesh);
          if (sid) {
            const affected = this.#applySharedMaterialState(sid, state);
            if (hasTextureChange) {
              this.#ctx.syncAssetUsage();
            }
            return affected.length > 0;
          }
          const applied = this.#ctx.viewport.applyPBRMaterialState(mesh, state);
          if (applied && hasTextureChange) {
            this.#ctx.syncAssetUsage();
          }
          return applied;
        },
        eventBus: this.#ctx.eventBus,
        mergeKey,
        emitAssetsChanged: hasTextureChange || hasSharedInBatch,
      })
    );
    return true;
  }

  isMeshRenderTarget(nodeId: string): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.isMeshRenderTarget(node) : false;
  }

  hasMeshMaterial(nodeId: string): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.hasMeshMaterial(node) : false;
  }

  getMeshRenderState(nodeId: string): MeshRenderStateSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getMeshRenderState(node) : null;
  }

  setMeshRenderState(
    nodeId: string,
    patch: Partial<MeshRenderStateSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.isEffectivelyLocked(node)) return false;

    const prev = this.#ctx.viewport.getMeshRenderState(node);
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

    this.#ctx.history.execute(
      new SetMeshRenderStateCommand({
        nodeId,
        prev,
        next,
        mergeKey,
        applyFn: (id, state) => {
          const target = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
          return target ? this.#ctx.viewport.applyMeshRenderState(target, state) : false;
        },
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }

  setBatchMeshRenderState(
    nodeIds: string[],
    patch: Partial<MeshRenderStateSnapshot>,
    mergeKey?: string
  ): boolean {
    if (nodeIds.length === 1) {
      return this.setMeshRenderState(nodeIds[0], patch, mergeKey);
    }

    const items: BatchMeshRenderStateItem[] = [];
    for (let i = 0; i < nodeIds.length; i += 1) {
      const nodeId = nodeIds[i];
      const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
      if (!node || this.#ctx.isEffectivelyLocked(node)) continue;

      const prev = this.#ctx.viewport.getMeshRenderState(node);
      if (!prev) continue;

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
        continue;
      }
      items.push({ nodeId, prev, next });
    }

    if (items.length === 0) return false;

    this.#ctx.history.execute(
      new BatchMeshRenderStateCommand({
        items,
        mergeKey,
        applyFn: (id, state) => {
          const target = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
          return target ? this.#ctx.viewport.applyMeshRenderState(target, state) : false;
        },
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }
}
