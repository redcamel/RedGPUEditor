import * as RedGPU from 'redgpu';
import {
  PARTICLE_MESH_PRIMITIVE,
  PARTICLE_RENDER_MODE,
  PARTICLE_SHAPE_TYPE,
  cloneParticleEmitterSnapshot,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
  type ParticleMeshPrimitive,
} from '../editor/core/ParticleTypes';
import {
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  createDefaultTextField3DSnapshot,
  encodeTextFieldHtml,
  resolveTextFieldBackgroundCss,
  resolveTextFieldBorderCss,
  resolveTextFieldBorderRadiusCss,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
} from '../editor/core/RuntimeSimulationTypes';
import { getBuiltinParticleTexture } from '../editor/viewport/ParticleBuiltinTextureFactory';
import {
  applyTintToRedGPUMaterial,
  type TintableRedGPUMaterial,
} from '../editor/viewport/ViewportMaterialBridge';
import {
  buildDefaultSpriteSheetDataUrl,
  type RuntimeTextureResolver,
} from './RuntimeTextureResolver';

const particlePrimitiveCache = new WeakMap<
  RedGPU.Context.RedGPUContext,
  Map<
    ParticleMeshPrimitive,
    RedGPU.Primitive.Box | RedGPU.Primitive.Sphere | RedGPU.Primitive.Cylinder | RedGPU.Primitive.Torus
  >
>();

function getParticlePrimitive(
  ctx: RedGPU.Context.RedGPUContext,
  kind: ParticleMeshPrimitive
): RedGPU.Primitive.Box | RedGPU.Primitive.Sphere | RedGPU.Primitive.Cylinder | RedGPU.Primitive.Torus {
  let map = particlePrimitiveCache.get(ctx);
  if (!map) {
    map = new Map();
    particlePrimitiveCache.set(ctx, map);
  }
  const existing = map.get(kind);
  if (existing) return existing;

  let geom:
    | RedGPU.Primitive.Box
    | RedGPU.Primitive.Sphere
    | RedGPU.Primitive.Cylinder
    | RedGPU.Primitive.Torus;
  if (kind === PARTICLE_MESH_PRIMITIVE.SPHERE) {
    geom = new RedGPU.Primitive.Sphere(ctx, 0.5, 16, 12);
  } else if (kind === PARTICLE_MESH_PRIMITIVE.CYLINDER) {
    geom = new RedGPU.Primitive.Cylinder(ctx, 0.35, 0.35, 0.8, 14, 1);
  } else if (kind === PARTICLE_MESH_PRIMITIVE.TORUS) {
    geom = new RedGPU.Primitive.Torus(ctx, 0.45, 0.16, 14, 10);
  } else {
    geom = new RedGPU.Primitive.Box(ctx, 0.7, 0.7, 0.7);
  }
  map.set(kind, geom);
  return geom;
}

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
  sprite.useBillboard = state.useBillboard;
  sprite.usePixelSize = state.usePixelSize;
  sprite.worldSize = state.worldSize;
  sprite.pixelSize = state.pixelSize;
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
  sheet.useBillboard = state.useBillboard;
  sheet.usePixelSize = state.usePixelSize;
  sheet.worldSize = state.worldSize;
  sheet.pixelSize = state.pixelSize;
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
  tf.fontFamily = state.fontFamily;
  tf.fontSize = state.fontSize;
  tf.fontWeight = state.fontWeight;
  tf.fontStyle = state.fontStyle;
  tf.color = state.color;
  tf.background = resolveTextFieldBackgroundCss(state.background, state.backgroundOpacity);
  tf.border = resolveTextFieldBorderCss(state.borderWidth, state.borderColor);
  tf.padding = state.padding;
  tf.borderRadius = resolveTextFieldBorderRadiusCss(state.borderRadius);
  tf.letterSpacing = state.letterSpacing;
  tf.lineHeight = state.lineHeight;
  tf.textAlign = state.textAlign;
  tf.useBillboard = state.useBillboard;
  tf.usePixelSize = state.usePixelSize;
  tf.worldSize = state.worldSize;
  applyTintToRedGPUMaterial(tf.material as TintableRedGPUMaterial, state, null);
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

  if (state.renderMode === PARTICLE_RENDER_MODE.MESH) {
    emitter.geometry = getParticlePrimitive(ctx, state.meshPrimitive);
  }
  emitter.renderMode = state.renderMode;
  emitter.lifetimeRange = [state.lifetimeMin, state.lifetimeMax];
  emitter.speedRange = [state.speedMin, state.speedMax];
  emitter.startSizeRange = [state.startSizeMin, state.startSizeMax];
  emitter.endSizeRange = [state.endSizeMin, state.endSizeMax];
  emitter.startRotationRange = [state.startRotationMin, state.startRotationMax];
  emitter.angularVelocityRange = [state.angularVelocityMin, state.angularVelocityMax];
  emitter.startAlpha = state.startAlpha;
  emitter.endAlpha = state.endAlpha;
  emitter.stretchLengthScale = state.stretchLengthScale;
  emitter.stretchSpeedScale = state.stretchSpeedScale;
  emitter.gravity = [state.gravityX, state.gravityY, state.gravityZ];
  emitter.drag = state.drag;

  if (emitter.material instanceof RedGPU.Display.ParticleMaterial) {
    emitter.material.diffuseTexture =
      textureResolver.acquire(state.textureAssetId) ??
      getBuiltinParticleTexture(ctx, state.builtinTexture);
    emitter.material.blendMode = state.blendMode;
    emitter.softParticleDistance = state.softParticleDistance;
  }

  emitter.emission.rate = state.rate;
  emitter.emission.duration = state.duration;
  emitter.emission.loop = state.loop;

  emitter.shape.type = state.shapeType;
  emitter.shape.boxSize = [state.boxWidth, state.boxHeight, state.boxDepth];
  emitter.shape.radius = state.radius;
  emitter.shape.innerRadius = state.innerRadius;
  emitter.shape.angle = state.angle;
  emitter.shape.height = state.height;
  emitter.shape.emitFromShell = state.emitFromShell;
  emitter.shape.randomizeDirection = state.randomizeDirection;
  if (state.shapeType === PARTICLE_SHAPE_TYPE.MESH) {
    emitter.shape.setSourceGeometry(getParticlePrimitive(ctx, state.shapeMeshPrimitive));
  }

  if (state.colorOverLifetimeEnabled && state.colorStops.length > 0) {
    emitter.colorOverLifetime.setGradient(state.colorStops);
  }
  emitter.colorOverLifetime.enabled = state.colorOverLifetimeEnabled;

  emitter.flipbook.set(
    state.flipbookColumns,
    state.flipbookRows,
    state.flipbookUseFrameBlend,
    state.flipbookCycles
  );

  emitter.forces.curlNoiseStrength = state.curlNoiseStrength;
  emitter.forces.curlNoiseFrequency = state.curlNoiseFrequency;
  emitter.forces.curlNoiseScrollSpeed = state.curlNoiseScrollSpeed;
  emitter.forces.useWind = state.useWind;
  emitter.forces.windMultiplier = state.windMultiplier;

  emitter.collision.mode = state.collisionMode;
  emitter.collision.planeY = state.collisionPlaneY;
  emitter.collision.bounce = state.collisionBounce;
  emitter.collision.friction = state.collisionFriction;
  emitter.collision.lifeLoss = state.collisionLifeLoss;

  emitter.play();
  return emitter;
}
