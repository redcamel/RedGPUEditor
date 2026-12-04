import type * as RedGPU from 'redgpu';
import { ASSET_KIND, type AssetEntry } from '../core/AssetRegistry';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import {
  PBR_TEXTURE_CHANNELS,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultPBRMaterialSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import {
  createGeneralPostEffectEntry,
  reorderGeneralPostEffects,
  type GeneralPostEffectDropPosition,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamValue,
} from '../core/PostEffectCatalog';
import type { MeshRenderStateSnapshot } from '../core/PrimitiveTypes';
import {
  cloneCameraSnapshot,
  clonePostEffectSnapshot,
  type CameraSnapshot,
  type PostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneLandscapeSnapshot,
  cloneParticleEmitterSnapshot,
  cloneWindSnapshot,
  type CustomShaderSnapshot,
  type LakeSnapshot,
  type LandscapeSnapshot,
  type ParticleEmitterSnapshot,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { ApplyEnvironmentCommand } from '../core/commands/ApplyEnvironmentCommand';
import {
  BatchMaterialPropertyCommand,
  BatchMeshRenderStateCommand,
  type BatchMaterialPropertyItem,
  type BatchMeshRenderStateItem,
} from '../core/commands/BatchPropertyCommands';
import {
  SetNodeComponentCommand,
  SetSceneSimulationCommand,
} from '../core/commands/RuntimePropertyCommands';
import { SetCameraPropertyCommand } from '../core/commands/SetCameraPropertyCommand';
import { SetEnvironmentPropertyCommand } from '../core/commands/SetEnvironmentPropertyCommand';
import { SetLightPropertyCommand } from '../core/commands/SetLightPropertyCommand';
import { SetMaterialPropertyCommand } from '../core/commands/SetMaterialPropertyCommand';
import { SetMeshRenderStateCommand } from '../core/commands/SetMeshRenderStateCommand';
import { SetPostEffectPropertyCommand } from '../core/commands/SetPostEffectPropertyCommand';
import {
  AssignSharedMaterialCommand,
  SetSharedMaterialPropertyCommand,
  type AssignSharedMaterialItem,
} from '../core/commands/SharedMaterialCommands';
import type { EditorControllerContext } from './EditorControllerContext';

export class LookDevController {
  #ctx: EditorControllerContext;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
  }

  applyEnvironmentInternal(assetId: string | null): boolean {
    if (assetId === null) {
      return this.#ctx.viewport.applyEnvironmentAsset(null);
    }
    const cubeUrls = this.#ctx.assetImporter.acquireHdrCubeFaceUrls(assetId);
    if (!cubeUrls) return false;
    return this.#ctx.viewport.applyEnvironmentAsset({
      assetId,
      source: cubeUrls,
    });
  }

  applyEnvironmentAsset(hdrAssetId: string | null): boolean {
    if (!this.#ctx.viewport.view) return false;

    if (hdrAssetId !== null) {
      const entry = this.#ctx.assetRegistry.get(hdrAssetId);
      if (!entry || entry.kind !== ASSET_KIND.HDR) return false;
      if (!this.#ctx.assetImporter.acquireHdrCubeFaceUrls(hdrAssetId)) return false;
    }

    const prevEnvironmentAssetId = this.#ctx.viewport.environmentAssetId;
    if (prevEnvironmentAssetId === hdrAssetId) return false;

    this.#ctx.history.execute(
      new ApplyEnvironmentCommand({
        sceneId: this.#ctx.state.sceneId,
        prevEnvironmentAssetId,
        nextEnvironmentAssetId: hdrAssetId,
        applyFn: (assetId) => this.applyEnvironmentInternal(assetId),
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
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

  createSharedMaterial(
    name?: string,
    initialPbr?: PBRMaterialSnapshot,
    explicitId?: string
  ): AssetEntry {
    if (explicitId) {
      const existing = this.#ctx.assetRegistry.get(explicitId);
      if (existing && existing.kind === ASSET_KIND.MATERIAL && existing.metadata?.shared === true) {
        if (initialPbr) {
          const cloned = clonePBRMaterialSnapshot(initialPbr);
          existing.resource = cloned as unknown as typeof existing.resource;
          existing.metadata = { ...existing.metadata, baseColorHex: cloned.baseColorHex };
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
      },
    });
    const entry = this.#ctx.assetRegistry.get(id);
    this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    return (
      entry ?? {
        id,
        kind: ASSET_KIND.MATERIAL,
        name: resolvedName,
        resource: pbr as unknown as AssetEntry['resource'],
        refCount: 0,
        keepAliveWhenUnused: true,
        metadata: { shared: true, baseColorHex: pbr.baseColorHex },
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
    for (let i = 0; i < nodeIds.length; i += 1) {
      const nodeId = nodeIds[i];
      const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
      if (
        !node ||
        this.#ctx.isEffectivelyLocked(node) ||
        this.#ctx.viewport.isGltfInternalSubmesh(node)
      ) {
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

    if (items.length === 0) return false;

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
    return true;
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
    };
    return this.#ctx.viewport.syncSharedMaterialToScene(sharedMaterialId, cloned);
  }

  getPBRMaterialState(nodeId: string): PBRMaterialSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.getPBRMaterialState(node);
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
      const prevShared = this.getSharedMaterialPbrState(sharedId);
      if (prevShared) {
        const nextShared = clonePBRMaterialSnapshot({ ...prevShared, ...patch });
        let hasAssetChange = false;
        for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
          const channel = PBR_TEXTURE_CHANNELS[i];
          const texId = nextShared[channel];
          if (texId !== null) {
            const entry = this.#ctx.assetRegistry.get(texId);
            if (!entry || entry.kind !== ASSET_KIND.TEXTURE) return false;
          }
          if (prevShared[channel] !== nextShared[channel]) {
            hasAssetChange = true;
          }
        }
        this.#ctx.history.execute(
          new SetSharedMaterialPropertyCommand({
            sharedMaterialId: sharedId,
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
    }

    const prev = this.#ctx.viewport.getPBRMaterialState(node);
    if (!prev) return false;

    const next = clonePBRMaterialSnapshot({ ...prev, ...patch });
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const texId = next[PBR_TEXTURE_CHANNELS[i]];
      if (texId !== null) {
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

    // If all unlocked nodes share the exact same shared material, route through single shared command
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
        if (texId !== null) {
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

  getLightState(nodeId: string): LightSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.getLightState(node);
  }

  setLightState(nodeId: string, patch: Partial<LightSnapshot>, mergeKey?: string): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getLightState(node);
    if (!prev) return false;

    const next = cloneLightSnapshot({ ...prev, ...patch, kind: prev.kind });
    if (next.outerCutoff < next.innerCutoff) {
      next.outerCutoff = next.innerCutoff;
    }

    this.#ctx.history.execute(
      new SetLightPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#ctx.viewport.applyLightState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getEnvironmentState(): EnvironmentSnapshot {
    return this.#ctx.viewport.getEnvironmentState();
  }

  setEnvironmentState(patch: Partial<EnvironmentSnapshot>, mergeKey?: string): boolean {
    if (!this.#ctx.viewport.view) return false;

    const prev = this.#ctx.viewport.getEnvironmentState();
    const next = cloneEnvironmentSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetEnvironmentPropertyCommand({
        sceneId: this.#ctx.state.sceneId,
        prev,
        next,
        applyFn: (state) => this.#ctx.viewport.applyEnvironmentState(state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getPostEffectState(): PostEffectSnapshot {
    return this.#ctx.viewport.getPostEffectState();
  }

  setPostEffectState(patch: Partial<PostEffectSnapshot>, mergeKey?: string): boolean {
    if (!this.#ctx.viewport.view) return false;

    const prev = this.#ctx.viewport.getPostEffectState();
    const next = clonePostEffectSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetPostEffectPropertyCommand({
        sceneId: this.#ctx.state.sceneId,
        prev,
        next,
        applyFn: (state) => this.#ctx.viewport.applyPostEffectState(state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  addGeneralPostEffect(kind: GeneralPostEffectKind): string {
    const prev = this.#ctx.viewport.getPostEffectState();
    const entry = createGeneralPostEffectEntry(kind);
    const ok = this.setPostEffectState({
      generalEffects: [...prev.generalEffects, entry],
    });
    return ok ? entry.id : '';
  }

  removeGeneralPostEffect(effectId: string): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
    const nextList = prev.generalEffects.filter((item) => item.id !== effectId);
    if (nextList.length === prev.generalEffects.length) return false;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  moveGeneralPostEffect(effectId: string, direction: -1 | 1): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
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
    const prev = this.#ctx.viewport.getPostEffectState();
    const nextList = reorderGeneralPostEffects(prev.generalEffects, sourceId, targetId, position);
    if (!nextList) return false;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  toggleGeneralPostEffect(effectId: string, enabled: boolean): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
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
    const prev = this.#ctx.viewport.getPostEffectState();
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
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.getCameraState(node);
  }

  setCameraState(nodeId: string, patch: Partial<CameraSnapshot>, mergeKey?: string): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getCameraState(node);
    if (!prev) return false;

    const next = cloneCameraSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetCameraPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#ctx.viewport.applyCameraState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getWindState(): WindSnapshot {
    return this.#ctx.viewport.getWindState();
  }

  setWindState(patch: Partial<WindSnapshot>, mergeKey?: string): boolean {
    if (!this.#ctx.viewport.scene) return false;
    const prev = this.#ctx.viewport.getWindState();
    const next = cloneWindSnapshot({ ...prev, ...patch });
    this.#ctx.history.execute(
      new SetSceneSimulationCommand<WindSnapshot>({
        name: 'SetWind',
        property: 'wind',
        sceneId: this.#ctx.state.sceneId,
        prev,
        next,
        cloneFn: cloneWindSnapshot,
        applyFn: (state) => this.#ctx.viewport.applyWindState(state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getLandscapeState(): LandscapeSnapshot {
    return this.#ctx.viewport.getLandscapeState();
  }

  setLandscapeState(patch: Partial<LandscapeSnapshot>, mergeKey?: string): boolean {
    if (!this.#ctx.viewport.scene) return false;
    const prev = this.#ctx.viewport.getLandscapeState();
    const next = cloneLandscapeSnapshot({ ...prev, ...patch });
    this.#ctx.history.execute(
      new SetSceneSimulationCommand<LandscapeSnapshot>({
        name: 'SetLandscape',
        property: 'landscape',
        sceneId: this.#ctx.state.sceneId,
        prev,
        next,
        cloneFn: cloneLandscapeSnapshot,
        applyFn: (state) => this.#ctx.viewport.applyLandscapeState(state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getParticleState(nodeId: string): ParticleEmitterSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getParticleState(node) : null;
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
      (n) => this.#ctx.viewport.getParticleState(n),
      (n, s) => this.#ctx.viewport.applyParticleState(n, s),
      cloneParticleEmitterSnapshot,
      patch,
      mergeKey
    );
  }

  getLakeState(nodeId: string): LakeSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getLakeState(node) : null;
  }

  setLakeState(nodeId: string, patch: Partial<LakeSnapshot>, mergeKey?: string): boolean {
    return this.#executeNodeComponentEdit(
      nodeId,
      'SetLake',
      'lake',
      (n) => this.#ctx.viewport.getLakeState(n),
      (n, s) => this.#ctx.viewport.applyLakeState(n, s),
      cloneLakeSnapshot,
      patch,
      mergeKey
    );
  }

  getCustomShaderState(nodeId: string): CustomShaderSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getCustomShaderState(node) : null;
  }

  async compileCustomShader(
    nodeId: string,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) {
      return { ok: false, error: 'Selected mesh is missing or locked.' };
    }
    const prev = this.#ctx.viewport.getCustomShaderState(node);
    if (!prev) {
      return { ok: false, error: 'Selected node does not support ShaderMaterial.' };
    }

    const result = await this.#ctx.viewport.applyCustomShaderStateAsync(node, nextState);
    if (!result.ok) {
      return result;
    }

    let skipInitialExecute = true;
    this.#ctx.history.execute(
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
          void this.#ctx.viewport.applyCustomShaderStateAsync(
            target as RedGPU.Display.Mesh,
            state
          );
          return true;
        },
        eventBus: this.#ctx.eventBus,
      })
    );
    return result;
  }

  setCustomShaderUniform(nodeId: string, name: string, value: number | number[]): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;
    const ok = this.#ctx.viewport.updateCustomShaderUniform(node, name, value);
    if (ok) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'customShader',
        source: 'uniform',
      });
    }
    return ok;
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
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = getFn(node);
    if (!prev) return false;
    const next = cloneFn({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetNodeComponentCommand<T>({
        name: commandName,
        property,
        node,
        nodeId,
        prev,
        next,
        cloneFn,
        applyFn: (target, state) => applyFn(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }
}
