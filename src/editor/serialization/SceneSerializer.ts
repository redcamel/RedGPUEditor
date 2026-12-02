import { isEditorInternal } from '../core/EditorInternalTag';
import { captureTransform, type TransformSnapshot } from '../core/commands/SetTransformCommand';
import { NODE_KIND, type EditorNodeMetadata } from '../core/PrimitiveTypes';
import type { NodeEditorFlags } from '../core/SceneNodeMeta';
import {
  SCENE_SCHEMA_VERSION,
  type SerializedAssetTable,
  type SerializedNode,
  type SerializedScene,
} from './SceneSchema';

export interface SerializableNodeLike extends TransformSnapshot {
  name?: string;
  children?: SerializableNodeLike[];
}

export interface SerializeSceneContext {
  sceneId: string;
  getNodeId: (node: object) => string;
  getNodeMetadata?: (node: object) => EditorNodeMetadata | null;
  getPrimitiveMetadata?: (node: object) => EditorNodeMetadata | null;
  getNodeFlags?: (node: object) => NodeEditorFlags;
}

function serializeNode(
  node: SerializableNodeLike,
  ctx: SerializeSceneContext,
  assets: SerializedAssetTable
): SerializedNode | null {
  if (isEditorInternal(node)) {
    return null;
  }

  const id = ctx.getNodeId(node);
  const meta = ctx.getNodeMetadata?.(node) ?? ctx.getPrimitiveMetadata?.(node) ?? null;
  const nodeKind = meta?.nodeKind ?? meta?.primitiveKind ?? NODE_KIND.GROUP;

  let geometryId: string | undefined;
  let materialId: string | undefined;

  if (meta?.primitiveKind && meta.geometryAssetId && meta.materialAssetId) {
    geometryId = meta.geometryAssetId;
    materialId = meta.materialAssetId;

    if (!assets.geometries[geometryId]) {
      assets.geometries[geometryId] = {
        id: geometryId,
        kind: 'geometry',
        primitiveKind: meta.primitiveKind,
      };
    }

    if (!assets.materials[materialId]) {
      assets.materials[materialId] = {
        id: materialId,
        kind: 'material',
        colorHex: meta.colorHex ?? '#ffffff',
      };
    }
  }

  const serializedChildren: SerializedNode[] = [];
  if (Array.isArray(node.children)) {
    for (let i = 0; i < node.children.length; i += 1) {
      const childSerialized = serializeNode(node.children[i], ctx, assets);
      if (childSerialized) {
        serializedChildren.push(childSerialized);
      }
    }
  }

  const flags = ctx.getNodeFlags ? ctx.getNodeFlags(node) : null;

  const result: SerializedNode = {
    id,
    name: node.name ?? id,
    type: nodeKind === NODE_KIND.GROUP ? 'group' : 'mesh',
    nodeKind,
    transform: captureTransform(node),
    children: serializedChildren,
  };

  if (geometryId) {
    result.geometryId = geometryId;
  }
  if (materialId) {
    result.materialId = materialId;
  }
  if (meta?.colorHex && !materialId) {
    result.colorHex = meta.colorHex;
  }
  if (flags) {
    result.visible = flags.visible;
    result.locked = flags.locked;
  }

  return result;
}

export function serializeScene(
  rootChildren: SerializableNodeLike[],
  ctx: SerializeSceneContext
): SerializedScene {
  const assets: SerializedAssetTable = {
    geometries: {},
    materials: {},
  };
  const nodes: SerializedNode[] = [];

  for (let i = 0; i < rootChildren.length; i += 1) {
    const serialized = serializeNode(rootChildren[i], ctx, assets);
    if (serialized) {
      nodes.push(serialized);
    }
  }

  return {
    schemaVersion: SCENE_SCHEMA_VERSION,
    sceneId: ctx.sceneId,
    assets,
    nodes,
  };
}
