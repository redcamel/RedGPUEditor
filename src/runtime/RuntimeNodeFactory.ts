import * as RedGPU from 'redgpu';
import { createDefaultLightSnapshot } from '../editor/core/LookDevTypes';
import { NODE_KIND, PRIMITIVE_KIND, type NodeKind } from '../editor/core/PrimitiveTypes';
import type { CameraSnapshot } from '../editor/core/RenderDiagnosticsTypes';
import type { SerializedNode, SerializedScene } from '../editor/serialization/SceneSchema';
import { applyLightSnapshotToRedGPULight } from './appliers/LightAndEnvApplier';
import { createStandardPrimitiveGeometry } from './appliers/PrimitiveGeometryFactory';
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

function assertNever3DNodeKind(kind: never): void {
  throw new Error(`Unhandled NodeKind in RuntimeNodeFactory: ${String(kind)}`);
}

export interface HydrateRuntimeNodesResult {
  firstCamera: {
    node: SerializedNode;
    camera: CameraSnapshot;
  } | null;
  cameraNodeIds: string[];
  shaderMaterials: RedGPU.Material.ShaderMaterial[];
  disposables: Array<{ destroy(): void }>;
  pendingPromises: Promise<void>[];
}

function countGltfNodes(nodes: SerializedNode[], assetUrlMap: Map<string, string>): number {
  let count = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.modelAssetId && assetUrlMap.has(node.modelAssetId)) {
      count += 1;
    }
    if (Array.isArray(node.children) && node.children.length > 0) {
      count += countGltfNodes(node.children, assetUrlMap);
    }
  }
  return count;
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
  onGltfLoaded?: () => void,
  onGltfProgress?: (completed: number, total: number, modelName: string) => void
): HydrateRuntimeNodesResult {
  const sharedMats = serialized.sharedMaterials ?? {};
  let firstCamera: HydrateRuntimeNodesResult['firstCamera'] = null;
  const cameraNodeIds: string[] = [];
  const shaderMaterials: RedGPU.Material.ShaderMaterial[] = [];
  const disposables: Array<{ destroy(): void }> = [];
  const pendingPromises: Promise<void>[] = [];
  const totalGltfCount = countGltfNodes(serialized.nodes, assetUrlMap);
  let settledGltfCount = 0;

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
    const kind: NodeKind = node.modelAssetId
      ? NODE_KIND.GLTF_MODEL
      : (node.nodeKind ??
          geomAsset?.primitiveKind ??
          (node.type === 'group' ? NODE_KIND.GROUP : NODE_KIND.BOX));

    const worldPosX = parentPosX + node.transform.x;
    const worldPosY = parentPosY + node.transform.y;
    const worldPosZ = parentPosZ + node.transform.z;
    const worldRotX = parentRotX + node.transform.rotationX;
    const worldRotY = parentRotY + node.transform.rotationY;
    const worldRotZ = parentRotZ + node.transform.rotationZ;

    let created: RedGPU.Display.Mesh | null = null;

    switch (kind) {
      case NODE_KIND.DIRECTIONAL_LIGHT: {
        const lightState = node.light ?? createDefaultLightSnapshot('directionalLight', '#ffffff');
        const light = new RedGPU.Light.DirectionalLight(
          [-1, -2, -1],
          lightState.colorHex,
          lightState.intensity
        );
        applyLightSnapshotToRedGPULight('directionalLight', light, lightState);
        if (node.visible === false) {
          light.lux = 0;
        }
        scene.lightManager.addDirectionalLight(light);
        nodesById.set(node.id, light);
        return;
      }
      case NODE_KIND.POINT_LIGHT: {
        const lightState = node.light ?? createDefaultLightSnapshot('pointLight', '#ffffff');
        const light = new RedGPU.Light.PointLight(lightState.colorHex, lightState.intensity);
        light.x = worldPosX;
        light.y = worldPosY;
        light.z = worldPosZ;
        applyLightSnapshotToRedGPULight('pointLight', light, lightState);
        if (node.visible === false) {
          light.lumen = 0;
        }
        scene.lightManager.addPointLight(light);
        nodesById.set(node.id, light);
        return;
      }
      case NODE_KIND.SPOT_LIGHT: {
        const lightState = node.light ?? createDefaultLightSnapshot('spotLight', '#ffffff');
        const light = new RedGPU.Light.SpotLight(lightState.colorHex, lightState.intensity);
        light.x = worldPosX;
        light.y = worldPosY;
        light.z = worldPosZ;
        computeSpotDirectionFromEulerDeg(worldRotX, worldRotY, worldRotZ, SCRATCH_SPOT_DIR);
        light.directionX = SCRATCH_SPOT_DIR[0];
        light.directionY = SCRATCH_SPOT_DIR[1];
        light.directionZ = SCRATCH_SPOT_DIR[2];
        applyLightSnapshotToRedGPULight('spotLight', light, lightState);
        if (node.visible === false) {
          light.lumen = 0;
        }
        scene.lightManager.addSpotLight(light);
        nodesById.set(node.id, light);
        return;
      }
      case NODE_KIND.GLTF_MODEL: {
        const group = new RedGPU.Display.Mesh(ctx);
        group.name = node.name;
        applyTransform(group, node);
        if (typeof node.visible === 'boolean') {
          group.visible = node.visible;
        }
        parent.addChild(group);
        nodesById.set(node.id, group);
        const rawGltfUrl = node.modelAssetId ? assetUrlMap.get(node.modelAssetId) : undefined;
        if (rawGltfUrl && node.modelAssetId) {
          const modelMeta = serialized.assets?.gltfModels?.[node.modelAssetId];
          const gltfUrl = ensureGltfExtensionUrl(rawGltfUrl, modelMeta?.name);
          const loadPromise = new Promise<void>((resolve) => {
            let done = false;
            const finish = (): void => {
              if (done) return;
              done = true;
              settledGltfCount += 1;
              onGltfProgress?.(settledGltfCount, totalGltfCount, node.name);
              resolve();
            };
            try {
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
                  finish();
                },
                undefined,
                (error) => {
                  console.error(`[RedGPU Runtime] Failed to load GLTF model "${node.name}":`, error);
                  finish();
                }
              );
            } catch (error) {
              console.error(`[RedGPU Runtime] Failed to initialize GLTF loader "${node.name}":`, error);
              finish();
            }
          });
          pendingPromises.push(loadPromise);
        }
        created = group;
        break;
      }
      case NODE_KIND.CAMERA: {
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
        break;
      }
      case NODE_KIND.GROUP: {
        const group = new RedGPU.Display.Mesh(ctx);
        group.name = node.name;
        applyTransform(group, node);
        if (typeof node.visible === 'boolean') {
          group.visible = node.visible;
        }
        parent.addChild(group);
        nodesById.set(node.id, group);
        created = group;
        break;
      }
      case NODE_KIND.SPRITE_3D: {
        const sprite = createRuntimeSprite3D(ctx, textureResolver, node.name, node.sprite);
        applyTransform(sprite, node);
        applyMeshRenderStateRuntime(sprite, effectiveRenderState, node.visible);
        parent.addChild(sprite);
        nodesById.set(node.id, sprite);
        created = sprite;
        break;
      }
      case NODE_KIND.SPRITE_SHEET_3D: {
        const sheet = createRuntimeSpriteSheet3D(ctx, textureResolver, node.name, node.spriteSheet);
        applyTransform(sheet, node);
        applyMeshRenderStateRuntime(sheet, effectiveRenderState, node.visible);
        parent.addChild(sheet);
        nodesById.set(node.id, sheet);
        created = sheet;
        break;
      }
      case NODE_KIND.TEXT_FIELD_3D: {
        const tf = createRuntimeTextField3D(ctx, node.name, node.textField);
        applyTransform(tf, node);
        if (typeof node.visible === 'boolean') {
          tf.visible = node.visible;
        }
        parent.addChild(tf);
        nodesById.set(node.id, tf);
        disposables.push(tf);
        created = tf;
        break;
      }
      case NODE_KIND.PARTICLE_EMITTER: {
        const emitter = createRuntimeParticleEmitter(ctx, textureResolver, node.name, node.particle);
        applyTransform(emitter, node);
        if (typeof node.visible === 'boolean') {
          emitter.visible = node.visible;
        }
        parent.addChild(emitter);
        nodesById.set(node.id, emitter);
        disposables.push(emitter);
        created = emitter;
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
      case NODE_KIND.ROUNDED_BOX: {
        const primKind = geomAsset?.primitiveKind ?? PRIMITIVE_KIND.BOX;
        const geometry = createStandardPrimitiveGeometry(ctx, primKind, kind);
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
        break;
      }
      case NODE_KIND.GROUP_2D:
      case NODE_KIND.SPRITE_2D:
      case NODE_KIND.SPRITE_SHEET_2D:
      case NODE_KIND.TEXT_FIELD_2D:
        return;
      default:
        assertNever3DNodeKind(kind);
        return;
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

  return { firstCamera, cameraNodeIds, shaderMaterials, disposables, pendingPromises };
}
