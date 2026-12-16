import * as RedGPU from 'redgpu';
import { isExternalTextureAssetId } from '../../core/LookDevTypes';

export interface ViewportTextureCacheDeps {
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getUserSceneChildren: (container?: { children: RedGPU.Display.Mesh[] }) => RedGPU.Display.Mesh[];
}

export class ViewportTextureCache {
  #deps: ViewportTextureCacheDeps;
  #cache: Map<string, RedGPU.Resource.BitmapTexture> = new Map();
  #sourceResolver: ((assetId: string) => { rawUrl: string; mimeType: string } | null) | null =
    null;

  constructor(deps: ViewportTextureCacheDeps) {
    this.#deps = deps;
  }

  setSourceResolver(
    resolver: (assetId: string) => { rawUrl: string; mimeType: string } | null
  ): void {
    this.#sourceResolver = resolver;
  }

  evict(assetIds: string[]): void {
    for (let i = 0; i < assetIds.length; i += 1) {
      this.#cache.delete(assetIds[i]);
    }
  }

  resolveSourceUrl(assetId: string | null): string | null {
    if (!isExternalTextureAssetId(assetId)) return null;
    return this.#sourceResolver?.(assetId)?.rawUrl ?? null;
  }

  acquire(assetId: string | null): RedGPU.Resource.BitmapTexture | null {
    const ctx = this.#deps.getRedGPUContext();
    if (!isExternalTextureAssetId(assetId) || !ctx) return null;
    const existing = this.#cache.get(assetId);
    if (existing) return existing;
    const resolved = this.#sourceResolver?.(assetId);
    if (!resolved) return null;

    const created = new RedGPU.Resource.BitmapTexture(
      ctx,
      {
        src: resolved.rawUrl,
        cacheKey: assetId,
        mimeType: resolved.mimeType,
      },
      {
        onLoad: (loadedTex) => {
          if (loadedTex) {
            this.#repackOrmForTexture(loadedTex);
          }
        },
      }
    );
    this.#cache.set(assetId, created);
    return created;
  }

  resetOnUnmount(): void {
    this.#cache.clear();
  }

  #repackOrmForTexture(loadedTex: RedGPU.Resource.BitmapTexture): void {
    if (!this.#deps.getScene()) return;
    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.#deps.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        if (node.material instanceof RedGPU.Material.PBRMaterial) {
          if (
            node.material.metallicRoughnessTexture === loadedTex ||
            node.material.occlusionTexture === loadedTex
          ) {
            void node.material.setupPackORMTexture().catch(() => {});
          }
        }
        walk(node);
      }
    };
    walk();
  }
}
