export const PARTICLE_BLEND_MODE = Object.freeze({
  ADDITIVE: 'additive',
  ALPHA: 'alpha',
  PREMULTIPLIED: 'premultiplied',
} as const);

export type ParticleBlendMode = (typeof PARTICLE_BLEND_MODE)[keyof typeof PARTICLE_BLEND_MODE];

export const PARTICLE_RENDER_MODE = Object.freeze({
  BILLBOARD: 'billboard',
  STRETCHED_BILLBOARD: 'stretchedBillboard',
  MESH: 'mesh',
} as const);

export type ParticleRenderMode = (typeof PARTICLE_RENDER_MODE)[keyof typeof PARTICLE_RENDER_MODE];

export const PARTICLE_SIMULATION_SPACE = Object.freeze({
  WORLD: 'world',
  LOCAL: 'local',
} as const);

export type ParticleSimulationSpace =
  (typeof PARTICLE_SIMULATION_SPACE)[keyof typeof PARTICLE_SIMULATION_SPACE];

export const PARTICLE_SHAPE_TYPE = Object.freeze({
  POINT: 'point',
  BOX: 'box',
  SPHERE: 'sphere',
  HEMISPHERE: 'hemisphere',
  CONE: 'cone',
  CIRCLE: 'circle',
  CYLINDER: 'cylinder',
  MESH: 'mesh',
} as const);

export type ParticleShapeType = (typeof PARTICLE_SHAPE_TYPE)[keyof typeof PARTICLE_SHAPE_TYPE];

export const PARTICLE_COLLISION_MODE = Object.freeze({
  NONE: 'none',
  PLANE: 'plane',
} as const);

export type ParticleCollisionMode =
  (typeof PARTICLE_COLLISION_MODE)[keyof typeof PARTICLE_COLLISION_MODE];

export const PARTICLE_MESH_PRIMITIVE = Object.freeze({
  BOX: 'box',
  SPHERE: 'sphere',
  CYLINDER: 'cylinder',
  TORUS: 'torus',
} as const);

export type ParticleMeshPrimitive =
  (typeof PARTICLE_MESH_PRIMITIVE)[keyof typeof PARTICLE_MESH_PRIMITIVE];

export const PARTICLE_BUILTIN_TEXTURE = Object.freeze({
  SOFT_GLOW: 'softGlow',
  SMOKE_PUFF: 'smokePuff',
  SPARK_CORE: 'sparkCore',
  DROPLET: 'droplet',
  SNOWFLAKE: 'snowflake',
  RING_GLOW: 'ringGlow',
} as const);

export type ParticleBuiltinTexture =
  (typeof PARTICLE_BUILTIN_TEXTURE)[keyof typeof PARTICLE_BUILTIN_TEXTURE];

export interface ParticleColorStopSnapshot {
  time: number;
  color: [number, number, number, number];
}

export interface ParticleEmitterSnapshot {
  // Main
  maxParticles: number;
  simulationSpace: ParticleSimulationSpace;
  renderMode: ParticleRenderMode;
  meshPrimitive: ParticleMeshPrimitive;
  lifetimeMin: number;
  lifetimeMax: number;
  speedMin: number;
  speedMax: number;
  startSizeMin: number;
  startSizeMax: number;
  endSizeMin: number;
  endSizeMax: number;
  startRotationMin: number;
  startRotationMax: number;
  angularVelocityMin: number;
  angularVelocityMax: number;
  startAlpha: number;
  endAlpha: number;
  stretchLengthScale: number;
  stretchSpeedScale: number;
  gravityX: number;
  gravityY: number;
  gravityZ: number;
  drag: number;
  // Material
  textureAssetId: string | null;
  builtinTexture: ParticleBuiltinTexture;
  blendMode: ParticleBlendMode;
  softParticleDistance: number;
  // Emission
  rate: number;
  duration: number;
  loop: boolean;
  // Shape
  shapeType: ParticleShapeType;
  boxWidth: number;
  boxHeight: number;
  boxDepth: number;
  radius: number;
  innerRadius: number;
  angle: number;
  height: number;
  emitFromShell: boolean;
  randomizeDirection: number;
  shapeMeshPrimitive: ParticleMeshPrimitive;
  // Color over Lifetime (1D LUT)
  colorOverLifetimeEnabled: boolean;
  colorStops: ParticleColorStopSnapshot[];
  // Flipbook
  flipbookColumns: number;
  flipbookRows: number;
  flipbookCycles: number;
  flipbookUseFrameBlend: boolean;
  // Forces
  curlNoiseStrength: number;
  curlNoiseFrequency: number;
  curlNoiseScrollSpeed: number;
  useWind: boolean;
  windMultiplier: number;
  // Collision
  collisionMode: ParticleCollisionMode;
  collisionPlaneY: number;
  collisionBounce: number;
  collisionFriction: number;
  collisionLifeLoss: number;
}

const VALID_BLEND_MODES = new Set<string>(Object.values(PARTICLE_BLEND_MODE));
const VALID_RENDER_MODES = new Set<string>(Object.values(PARTICLE_RENDER_MODE));
const VALID_SIM_SPACES = new Set<string>(Object.values(PARTICLE_SIMULATION_SPACE));
const VALID_SHAPE_TYPES = new Set<string>(Object.values(PARTICLE_SHAPE_TYPE));
const VALID_COLLISION_MODES = new Set<string>(Object.values(PARTICLE_COLLISION_MODE));
const VALID_MESH_PRIMITIVES = new Set<string>(Object.values(PARTICLE_MESH_PRIMITIVE));
const VALID_BUILTIN_TEXTURES = new Set<string>(Object.values(PARTICLE_BUILTIN_TEXTURE));

function clampFinite(value: number, fallback: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function clampFiniteMin(value: number, fallback: number, min: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, value);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function cloneColorStops(
  stops: ParticleColorStopSnapshot[] | undefined | null
): ParticleColorStopSnapshot[] {
  if (!Array.isArray(stops) || stops.length === 0) {
    return [
      { time: 0.0, color: [1.0, 1.0, 1.0, 1.0] },
      { time: 1.0, color: [1.0, 1.0, 1.0, 0.0] },
    ];
  }
  const out: ParticleColorStopSnapshot[] = [];
  for (let i = 0; i < stops.length; i += 1) {
    const s = stops[i];
    if (!s || !Array.isArray(s.color) || s.color.length < 4) continue;
    out.push({
      time: clampFinite(s.time, 0, 0, 1),
      color: [
        clampFinite(s.color[0], 1, 0, 1),
        clampFinite(s.color[1], 1, 0, 1),
        clampFinite(s.color[2], 1, 0, 1),
        clampFinite(s.color[3], 1, 0, 1),
      ],
    });
  }
  if (out.length === 0) {
    return [
      { time: 0.0, color: [1.0, 1.0, 1.0, 1.0] },
      { time: 1.0, color: [1.0, 1.0, 1.0, 0.0] },
    ];
  }
  return out;
}

export function createDefaultParticleEmitterSnapshot(): ParticleEmitterSnapshot {
  return {
    maxParticles: 2000,
    simulationSpace: PARTICLE_SIMULATION_SPACE.WORLD,
    renderMode: PARTICLE_RENDER_MODE.BILLBOARD,
    meshPrimitive: PARTICLE_MESH_PRIMITIVE.BOX,
    lifetimeMin: 1.5,
    lifetimeMax: 3.0,
    speedMin: 2.0,
    speedMax: 5.0,
    startSizeMin: 0.4,
    startSizeMax: 0.9,
    endSizeMin: 0.0,
    endSizeMax: 0.1,
    startRotationMin: -Math.PI,
    startRotationMax: Math.PI,
    angularVelocityMin: -2.0,
    angularVelocityMax: 2.0,
    startAlpha: 1.0,
    endAlpha: 0.0,
    stretchLengthScale: 1.0,
    stretchSpeedScale: 0.3,
    gravityX: 0.0,
    gravityY: -4.0,
    gravityZ: 0.0,
    drag: 0.2,
    textureAssetId: null,
    builtinTexture: PARTICLE_BUILTIN_TEXTURE.SOFT_GLOW,
    blendMode: PARTICLE_BLEND_MODE.ADDITIVE,
    softParticleDistance: 0.0,
    rate: 120,
    duration: 5.0,
    loop: true,
    shapeType: PARTICLE_SHAPE_TYPE.POINT,
    boxWidth: 4.0,
    boxHeight: 4.0,
    boxDepth: 4.0,
    radius: 2.0,
    innerRadius: 0.0,
    angle: 25.0,
    height: 3.0,
    emitFromShell: false,
    randomizeDirection: 0.0,
    shapeMeshPrimitive: PARTICLE_MESH_PRIMITIVE.SPHERE,
    colorOverLifetimeEnabled: false,
    colorStops: [
      { time: 0.0, color: [1.0, 1.0, 1.0, 1.0] },
      { time: 1.0, color: [1.0, 1.0, 1.0, 0.0] },
    ],
    flipbookColumns: 1,
    flipbookRows: 1,
    flipbookCycles: 1.0,
    flipbookUseFrameBlend: true,
    curlNoiseStrength: 0.0,
    curlNoiseFrequency: 0.35,
    curlNoiseScrollSpeed: 0.4,
    useWind: false,
    windMultiplier: 1.0,
    collisionMode: PARTICLE_COLLISION_MODE.NONE,
    collisionPlaneY: 0.0,
    collisionBounce: 0.5,
    collisionFriction: 0.2,
    collisionLifeLoss: 0.0,
  };
}

export function cloneParticleEmitterSnapshot(
  src: Partial<ParticleEmitterSnapshot>
): ParticleEmitterSnapshot {
  const def = createDefaultParticleEmitterSnapshot();
  const lifetimeMin = clampFiniteMin(src.lifetimeMin ?? def.lifetimeMin, def.lifetimeMin, 0.001);
  const lifetimeMax = Math.max(
    lifetimeMin,
    clampFiniteMin(src.lifetimeMax ?? def.lifetimeMax, def.lifetimeMax, 0.001)
  );
  const speedMin = finiteOr(src.speedMin ?? def.speedMin, def.speedMin);
  const speedMax = Math.max(speedMin, finiteOr(src.speedMax ?? def.speedMax, def.speedMax));
  const startSizeMin = clampFiniteMin(src.startSizeMin ?? def.startSizeMin, def.startSizeMin, 0);
  const startSizeMax = Math.max(
    startSizeMin,
    clampFiniteMin(src.startSizeMax ?? def.startSizeMax, def.startSizeMax, 0)
  );
  const endSizeMin = clampFiniteMin(src.endSizeMin ?? def.endSizeMin, def.endSizeMin, 0);
  const endSizeMax = Math.max(
    endSizeMin,
    clampFiniteMin(src.endSizeMax ?? def.endSizeMax, def.endSizeMax, 0)
  );
  const startRotationMin = finiteOr(src.startRotationMin ?? def.startRotationMin, def.startRotationMin);
  const startRotationMax = Math.max(
    startRotationMin,
    finiteOr(src.startRotationMax ?? def.startRotationMax, def.startRotationMax)
  );
  const angularVelocityMin = finiteOr(
    src.angularVelocityMin ?? def.angularVelocityMin,
    def.angularVelocityMin
  );
  const angularVelocityMax = Math.max(
    angularVelocityMin,
    finiteOr(src.angularVelocityMax ?? def.angularVelocityMax, def.angularVelocityMax)
  );
  const radius = clampFiniteMin(src.radius ?? def.radius, def.radius, 0);

  return {
    maxParticles: Math.round(clampFinite(src.maxParticles ?? def.maxParticles, def.maxParticles, 1, 500000)),
    simulationSpace:
      typeof src.simulationSpace === 'string' && VALID_SIM_SPACES.has(src.simulationSpace)
        ? (src.simulationSpace as ParticleSimulationSpace)
        : def.simulationSpace,
    renderMode:
      typeof src.renderMode === 'string' && VALID_RENDER_MODES.has(src.renderMode)
        ? (src.renderMode as ParticleRenderMode)
        : def.renderMode,
    meshPrimitive:
      typeof src.meshPrimitive === 'string' && VALID_MESH_PRIMITIVES.has(src.meshPrimitive)
        ? (src.meshPrimitive as ParticleMeshPrimitive)
        : def.meshPrimitive,
    lifetimeMin,
    lifetimeMax,
    speedMin,
    speedMax,
    startSizeMin,
    startSizeMax,
    endSizeMin,
    endSizeMax,
    startRotationMin,
    startRotationMax,
    angularVelocityMin,
    angularVelocityMax,
    startAlpha: clampFinite(src.startAlpha ?? def.startAlpha, def.startAlpha, 0, 1),
    endAlpha: clampFinite(src.endAlpha ?? def.endAlpha, def.endAlpha, 0, 1),
    stretchLengthScale: clampFiniteMin(
      src.stretchLengthScale ?? def.stretchLengthScale,
      def.stretchLengthScale,
      0
    ),
    stretchSpeedScale: clampFiniteMin(
      src.stretchSpeedScale ?? def.stretchSpeedScale,
      def.stretchSpeedScale,
      0
    ),
    gravityX: finiteOr(src.gravityX ?? def.gravityX, def.gravityX),
    gravityY: finiteOr(src.gravityY ?? def.gravityY, def.gravityY),
    gravityZ: finiteOr(src.gravityZ ?? def.gravityZ, def.gravityZ),
    drag: clampFiniteMin(src.drag ?? def.drag, def.drag, 0),
    textureAssetId:
      typeof src.textureAssetId === 'string' && src.textureAssetId.length > 0
        ? src.textureAssetId
        : null,
    builtinTexture:
      typeof src.builtinTexture === 'string' && VALID_BUILTIN_TEXTURES.has(src.builtinTexture)
        ? (src.builtinTexture as ParticleBuiltinTexture)
        : def.builtinTexture,
    blendMode:
      typeof src.blendMode === 'string' && VALID_BLEND_MODES.has(src.blendMode)
        ? (src.blendMode as ParticleBlendMode)
        : def.blendMode,
    softParticleDistance: clampFiniteMin(
      src.softParticleDistance ?? def.softParticleDistance,
      def.softParticleDistance,
      0
    ),
    rate: clampFiniteMin(src.rate ?? def.rate, def.rate, 0),
    duration: clampFiniteMin(src.duration ?? def.duration, def.duration, 0.001),
    loop: src.loop === undefined ? def.loop : Boolean(src.loop),
    shapeType:
      typeof src.shapeType === 'string' && VALID_SHAPE_TYPES.has(src.shapeType)
        ? (src.shapeType as ParticleShapeType)
        : def.shapeType,
    boxWidth: clampFiniteMin(src.boxWidth ?? def.boxWidth, def.boxWidth, 0),
    boxHeight: clampFiniteMin(src.boxHeight ?? def.boxHeight, def.boxHeight, 0),
    boxDepth: clampFiniteMin(src.boxDepth ?? def.boxDepth, def.boxDepth, 0),
    radius,
    innerRadius: clampFinite(src.innerRadius ?? def.innerRadius, def.innerRadius, 0, radius),
    angle: clampFinite(src.angle ?? def.angle, def.angle, 0, 89),
    height: clampFiniteMin(src.height ?? def.height, def.height, 0),
    emitFromShell: src.emitFromShell === undefined ? def.emitFromShell : Boolean(src.emitFromShell),
    randomizeDirection: clampFinite(
      src.randomizeDirection ?? def.randomizeDirection,
      def.randomizeDirection,
      0,
      1
    ),
    shapeMeshPrimitive:
      typeof src.shapeMeshPrimitive === 'string' && VALID_MESH_PRIMITIVES.has(src.shapeMeshPrimitive)
        ? (src.shapeMeshPrimitive as ParticleMeshPrimitive)
        : def.shapeMeshPrimitive,
    colorOverLifetimeEnabled:
      src.colorOverLifetimeEnabled === undefined
        ? def.colorOverLifetimeEnabled
        : Boolean(src.colorOverLifetimeEnabled),
    colorStops: cloneColorStops(src.colorStops),
    flipbookColumns: Math.round(
      clampFinite(src.flipbookColumns ?? def.flipbookColumns, def.flipbookColumns, 1, 64)
    ),
    flipbookRows: Math.round(
      clampFinite(src.flipbookRows ?? def.flipbookRows, def.flipbookRows, 1, 64)
    ),
    flipbookCycles: clampFiniteMin(
      src.flipbookCycles ?? def.flipbookCycles,
      def.flipbookCycles,
      0.01
    ),
    flipbookUseFrameBlend:
      src.flipbookUseFrameBlend === undefined
        ? def.flipbookUseFrameBlend
        : Boolean(src.flipbookUseFrameBlend),
    curlNoiseStrength: clampFiniteMin(
      src.curlNoiseStrength ?? def.curlNoiseStrength,
      def.curlNoiseStrength,
      0
    ),
    curlNoiseFrequency: clampFiniteMin(
      src.curlNoiseFrequency ?? def.curlNoiseFrequency,
      def.curlNoiseFrequency,
      0.001
    ),
    curlNoiseScrollSpeed: finiteOr(
      src.curlNoiseScrollSpeed ?? def.curlNoiseScrollSpeed,
      def.curlNoiseScrollSpeed
    ),
    useWind: src.useWind === undefined ? def.useWind : Boolean(src.useWind),
    windMultiplier: clampFiniteMin(
      src.windMultiplier ?? def.windMultiplier,
      def.windMultiplier,
      0
    ),
    collisionMode:
      typeof src.collisionMode === 'string' && VALID_COLLISION_MODES.has(src.collisionMode)
        ? (src.collisionMode as ParticleCollisionMode)
        : def.collisionMode,
    collisionPlaneY: finiteOr(src.collisionPlaneY ?? def.collisionPlaneY, def.collisionPlaneY),
    collisionBounce: clampFinite(
      src.collisionBounce ?? def.collisionBounce,
      def.collisionBounce,
      0,
      1
    ),
    collisionFriction: clampFinite(
      src.collisionFriction ?? def.collisionFriction,
      def.collisionFriction,
      0,
      1
    ),
    collisionLifeLoss: clampFinite(
      src.collisionLifeLoss ?? def.collisionLifeLoss,
      def.collisionLifeLoss,
      0,
      1
    ),
  };
}
