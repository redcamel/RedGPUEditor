import type { NodeKind } from '../../core/PrimitiveTypes';
import type { McpToolHost } from '../McpHostTypes';
import {
  CREATABLE_NODE_KINDS,
  asHexColor,
  asString,
  asVec3,
  importAssetFromUrl,
  isFiniteNumber,
  isRecord,
  mergePbrSnapshotFromArgs,
  pickMeshRenderStatePatch,
} from '../McpValidation';

export type CreateSingleSceneNodeResult =
  | {
      ok: true;
      id: string;
      kind: string;
      name: string;
      parentId: string | null;
    }
  | { ok: false; error: string };

export function hasInlinePbrSpec(spec: Record<string, unknown>): boolean {
  return (
    isRecord(spec.pbrPatch) ||
    isRecord(spec.patch) ||
    asHexColor(spec.baseColorHex) !== null ||
    asHexColor(spec.emissiveColorHex) !== null ||
    isFiniteNumber(spec.metallic) ||
    isFiniteNumber(spec.roughness) ||
    isFiniteNumber(spec.opacity) ||
    isFiniteNumber(spec.emissiveStrength) ||
    asString(spec.baseColorTextureUrl) !== null ||
    spec.baseColorTextureId === null ||
    asString(spec.baseColorTextureId) !== null ||
    (isFiniteNumber(spec.textureScaleU) && spec.textureScaleU > 0) ||
    (isFiniteNumber(spec.textureScaleV) && spec.textureScaleV > 0)
  );
}

export async function applyInlinePbrSpec(
  host: McpToolHost,
  nodeId: string,
  spec: Record<string, unknown>,
  urlCache?: Map<string, string>
): Promise<boolean> {
  if (!hasInlinePbrSpec(spec)) return false;
  const currentMat = host.getPBRMaterialState(nodeId);
  if (!currentMat) return false;

  const nextMat = mergePbrSnapshotFromArgs(currentMat, spec);
  const texUrl = asString(spec.baseColorTextureUrl);
  if (texUrl) {
    const cachedId = urlCache?.get(texUrl);
    if (cachedId) {
      nextMat.baseColorTextureId = cachedId;
    } else {
      const imported = await importAssetFromUrl(
        host,
        texUrl,
        asString(spec.baseColorTextureName)
      );
      if (imported.ok) {
        nextMat.baseColorTextureId = imported.assetId;
        urlCache?.set(texUrl, imported.assetId);
      }
    }
  }
  return host.setPBRMaterialState(nodeId, nextMat);
}

export async function createSingleSceneNode(
  host: McpToolHost,
  args: Record<string, unknown>,
  resolvedParentId: string | null,
  urlCache?: Map<string, string>
): Promise<CreateSingleSceneNodeResult> {
  const assetId = asString(args.assetId);
  const kind = asString(args.kind) as NodeKind | 'gltfModel' | null;
  let createdId: string | null = null;
  let resolvedKind: string = kind ?? 'gltfModel';

  if (kind === 'gltfModel' || assetId) {
    if (!assetId) {
      return { ok: false, error: 'assetId (from list_assets) is required for gltfModel.' };
    }
    createdId = await host.instantiateGltfAsset(assetId);
    resolvedKind = 'gltfModel';
    if (!createdId) {
      return { ok: false, error: `Failed to instantiate GLTF asset "${assetId}".` };
    }
    if (resolvedParentId) {
      host.reparentRelative(createdId, resolvedParentId, 'inside', false);
    }
  } else {
    if (!kind || !CREATABLE_NODE_KINDS.includes(kind)) {
      return {
        ok: false,
        error: `Invalid node kind. Allowed: ${CREATABLE_NODE_KINDS.join(', ')}, gltfModel`,
      };
    }
    createdId = host.addNode(kind, resolvedParentId);
    if (!createdId) {
      return { ok: false, error: `Failed to create node of kind "${kind}".` };
    }
  }

  const name = asString(args.name);
  if (name) {
    host.renameObject(createdId, name);
  }
  const pos = asVec3(args.position);
  const rot = asVec3(args.rotation);
  const scale = asVec3(args.scale);
  const shouldZeroGroupOrigin = resolvedKind === 'group' && !pos;
  if (pos || rot || scale || shouldZeroGroupOrigin) {
    const current = host.getObjectTransform(createdId);
    if (current) {
      const needsGroupReset =
        shouldZeroGroupOrigin && (current.x !== 0 || current.y !== 0 || current.z !== 0);
      if (pos || rot || scale || needsGroupReset) {
        host.setObjectTransform(createdId, {
          x: pos ? pos[0] : needsGroupReset ? 0 : current.x,
          y: pos ? pos[1] : needsGroupReset ? 0 : current.y,
          z: pos ? pos[2] : needsGroupReset ? 0 : current.z,
          rotationX: rot ? rot[0] : current.rotationX,
          rotationY: rot ? rot[1] : current.rotationY,
          rotationZ: rot ? rot[2] : current.rotationZ,
          scaleX: scale ? scale[0] : current.scaleX,
          scaleY: scale ? scale[1] : current.scaleY,
          scaleZ: scale ? scale[2] : current.scaleZ,
        });
      }
    }
  }

  await applyInlinePbrSpec(host, createdId, args, urlCache);

  if (isRecord(args.meshRenderState) && host.setMeshRenderState) {
    const renderPatch = pickMeshRenderStatePatch(args.meshRenderState);
    if (Object.keys(renderPatch).length > 0) {
      host.setMeshRenderState(createdId, renderPatch);
    }
  }

  return {
    ok: true,
    id: createdId,
    kind: resolvedKind,
    name: name ?? createdId,
    parentId: resolvedParentId,
  };
}
