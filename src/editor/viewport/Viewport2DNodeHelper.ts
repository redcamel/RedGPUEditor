import * as RedGPU from 'redgpu';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { NODE_KIND, type EditorNodeMetadata, type NodeKind } from '../core/PrimitiveTypes';
import {
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
  createDefaultSprite2DSnapshot,
  createDefaultSpriteSheet2DSnapshot,
  createDefaultTextField2DSnapshot,
  resolveAnchoredPosition2D,
  type Sprite2DSnapshot,
  type SpriteSheet2DSnapshot,
  type TextField2DSnapshot,
  type Transform2DSnapshot,
  type UI2DTintSnapshot,
} from '../core/UI2DTypes';
import { DEFAULT_SPRITE_SHEET_TEXTURE_URL } from './ViewportMaterialBridge';
import type { ViewportTextureCache } from './ViewportTextureCache';

const SCRATCH_ANCHOR_POS = new Float32Array(2);

interface TintableMaterial2D {
  useTint?: boolean;
  tint?: { setColorByHEX: (hex: string) => void; a: number };
  tintBlendMode?: string;
}

function applyTintToMaterial2D(
  material: TintableMaterial2D | null | undefined,
  next: UI2DTintSnapshot,
  prev: UI2DTintSnapshot | null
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

export type UI2DNodeObject =
  | RedGPU.Display.Group2D
  | RedGPU.Display.Sprite2D
  | RedGPU.Display.SpriteSheet2D
  | RedGPU.Display.TextField2D;

export interface Create2DNodeOptions {
  id?: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;
  transform2D?: Transform2DSnapshot;
  sprite2D?: Sprite2DSnapshot;
  spriteSheet2D?: SpriteSheet2DSnapshot;
  textField2D?: TextField2DSnapshot;
}

export interface Viewport2DNodeHelperDeps {
  idMap: EditorObjectIdMap;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  textureCache: ViewportTextureCache;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  applyInitialFlags: (node: object, options?: { visible?: boolean; locked?: boolean }) => void;
}

function escapeTextToHtml(plain: string): string {
  return plain
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br/>');
}

function formatBorderRadius(radius: number | [number, number, number, number]): string {
  if (Array.isArray(radius)) {
    return `${radius[0]}px ${radius[1]}px ${radius[2]}px ${radius[3]}px`;
  }
  return `${radius}px`;
}

function apply2DLayerOrderState(node: {
  material?: { transparent: boolean } | null;
  depthStencilState?: {
    depthWriteEnabled: boolean;
    depthCompare: GPUCompareFunction;
  };
}): void {
  // Route all user 2D visual nodes into RedGPU's `bundleListAlphaLayer` (never distance-sorted)
  // so 2D render order strictly matches the scene2D hierarchy order (children[0] back -> children[last] front).
  if (node.material) {
    node.material.transparent = false;
  }
  if (node.depthStencilState) {
    node.depthStencilState.depthWriteEnabled = false;
    node.depthStencilState.depthCompare = RedGPU.GPU_COMPARE_FUNCTION.ALWAYS;
  }
}

export class Viewport2DNodeHelper {
  #deps: Viewport2DNodeHelperDeps;
  #destroyedTextFields: WeakSet<object> = new WeakSet();

  constructor(deps: Viewport2DNodeHelperDeps) {
    this.#deps = deps;
  }

  create2DNode(
    ctx: RedGPU.Context.RedGPUContext,
    nodeKind: NodeKind,
    options?: Create2DNodeOptions
  ): { node: UI2DNodeObject; id: string; metadata: EditorNodeMetadata } | null {
    const transform2D = cloneTransform2DSnapshot(options?.transform2D);
    let node: UI2DNodeObject;
    let metadata: EditorNodeMetadata;

    if (nodeKind === NODE_KIND.GROUP_2D) {
      const group = new RedGPU.Display.Group2D(options?.name ?? `Group2D_${this.#deps.idMap.size + 1}`);
      node = group;
      metadata = { nodeKind: NODE_KIND.GROUP_2D, transform2DState: transform2D };
    } else if (nodeKind === NODE_KIND.SPRITE_2D) {
      const spriteState = cloneSprite2DSnapshot(options?.sprite2D);
      const tex = this.#deps.textureCache.acquire(spriteState.textureAssetId);
      const material = tex
        ? new RedGPU.Material.BitmapMaterial(ctx, tex)
        : new RedGPU.Material.ColorMaterial(ctx, spriteState.colorHex);
      material.opacity = spriteState.opacity;
      applyTintToMaterial2D(material as TintableMaterial2D, spriteState, null);
      const sprite = new RedGPU.Display.Sprite2D(ctx, material);
      sprite.name = options?.name ?? `Sprite2D_${this.#deps.idMap.size + 1}`;
      sprite.setSize(spriteState.width, spriteState.height);
      sprite.blendMode = spriteState.blendMode;
      apply2DLayerOrderState(sprite);
      node = sprite;
      metadata = {
        nodeKind: NODE_KIND.SPRITE_2D,
        transform2DState: transform2D,
        sprite2DState: spriteState,
      };
    } else if (nodeKind === NODE_KIND.SPRITE_SHEET_2D) {
      const sheetState = cloneSpriteSheet2DSnapshot(options?.spriteSheet2D);
      const url =
        this.#deps.textureCache.resolveSourceUrl(sheetState.textureAssetId) ??
        DEFAULT_SPRITE_SHEET_TEXTURE_URL;
      const info = new RedGPU.Display.SpriteSheetInfo(
        ctx,
        url,
        sheetState.segmentW,
        sheetState.segmentH,
        {
          startIndex: sheetState.startIndex,
          endIndex: sheetState.endIndex,
          loop: sheetState.loop,
          frameRate: sheetState.frameRate,
        }
      );
      const sheet = new RedGPU.Display.SpriteSheet2D(ctx, info);
      sheet.name = options?.name ?? `SpriteSheet2D_${this.#deps.idMap.size + 1}`;
      sheet.material.opacity = sheetState.opacity;
      applyTintToMaterial2D(sheet.material as TintableMaterial2D, sheetState, null);
      sheet.blendMode = sheetState.blendMode;
      apply2DLayerOrderState(sheet);
      node = sheet;
      metadata = {
        nodeKind: NODE_KIND.SPRITE_SHEET_2D,
        transform2DState: transform2D,
        spriteSheet2DState: sheetState,
      };
    } else if (nodeKind === NODE_KIND.TEXT_FIELD_2D) {
      const textState = cloneTextField2DSnapshot(options?.textField2D);
      const tf = new RedGPU.Display.TextField2D(ctx, textState.useSmoothing);
      tf.name = options?.name ?? `TextField2D_${this.#deps.idMap.size + 1}`;
      this.#applyTextField2DProps(tf, textState);
      apply2DLayerOrderState(tf);
      node = tf;
      metadata = {
        nodeKind: NODE_KIND.TEXT_FIELD_2D,
        transform2DState: transform2D,
        textField2DState: textState,
      };
    } else {
      return null;
    }

    const id = this.#deps.idMap.register(node, options?.id);
    this.#deps.nodeMetaMap.set(node, metadata);
    this.#deps.applyInitialFlags(node, options);
    return { node, id, metadata };
  }

  getTransform2DState(node: object): Transform2DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(node);
    if (!meta?.transform2DState) return null;
    return cloneTransform2DSnapshot(meta.transform2DState);
  }

  applyTransform2D(
    node: UI2DNodeObject,
    state: Transform2DSnapshot,
    viewportW: number,
    viewportH: number,
    isRoot: boolean
  ): boolean {
    const meta = this.#deps.nodeMetaMap.get(node);
    if (!meta) return false;
    const normalized = cloneTransform2DSnapshot(state);
    meta.transform2DState = normalized;

    if (isRoot) {
      resolveAnchoredPosition2D(normalized, viewportW, viewportH, SCRATCH_ANCHOR_POS);
      node.x = SCRATCH_ANCHOR_POS[0];
      node.y = SCRATCH_ANCHOR_POS[1];
    } else {
      node.x = normalized.offsetX;
      node.y = normalized.offsetY;
    }
    node.rotation = normalized.rotation;
    node.scaleX = normalized.scaleX;
    node.scaleY = normalized.scaleY;
    node.pivotX = normalized.pivotX;
    node.pivotY = normalized.pivotY;
    return true;
  }

  getSprite2DState(node: object): Sprite2DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(node);
    if (meta?.nodeKind !== NODE_KIND.SPRITE_2D) return null;
    return meta.sprite2DState
      ? cloneSprite2DSnapshot(meta.sprite2DState)
      : createDefaultSprite2DSnapshot();
  }

  applySprite2DState(node: object, next: Sprite2DSnapshot): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(node);
    if (!ctx || meta?.nodeKind !== NODE_KIND.SPRITE_2D) return false;
    if (!(node instanceof RedGPU.Display.Sprite2D)) return false;

    const prev = meta.sprite2DState ?? null;
    const normalized = cloneSprite2DSnapshot(next);
    const texChanged = !prev || prev.textureAssetId !== normalized.textureAssetId;

    if (texChanged) {
      const tex = this.#deps.textureCache.acquire(normalized.textureAssetId);
      const nextMat = tex
        ? new RedGPU.Material.BitmapMaterial(ctx, tex)
        : new RedGPU.Material.ColorMaterial(ctx, normalized.colorHex);
      nextMat.opacity = normalized.opacity;
      node.material = nextMat;
    } else if (node.material instanceof RedGPU.Material.ColorMaterial) {
      if (!prev || prev.colorHex !== normalized.colorHex) {
        node.material.color.setColorByHEX(normalized.colorHex);
      }
      node.material.opacity = normalized.opacity;
    } else if (node.material) {
      node.material.opacity = normalized.opacity;
    }

    applyTintToMaterial2D(
      node.material as TintableMaterial2D,
      normalized,
      texChanged ? null : prev
    );
    node.setSize(normalized.width, normalized.height);
    node.blendMode = normalized.blendMode;
    apply2DLayerOrderState(node);
    meta.sprite2DState = normalized;
    return true;
  }

  getSpriteSheet2DState(node: object): SpriteSheet2DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(node);
    if (meta?.nodeKind !== NODE_KIND.SPRITE_SHEET_2D) return null;
    return meta.spriteSheet2DState
      ? cloneSpriteSheet2DSnapshot(meta.spriteSheet2DState)
      : createDefaultSpriteSheet2DSnapshot();
  }

  applySpriteSheet2DState(node: object, next: SpriteSheet2DSnapshot): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(node);
    if (!ctx || meta?.nodeKind !== NODE_KIND.SPRITE_SHEET_2D) return false;
    if (!(node instanceof RedGPU.Display.SpriteSheet2D)) return false;

    const prev = meta.spriteSheet2DState ?? null;
    const normalized = cloneSpriteSheet2DSnapshot(next);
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
      const url =
        this.#deps.textureCache.resolveSourceUrl(normalized.textureAssetId) ??
        DEFAULT_SPRITE_SHEET_TEXTURE_URL;
      node.spriteSheetInfo = new RedGPU.Display.SpriteSheetInfo(
        ctx,
        url,
        normalized.segmentW,
        normalized.segmentH,
        {
          startIndex: normalized.startIndex,
          endIndex: normalized.endIndex,
          loop: normalized.loop,
          frameRate: normalized.frameRate,
        }
      );
    } else if (rangeChanged) {
      node.startIndex = normalized.startIndex;
      node.endIndex = normalized.endIndex;
    }

    node.loop = normalized.loop;
    node.frameRate = normalized.frameRate;
    node.material.opacity = normalized.opacity;
    applyTintToMaterial2D(node.material as TintableMaterial2D, normalized, prev);
    node.blendMode = normalized.blendMode;
    apply2DLayerOrderState(node);
    meta.spriteSheet2DState = normalized;
    return true;
  }

  controlSpriteSheet2DPlayback(node: object, action: 'play' | 'pause' | 'stop'): boolean {
    if (!(node instanceof RedGPU.Display.SpriteSheet2D)) return false;
    if (action === 'play') node.play();
    else if (action === 'pause') node.pause();
    else node.stop();
    return true;
  }

  getSpriteSheet2DPlaybackState(node: object): 'play' | 'pause' | 'stop' | null {
    if (!(node instanceof RedGPU.Display.SpriteSheet2D)) return null;
    const st = node.state;
    return st === 'play' || st === 'pause' || st === 'stop' ? st : null;
  }

  getTextField2DState(node: object): TextField2DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(node);
    if (meta?.nodeKind !== NODE_KIND.TEXT_FIELD_2D) return null;
    return meta.textField2DState
      ? cloneTextField2DSnapshot(meta.textField2DState)
      : createDefaultTextField2DSnapshot();
  }

  applyTextField2DState(node: object, next: TextField2DSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(node);
    if (meta?.nodeKind !== NODE_KIND.TEXT_FIELD_2D) return false;
    if (!(node instanceof RedGPU.Display.TextField2D)) return false;

    const prev = meta.textField2DState ?? null;
    const normalized = cloneTextField2DSnapshot(next);
    this.#applyTextField2DProps(node, normalized, prev);
    meta.textField2DState = normalized;
    return true;
  }

  dispose2DNode(node: object): void {
    if (node instanceof RedGPU.Display.TextField2D && !this.#destroyedTextFields.has(node)) {
      this.#destroyedTextFields.add(node);
      node.destroy();
    }
  }

  #applyTextField2DProps(
    tf: RedGPU.Display.TextField2D,
    state: TextField2DSnapshot,
    prev: TextField2DSnapshot | null = null
  ): void {
    tf.text = escapeTextToHtml(state.text);
    tf.fontFamily = state.fontFamily;
    tf.fontSize = state.fontSize;
    tf.fontWeight = state.fontWeight;
    tf.fontStyle = state.fontStyle;
    tf.color = state.color;
    const bgAlpha = Math.max(0, Math.min(1, state.backgroundOpacity));
    if (bgAlpha <= 0 || state.background === 'transparent') {
      tf.background = 'transparent';
    } else {
      const hex = state.background.replace('#', '');
      const r = parseInt(hex.slice(0, 2), 16) || 0;
      const g = parseInt(hex.slice(2, 4), 16) || 0;
      const b = parseInt(hex.slice(4, 6), 16) || 0;
      tf.background = bgAlpha >= 0.999 ? state.background : `rgba(${r}, ${g}, ${b}, ${bgAlpha.toFixed(2)})`;
    }
    tf.border = state.borderWidth > 0 ? `${state.borderWidth}px solid ${state.borderColor}` : '';
    tf.padding = state.padding;
    tf.borderRadius = formatBorderRadius(state.borderRadius);
    tf.textAlign = state.textAlign;
    tf.letterSpacing = state.letterSpacing;
    tf.lineHeight = state.lineHeight;
    tf.useSmoothing = state.useSmoothing;
    tf.blendMode = state.blendMode;
    applyTintToMaterial2D(tf.material as TintableMaterial2D, state, prev);
  }
}
