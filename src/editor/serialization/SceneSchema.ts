import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { NodeKind, PrimitiveKind } from '../core/PrimitiveTypes';

export const SCENE_SCHEMA_VERSION = '1.0.0';

export interface SerializedGeometryAsset {
  id: string;
  kind: 'geometry';
  primitiveKind: PrimitiveKind;
}

export interface SerializedMaterialAsset {
  id: string;
  kind: 'material';
  colorHex: string;
}

export interface SerializedAssetTable {
  geometries: Record<string, SerializedGeometryAsset>;
  materials: Record<string, SerializedMaterialAsset>;
}

export interface SerializedNode {
  id: string;
  name: string;
  type: 'mesh' | 'group';
  nodeKind?: NodeKind;
  visible?: boolean;
  locked?: boolean;
  colorHex?: string;
  transform: TransformSnapshot;
  geometryId?: string;
  materialId?: string;
  children: SerializedNode[];
}

export interface SerializedScene {
  schemaVersion: string;
  sceneId: string;
  assets: SerializedAssetTable;
  nodes: SerializedNode[];
}
