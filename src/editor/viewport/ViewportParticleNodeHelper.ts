import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../core/EditorInternalTag';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  PARTICLE_MESH_PRIMITIVE,
  PARTICLE_RENDER_MODE,
  PARTICLE_SHAPE_TYPE,
  cloneParticleEmitterSnapshot,
  createDefaultParticleEmitterSnapshot,
  type ParticleColorStopSnapshot,
  type ParticleEmitterSnapshot,
  type ParticleMeshPrimitive,
} from '../core/ParticleTypes';
import { NODE_KIND, type EditorNodeMetadata } from '../core/PrimitiveTypes';
import type { ViewportTextureCache } from './ViewportTextureCache';

export type ParticlePlaybackAction = 'play' | 'pause' | 'stop' | 'clear' | 'reset';

export interface CreateParticleNodeOptions {
  id?: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;
  scaleLocked?: boolean;
  particleState?: ParticleEmitterSnapshot;
}

export interface ViewportParticleNodeHelperDeps {
  idMap: EditorObjectIdMap;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  textureCache: ViewportTextureCache;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  attachClickPicking: (mesh: RedGPU.Display.Mesh, id: string, lockTarget?: object) => void;
  applyInitialFlags: (node: object, options?: CreateParticleNodeOptions) => void;
}

const DEFAULT_GLOW_SIZE = 64;
const PARTICLE_GIZMO_ICON_SIZE = 128;
const PARTICLE_GIZMO_TARGET_PX = 32;
const PARTICLE_GIZMO_MIN_WORLD_SIZE = 0.12;
const PARTICLE_GIZMO_MAX_WORLD_SIZE = 6.0;
const DEG_TO_HALF_RAD = (0.5 * Math.PI) / 180;
const defaultGlowTextureCache = new WeakMap<
  RedGPU.Context.RedGPUContext,
  RedGPU.Resource.DataTexture
>();
const particleGizmoMaterialCache = new WeakMap<
  RedGPU.Context.RedGPUContext,
  RedGPU.Material.BitmapMaterial
>();
const primitiveCacheByCtx = new WeakMap<
  RedGPU.Context.RedGPUContext,
  Map<ParticleMeshPrimitive, RedGPU.Geometry | RedGPU.Primitive.Box | RedGPU.Primitive.Sphere | RedGPU.Primitive.Cylinder | RedGPU.Primitive.Torus>
>();

function getDefaultParticleGlowTexture(
  ctx: RedGPU.Context.RedGPUContext
): RedGPU.Resource.DataTexture {
  const existing = defaultGlowTextureCache.get(ctx);
  if (existing) return existing;

  const size = DEFAULT_GLOW_SIZE;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y += 1) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const falloff = dist >= 1 ? 0 : Math.pow(1 - dist, 2.1);
      const alpha = Math.round(falloff * 255);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
    }
  }

  const texture = new RedGPU.Resource.DataTexture(ctx, data, size, size, {
    format: 'rgba8unorm',
    useMipmap: false,
    label: 'EDITOR_DEFAULT_PARTICLE_GLOW',
  });
  defaultGlowTextureCache.set(ctx, texture);
  return texture;
}

function getParticleGizmoMaterial(
  ctx: RedGPU.Context.RedGPUContext
): RedGPU.Material.BitmapMaterial | null {
  const existing = particleGizmoMaterialCache.get(ctx);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const size = PARTICLE_GIZMO_ICON_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;

  // Minimal borderless dark-glass studio badge (sRGB true dark backing + crisp white glyph)
  g.clearRect(0, 0, size, size);
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fillStyle = 'rgba(11, 13, 18, 0.82)';
  g.fill();

  g.save();
  g.translate(24, 24);
  g.scale(3.33, 3.33);

  const sprayDots: Array<[number, number, number, string]> = [
    [4, 12, 2.35, '#ffffff'],
    [10, 9, 1.75, '#eef2f7'],
    [10, 15, 1.75, '#eef2f7'],
    [15.5, 6, 1.55, '#dbe3ee'],
    [15.5, 12, 1.85, '#ffffff'],
    [15.5, 18, 1.55, '#dbe3ee'],
    [20.5, 4, 1.2, '#cbd5e1'],
    [20.5, 9, 1.3, '#e2e8f0'],
    [20.5, 15, 1.3, '#e2e8f0'],
    [20.5, 20, 1.2, '#cbd5e1'],
  ];
  for (let i = 0; i < sprayDots.length; i += 1) {
    const [cx, cy, r, color] = sprayDots[i];
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  g.restore();

  const rgba = new Uint8Array(g.getImageData(0, 0, size, size).data);
  const texture = new RedGPU.Resource.DataTexture(ctx, rgba, size, size, {
    format: 'rgba8unorm-srgb',
    useMipmap: true,
    label: 'EDITOR_PARTICLE_GIZMO_ICON',
  });
  const material = new RedGPU.Material.BitmapMaterial(ctx, texture);
  particleGizmoMaterialCache.set(ctx, material);
  return material;
}

function getCachedParticlePrimitive(
  ctx: RedGPU.Context.RedGPUContext,
  kind: ParticleMeshPrimitive
): RedGPU.Primitive.Box | RedGPU.Primitive.Sphere | RedGPU.Primitive.Cylinder | RedGPU.Primitive.Torus {
  let map = primitiveCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    primitiveCacheByCtx.set(ctx, map);
  }
  const existing = map.get(kind);
  if (existing) {
    return existing as
      | RedGPU.Primitive.Box
      | RedGPU.Primitive.Sphere
      | RedGPU.Primitive.Cylinder
      | RedGPU.Primitive.Torus;
  }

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

export class ViewportParticleNodeHelper {
  #deps: ViewportParticleNodeHelperDeps;
  #gizmoIcons: Map<object, RedGPU.Display.Sprite3D> = new Map();

  constructor(deps: ViewportParticleNodeHelperDeps) {
    this.#deps = deps;
  }

  createParticleEmitterNode(
    ctx: RedGPU.Context.RedGPUContext,
    options?: CreateParticleNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } {
    const particleState = options?.particleState
      ? cloneParticleEmitterSnapshot(options.particleState)
      : createDefaultParticleEmitterSnapshot();

    const emitter = new RedGPU.Display.ParticleEmitter(ctx, {
      maxParticles: particleState.maxParticles,
      simulationSpace: particleState.simulationSpace,
    });
    emitter.name = options?.name ?? `ParticleEmitter_${this.#deps.idMap.size + 1}`;
    this.#applyParticleProps(ctx, emitter, particleState, null);

    const id = this.#deps.idMap.register(emitter, options?.id);
    const metadata: EditorNodeMetadata = {
      nodeKind: NODE_KIND.PARTICLE_EMITTER,
      particleState,
    };
    this.#deps.nodeMetaMap.set(emitter, metadata);
    this.#deps.attachClickPicking(emitter, id);

    // Editor-only clickable billboard gizmo icon so the emitter is always visible & selectable.
    // Note: Keep usePixelSize = false + worldSize so Sprite3D.#updateRatios() populates GPU uniforms on first frame.
    const gizmoMaterial = getParticleGizmoMaterial(ctx);
    if (gizmoMaterial) {
      const gizmoSprite = markEditorInternal(new RedGPU.Display.Sprite3D(ctx, gizmoMaterial));
      gizmoSprite.name = 'EditorParticleGizmoIcon';
      gizmoSprite.useBillboard = true;
      gizmoSprite.usePixelSize = false;
      gizmoSprite.worldSize = 0.55;
      gizmoSprite.castShadow = false;
      gizmoSprite.receiveShadow = false;
      gizmoSprite.ignoreFrustumCulling = true;
      gizmoSprite.depthStencilState.depthCompare = 'always';
      gizmoSprite.depthStencilState.depthWriteEnabled = false;
      emitter.addChild(gizmoSprite);
      this.#gizmoIcons.set(emitter, gizmoSprite);
      this.#deps.attachClickPicking(gizmoSprite, id, emitter);
    }

    this.#deps.applyInitialFlags(emitter, options);
    return { node: emitter, id, metadata };
  }

  getParticleEmitterState(mesh: RedGPU.Display.Mesh): ParticleEmitterSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return null;
    if (meta.particleState) {
      return cloneParticleEmitterSnapshot(meta.particleState);
    }
    return createDefaultParticleEmitterSnapshot();
  }

  applyParticleEmitterState(
    mesh: RedGPU.Display.Mesh,
    nextState: ParticleEmitterSnapshot
  ): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!ctx || meta?.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return false;
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return false;

    const prev = meta.particleState ?? null;
    const normalized = cloneParticleEmitterSnapshot(nextState);
    this.#applyParticleProps(ctx, mesh, normalized, prev);
    meta.particleState = normalized;
    return true;
  }

  controlParticlePlayback(
    mesh: RedGPU.Display.Mesh,
    action: ParticlePlaybackAction
  ): boolean {
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return false;
    if (action === 'play') {
      mesh.play();
    } else if (action === 'pause') {
      mesh.pause();
    } else if (action === 'stop') {
      mesh.stop(false);
    } else if (action === 'clear') {
      mesh.stop(true);
    } else {
      mesh.reset();
    }
    return true;
  }

  burstParticleEmitter(mesh: RedGPU.Display.Mesh, count: number): boolean {
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return false;
    const safeCount = Math.max(1, Math.min(mesh.maxParticles, Math.round(count)));
    mesh.burst(safeCount);
    return true;
  }

  getParticlePlaybackState(mesh: RedGPU.Display.Mesh): boolean | null {
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return null;
    return mesh.isPlaying;
  }

  syncGizmoIconVisibility(selectedMeshes: Set<object>): void {
    for (const [emitter, icon] of this.#gizmoIcons) {
      icon.visible = !selectedMeshes.has(emitter);
    }
  }

  syncGizmoIconScales(
    camX: number,
    camY: number,
    camZ: number,
    fovDeg: number,
    viewportHeightPx: number
  ): void {
    if (this.#gizmoIcons.size === 0 || viewportHeightPx <= 0) return;
    const safeFov = Number.isFinite(fovDeg) && fovDeg > 1 ? fovDeg : 60;
    const pixelToWorldFactor =
      (2 * Math.tan(safeFov * DEG_TO_HALF_RAD) * PARTICLE_GIZMO_TARGET_PX) / viewportHeightPx;

    for (const [emitter, icon] of this.#gizmoIcons) {
      if (!icon.visible) continue;
      const mesh = emitter as RedGPU.Display.ParticleEmitter;
      const mat = mesh.modelMatrix;
      let wx = mesh.x;
      let wy = mesh.y;
      let wz = mesh.z;
      let parentScale = 1;
      if (mat && mat.length >= 16) {
        wx = mat[12];
        wy = mat[13];
        wz = mat[14];
        const sx = Math.hypot(mat[0], mat[1], mat[2]);
        const sy = Math.hypot(mat[4], mat[5], mat[6]);
        const sz = Math.hypot(mat[8], mat[9], mat[10]);
        parentScale = Math.max(sx, sy, sz, 1e-4);
      }
      const dist = Math.hypot(wx - camX, wy - camY, wz - camZ);
      const clampedWorld = Math.max(
        PARTICLE_GIZMO_MIN_WORLD_SIZE,
        Math.min(PARTICLE_GIZMO_MAX_WORLD_SIZE, dist * pixelToWorldFactor)
      );
      const nextWorldSize = clampedWorld / parentScale;
      if (Math.abs(icon.worldSize - nextWorldSize) > 1e-3) {
        icon.worldSize = nextWorldSize;
      }
    }
  }

  resetOnUnmount(): void {
    this.#gizmoIcons.clear();
  }

  disposeIfParticleEmitter(mesh: object): void {
    if (mesh instanceof RedGPU.Display.ParticleEmitter) {
      this.#gizmoIcons.delete(mesh);
      mesh.destroy();
    }
  }

  #applyParticleProps(
    ctx: RedGPU.Context.RedGPUContext,
    emitter: RedGPU.Display.ParticleEmitter,
    next: ParticleEmitterSnapshot,
    prev: ParticleEmitterSnapshot | null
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

    // Material
    if (emitter.material instanceof RedGPU.Display.ParticleMaterial) {
      const textureChanged = !prev || prev.textureAssetId !== next.textureAssetId;
      if (textureChanged) {
        emitter.material.diffuseTexture =
          this.#deps.textureCache.acquire(next.textureAssetId) ??
          getDefaultParticleGlowTexture(ctx);
      }
      if (!prev || prev.blendMode !== next.blendMode) {
        emitter.material.blendMode = next.blendMode;
      }
      if (!prev || prev.softParticleDistance !== next.softParticleDistance) {
        emitter.softParticleDistance = next.softParticleDistance;
      }
    }

    // Emission
    emitter.emission.rate = next.rate;
    emitter.emission.duration = next.duration;
    emitter.emission.loop = next.loop;

    // Shape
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

    // Color over Lifetime (1D LUT)
    // Lazy-bake only when enabled or stops changed; restore enabled after setGradient() side-effect.
    const stopsChanged = !prev || !areColorStopsEqual(prev.colorStops, next.colorStops);
    const turnedOn = next.colorOverLifetimeEnabled && !prev?.colorOverLifetimeEnabled;
    if (next.colorOverLifetimeEnabled && (stopsChanged || turnedOn)) {
      emitter.colorOverLifetime.setGradient(next.colorStops);
    } else if (prev && !areColorStopsEqual(prev.colorStops, next.colorStops)) {
      emitter.colorOverLifetime.setGradient(next.colorStops);
    }
    emitter.colorOverLifetime.enabled = next.colorOverLifetimeEnabled;

    // Flipbook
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

    // Forces
    emitter.forces.curlNoiseStrength = next.curlNoiseStrength;
    emitter.forces.curlNoiseFrequency = next.curlNoiseFrequency;
    emitter.forces.curlNoiseScrollSpeed = next.curlNoiseScrollSpeed;
    emitter.forces.useWind = next.useWind;
    emitter.forces.windMultiplier = next.windMultiplier;

    // Collision
    emitter.collision.mode = next.collisionMode;
    emitter.collision.planeY = next.collisionPlaneY;
    emitter.collision.bounce = next.collisionBounce;
    emitter.collision.friction = next.collisionFriction;
    emitter.collision.lifeLoss = next.collisionLifeLoss;
  }
}
