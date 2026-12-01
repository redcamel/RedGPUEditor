import { isEditorInternal } from '../core/EditorInternalTag';
import { captureTransform, type TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { EditorPrimitiveMetadata } from '../core/PrimitiveTypes';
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
  getPrimitiveMetadata: (node: object) => EditorPrimitiveMetadata | null;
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
  const meta = ctx.getPrimitiveMetadata(node);
  let geometryId: string | undefined;
  let materialId: string | undefined;

  if (meta) {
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
        colorHex: meta.colorHex,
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

  return {
    id,
    name: node.name ?? id,
    type: meta ? 'mesh' : 'group',
    transform: captureTransform(node),
    geometryId,
    materialId,
    children: serializedChildren,
  };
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
