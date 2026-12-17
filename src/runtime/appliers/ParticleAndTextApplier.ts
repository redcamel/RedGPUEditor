import * as RedGPU from 'redgpu';
import {
  PARTICLE_RENDER_MODE,
  PARTICLE_SHAPE_TYPE,
  type ParticleColorStopSnapshot,
  type ParticleEmitterSnapshot,
} from '../../editor/core/ParticleTypes';
import {
  encodeTextFieldHtml,
  isSameTextFieldBorderRadius,
  resolveTextFieldBackgroundCss,
  resolveTextFieldBorderCss,
  resolveTextFieldBorderRadiusCss,
  type TextField3DSnapshot,
} from '../../editor/core/RuntimeSimulationTypes';
import {
  resolveAnchoredPosition2D,
  type TextField2DSnapshot,
  type Transform2DSnapshot,
} from '../../editor/core/UI2DTypes';
import { getBuiltinParticleTexture } from '../../editor/viewport/ParticleBuiltinTextureFactory';
import {
  applyTintToRedGPUMaterial,
  type TintableRedGPUMaterial,
} from '../../editor/viewport/material/ViewportMaterialBridge';
import { getCachedParticlePrimitive } from './PrimitiveGeometryFactory';

const SCRATCH_ANCHOR_POS = new Float32Array(2);

function areColorStopsEqual(
  a: ParticleColorStopSnapshot[] | undefined,
  b: ParticleColorStopSnapshot[]
): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const sa = a[i];
    const sb = b[i];
    if (
      sa.time !== sb.time ||
      sa.color[0] !== sb.color[0] ||
      sa.color[1] !== sb.color[1] ||
      sa.color[2] !== sb.color[2] ||
      sa.color[3] !== sb.color[3]
    ) {
      return false;
    }
  }
  return true;
}

export function applyParticleEmitterProps(
  ctx: RedGPU.Context.RedGPUContext,
  emitter: RedGPU.Display.ParticleEmitter,
  next: ParticleEmitterSnapshot,
  prev: ParticleEmitterSnapshot | null,
  acquireTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null
): void {
  if (prev && prev.maxParticles !== next.maxParticles) {
    emitter.maxParticles = next.maxParticles;
  }
  if (!prev || prev.simulationSpace !== next.simulationSpace) {
    emitter.simulationSpace = next.simulationSpace;
  }

  const meshPrimChanged = !prev || prev.meshPrimitive !== next.meshPrimitive;
  const renderModeChanged = !prev || prev.renderMode !== next.renderMode;
  if (next.renderMode === PARTICLE_RENDER_MODE.MESH && (meshPrimChanged || renderModeChanged)) {
    emitter.geometry = getCachedParticlePrimitive(ctx, next.meshPrimitive);
  }
  if (renderModeChanged) {
    emitter.renderMode = next.renderMode;
  }

  emitter.lifetimeRange = [next.lifetimeMin, next.lifetimeMax];
  emitter.speedRange = [next.speedMin, next.speedMax];
  emitter.startSizeRange = [next.startSizeMin, next.startSizeMax];
  emitter.endSizeRange = [next.endSizeMin, next.endSizeMax];
  emitter.startRotationRange = [next.startRotationMin, next.startRotationMax];
  emitter.angularVelocityRange = [next.angularVelocityMin, next.angularVelocityMax];
  emitter.startAlpha = next.startAlpha;
  emitter.endAlpha = next.endAlpha;
  emitter.stretchLengthScale = next.stretchLengthScale;
  emitter.stretchSpeedScale = next.stretchSpeedScale;
  emitter.gravity = [next.gravityX, next.gravityY, next.gravityZ];
  emitter.drag = next.drag;

  if (emitter.material instanceof RedGPU.Display.CoreParticle.ParticleMaterial) {
    const textureChanged =
      !prev ||
      prev.textureAssetId !== next.textureAssetId ||
      prev.builtinTexture !== next.builtinTexture;
    if (textureChanged) {
      emitter.material.diffuseTexture =
        acquireTexture(next.textureAssetId) ?? getBuiltinParticleTexture(ctx, next.builtinTexture);
    }
    if (!prev || prev.blendMode !== next.blendMode) {
      emitter.material.blendMode = next.blendMode;
    }
    if (!prev || prev.softParticleDistance !== next.softParticleDistance) {
      emitter.softParticleDistance = next.softParticleDistance;
    }
  }

  emitter.emission.rate = next.rate;
  emitter.emission.duration = next.duration;
  emitter.emission.loop = next.loop;

  const shapeTypeChanged = !prev || prev.shapeType !== next.shapeType;
  const shapeMeshChanged = !prev || prev.shapeMeshPrimitive !== next.shapeMeshPrimitive;
  emitter.shape.type = next.shapeType;
  emitter.shape.boxSize = [next.boxWidth, next.boxHeight, next.boxDepth];
  emitter.shape.radius = next.radius;
  emitter.shape.innerRadius = next.innerRadius;
  emitter.shape.angle = next.angle;
  emitter.shape.height = next.height;
  emitter.shape.emitFromShell = next.emitFromShell;
  emitter.shape.randomizeDirection = next.randomizeDirection;
  if (next.shapeType === PARTICLE_SHAPE_TYPE.MESH && (shapeTypeChanged || shapeMeshChanged)) {
    emitter.shape.setSourceGeometry(getCachedParticlePrimitive(ctx, next.shapeMeshPrimitive));
  } else if (shapeTypeChanged && prev?.shapeType === PARTICLE_SHAPE_TYPE.MESH) {
    emitter.shape.setSourceGeometry(null);
  }

  const stopsChanged = !prev || !areColorStopsEqual(prev.colorStops, next.colorStops);
  const turnedOn = next.colorOverLifetimeEnabled && !prev?.colorOverLifetimeEnabled;
  if (next.colorOverLifetimeEnabled && (stopsChanged || turnedOn)) {
    emitter.colorOverLifetime.setGradient(next.colorStops);
  } else if (prev && !areColorStopsEqual(prev.colorStops, next.colorStops)) {
    emitter.colorOverLifetime.setGradient(next.colorStops);
  }
  emitter.colorOverLifetime.enabled = next.colorOverLifetimeEnabled;

  if (
    !prev ||
    prev.flipbookColumns !== next.flipbookColumns ||
    prev.flipbookRows !== next.flipbookRows ||
    prev.flipbookCycles !== next.flipbookCycles ||
    prev.flipbookUseFrameBlend !== next.flipbookUseFrameBlend
  ) {
    emitter.flipbook.set(
      next.flipbookColumns,
      next.flipbookRows,
      next.flipbookUseFrameBlend,
      next.flipbookCycles
    );
  }

  emitter.forces.curlNoiseStrength = next.curlNoiseStrength;
  emitter.forces.curlNoiseFrequency = next.curlNoiseFrequency;
  emitter.forces.curlNoiseScrollSpeed = next.curlNoiseScrollSpeed;
  emitter.forces.useWind = next.useWind;
  emitter.forces.windMultiplier = next.windMultiplier;

  emitter.collision.mode = next.collisionMode;
  emitter.collision.planeY = next.collisionPlaneY;
  emitter.collision.bounce = next.collisionBounce;
  emitter.collision.friction = next.collisionFriction;
  emitter.collision.lifeLoss = next.collisionLifeLoss;
}

export function applySprite3DBillboardProps(
  target: {
    useBillboard: boolean;
    usePixelSize: boolean;
    worldSize: number;
    pixelSize: number;
  },
  state: {
    useBillboard: boolean;
    usePixelSize: boolean;
    worldSize: number;
    pixelSize: number;
  }
): void {
  target.useBillboard = state.useBillboard;
  target.usePixelSize = state.usePixelSize;
  target.worldSize = state.worldSize;
  target.pixelSize = state.pixelSize;
}

export function applyTextField3DProps(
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
  applyTintToRedGPUMaterial(tf.material as TintableRedGPUMaterial, next, prev);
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

export function apply2DLayerOrderState(node: {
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

export function applyTextField2DProps(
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
  applyTintToRedGPUMaterial(tf.material as TintableRedGPUMaterial, state, prev);
}

export function applyTransform2DToNode(
  node: {
    x: number;
    y: number;
    rotation: number;
    scaleX: number;
    scaleY: number;
    pivotX: number;
    pivotY: number;
  },
  state: Transform2DSnapshot,
  viewportW: number,
  viewportH: number,
  isRoot: boolean
): void {
  if (isRoot) {
    resolveAnchoredPosition2D(state, viewportW, viewportH, SCRATCH_ANCHOR_POS);
    node.x = SCRATCH_ANCHOR_POS[0];
    node.y = SCRATCH_ANCHOR_POS[1];
  } else {
    node.x = state.offsetX;
    node.y = state.offsetY;
  }
  node.rotation = state.rotation;
  node.scaleX = state.scaleX;
  node.scaleY = state.scaleY;
  node.pivotX = state.pivotX;
  node.pivotY = state.pivotY;
}
