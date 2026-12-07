import {
  PBR_TEXTURE_CHANNELS,
  type EmbeddedPbrTextureLabels,
  type PBRMaterialSnapshot,
} from '../../../editor/core/LookDevTypes';
import {
  GLTF_SUBNODE_ROLE,
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
  type MeshRenderStateSnapshot,
} from '../../../editor/core/PrimitiveTypes';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';

export type MixedFieldMap<T> = Partial<Record<keyof T, boolean>>;

const FLOAT_EPSILON = 1e-4;

function isSameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= FLOAT_EPSILON;
  }
  return a === b;
}

function computeMixedFields<T extends object>(items: T[]): MixedFieldMap<T> {
  const mixed: MixedFieldMap<T> = {};
  if (items.length <= 1) return mixed;

  const first = items[0];
  const keys = Object.keys(first) as Array<keyof T>;
  for (let k = 0; k < keys.length; k += 1) {
    const key = keys[k];
    const baseVal = first[key];
    for (let i = 1; i < items.length; i += 1) {
      if (!isSameValue(baseVal, items[i][key])) {
        mixed[key] = true;
        break;
      }
    }
  }
  return mixed;
}

export function computeMixedBoolean(values: boolean[]): { value: boolean; mixed: boolean } {
  if (values.length === 0) return { value: true, mixed: false };
  const first = values[0];
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] !== first) {
      return { value: first, mixed: true };
    }
  }
  return { value: first, mixed: false };
}

export function aggregateTransformMixed(
  transforms: TransformSnapshot[]
): MixedFieldMap<TransformSnapshot> {
  return computeMixedFields(transforms);
}

export function aggregateMeshRenderMixed(
  states: MeshRenderStateSnapshot[]
): MixedFieldMap<MeshRenderStateSnapshot> {
  return computeMixedFields(states);
}

export function aggregatePbrMixed(
  states: PBRMaterialSnapshot[]
): MixedFieldMap<PBRMaterialSnapshot> {
  return computeMixedFields(states);
}

export interface InspectorSelectionReader {
  getNode: (id: string) => object | null;
  getNodeMetadata: (node: object) => EditorNodeMetadata | null | undefined;
  isEffectivelyLocked: (id: string) => boolean;
  isVisible: (node: object) => boolean;
  getTransform: (id: string) => TransformSnapshot | null;
  isMeshRenderTarget: (id: string) => boolean;
  getMeshRenderState: (id: string) => MeshRenderStateSnapshot | null;
  hasMeshMaterial: (id: string) => boolean;
  getPBRMaterialState: (id: string) => PBRMaterialSnapshot | null;
  getEmbeddedPbrTextureLabels: (id: string) => EmbeddedPbrTextureLabels;
  getMaterialName: (id: string) => string | null;
  getNodeSharedMaterialId: (id: string) => string | null;
}

export interface AggregatedInspectorSelection {
  isLocked: boolean;
  isVisible: boolean;
  isVisibleMixed: boolean;
  transformMixed: MixedFieldMap<TransformSnapshot> | undefined;
  isMeshRenderTarget: boolean;
  hasMeshMaterial: boolean;
  meshRenderState: MeshRenderStateSnapshot | null;
  meshRenderMixed: MixedFieldMap<MeshRenderStateSnapshot> | undefined;
  pbrState: PBRMaterialSnapshot | null;
  pbrMixed: MixedFieldMap<PBRMaterialSnapshot> | undefined;
  materialName: string | null;
  materialTitleMixed: boolean;
  sharedMaterialId: string | null;
  sharedMaterialMixed: boolean;
  anySharedMaterial: boolean;
  anyGltfSubnode: boolean;
  anyJointSelected: boolean;
  embeddedTextures: EmbeddedPbrTextureLabels;
}

export function aggregateInspectorSelection(
  selectedIds: string[],
  primaryTargetId: string,
  primaryNode: object,
  primaryNodeMeta: EditorNodeMetadata | null | undefined,
  reader: InspectorSelectionReader
): AggregatedInspectorSelection {
  const isMultiSelect = selectedIds.length > 1;
  let isLocked = reader.isEffectivelyLocked(primaryTargetId);
  let isVisible = reader.isVisible(primaryNode);
  let isVisibleMixed = false;
  let transformMixed: MixedFieldMap<TransformSnapshot> | undefined = undefined;
  let isMeshRenderTarget = reader.isMeshRenderTarget(primaryTargetId);
  let hasMeshMaterial = isMeshRenderTarget && reader.hasMeshMaterial(primaryTargetId);
  let meshRenderState: MeshRenderStateSnapshot | null = isMeshRenderTarget
    ? reader.getMeshRenderState(primaryTargetId)
    : null;
  let meshRenderMixed: MixedFieldMap<MeshRenderStateSnapshot> | undefined = undefined;
  let pbrState: PBRMaterialSnapshot | null = reader.getPBRMaterialState(primaryTargetId);
  let pbrMixed: MixedFieldMap<PBRMaterialSnapshot> | undefined = undefined;
  let materialName: string | null = reader.getMaterialName(primaryTargetId);
  let materialTitleMixed = false;
  let sharedMaterialId: string | null = reader.getNodeSharedMaterialId(primaryTargetId);
  let sharedMaterialMixed = false;
  let anySharedMaterial = Boolean(sharedMaterialId);
  let anyGltfSubnode = isGltfSubnodeMetadata(primaryNodeMeta);
  let anyJointSelected =
    isGltfSubnodeMetadata(primaryNodeMeta) &&
    primaryNodeMeta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT;
  let embeddedTextures: EmbeddedPbrTextureLabels =
    reader.getEmbeddedPbrTextureLabels(primaryTargetId);

  if (isMultiSelect) {
    const visibleFlags: boolean[] = [];
    const transforms: TransformSnapshot[] = [];
    const renderStates: MeshRenderStateSnapshot[] = [];
    const pbrStates: PBRMaterialSnapshot[] = [];
    const embeddedMaps: EmbeddedPbrTextureLabels[] = [];
    const materialNames: Array<string | null> = [];
    const sharedIds: Array<string | null> = [];
    let allLocked = true;
    let allRenderTargets = true;
    let anyHasMeshMaterial = false;
    let allPbrTargets = true;
    anyGltfSubnode = false;
    anyJointSelected = false;
    embeddedTextures = {};

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemNode = reader.getNode(id);
      if (!itemNode) continue;
      const itemMeta = reader.getNodeMetadata(itemNode);
      if (isGltfSubnodeMetadata(itemMeta)) {
        anyGltfSubnode = true;
        if (itemMeta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT) {
          anyJointSelected = true;
        }
      }

      if (!reader.isEffectivelyLocked(id)) {
        allLocked = false;
      }
      visibleFlags.push(reader.isVisible(itemNode));

      const tf = reader.getTransform(id);
      if (tf) transforms.push(tf);

      if (reader.isMeshRenderTarget(id)) {
        const rs = reader.getMeshRenderState(id);
        if (rs) {
          renderStates.push(rs);
          if (reader.hasMeshMaterial(id)) anyHasMeshMaterial = true;
        } else {
          allRenderTargets = false;
        }
      } else {
        allRenderTargets = false;
      }

      const pbr = reader.getPBRMaterialState(id);
      if (pbr) {
        pbrStates.push(pbr);
        embeddedMaps.push(reader.getEmbeddedPbrTextureLabels(id));
        materialNames.push(reader.getMaterialName(id));
        sharedIds.push(reader.getNodeSharedMaterialId(id));
      } else {
        allPbrTargets = false;
      }
    }

    isLocked = allLocked;
    const visAgg = computeMixedBoolean(visibleFlags);
    isVisible = visAgg.value;
    isVisibleMixed = visAgg.mixed;
    transformMixed = aggregateTransformMixed(transforms);

    isMeshRenderTarget = allRenderTargets && renderStates.length > 0;
    hasMeshMaterial = isMeshRenderTarget && anyHasMeshMaterial;
    meshRenderState = isMeshRenderTarget ? renderStates[0] : null;
    meshRenderMixed = isMeshRenderTarget ? aggregateMeshRenderMixed(renderStates) : undefined;

    pbrState = allPbrTargets && pbrStates.length > 0 ? pbrStates[0] : null;
    pbrMixed = pbrState ? aggregatePbrMixed(pbrStates) : undefined;
    if (pbrState && embeddedMaps.length > 0) {
      for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
        const ch = PBR_TEXTURE_CHANNELS[c];
        let embeddedCount = 0;
        let firstLabel: string | undefined;
        let allSameLabel = true;
        for (let m = 0; m < embeddedMaps.length; m += 1) {
          const lbl = embeddedMaps[m][ch];
          if (lbl) {
            embeddedCount += 1;
            if (firstLabel === undefined) {
              firstLabel = lbl;
            } else if (firstLabel !== lbl) {
              allSameLabel = false;
            }
          }
        }
        if (embeddedCount === embeddedMaps.length && firstLabel) {
          embeddedTextures[ch] = allSameLabel ? firstLabel : 'Embedded (GLB)';
        } else if (embeddedCount > 0 && pbrMixed) {
          pbrMixed[ch] = true;
        }
      }
    }
    if (sharedIds.length > 0) {
      const firstShared = sharedIds[0];
      const allSameSharedAsset =
        firstShared !== null && sharedIds.every((sid) => sid === firstShared);
      sharedMaterialId = allSameSharedAsset ? firstShared : null;
      sharedMaterialMixed = !allSameSharedAsset;
      anySharedMaterial = sharedIds.some((sid) => sid !== null);
    } else {
      sharedMaterialId = null;
      sharedMaterialMixed = false;
      anySharedMaterial = false;
    }
    if (materialNames.length > 0) {
      const firstName = materialNames[0];
      const allSameName =
        firstName !== null && materialNames.every((name) => name === firstName);
      materialName = allSameName ? firstName : null;
      materialTitleMixed = !allSameName && !sharedMaterialId;
    } else {
      materialName = null;
      materialTitleMixed = false;
    }
  }

  return {
    isLocked,
    isVisible,
    isVisibleMixed,
    transformMixed,
    isMeshRenderTarget,
    hasMeshMaterial,
    meshRenderState,
    meshRenderMixed,
    pbrState,
    pbrMixed,
    materialName,
    materialTitleMixed,
    sharedMaterialId,
    sharedMaterialMixed,
    anySharedMaterial,
    anyGltfSubnode,
    anyJointSelected,
    embeddedTextures,
  };
}
