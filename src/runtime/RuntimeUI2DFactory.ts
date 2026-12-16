import * as RedGPU from 'redgpu';
import { NODE_KIND } from '../editor/core/PrimitiveTypes';
import {
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
  type Transform2DSnapshot,
} from '../editor/core/UI2DTypes';
import type { SerializedNode2D } from '../editor/serialization/SceneSchema';
import {
  applyTintToRedGPUMaterial,
  type TintableRedGPUMaterial,
} from '../editor/viewport/material/ViewportMaterialBridge';
import { asSceneContainerLike } from '../editor/viewport/redgpuInternalTypes';
import {
  apply2DLayerOrderState,
  applyTextField2DProps,
  applyTransform2DToNode,
} from './appliers/ParticleAndTextApplier';
import {
  buildDefaultSpriteSheetDataUrl,
  type RuntimeTextureResolver,
} from './RuntimeTextureResolver';

type RuntimeUI2DNode =
  | RedGPU.Display.Group2D
  | RedGPU.Display.Sprite2D
  | RedGPU.Display.SpriteSheet2D
  | RedGPU.Display.TextField2D;

function assertNever2DNodeKind(kind: never): null {
  throw new Error(`Unhandled NodeKind in RuntimeUI2DFactory: ${String(kind)}`);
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
    const kind = item.nodeKind;

    switch (kind) {
      case NODE_KIND.GROUP_2D: {
        created = new RedGPU.Display.Group2D(item.name);
        break;
      }
      case NODE_KIND.SPRITE_2D: {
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
        break;
      }
      case NODE_KIND.SPRITE_SHEET_2D: {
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
        break;
      }
      case NODE_KIND.TEXT_FIELD_2D: {
        const textState = cloneTextField2DSnapshot(item.textField2D);
        const tf = new RedGPU.Display.TextField2D(ctx, textState.useSmoothing);
        tf.name = item.name;
        applyTextField2DProps(tf, textState, null);
        apply2DLayerOrderState(tf);
        textFieldsToDestroy.push(tf);
        created = tf;
        break;
      }
      case NODE_KIND.BOX:
      case NODE_KIND.SPHERE:
      case NODE_KIND.PLANE:
      case NODE_KIND.GROUND:
      case NODE_KIND.CYLINDER:
      case NODE_KIND.CONE:
      case NODE_KIND.CAPSULE:
      case NODE_KIND.TORUS:
      case NODE_KIND.ROUNDED_BOX:
      case NODE_KIND.GROUP:
      case NODE_KIND.CAMERA:
      case NODE_KIND.DIRECTIONAL_LIGHT:
      case NODE_KIND.POINT_LIGHT:
      case NODE_KIND.SPOT_LIGHT:
      case NODE_KIND.GLTF_MODEL:
      case NODE_KIND.SPRITE_3D:
      case NODE_KIND.SPRITE_SHEET_3D:
      case NODE_KIND.TEXT_FIELD_3D:
      case NODE_KIND.PARTICLE_EMITTER:
        return;
      default:
        assertNever2DNodeKind(kind);
        return;
    }

    if (!created) return;

    applyTransform2DToNode(created, transform2D, initialSize.w, initialSize.h, isRoot);
    if (isRoot) {
      rootAnchored.push({ node: created, transform: transform2D });
    }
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
        applyTransform2DToNode(entry.node, entry.transform, size.w, size.h, true);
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
