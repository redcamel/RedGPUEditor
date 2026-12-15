import { PBR_TEXTURE_CHANNELS, isExternalTextureAssetId } from '../core/LookDevTypes';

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
    if (rec.customShader && typeof rec.customShader === 'object') {
      const uniforms = (rec.customShader as { uniforms?: unknown }).uniforms;
      if (Array.isArray(uniforms)) {
        for (let i = 0; i < uniforms.length; i += 1) {
          const entry = uniforms[i] as { kind?: unknown; value?: unknown } | undefined;
          if (entry && entry.kind === 'texture') {
            addTextureId(entry.value);
          }
        }
      }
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
      if (assets.hdrEnvironments && typeof assets.hdrEnvironments === 'object') {
        const hdrKeys = Object.keys(assets.hdrEnvironments as Record<string, unknown>);
        for (let i = 0; i < hdrKeys.length; i += 1) {
          addId(hdrKeys[i]);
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
    walkObject(parsed.ui2d);
    walkObject(parsed.ui2dNodes);
  } catch {
    return [];
  }
  return Array.from(ids);
}
