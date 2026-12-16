import type * as RedGPU from 'redgpu';
import { ANIMATION_PROPERTY, type AnimationPropertyPath } from '../core/AnimationTypes';
import type { EditorNodeMetadata } from '../core/PrimitiveTypes';
import type { LightBinding } from './ViewportEnvSimBridge';
import type { ViewportCameraManager } from './camera/ViewportCameraManager';
import type { Viewport2DBridge } from './viewport2d/Viewport2DBridge';
import { asRecordHost } from './redgpuInternalTypes';

export interface AnimatedPropertyContext {
  getNode: (nodeId: string) => RedGPU.Display.Mesh | null;
  getNodeMetadata: (node: object) => EditorNodeMetadata | null;
  getLightBinding: (node: object) => LightBinding | undefined;
  cameraManager: ViewportCameraManager;
  ui2d: Viewport2DBridge;
}

function assertNeverAnimationProperty(property: never): never {
  throw new Error(`Unhandled AnimationPropertyPath in ViewportAnimationApplier: ${String(property)}`);
}

export function readAnimatedPropertyDirect(
  ctx: AnimatedPropertyContext,
  nodeId: string,
  property: AnimationPropertyPath
): number | null {
  const node = ctx.getNode(nodeId);
  if (!node) return null;

  switch (property) {
    case ANIMATION_PROPERTY.POS_X:
      return node.x;
    case ANIMATION_PROPERTY.POS_Y:
      return node.y;
    case ANIMATION_PROPERTY.POS_Z:
      return node.z;
    case ANIMATION_PROPERTY.ROT_X:
      return node.rotationX;
    case ANIMATION_PROPERTY.ROT_Y:
      return node.rotationY;
    case ANIMATION_PROPERTY.ROT_Z:
      return node.rotationZ;
    case ANIMATION_PROPERTY.SCALE_X:
      return node.scaleX;
    case ANIMATION_PROPERTY.SCALE_Y:
      return node.scaleY;
    case ANIMATION_PROPERTY.SCALE_Z:
      return node.scaleZ;
    case ANIMATION_PROPERTY.MAT_OPACITY: {
      const mat = node.material as { opacity?: number } | null;
      return typeof mat?.opacity === 'number' ? mat.opacity : null;
    }
    case ANIMATION_PROPERTY.MAT_ROUGHNESS: {
      const mat = node.material as { roughnessFactor?: number } | null;
      return typeof mat?.roughnessFactor === 'number' ? mat.roughnessFactor : null;
    }
    case ANIMATION_PROPERTY.MAT_METALLIC: {
      const mat = node.material as { metallicFactor?: number } | null;
      return typeof mat?.metallicFactor === 'number' ? mat.metallicFactor : null;
    }
    case ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH: {
      const mat = node.material as { emissiveStrength?: number } | null;
      return typeof mat?.emissiveStrength === 'number' ? mat.emissiveStrength : null;
    }
    case ANIMATION_PROPERTY.LIGHT_INTENSITY: {
      const binding = ctx.getLightBinding(node);
      if (!binding) return null;
      if (binding.kind === 'directionalLight') {
        return (binding.light as RedGPU.Light.DirectionalLight).lux;
      }
      return (binding.light as RedGPU.Light.PointLight).lumen;
    }
    case ANIMATION_PROPERTY.LIGHT_ELEVATION: {
      const binding = ctx.getLightBinding(node);
      if (binding?.kind !== 'directionalLight') return null;
      return (binding.light as RedGPU.Light.DirectionalLight).elevation;
    }
    case ANIMATION_PROPERTY.LIGHT_AZIMUTH: {
      const binding = ctx.getLightBinding(node);
      if (binding?.kind !== 'directionalLight') return null;
      return (binding.light as RedGPU.Light.DirectionalLight).azimuth;
    }
    case ANIMATION_PROPERTY.CAMERA_FOV: {
      const meta = ctx.getNodeMetadata(node);
      return meta?.cameraState?.fov ?? null;
    }
    case ANIMATION_PROPERTY.UI2D_X:
      return node.x;
    case ANIMATION_PROPERTY.UI2D_Y:
      return node.y;
    case ANIMATION_PROPERTY.UI2D_ROT:
      return node.rotationZ;
    case ANIMATION_PROPERTY.UI2D_SCALE_X:
      return node.scaleX;
    case ANIMATION_PROPERTY.UI2D_SCALE_Y:
      return node.scaleY;
    case ANIMATION_PROPERTY.UI2D_OPACITY: {
      const mat = node.material as { opacity?: number } | null;
      if (mat && typeof mat.opacity === 'number') {
        return mat.opacity;
      }
      const target = asRecordHost(node);
      return typeof target.opacity === 'number' ? target.opacity : null;
    }
    default:
      return assertNeverAnimationProperty(property);
  }
}

export function applyAnimatedPropertyDirect(
  ctx: AnimatedPropertyContext,
  nodeId: string,
  property: AnimationPropertyPath,
  value: number
): boolean {
  if (!Number.isFinite(value)) return false;
  const node = ctx.getNode(nodeId);
  if (!node) return false;

  switch (property) {
    case ANIMATION_PROPERTY.POS_X:
      node.x = value;
      return true;
    case ANIMATION_PROPERTY.POS_Y:
      node.y = value;
      return true;
    case ANIMATION_PROPERTY.POS_Z:
      node.z = value;
      return true;
    case ANIMATION_PROPERTY.ROT_X:
      node.rotationX = value;
      return true;
    case ANIMATION_PROPERTY.ROT_Y:
      node.rotationY = value;
      return true;
    case ANIMATION_PROPERTY.ROT_Z:
      node.rotationZ = value;
      return true;
    case ANIMATION_PROPERTY.SCALE_X:
      node.scaleX = value;
      return true;
    case ANIMATION_PROPERTY.SCALE_Y:
      node.scaleY = value;
      return true;
    case ANIMATION_PROPERTY.SCALE_Z:
      node.scaleZ = value;
      return true;
    case ANIMATION_PROPERTY.MAT_OPACITY: {
      const mat = node.material as { opacity?: number; transparent?: boolean } | null;
      if (!mat || typeof mat.opacity !== 'number') return false;
      const clamped = Math.max(0, Math.min(1, value));
      mat.opacity = clamped;
      if (clamped < 0.999 && mat.transparent === false) {
        mat.transparent = true;
      }
      return true;
    }
    case ANIMATION_PROPERTY.MAT_ROUGHNESS: {
      const mat = node.material as { roughnessFactor?: number } | null;
      if (!mat || typeof mat.roughnessFactor !== 'number') return false;
      mat.roughnessFactor = Math.max(0, Math.min(1, value));
      return true;
    }
    case ANIMATION_PROPERTY.MAT_METALLIC: {
      const mat = node.material as { metallicFactor?: number } | null;
      if (!mat || typeof mat.metallicFactor !== 'number') return false;
      mat.metallicFactor = Math.max(0, Math.min(1, value));
      return true;
    }
    case ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH: {
      const mat = node.material as { emissiveStrength?: number } | null;
      if (!mat || typeof mat.emissiveStrength !== 'number') return false;
      mat.emissiveStrength = Math.max(0, value);
      return true;
    }
    case ANIMATION_PROPERTY.LIGHT_INTENSITY: {
      const binding = ctx.getLightBinding(node);
      if (!binding) return false;
      const safe = Math.max(0, value);
      if (binding.kind === 'directionalLight') {
        (binding.light as RedGPU.Light.DirectionalLight).lux = safe;
      } else {
        (binding.light as RedGPU.Light.PointLight).lumen = safe;
      }
      const meta = ctx.getNodeMetadata(node);
      if (meta?.lightState) {
        meta.lightState.intensity = safe;
      }
      return true;
    }
    case ANIMATION_PROPERTY.LIGHT_ELEVATION: {
      const binding = ctx.getLightBinding(node);
      if (binding?.kind !== 'directionalLight') return false;
      const clamped = Math.max(-90, Math.min(90, value));
      (binding.light as RedGPU.Light.DirectionalLight).elevation = clamped;
      const meta = ctx.getNodeMetadata(node);
      if (meta?.lightState) {
        meta.lightState.elevation = clamped;
      }
      return true;
    }
    case ANIMATION_PROPERTY.LIGHT_AZIMUTH: {
      const binding = ctx.getLightBinding(node);
      if (binding?.kind !== 'directionalLight') return false;
      (binding.light as RedGPU.Light.DirectionalLight).azimuth = value;
      const meta = ctx.getNodeMetadata(node);
      if (meta?.lightState) {
        meta.lightState.azimuth = value;
      }
      return true;
    }
    case ANIMATION_PROPERTY.CAMERA_FOV: {
      const meta = ctx.getNodeMetadata(node);
      if (!meta?.cameraState) return false;
      const clamped = Math.max(10, Math.min(140, value));
      meta.cameraState.fov = clamped;
      ctx.cameraManager.applyCameraState(node, meta.cameraState);
      return true;
    }
    case ANIMATION_PROPERTY.UI2D_X:
      node.x = value;
      return true;
    case ANIMATION_PROPERTY.UI2D_Y:
      node.y = value;
      return true;
    case ANIMATION_PROPERTY.UI2D_ROT:
      node.rotationZ = value;
      return true;
    case ANIMATION_PROPERTY.UI2D_SCALE_X:
      node.scaleX = value;
      return true;
    case ANIMATION_PROPERTY.UI2D_SCALE_Y:
      node.scaleY = value;
      return true;
    case ANIMATION_PROPERTY.UI2D_OPACITY: {
      const clamped = Math.max(0, Math.min(1, value));
      const mat = node.material as { opacity?: number } | null;
      if (mat && typeof mat.opacity === 'number') {
        mat.opacity = clamped;
        return true;
      }
      const target = asRecordHost(node);
      if (typeof target.opacity !== 'number') return false;
      target.opacity = clamped;
      return true;
    }
    default:
      return assertNeverAnimationProperty(property);
  }
}
