import * as RedGPU from 'redgpu';
import { NODE_KIND } from '../editor/core/PrimitiveTypes';
import {
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
  resolveAnchoredPosition2D,
  type TextField2DSnapshot,
  type Transform2DSnapshot,
} from '../editor/core/UI2DTypes';
import type { SerializedNode2D } from '../editor/serialization/SceneSchema';
import {
  applyTintToRedGPUMaterial,
  type TintableRedGPUMaterial,
} from '../editor/viewport/ViewportMaterialBridge';
import { asSceneContainerLike } from '../editor/viewport/redgpuInternalTypes';
import {
  buildDefaultSpriteSheetDataUrl,
  type RuntimeTextureResolver,
} from './RuntimeTextureResolver';

const SCRATCH_ANCHOR_POS = new Float32Array(2);

type RuntimeUI2DNode =
  | RedGPU.Display.Group2D
  | RedGPU.Display.Sprite2D
  | RedGPU.Display.SpriteSheet2D
  | RedGPU.Display.TextField2D;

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
  if (node.material) {
    node.material.transparent = false;
  }
  if (node.depthStencilState) {
    node.depthStencilState.depthWriteEnabled = false;
    node.depthStencilState.depthCompare = RedGPU.GPU_COMPARE_FUNCTION.ALWAYS;
  }
}

function applyTextField2DProps(tf: RedGPU.Display.TextField2D, state: TextField2DSnapshot): void {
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
    tf.background =
      bgAlpha >= 0.999 ? state.background : `rgba(${r}, ${g}, ${b}, ${bgAlpha.toFixed(2)})`;
  }
  tf.border = state.borderWidth > 0 ? `${state.borderWidth}px solid ${state.borderColor}` : '';
  tf.padding = state.padding;
  tf.borderRadius = formatBorderRadius(state.borderRadius);
  tf.textAlign = state.textAlign;
  tf.letterSpacing = state.letterSpacing;
  tf.lineHeight = state.lineHeight;
  tf.useSmoothing = state.useSmoothing;
  tf.blendMode = state.blendMode;
  applyTintToRedGPUMaterial(tf.material as TintableRedGPUMaterial, state, null);
}

export interface RuntimeUI2DHandle {
  view2D: RedGPU.Display.View2D;
  scene2D: RedGPU.Display.Scene;
  dispose(): void;
}

export function hydrateRuntimeUI2D(
  ctx: RedGPU.Context.RedGPUContext,
  ui2dNodes: SerializedNode2D[],
  nodesById: Map<string, object>,
  textureResolver: RuntimeTextureResolver
): RuntimeUI2DHandle | null {
  if (!Array.isArray(ui2dNodes) || ui2dNodes.length === 0) {
    return null;
  }

  const scene2D = new RedGPU.Display.Scene();
  scene2D.useBackgroundColor = false;
  const view2D = new RedGPU.Display.View2D(ctx, scene2D);
  ctx.addView(view2D);

  const canvas = ctx.htmlCanvas;
  const getViewportSize = (): { w: number; h: number } => {
    const rect = canvas?.getBoundingClientRect();
    const w = rect && rect.width > 0 ? rect.width : window.innerWidth || 1280;
    const h = rect && rect.height > 0 ? rect.height : window.innerHeight || 720;
    return { w, h };
  };

  const rootAnchored: Array<{ node: RuntimeUI2DNode; transform: Transform2DSnapshot }> = [];
  const textFieldsToDestroy: RedGPU.Display.TextField2D[] = [];
  const initialSize = getViewportSize();

  const attach2DNode = (
    item: SerializedNode2D,
    parent: RedGPU.Display.Scene | RuntimeUI2DNode,
    isRoot: boolean
  ): void => {
    const transform2D = cloneTransform2DSnapshot(item.transform2D);
    let created: RuntimeUI2DNode | null = null;

    if (item.nodeKind === NODE_KIND.GROUP_2D) {
      created = new RedGPU.Display.Group2D(item.name);
    } else if (item.nodeKind === NODE_KIND.SPRITE_2D) {
      const spriteState = cloneSprite2DSnapshot(item.sprite2D);
      const tex = textureResolver.acquire(spriteState.textureAssetId);
      const material = tex
        ? new RedGPU.Material.BitmapMaterial(ctx, tex)
        : new RedGPU.Material.ColorMaterial(ctx, spriteState.colorHex);
      material.opacity = spriteState.opacity;
      applyTintToRedGPUMaterial(material as TintableRedGPUMaterial, spriteState, null);
      const sprite = new RedGPU.Display.Sprite2D(ctx, material);
      sprite.name = item.name;
      sprite.setSize(spriteState.width, spriteState.height);
      sprite.blendMode = spriteState.blendMode;
      apply2DLayerOrderState(sprite);
      created = sprite;
    } else if (item.nodeKind === NODE_KIND.SPRITE_SHEET_2D) {
      const sheetState = cloneSpriteSheet2DSnapshot(item.spriteSheet2D);
      const url =
        textureResolver.resolveUrl(sheetState.textureAssetId) ??
        buildDefaultSpriteSheetDataUrl(sheetState.segmentW, sheetState.segmentH);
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
      sheet.name = item.name;
      sheet.material.opacity = sheetState.opacity;
      applyTintToRedGPUMaterial(sheet.material as TintableRedGPUMaterial, sheetState, null);
      sheet.blendMode = sheetState.blendMode;
      apply2DLayerOrderState(sheet);
      sheet.play();
      created = sheet;
    } else if (item.nodeKind === NODE_KIND.TEXT_FIELD_2D) {
      const textState = cloneTextField2DSnapshot(item.textField2D);
      const tf = new RedGPU.Display.TextField2D(ctx, textState.useSmoothing);
      tf.name = item.name;
      applyTextField2DProps(tf, textState);
      apply2DLayerOrderState(tf);
      textFieldsToDestroy.push(tf);
      created = tf;
    }

    if (!created) return;

    if (isRoot) {
      resolveAnchoredPosition2D(transform2D, initialSize.w, initialSize.h, SCRATCH_ANCHOR_POS);
      created.x = SCRATCH_ANCHOR_POS[0];
      created.y = SCRATCH_ANCHOR_POS[1];
      rootAnchored.push({ node: created, transform: transform2D });
    } else {
      created.x = transform2D.offsetX;
      created.y = transform2D.offsetY;
    }
    created.rotation = transform2D.rotation;
    created.scaleX = transform2D.scaleX;
    created.scaleY = transform2D.scaleY;
    created.pivotX = transform2D.pivotX;
    created.pivotY = transform2D.pivotY;
    if (typeof item.visible === 'boolean') {
      created.visible = item.visible;
    }

    asSceneContainerLike<object>(parent).addChild(created);
    nodesById.set(item.id, created);

    if (Array.isArray(item.children)) {
      for (let i = 0; i < item.children.length; i += 1) {
        attach2DNode(item.children[i], created, false);
      }
    }
  };

  for (let i = 0; i < ui2dNodes.length; i += 1) {
    attach2DNode(ui2dNodes[i], scene2D, true);
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function' && canvas && rootAnchored.length > 0) {
    resizeObserver = new ResizeObserver(() => {
      const size = getViewportSize();
      for (let i = 0; i < rootAnchored.length; i += 1) {
        const entry = rootAnchored[i];
        resolveAnchoredPosition2D(entry.transform, size.w, size.h, SCRATCH_ANCHOR_POS);
        entry.node.x = SCRATCH_ANCHOR_POS[0];
        entry.node.y = SCRATCH_ANCHOR_POS[1];
      }
    });
    resizeObserver.observe(canvas);
  }

  return {
    view2D,
    scene2D,
    dispose(): void {
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      for (let i = 0; i < textFieldsToDestroy.length; i += 1) {
        textFieldsToDestroy[i].destroy();
      }
      textFieldsToDestroy.length = 0;
      rootAnchored.length = 0;
      ctx.removeView(view2D);
    },
  };
}
