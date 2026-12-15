import * as RedGPU from 'redgpu';
import { NODE_KIND, PRIMITIVE_KIND, type NodeKind, type PrimitiveKind } from '../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../editor/core/RenderDiagnosticsTypes';
import type { SerializedNode, SerializedScene } from '../editor/serialization/SceneSchema';
import { ensureGltfExtensionUrl } from './RuntimeAssetUrlUtils';
import { applyRuntimeGltfPostLoad } from './RuntimeGltfOverrideApplier';
import { applyMeshRenderStateRuntime, buildRuntimeMaterial } from './RuntimeMaterialFactory';
import {
  createRuntimeParticleEmitter,
  createRuntimeSprite3D,
  createRuntimeSpriteSheet3D,
  createRuntimeTextField3D,
} from './RuntimeSpecialNodeFactory';
import type { RuntimeTextureResolver } from './RuntimeTextureResolver';

const DEG_TO_RAD = Math.PI / 180;
const SCRATCH_SPOT_DIR = new Float32Array(3);

function computeSpotDirectionFromEulerDeg(
  rotXDeg: number,
  rotYDeg: number,
  rotZDeg: number,
  out: Float32Array
): void {
  // Rotate local -Y (0, -1, 0) by XYZ Euler angles (matching RedGPU Mesh rotation order).
  const rx = rotXDeg * DEG_TO_RAD;
  const ry = rotYDeg * DEG_TO_RAD;
  const rz = rotZDeg * DEG_TO_RAD;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // Start with (0, -1, 0)
  // Rotate Z: (sin(z), -cos(z), 0)
  const x1 = sz;
  const y1 = -cz;
  const z1 = 0;
  // Rotate X:
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;
  // Rotate Y:
  const dx = x2 * cy + z2 * sy;
  const dy = y2;
  const dz = -x2 * sy + z2 * cy;
  const len = Math.hypot(dx, dy, dz) || 1;
  out[0] = dx / len;
  out[1] = dy / len;
  out[2] = dz / len;
}

function createPrimitiveGeometry(
  ctx: RedGPU.Context.RedGPUContext,
  primitiveKind: PrimitiveKind,
  nodeKind: NodeKind
): RedGPU.Primitive.Box | RedGPU.Primitive.Sphere | RedGPU.Primitive.Plane | RedGPU.Primitive.Ground {
  if (nodeKind === NODE_KIND.GROUND || primitiveKind === PRIMITIVE_KIND.GROUND) {
    return new RedGPU.Primitive.Ground(ctx, 10, 10, 1, 1);
  }
  switch (primitiveKind) {
    case PRIMITIVE_KIND.SPHERE:
      return new RedGPU.Primitive.Sphere(ctx, 0.75, 24, 16);
    case PRIMITIVE_KIND.PLANE:
      return new RedGPU.Primitive.Plane(ctx, 2, 2);
    case PRIMITIVE_KIND.BOX:
    default:
      return new RedGPU.Primitive.Box(ctx, 1, 1, 1);
  }
}

function applyTransform(
  target: {
    x: number;
    y: number;
    z: number;
    rotationX: number;
    rotationY: number;
    rotationZ: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
  },
  node: SerializedNode
): void {
  const t = node.transform;
  target.x = t.x;
  target.y = t.y;
  target.z = t.z;
  target.rotationX = t.rotationX;
  target.rotationY = t.rotationY;
  target.rotationZ = t.rotationZ;
  target.scaleX = t.scaleX;
  target.scaleY = t.scaleY;
  target.scaleZ = t.scaleZ;
}

export interface HydrateRuntimeNodesResult {
  firstCamera: {
    node: SerializedNode;
    camera: CameraSnapshot;
  } | null;
  cameraNodeIds: string[];
  shaderMaterials: RedGPU.Material.ShaderMaterial[];
  disposables: Array<{ destroy(): void }>;
}

interface LegacyNodeFields {
  castShadow?: boolean;
  receiveShadow?: boolean;
  textureAssetId?: string | null;
}

export function hydrateRuntimeNodes(
  ctx: RedGPU.Context.RedGPUContext,
  scene: RedGPU.Display.Scene,
  serialized: SerializedScene,
  nodesById: Map<string, object>,
  assetUrlMap: Map<string, string>,
  textureResolver: RuntimeTextureResolver,
  onGltfLoaded?: () => void
): HydrateRuntimeNodesResult {
  const sharedMats = serialized.sharedMaterials ?? {};
  let firstCamera: HydrateRuntimeNodesResult['firstCamera'] = null;
  const cameraNodeIds: string[] = [];
  const shaderMaterials: RedGPU.Material.ShaderMaterial[] = [];
  const disposables: Array<{ destroy(): void }> = [];

  const attachNode = (
    node: SerializedNode,
    parent: RedGPU.Display.Scene | RedGPU.Display.Mesh,
    parentPosX: number,
    parentPosY: number,
    parentPosZ: number,
    parentRotX: number,
    parentRotY: number,
    parentRotZ: number
  ): void => {
    const geomAsset = node.geometryId ? serialized.assets.geometries[node.geometryId] : undefined;
    const matAsset = node.materialId ? serialized.assets.materials[node.materialId] : undefined;
    const legacy = node as SerializedNode & LegacyNodeFields;
    const effectiveRenderState =
      node.meshRenderState ||
      typeof legacy.castShadow === 'boolean' ||
      typeof legacy.receiveShadow === 'boolean'
        ? {
            ...(typeof legacy.castShadow === 'boolean' ? { castShadow: legacy.castShadow } : {}),
            ...(typeof legacy.receiveShadow === 'boolean'
              ? { receiveShadow: legacy.receiveShadow }
              : {}),
            ...node.meshRenderState,
          }
        : undefined;
    const kind: NodeKind =
      node.nodeKind ??
      geomAsset?.primitiveKind ??
      (node.type === 'group' ? NODE_KIND.GROUP : NODE_KIND.BOX);

    const worldPosX = parentPosX + node.transform.x;
    const worldPosY = parentPosY + node.transform.y;
    const worldPosZ = parentPosZ + node.transform.z;
    const worldRotX = parentRotX + node.transform.rotationX;
    const worldRotY = parentRotY + node.transform.rotationY;
    const worldRotZ = parentRotZ + node.transform.rotationZ;

    let created: RedGPU.Display.Mesh | null = null;

    if (kind === NODE_KIND.DIRECTIONAL_LIGHT) {
      const colorHex = node.light?.colorHex ?? '#ffffff';
      const light = new RedGPU.Light.DirectionalLight(
        [-1, -2, -1],
        colorHex,
        node.light?.intensity ?? 1.5
      );
      light.color.setColorByHEX(colorHex);
      if (node.light) {
        if (typeof node.light.intensity === 'number') light.lux = node.light.intensity;
        if (typeof node.light.elevation === 'number') light.elevation = node.light.elevation;
        if (typeof node.light.azimuth === 'number') light.azimuth = node.light.azimuth;
      }
      if (node.visible === false) {
        light.lux = 0;
      }
      scene.lightManager.addDirectionalLight(light);
      nodesById.set(node.id, light);
      return;
    }

    if (kind === NODE_KIND.POINT_LIGHT) {
      const colorHex = node.light?.colorHex ?? '#ffffff';
      const light = new RedGPU.Light.PointLight(colorHex, node.light?.intensity ?? 2.0);
      light.color.setColorByHEX(colorHex);
      light.x = worldPosX;
      light.y = worldPosY;
      light.z = worldPosZ;
      if (node.light) {
        if (typeof node.light.intensity === 'number') light.lumen = node.light.intensity;
        if (typeof node.light.radius === 'number') light.radius = node.light.radius;
      }
      if (node.visible === false) {
        light.lumen = 0;
      }
      scene.lightManager.addPointLight(light);
      nodesById.set(node.id, light);
      return;
    }

    if (kind === NODE_KIND.SPOT_LIGHT) {
      const colorHex = node.light?.colorHex ?? '#ffffff';
      const light = new RedGPU.Light.SpotLight(colorHex, node.light?.intensity ?? 3.0);
      light.color.setColorByHEX(colorHex);
      light.x = worldPosX;
      light.y = worldPosY;
      light.z = worldPosZ;
      computeSpotDirectionFromEulerDeg(worldRotX, worldRotY, worldRotZ, SCRATCH_SPOT_DIR);
      light.directionX = SCRATCH_SPOT_DIR[0];
      light.directionY = SCRATCH_SPOT_DIR[1];
      light.directionZ = SCRATCH_SPOT_DIR[2];
      if (node.light) {
        if (typeof node.light.intensity === 'number') light.lumen = node.light.intensity;
        if (typeof node.light.radius === 'number') light.radius = node.light.radius;
        if (typeof node.light.innerCutoff === 'number') light.innerCutoff = node.light.innerCutoff;
        if (typeof node.light.outerCutoff === 'number') {
          light.outerCutoff = Math.max(
            typeof node.light.innerCutoff === 'number' ? node.light.innerCutoff : 0,
            node.light.outerCutoff
          );
        }
      }
      if (node.visible === false) {
        light.lumen = 0;
      }
      scene.lightManager.addSpotLight(light);
      nodesById.set(node.id, light);
      return;
    }

    if (node.modelAssetId) {
      const group = new RedGPU.Display.Mesh(ctx);
      group.name = node.name;
      applyTransform(group, node);
      if (typeof node.visible === 'boolean') {
        group.visible = node.visible;
      }
      parent.addChild(group);
      nodesById.set(node.id, group);
      const rawGltfUrl = assetUrlMap.get(node.modelAssetId);
      if (rawGltfUrl) {
        const modelMeta = serialized.assets?.gltfModels?.[node.modelAssetId];
        const gltfUrl = ensureGltfExtensionUrl(rawGltfUrl, modelMeta?.name);
        new RedGPU.GLTFLoader(
          ctx,
          gltfUrl,
          (loader) => {
            if (loader.resultMesh) {
              group.addChild(loader.resultMesh);
              applyRuntimeGltfPostLoad(
                ctx,
                node.id,
                loader.resultMesh,
                textureResolver,
                sharedMats,
                nodesById,
                effectiveRenderState,
                node.gltfSubnodeOverrides,
                shaderMaterials
              );
              onGltfLoaded?.();
            }
          },
          undefined,
          (error) => {
            console.error(`[RedGPU Runtime] Failed to load GLTF model "${node.name}":`, error);
          }
        );
      }
      created = group;
    } else if (kind === NODE_KIND.CAMERA) {
      const group = new RedGPU.Display.Mesh(ctx);
      group.name = node.name;
      applyTransform(group, node);
      if (typeof node.visible === 'boolean') {
        group.visible = node.visible;
      }
      parent.addChild(group);
      nodesById.set(node.id, group);
      cameraNodeIds.push(node.id);
      if (!firstCamera && node.camera) {
        firstCamera = { node, camera: node.camera };
      }
      created = group;
    } else if (kind === NODE_KIND.GROUP) {
      const group = new RedGPU.Display.Mesh(ctx);
      group.name = node.name;
      applyTransform(group, node);
      if (typeof node.visible === 'boolean') {
        group.visible = node.visible;
      }
      parent.addChild(group);
      nodesById.set(node.id, group);
      created = group;
    } else if (kind === NODE_KIND.SPRITE_3D) {
      const sprite = createRuntimeSprite3D(ctx, textureResolver, node.name, node.sprite);
      applyTransform(sprite, node);
      applyMeshRenderStateRuntime(sprite, effectiveRenderState, node.visible);
      parent.addChild(sprite);
      nodesById.set(node.id, sprite);
      created = sprite;
    } else if (kind === NODE_KIND.SPRITE_SHEET_3D) {
      const sheet = createRuntimeSpriteSheet3D(ctx, textureResolver, node.name, node.spriteSheet);
      applyTransform(sheet, node);
      applyMeshRenderStateRuntime(sheet, effectiveRenderState, node.visible);
      parent.addChild(sheet);
      nodesById.set(node.id, sheet);
      created = sheet;
    } else if (kind === NODE_KIND.TEXT_FIELD_3D) {
      const tf = createRuntimeTextField3D(ctx, node.name, node.textField);
      applyTransform(tf, node);
      if (typeof node.visible === 'boolean') {
        tf.visible = node.visible;
      }
      parent.addChild(tf);
      nodesById.set(node.id, tf);
      disposables.push(tf);
      created = tf;
    } else if (kind === NODE_KIND.PARTICLE_EMITTER) {
      const emitter = createRuntimeParticleEmitter(ctx, textureResolver, node.name, node.particle);
      applyTransform(emitter, node);
      if (typeof node.visible === 'boolean') {
        emitter.visible = node.visible;
      }
      parent.addChild(emitter);
      nodesById.set(node.id, emitter);
      disposables.push(emitter);
      created = emitter;
    } else {
      const primKind = geomAsset?.primitiveKind ?? PRIMITIVE_KIND.BOX;
      const geometry = createPrimitiveGeometry(ctx, primKind, kind);
      const shared = node.sharedMaterialId ? sharedMats[node.sharedMaterialId] : undefined;
      const pbrWithLegacyTex =
        !shared && legacy.textureAssetId && matAsset?.pbr && !matAsset.pbr.baseColorTextureId
          ? { ...matAsset.pbr, baseColorTextureId: legacy.textureAssetId }
          : matAsset?.pbr;
      const material = buildRuntimeMaterial(ctx, textureResolver, {
        colorHex: matAsset?.colorHex ?? node.colorHex ?? '#c0c8d6',
        pbr: pbrWithLegacyTex,
        shared,
        customShader: node.customShader,
        forceTransparent: effectiveRenderState?.transparent,
      });
      if (material instanceof RedGPU.Material.ShaderMaterial) {
        shaderMaterials.push(material);
      }
      const mesh = new RedGPU.Display.Mesh(ctx, geometry, material);
      mesh.name = node.name;
      applyTransform(mesh, node);
      applyMeshRenderStateRuntime(mesh, effectiveRenderState, node.visible);
      parent.addChild(mesh);
      nodesById.set(node.id, mesh);
      created = mesh;
    }

    if (created && Array.isArray(node.children)) {
      for (let i = 0; i < node.children.length; i += 1) {
        attachNode(
          node.children[i],
          created,
          worldPosX,
          worldPosY,
          worldPosZ,
          worldRotX,
          worldRotY,
          worldRotZ
        );
      }
    }
  };

  for (let i = 0; i < serialized.nodes.length; i += 1) {
    attachNode(serialized.nodes[i], scene, 0, 0, 0, 0, 0, 0);
  }

  return { firstCamera, cameraNodeIds, shaderMaterials, disposables };
}
