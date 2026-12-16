import * as RedGPU from 'redgpu';
import {
  PARTICLE_MESH_PRIMITIVE,
  type ParticleMeshPrimitive,
} from '../../editor/core/ParticleTypes';
import {
  NODE_KIND,
  PRIMITIVE_KIND,
  type NodeKind,
  type PrimitiveKind,
} from '../../editor/core/PrimitiveTypes';

export type StandardPrimitiveGeometry =
  | RedGPU.Primitive.Box
  | RedGPU.Primitive.Sphere
  | RedGPU.Primitive.Plane
  | RedGPU.Primitive.Ground
  | RedGPU.Primitive.Cylinder
  | RedGPU.Primitive.Cone
  | RedGPU.Primitive.Capsule
  | RedGPU.Primitive.Torus
  | RedGPU.Primitive.RoundedBox;

export type ParticlePrimitiveGeometry =
  | RedGPU.Primitive.Box
  | RedGPU.Primitive.Sphere
  | RedGPU.Primitive.Cylinder
  | RedGPU.Primitive.Torus;

const particlePrimitiveCacheByCtx = new WeakMap<
  RedGPU.Context.RedGPUContext,
  Map<ParticleMeshPrimitive, ParticlePrimitiveGeometry>
>();

/**
 * Single Source of Truth for standard 3D primitive geometry dimensions shared by
 * Editor (`ViewportNodeFactory`) and Standalone Runtime (`RuntimeNodeFactory`).
 */
export function createStandardPrimitiveGeometry(
  ctx: RedGPU.Context.RedGPUContext,
  primitiveKind: PrimitiveKind,
  nodeKind?: NodeKind
): StandardPrimitiveGeometry {
  if (nodeKind === NODE_KIND.GROUND || primitiveKind === PRIMITIVE_KIND.GROUND) {
    return new RedGPU.Primitive.Ground(ctx, 10, 10, 1, 1);
  }
  switch (primitiveKind) {
    case PRIMITIVE_KIND.SPHERE:
      return new RedGPU.Primitive.Sphere(ctx, 0.75, 24, 16);
    case PRIMITIVE_KIND.PLANE:
      return new RedGPU.Primitive.Plane(ctx, 2, 2);
    case PRIMITIVE_KIND.CYLINDER:
      return new RedGPU.Primitive.Cylinder(ctx, 0.5, 0.5, 1, 24, 1);
    case PRIMITIVE_KIND.CONE:
      return new RedGPU.Primitive.Cone(ctx, 0.5, 1, 24, 1, true);
    case PRIMITIVE_KIND.CAPSULE:
      return new RedGPU.Primitive.Capsule(ctx, 0.35, 0.8, 24, 1, 10);
    case PRIMITIVE_KIND.TORUS:
      return new RedGPU.Primitive.Torus(ctx, 0.5, 0.18, 24, 16);
    case PRIMITIVE_KIND.ROUNDED_BOX:
      return new RedGPU.Primitive.RoundedBox(ctx, 1, 1, 1, 1, 1, 1, 0.1, 4);
    case PRIMITIVE_KIND.BOX:
    default:
      return new RedGPU.Primitive.Box(ctx, 1, 1, 1);
  }
}

export function getCachedParticlePrimitive(
  ctx: RedGPU.Context.RedGPUContext,
  kind: ParticleMeshPrimitive
): ParticlePrimitiveGeometry {
  let map = particlePrimitiveCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    particlePrimitiveCacheByCtx.set(ctx, map);
  }
  const existing = map.get(kind);
  if (existing) return existing;

  let geom: ParticlePrimitiveGeometry;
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
