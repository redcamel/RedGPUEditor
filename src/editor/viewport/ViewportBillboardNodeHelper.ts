import * as RedGPU from 'redgpu';
import { ASSET_KIND, type AssetRegistry } from '../core/AssetRegistry';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { NODE_KIND, type EditorNodeMetadata } from '../core/PrimitiveTypes';
import { SHADING_MODE, type ShadingMode } from '../core/RenderDiagnosticsTypes';
import {
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  createDefaultTextField3DSnapshot,
  encodeTextFieldHtml,
  isSameTextFieldBorderRadius,
  resolveTextFieldBackgroundCss,
  resolveTextFieldBorderCss,
  resolveTextFieldBorderRadiusCss,
  type BillboardTintSnapshot,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
} from '../core/RuntimeSimulationTypes';
import {
  DEFAULT_SPRITE_SHEET_TEXTURE_URL,
  getDefaultBitmapTexture,
} from './ViewportMaterialBridge';
import type { ViewportTextureCache } from './ViewportTextureCache';

interface TintableBillboardMaterial {
  useTint?: boolean;
  tint?: { setColorByHEX: (hex: string) => void; a: number };
  tintBlendMode?: string;
}

function applyTintToBillboardMaterial(
  material: TintableBillboardMaterial | null | undefined,
  next: BillboardTintSnapshot,
  prev: BillboardTintSnapshot | null
): void {
  if (!material) return;
  if (!prev || next.useTint !== prev.useTint) {
    material.useTint = next.useTint;
  }
  if (
    material.tint &&
    (!prev || next.tintHex !== prev.tintHex || next.tintAlpha !== prev.tintAlpha)
  ) {
    material.tint.setColorByHEX(next.tintHex);
    material.tint.a = Math.max(0, Math.min(1, next.tintAlpha));
  }
  if (!prev || next.tintBlendMode !== prev.tintBlendMode) {
    material.tintBlendMode = next.tintBlendMode;
  }
}

export interface CreateBillboardNodeOptions {
  id?: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;
  scaleLocked?: boolean;
  spriteState?: Sprite3DSnapshot;
  spriteSheetState?: SpriteSheet3DSnapshot;
  textFieldState?: TextField3DSnapshot;
}

export interface ViewportBillboardNodeHelperDeps {
  idMap: EditorObjectIdMap;
  assetRegistry: AssetRegistry;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  textureCache: ViewportTextureCache;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getShadingMode: () => ShadingMode;
  applyShadingToSubtree: (root: object, mode: ShadingMode) => void;
  attachClickPicking: (mesh: RedGPU.Display.Mesh, id: string) => void;
  applyInitialFlags: (node: object, options?: CreateBillboardNodeOptions) => void;
  onSpriteSheetPlaybackChanged?: (nodeId: string) => void;
}

export class ViewportBillboardNodeHelper {
  #deps: ViewportBillboardNodeHelperDeps;
  #destroyedTextFields: WeakSet<object> = new WeakSet();
  #trackedSpriteSheets: Set<RedGPU.Display.SpriteSheet3D> = new Set();
  #lastSheetState: WeakMap<RedGPU.Display.SpriteSheet3D, string> = new WeakMap();

  constructor(deps: ViewportBillboardNodeHelperDeps) {
    this.#deps = deps;
  }

  createSprite3DNode(
    ctx: RedGPU.Context.RedGPUContext,
    options?: CreateBillboardNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } {
    const spriteState = options?.spriteState
      ? cloneSprite3DSnapshot(options.spriteState)
      : createDefaultSprite3DSnapshot();
    const texture =
      this.#deps.textureCache.acquire(spriteState.textureAssetId) ?? getDefaultBitmapTexture(ctx);
    const material = new RedGPU.Material.BitmapMaterial(ctx, texture);
    applyTintToBillboardMaterial(material as TintableBillboardMaterial, spriteState, null);
    const materialAssetId = this.#deps.assetRegistry.register(ASSET_KIND.MATERIAL, material, {
      name: 'Sprite3DMaterial',
      initialRefCount: 1,
      metadata: { nodeKind: NODE_KIND.SPRITE_3D },
    });
    const sprite = new RedGPU.Display.Sprite3D(ctx, material);
    sprite.name = options?.name ?? `Sprite3D_${this.#deps.idMap.size + 1}`;
    sprite.useBillboard = spriteState.useBillboard;
    sprite.usePixelSize = spriteState.usePixelSize;
    sprite.worldSize = spriteState.worldSize;
    sprite.pixelSize = spriteState.pixelSize;
    const id = this.#deps.idMap.register(sprite, options?.id);
    const metadata: EditorNodeMetadata = {
      nodeKind: NODE_KIND.SPRITE_3D,
      materialAssetId,
      spriteState,
    };
    this.#deps.nodeMetaMap.set(sprite, metadata);
    this.#deps.attachClickPicking(sprite, id);
    const shadingMode = this.#deps.getShadingMode();
    if (shadingMode !== SHADING_MODE.LIT) {
      this.#deps.applyShadingToSubtree(sprite, shadingMode);
    }
    this.#deps.applyInitialFlags(sprite, options);
    return { node: sprite, id, metadata };
  }

  createSpriteSheet3DNode(
    ctx: RedGPU.Context.RedGPUContext,
    options?: CreateBillboardNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } {
    const spriteSheetState = options?.spriteSheetState
      ? cloneSpriteSheet3DSnapshot(options.spriteSheetState)
      : createDefaultSpriteSheet3DSnapshot();
    const resolvedUrl =
      this.#deps.textureCache.resolveSourceUrl(spriteSheetState.textureAssetId) ??
      DEFAULT_SPRITE_SHEET_TEXTURE_URL;
    const info = new RedGPU.Display.SpriteSheetInfo(
      ctx,
      resolvedUrl,
      spriteSheetState.segmentW,
      spriteSheetState.segmentH,
      {
        startIndex: spriteSheetState.startIndex,
        endIndex: spriteSheetState.endIndex,
        loop: spriteSheetState.loop,
        frameRate: spriteSheetState.frameRate,
      }
    );
    const sheet = new RedGPU.Display.SpriteSheet3D(ctx, info);
    sheet.name = options?.name ?? `SpriteSheet3D_${this.#deps.idMap.size + 1}`;
    // ASpriteSheet setter resets loop to true internally; reapply configured playback props.
    sheet.loop = spriteSheetState.loop;
    sheet.frameRate = spriteSheetState.frameRate;
    sheet.useBillboard = spriteSheetState.useBillboard;
    sheet.usePixelSize = spriteSheetState.usePixelSize;
    sheet.worldSize = spriteSheetState.worldSize;
    sheet.pixelSize = spriteSheetState.pixelSize;
    applyTintToBillboardMaterial(sheet.material as TintableBillboardMaterial, spriteSheetState, null);
    const id = this.#deps.idMap.register(sheet, options?.id);
    const metadata: EditorNodeMetadata = {
      nodeKind: NODE_KIND.SPRITE_SHEET_3D,
      spriteSheetState,
    };
    this.#deps.nodeMetaMap.set(sheet, metadata);
    this.#deps.attachClickPicking(sheet, id);
    this.#trackedSpriteSheets.add(sheet);
    this.#lastSheetState.set(sheet, sheet.state);
    const shadingMode = this.#deps.getShadingMode();
    if (shadingMode !== SHADING_MODE.LIT) {
      this.#deps.applyShadingToSubtree(sheet, shadingMode);
    }
    this.#deps.applyInitialFlags(sheet, options);
    return { node: sheet, id, metadata };
  }

  createTextField3DNode(
    ctx: RedGPU.Context.RedGPUContext,
    options?: CreateBillboardNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } {
    const textFieldState = options?.textFieldState
      ? cloneTextField3DSnapshot(options.textFieldState)
      : createDefaultTextField3DSnapshot();
    const textField = new RedGPU.Display.TextField3D(ctx, encodeTextFieldHtml(textFieldState.text));
    textField.name = options?.name ?? `TextField3D_${this.#deps.idMap.size + 1}`;
    this.#applyTextFieldProps(textField, textFieldState, null, true);
    const id = this.#deps.idMap.register(textField, options?.id);
    const metadata: EditorNodeMetadata = {
      nodeKind: NODE_KIND.TEXT_FIELD_3D,
      textFieldState,
    };
    this.#deps.nodeMetaMap.set(textField, metadata);
    this.#deps.attachClickPicking(textField, id);
    const shadingMode = this.#deps.getShadingMode();
    if (shadingMode !== SHADING_MODE.LIT) {
      this.#deps.applyShadingToSubtree(textField, shadingMode);
    }
    this.#deps.applyInitialFlags(textField, options);
    return { node: textField, id, metadata };
  }

  getSprite3DState(mesh: RedGPU.Display.Mesh): Sprite3DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.SPRITE_3D) return null;
    if (meta.spriteState) {
      return cloneSprite3DSnapshot(meta.spriteState);
    }
    return createDefaultSprite3DSnapshot();
  }

  applySprite3DState(mesh: RedGPU.Display.Mesh, nextState: Sprite3DSnapshot): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!ctx || meta?.nodeKind !== NODE_KIND.SPRITE_3D) return false;
    if (!(mesh instanceof RedGPU.Display.Sprite3D)) return false;

    const prev = meta.spriteState ?? null;
    const normalized = cloneSprite3DSnapshot(nextState);
    mesh.useBillboard = normalized.useBillboard;
    mesh.usePixelSize = normalized.usePixelSize;
    mesh.worldSize = normalized.worldSize;
    mesh.pixelSize = normalized.pixelSize;

    const textureChanged = !prev || prev.textureAssetId !== normalized.textureAssetId;
    if (textureChanged && mesh.material instanceof RedGPU.Material.BitmapMaterial) {
      mesh.material.diffuseTexture =
        this.#deps.textureCache.acquire(normalized.textureAssetId) ?? getDefaultBitmapTexture(ctx);
    }
    applyTintToBillboardMaterial(mesh.material as TintableBillboardMaterial, normalized, prev);

    meta.spriteState = normalized;
    return true;
  }

  getSpriteSheet3DState(mesh: RedGPU.Display.Mesh): SpriteSheet3DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.SPRITE_SHEET_3D) return null;
    if (meta.spriteSheetState) {
      return cloneSpriteSheet3DSnapshot(meta.spriteSheetState);
    }
    return createDefaultSpriteSheet3DSnapshot();
  }

  applySpriteSheet3DState(
    mesh: RedGPU.Display.Mesh,
    nextState: SpriteSheet3DSnapshot
  ): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!ctx || meta?.nodeKind !== NODE_KIND.SPRITE_SHEET_3D) return false;
    if (!(mesh instanceof RedGPU.Display.SpriteSheet3D)) return false;

    const prev = meta.spriteSheetState ?? null;
    const normalized = cloneSpriteSheet3DSnapshot(nextState);

    const textureChanged = !prev || prev.textureAssetId !== normalized.textureAssetId;
    const gridChanged =
      !prev ||
      prev.segmentW !== normalized.segmentW ||
      prev.segmentH !== normalized.segmentH;
    const rangeChanged =
      !prev ||
      prev.startIndex !== normalized.startIndex ||
      prev.endIndex !== normalized.endIndex;

    if (textureChanged || gridChanged) {
      const resolvedUrl =
        this.#deps.textureCache.resolveSourceUrl(normalized.textureAssetId) ??
        DEFAULT_SPRITE_SHEET_TEXTURE_URL;
      const nextInfo = new RedGPU.Display.SpriteSheetInfo(
        ctx,
        resolvedUrl,
        normalized.segmentW,
        normalized.segmentH,
        {
          startIndex: normalized.startIndex,
          endIndex: normalized.endIndex,
          loop: normalized.loop,
          frameRate: normalized.frameRate,
        }
      );
      mesh.spriteSheetInfo = nextInfo;
    } else if (rangeChanged) {
      mesh.startIndex = normalized.startIndex;
      mesh.endIndex = normalized.endIndex;
      if (prev.startIndex !== normalized.startIndex) {
        mesh.currentIndex = normalized.startIndex;
      } else {
        const rangeMin = Math.min(normalized.startIndex, normalized.endIndex);
        const rangeMax = Math.max(normalized.startIndex, normalized.endIndex);
        if (mesh.currentIndex < rangeMin || mesh.currentIndex > rangeMax) {
          mesh.currentIndex = normalized.startIndex;
        }
      }
    }

    mesh.loop = normalized.loop;
    mesh.frameRate = normalized.frameRate;
    mesh.useBillboard = normalized.useBillboard;
    mesh.usePixelSize = normalized.usePixelSize;
    mesh.worldSize = normalized.worldSize;
    mesh.pixelSize = normalized.pixelSize;
    applyTintToBillboardMaterial(mesh.material as TintableBillboardMaterial, normalized, prev);

    meta.spriteSheetState = normalized;
    return true;
  }

  controlSpriteSheetPlayback(
    mesh: RedGPU.Display.Mesh,
    action: 'play' | 'pause' | 'stop'
  ): boolean {
    if (!(mesh instanceof RedGPU.Display.SpriteSheet3D)) return false;
    if (action === 'play') {
      mesh.play();
    } else if (action === 'pause') {
      mesh.pause();
    } else {
      mesh.stop();
    }
    this.#lastSheetState.set(mesh, mesh.state);
    return true;
  }

  syncSpriteSheetPlaybackStates(): void {
    if (this.#trackedSpriteSheets.size === 0) return;
    for (const sheet of this.#trackedSpriteSheets) {
      const nextState = sheet.state;
      const prevState = this.#lastSheetState.get(sheet);
      if (prevState !== undefined && prevState !== nextState) {
        this.#lastSheetState.set(sheet, nextState);
        const nodeId = this.#deps.idMap.getId(sheet);
        if (nodeId) {
          this.#deps.onSpriteSheetPlaybackChanged?.(nodeId);
        }
      } else if (prevState === undefined) {
        this.#lastSheetState.set(sheet, nextState);
      }
    }
  }

  resetOnUnmount(): void {
    this.#trackedSpriteSheets.clear();
  }

  getSpriteSheetPlaybackState(mesh: RedGPU.Display.Mesh): 'play' | 'pause' | 'stop' | null {
    if (!(mesh instanceof RedGPU.Display.SpriteSheet3D)) return null;
    const state = mesh.state;
    if (state === 'play' || state === 'pause' || state === 'stop') {
      return state;
    }
    return null;
  }

  getTextField3DState(mesh: RedGPU.Display.Mesh): TextField3DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.TEXT_FIELD_3D) return null;
    if (meta.textFieldState) {
      return cloneTextField3DSnapshot(meta.textFieldState);
    }
    return createDefaultTextField3DSnapshot();
  }

  applyTextField3DState(mesh: RedGPU.Display.Mesh, nextState: TextField3DSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.TEXT_FIELD_3D) return false;
    if (!(mesh instanceof RedGPU.Display.TextField3D)) return false;

    const prev = meta.textFieldState ?? null;
    const normalized = cloneTextField3DSnapshot(nextState);
    this.#applyTextFieldProps(mesh, normalized, prev, false);
    meta.textFieldState = normalized;
    return true;
  }

  getTextField3DPixelSize(mesh: RedGPU.Display.Mesh): number | null {
    if (!(mesh instanceof RedGPU.Display.TextField3D)) return null;
    const px = mesh.pixelSize;
    return Number.isFinite(px) ? Math.round(px) : null;
  }

  disposeIfTextField(mesh: object): void {
    if (mesh instanceof RedGPU.Display.SpriteSheet3D) {
      this.#trackedSpriteSheets.delete(mesh);
      this.#lastSheetState.delete(mesh);
      return;
    }
    if (mesh instanceof RedGPU.Display.TextField3D && !this.#destroyedTextFields.has(mesh)) {
      this.#destroyedTextFields.add(mesh);
      mesh.destroy();
    }
  }

  #applyTextFieldProps(
    tf: RedGPU.Display.TextField3D,
    next: TextField3DSnapshot,
    prev: TextField3DSnapshot | null,
    skipTextSetter: boolean
  ): void {
    if (!skipTextSetter && (!prev || prev.text !== next.text)) {
      tf.text = encodeTextFieldHtml(next.text);
    }
    if (!prev || prev.fontFamily !== next.fontFamily) {
      tf.fontFamily = next.fontFamily;
    }
    if (!prev || prev.fontSize !== next.fontSize) {
      tf.fontSize = next.fontSize;
    }
    if (!prev || prev.fontWeight !== next.fontWeight) {
      tf.fontWeight = next.fontWeight;
    }
    if (!prev || prev.fontStyle !== next.fontStyle) {
      tf.fontStyle = next.fontStyle;
    }
    if (!prev || prev.color !== next.color) {
      tf.color = next.color;
    }
    if (!prev || prev.background !== next.background || prev.backgroundOpacity !== next.backgroundOpacity) {
      tf.background = resolveTextFieldBackgroundCss(next.background, next.backgroundOpacity);
    }
    if (!prev || prev.borderWidth !== next.borderWidth || prev.borderColor !== next.borderColor) {
      tf.border = resolveTextFieldBorderCss(next.borderWidth, next.borderColor);
    }
    if (!prev || prev.padding !== next.padding) {
      tf.padding = next.padding;
    }
    if (!prev || !isSameTextFieldBorderRadius(prev.borderRadius, next.borderRadius)) {
      tf.borderRadius = resolveTextFieldBorderRadiusCss(next.borderRadius);
    }
    if (!prev || prev.letterSpacing !== next.letterSpacing) {
      tf.letterSpacing = next.letterSpacing;
    }
    if (!prev || prev.lineHeight !== next.lineHeight) {
      tf.lineHeight = next.lineHeight;
    }
    if (!prev || prev.textAlign !== next.textAlign) {
      tf.textAlign = next.textAlign;
    }
    if (!prev || prev.useBillboard !== next.useBillboard) {
      tf.useBillboard = next.useBillboard;
    }
    if (!prev || prev.usePixelSize !== next.usePixelSize) {
      tf.usePixelSize = next.usePixelSize;
    }
    if (!prev || prev.worldSize !== next.worldSize) {
      tf.worldSize = next.worldSize;
    }
    applyTintToBillboardMaterial(tf.material as TintableBillboardMaterial, next, prev);
  }
}
