import type { TransformSnapshot } from './commands/SetTransformCommand';
import type { PBRMaterialSnapshot } from './LookDevTypes';
import type { MeshRenderStateSnapshot } from './PrimitiveTypes';

export const PLAYBACK_STATE = Object.freeze({
  EDIT: 'edit',
  PLAYING: 'playing',
  PAUSED: 'paused',
} as const);

export type PlaybackState = (typeof PLAYBACK_STATE)[keyof typeof PLAYBACK_STATE];

export const PHYSICS_BODY_MODE = Object.freeze({
  DYNAMIC: 'dynamic',
  STATIC: 'static',
  KINEMATIC: 'kinematic',
} as const);

export type PhysicsBodyMode = (typeof PHYSICS_BODY_MODE)[keyof typeof PHYSICS_BODY_MODE];

export const PHYSICS_COLLIDER_SHAPE = Object.freeze({
  BOX: 'box',
  SPHERE: 'sphere',
  CAPSULE: 'capsule',
  CYLINDER: 'cylinder',
} as const);

export type PhysicsColliderShape =
  (typeof PHYSICS_COLLIDER_SHAPE)[keyof typeof PHYSICS_COLLIDER_SHAPE];

export type ShaderUniformKind = 'float' | 'vec2' | 'vec3' | 'vec4' | 'color';

export interface PhysicsBodySnapshot {
  enabled: boolean;
  bodyType: PhysicsBodyMode;
  shape: PhysicsColliderShape;
  mass: number;
  friction: number;
  restitution: number;
  linearDamping: number;
  angularDamping: number;
  isSensor: boolean;
}

export interface WindSnapshot {
  enabled: boolean;
  directionAngle: number;
  speed: number;
  strength: number;
}

export interface ParticleEmitterSnapshot {
  particleNum: number;
  minLife: number;
  maxLife: number;
  minStartScale: number;
  maxStartScale: number;
  minEndScale: number;
  maxEndScale: number;
  minEndY: number;
  maxEndY: number;
  useBillboard: boolean;
}

export interface LakeSnapshot {
  width: number;
  height: number;
  waveAmplitude: number;
  waveWavelength: number;
  baseColorHex: string;
  deepColorHex: string;
  opacity: number;
  roughness: number;
  refractionStrength: number;
  flowRateScale: number;
  interactionEnabled: boolean;
}

export interface LandscapeSnapshot {
  enabled: boolean;
  worldSize: number;
  heightScale: number;
  wireframe: boolean;
}

export interface ShaderUniformEntry {
  name: string;
  kind: ShaderUniformKind;
  value: number | number[];
}

export interface CustomShaderSnapshot {
  enabled: boolean;
  label: string;
  fragmentBody: string;
  helpers: string;
  uniforms: ShaderUniformEntry[];
  transparent: boolean;
}

export interface GltfSubmeshInfo {
  name: string;
  triangleCount: number;
  materialName: string;
  nodeId?: string;
  nodePath?: string;
}

export interface GltfSubnodeOverride {
  visible?: boolean;
  transform?: Partial<TransformSnapshot>;
  meshRenderState?: Partial<MeshRenderStateSnapshot>;
  pbr?: Partial<PBRMaterialSnapshot>;
}

export interface GltfSubnodeBreadcrumbItem {
  id: string;
  name: string;
}

export interface GltfSubnodeInspectionInfo {
  rootId: string;
  rootName: string;
  nodePath: string;
  role: 'group' | 'mesh' | 'joint';
  breadcrumbs: GltfSubnodeBreadcrumbItem[];
  vertexCount: number | null;
  triangleCount: number | null;
  materialName: string | null;
  baseColorHex: string | null;
  metallic: number | null;
  roughness: number | null;
  textureNames: string[];
}

export interface GltfMaterialInfo {
  index: number;
  name: string;
  baseColorHex: string;
  metallic: number;
  roughness: number;
}

export interface GltfAnimationInfo {
  index: number;
  name: string;
}

export interface GltfInspectionInfo {
  submeshes: GltfSubmeshInfo[];
  materials: GltfMaterialInfo[];
  variants: string[];
  activeVariant: string | null;
  animations: GltfAnimationInfo[];
  activeAnimationIndex: number | null;
}

export const SHADER_PRESET_ID = Object.freeze({
  PLASMA_WAVE: 'plasmaWave',
  FRESNEL_RIM: 'fresnelRim',
  GRID_HOLOGRAM: 'gridHologram',
} as const);

export type ShaderPresetId = (typeof SHADER_PRESET_ID)[keyof typeof SHADER_PRESET_ID];

export interface ShaderPresetDefinition {
  id: ShaderPresetId;
  label: string;
  fragmentBody: string;
  helpers: string;
  uniforms: ShaderUniformEntry[];
  transparent: boolean;
}

export const SHADER_PRESETS: Record<ShaderPresetId, ShaderPresetDefinition> = Object.freeze({
  plasmaWave: {
    id: SHADER_PRESET_ID.PLASMA_WAVE,
    label: 'Plasma Wave',
    helpers: '',
    fragmentBody: `let uv = inputData.uv;
let wave = sin(uv.x * 14.0 + uniforms.uTime * uniforms.uSpeed) * cos(uv.y * 14.0 - uniforms.uTime * uniforms.uSpeed);
let glow = 0.5 + 0.5 * wave;
return vec4<f32>(uniforms.uColor.rgb * (0.35 + glow * 0.9), 1.0);`,
    uniforms: [
      { name: 'uTime', kind: 'float', value: 0 },
      { name: 'uSpeed', kind: 'float', value: 2.5 },
      { name: 'uColor', kind: 'color', value: [0.22, 0.74, 0.97, 1.0] },
    ],
    transparent: false,
  },
  fresnelRim: {
    id: SHADER_PRESET_ID.FRESNEL_RIM,
    label: 'Fresnel Rim',
    helpers: '',
    fragmentBody: `let n = normalize(inputData.vertexNormal);
let fresnel = pow(1.0 - abs(n.z), max(0.5, uniforms.uPower));
let pulse = 0.75 + 0.25 * sin(uniforms.uTime * 3.0);
return vec4<f32>(uniforms.uColor.rgb * fresnel * pulse + vec3<f32>(0.08, 0.1, 0.14), 1.0);`,
    uniforms: [
      { name: 'uTime', kind: 'float', value: 0 },
      { name: 'uPower', kind: 'float', value: 2.2 },
      { name: 'uColor', kind: 'color', value: [0.96, 0.35, 0.52, 1.0] },
    ],
    transparent: false,
  },
  gridHologram: {
    id: SHADER_PRESET_ID.GRID_HOLOGRAM,
    label: 'Grid Hologram',
    helpers: '',
    fragmentBody: `let scaled = inputData.uv * uniforms.uScale;
let gx = abs(fract(scaled.x - 0.5) - 0.5) / max(fwidth(scaled.x), 0.001);
let gy = abs(fract(scaled.y - 0.5) - 0.5) / max(fwidth(scaled.y), 0.001);
let lineMask = 1.0 - min(min(gx, gy), 1.0);
let scan = 0.65 + 0.35 * sin(inputData.uv.y * 24.0 - uniforms.uTime * 5.0);
let alpha = clamp(lineMask * 0.85 + 0.18, 0.18, 0.95);
return vec4<f32>(uniforms.uColor.rgb * scan * (0.4 + lineMask), alpha);`,
    uniforms: [
      { name: 'uTime', kind: 'float', value: 0 },
      { name: 'uScale', kind: 'float', value: 10.0 },
      { name: 'uColor', kind: 'color', value: [0.15, 0.95, 0.78, 1.0] },
    ],
    transparent: true,
  },
});

export function createDefaultPhysicsBodySnapshot(
  shape: PhysicsColliderShape = PHYSICS_COLLIDER_SHAPE.BOX
): PhysicsBodySnapshot {
  return {
    enabled: false,
    bodyType: PHYSICS_BODY_MODE.DYNAMIC,
    shape,
    mass: 1,
    friction: 0.5,
    restitution: 0.25,
    linearDamping: 0.05,
    angularDamping: 0.05,
    isSensor: false,
  };
}

export function clonePhysicsBodySnapshot(src: PhysicsBodySnapshot): PhysicsBodySnapshot {
  return { ...src };
}

export function createDefaultWindSnapshot(): WindSnapshot {
  return {
    enabled: true,
    directionAngle: 45,
    speed: 1.0,
    strength: 1.0,
  };
}

export function cloneWindSnapshot(src: WindSnapshot): WindSnapshot {
  return { ...src };
}

export function createDefaultParticleEmitterSnapshot(): ParticleEmitterSnapshot {
  return {
    particleNum: 500,
    minLife: 1.0,
    maxLife: 2.5,
    minStartScale: 0.1,
    maxStartScale: 0.25,
    minEndScale: 0.02,
    maxEndScale: 0.08,
    minEndY: 2.0,
    maxEndY: 4.5,
    useBillboard: true,
  };
}

export function cloneParticleEmitterSnapshot(
  src: ParticleEmitterSnapshot
): ParticleEmitterSnapshot {
  return { ...src };
}

export function createDefaultLakeSnapshot(): LakeSnapshot {
  return {
    width: 24,
    height: 24,
    waveAmplitude: 0.08,
    waveWavelength: 6.0,
    baseColorHex: '#18d8b6',
    deepColorHex: '#065279',
    opacity: 0.88,
    roughness: 0.07,
    refractionStrength: 0.65,
    flowRateScale: 0.025,
    interactionEnabled: true,
  };
}

export function cloneLakeSnapshot(src: LakeSnapshot): LakeSnapshot {
  return { ...src };
}

export function createDefaultLandscapeSnapshot(): LandscapeSnapshot {
  return {
    enabled: false,
    worldSize: 128,
    heightScale: 12,
    wireframe: false,
  };
}

export function cloneLandscapeSnapshot(src: LandscapeSnapshot): LandscapeSnapshot {
  return { ...src };
}

export function createDefaultCustomShaderSnapshot(
  presetId: ShaderPresetId = SHADER_PRESET_ID.PLASMA_WAVE
): CustomShaderSnapshot {
  const preset = SHADER_PRESETS[presetId];
  return {
    enabled: false,
    label: preset.label,
    fragmentBody: preset.fragmentBody,
    helpers: preset.helpers,
    uniforms: preset.uniforms.map((entry) => ({
      ...entry,
      value: Array.isArray(entry.value) ? [...entry.value] : entry.value,
    })),
    transparent: preset.transparent,
  };
}

export function cloneCustomShaderSnapshot(src: CustomShaderSnapshot): CustomShaderSnapshot {
  return {
    ...src,
    uniforms: src.uniforms.map((entry) => ({
      ...entry,
      value: Array.isArray(entry.value) ? [...entry.value] : entry.value,
    })),
  };
}
