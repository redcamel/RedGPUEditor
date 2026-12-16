import * as RedGPU from 'redgpu';
import {
  cloneParticleEmitterSnapshot,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../editor/core/ParticleTypes';
import {
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  createDefaultTextField3DSnapshot,
  encodeTextFieldHtml,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
} from '../editor/core/RuntimeSimulationTypes';
import {
  applyTintToRedGPUMaterial,
  type TintableRedGPUMaterial,
} from '../editor/viewport/material/ViewportMaterialBridge';
import {
  applyParticleEmitterProps,
  applySprite3DBillboardProps,
  applyTextField3DProps,
} from './appliers/ParticleAndTextApplier';
import {
  buildDefaultSpriteSheetDataUrl,
  type RuntimeTextureResolver,
} from './RuntimeTextureResolver';

export function createRuntimeSprite3D(
  ctx: RedGPU.Context.RedGPUContext,
  textureResolver: RuntimeTextureResolver,
  name: string,
  rawState?: Sprite3DSnapshot
): RedGPU.Display.Sprite3D {
  const state = rawState ? cloneSprite3DSnapshot(rawState) : createDefaultSprite3DSnapshot();
  const texture = textureResolver.acquireOrFallback(state.textureAssetId);
  const material = new RedGPU.Material.BitmapMaterial(ctx, texture);
  applyTintToRedGPUMaterial(material as TintableRedGPUMaterial, state, null);
  const sprite = new RedGPU.Display.Sprite3D(ctx, material);
  sprite.name = name;
  applySprite3DBillboardProps(sprite, state);
  return sprite;
}

export function createRuntimeSpriteSheet3D(
  ctx: RedGPU.Context.RedGPUContext,
  textureResolver: RuntimeTextureResolver,
  name: string,
  rawState?: SpriteSheet3DSnapshot
): RedGPU.Display.SpriteSheet3D {
  const state = rawState
    ? cloneSpriteSheet3DSnapshot(rawState)
    : createDefaultSpriteSheet3DSnapshot();
  const resolvedUrl =
    textureResolver.resolveUrl(state.textureAssetId) ??
    buildDefaultSpriteSheetDataUrl(state.segmentW, state.segmentH);
  const info = new RedGPU.Display.SpriteSheetInfo(ctx, resolvedUrl, state.segmentW, state.segmentH, {
    startIndex: state.startIndex,
    endIndex: state.endIndex,
    loop: state.loop,
    frameRate: state.frameRate,
  });
  const sheet = new RedGPU.Display.SpriteSheet3D(ctx, info);
  sheet.name = name;
  applySprite3DBillboardProps(sheet, state);
  applyTintToRedGPUMaterial(sheet.material as TintableRedGPUMaterial, state, null);
  sheet.play();
  return sheet;
}

export function createRuntimeTextField3D(
  ctx: RedGPU.Context.RedGPUContext,
  name: string,
  rawState?: TextField3DSnapshot
): RedGPU.Display.TextField3D {
  const state = rawState ? cloneTextField3DSnapshot(rawState) : createDefaultTextField3DSnapshot();
  const tf = new RedGPU.Display.TextField3D(ctx, encodeTextFieldHtml(state.text));
  tf.name = name;
  applyTextField3DProps(tf, state, null, true);
  return tf;
}

export function createRuntimeParticleEmitter(
  ctx: RedGPU.Context.RedGPUContext,
  textureResolver: RuntimeTextureResolver,
  name: string,
  rawState?: ParticleEmitterSnapshot
): RedGPU.Display.ParticleEmitter {
  const state = rawState
    ? cloneParticleEmitterSnapshot(rawState)
    : createDefaultParticleEmitterSnapshot();
  const emitter = new RedGPU.Display.ParticleEmitter(ctx, {
    maxParticles: state.maxParticles,
    simulationSpace: state.simulationSpace,
  });
  emitter.name = name;
  applyParticleEmitterProps(ctx, emitter, state, null, (id) => textureResolver.acquire(id));
  emitter.play();
  return emitter;
}
