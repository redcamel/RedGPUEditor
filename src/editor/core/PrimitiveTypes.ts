export const PRIMITIVE_KIND = Object.freeze({
  BOX: 'box',
  SPHERE: 'sphere',
  PLANE: 'plane',
} as const);

export type PrimitiveKind = (typeof PRIMITIVE_KIND)[keyof typeof PRIMITIVE_KIND];

export interface EditorPrimitiveMetadata {
  primitiveKind: PrimitiveKind;
  geometryAssetId: string;
  materialAssetId: string;
  colorHex: string;
}
