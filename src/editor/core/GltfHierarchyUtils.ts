import type { TransformSnapshot } from './commands/SetTransformCommand';
import type { PBRMaterialSnapshot } from './LookDevTypes';
import {
  GLTF_SUBNODE_ROLE,
  type GltfSubnodeRole,
  type MeshRenderStateSnapshot,
} from './PrimitiveTypes';
import type { GltfSubnodeOverride } from './RuntimeSimulationTypes';

const GLTF_SUBNODE_ID_SEPARATOR = '::gltf::';

const TRANSFORM_KEYS: Array<keyof TransformSnapshot> = [
  'x',
  'y',
  'z',
  'rotationX',
  'rotationY',
  'rotationZ',
  'scaleX',
  'scaleY',
  'scaleZ',
];

export interface GltfTreeNodeLike {
  name?: string;
  children?: GltfTreeNodeLike[];
}

export interface IndexedGltfSubnode<T extends GltfTreeNodeLike = GltfTreeNodeLike> {
  node: T;
  nodePath: string;
  displayName: string;
  parentPath: string | null;
  depth: number;
}

export function buildGltfSubnodeId(rootId: string, nodePath: string): string {
  return `${rootId}${GLTF_SUBNODE_ID_SEPARATOR}${nodePath}`;
}

export function parseGltfSubnodeId(
  id: string
): { rootId: string; nodePath: string } | null {
  const sepIndex = id.indexOf(GLTF_SUBNODE_ID_SEPARATOR);
  if (sepIndex <= 0) return null;
  const rootId = id.slice(0, sepIndex);
  const nodePath = id.slice(sepIndex + GLTF_SUBNODE_ID_SEPARATOR.length);
  if (!rootId || !nodePath) return null;
  return { rootId, nodePath };
}

export function assignGltfNodePaths<T extends GltfTreeNodeLike>(
  root: T
): IndexedGltfSubnode<T>[] {
  const result: IndexedGltfSubnode<T>[] = [];

  const visitChildren = (
    container: GltfTreeNodeLike,
    parentPath: string | null,
    depth: number
  ) => {
    const children = container.children;
    if (!Array.isArray(children) || children.length === 0) return;

    const siblingCounts = new Map<string, number>();
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i] as T;
      const trimmed = typeof child.name === 'string' ? child.name.trim() : '';
      const rawBase = trimmed.replace(/\//g, '_') || 'Node';
      const seenCount = siblingCounts.get(rawBase) ?? 0;
      siblingCounts.set(rawBase, seenCount + 1);

      const segment = seenCount === 0 ? rawBase : `${rawBase}#${seenCount}`;
      const nodePath = parentPath ? `${parentPath}/${segment}` : segment;
      const displayName = trimmed || segment;

      result.push({
        node: child,
        nodePath,
        displayName,
        parentPath,
        depth,
      });

      visitChildren(child, nodePath, depth + 1);
    }
  };

  visitChildren(root, null, 1);
  return result;
}

export function computeMeshRenderStateDelta(
  baseline: MeshRenderStateSnapshot,
  current: MeshRenderStateSnapshot
): Partial<MeshRenderStateSnapshot> | undefined {
  const diff: Partial<MeshRenderStateSnapshot> = {};
  let hasDiff = false;
  if (current.transparent !== baseline.transparent) {
    diff.transparent = current.transparent;
    hasDiff = true;
  }
  if (current.castShadow !== baseline.castShadow) {
    diff.castShadow = current.castShadow;
    hasDiff = true;
  }
  if (current.receiveShadow !== baseline.receiveShadow) {
    diff.receiveShadow = current.receiveShadow;
    hasDiff = true;
  }
  if (current.cullMode !== baseline.cullMode) {
    diff.cullMode = current.cullMode;
    hasDiff = true;
  }
  if (current.ignoreFrustumCulling !== baseline.ignoreFrustumCulling) {
    diff.ignoreFrustumCulling = current.ignoreFrustumCulling;
    hasDiff = true;
  }
  return hasDiff ? diff : undefined;
}

function computePbrMaterialDelta(
  baseline: PBRMaterialSnapshot,
  current: PBRMaterialSnapshot,
  epsilon: number = 1e-4
): Partial<PBRMaterialSnapshot> | undefined {
  const diff: Record<string, unknown> = {};
  let hasDiff = false;
  const keys = Object.keys(current) as Array<keyof PBRMaterialSnapshot>;
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const a = baseline[key];
    const b = current[key];
    if (typeof a === 'number' && typeof b === 'number') {
      if (Math.abs(a - b) > epsilon) {
        diff[key] = b;
        hasDiff = true;
      }
    } else if (a !== b) {
      diff[key] = b;
      hasDiff = true;
    }
  }
  return hasDiff ? (diff as Partial<PBRMaterialSnapshot>) : undefined;
}

export function computeGltfSubnodeOverride(
  initial: TransformSnapshot,
  current: TransformSnapshot,
  visible: boolean,
  epsilon: number = 1e-5,
  initialRenderState?: MeshRenderStateSnapshot,
  currentRenderState?: MeshRenderStateSnapshot,
  initialPbr?: PBRMaterialSnapshot,
  currentPbr?: PBRMaterialSnapshot,
  initialName?: string,
  currentName?: string,
  currentSharedMaterialId?: string | null,
  isDeleted: boolean = false
): GltfSubnodeOverride | null {
  if (isDeleted) {
    return { deleted: true };
  }

  const transformDiff: Partial<TransformSnapshot> = {};
  let hasTransformDiff = false;

  for (let i = 0; i < TRANSFORM_KEYS.length; i += 1) {
    const key = TRANSFORM_KEYS[i];
    const diff = Math.abs(current[key] - initial[key]);
    if (diff > epsilon) {
      transformDiff[key] = current[key];
      hasTransformDiff = true;
    }
  }

  const renderStateDiff =
    initialRenderState && currentRenderState
      ? computeMeshRenderStateDelta(initialRenderState, currentRenderState)
      : undefined;

  const trimmedSharedMaterialId =
    typeof currentSharedMaterialId === 'string' ? currentSharedMaterialId.trim() : '';
  const hasSharedMaterial = trimmedSharedMaterialId.length > 0;

  const pbrDiff =
    !hasSharedMaterial && initialPbr && currentPbr
      ? computePbrMaterialDelta(initialPbr, currentPbr)
      : undefined;

  const trimmedCurrentName = typeof currentName === 'string' ? currentName.trim() : '';
  const hasNameDiff =
    typeof initialName === 'string' &&
    trimmedCurrentName.length > 0 &&
    trimmedCurrentName !== initialName;

  if (
    visible &&
    !hasNameDiff &&
    !hasTransformDiff &&
    !renderStateDiff &&
    !pbrDiff &&
    !hasSharedMaterial
  ) {
    return null;
  }

  const override: GltfSubnodeOverride = {};
  if (hasNameDiff) {
    override.name = trimmedCurrentName;
  }
  if (!visible) {
    override.visible = false;
  }
  if (hasTransformDiff) {
    override.transform = transformDiff;
  }
  if (renderStateDiff) {
    override.meshRenderState = renderStateDiff;
  }
  if (hasSharedMaterial) {
    override.sharedMaterialId = trimmedSharedMaterialId;
  } else if (pbrDiff) {
    override.pbr = pbrDiff;
  }
  return override;
}

function cloneGltfSubnodeOverride(src: GltfSubnodeOverride): GltfSubnodeOverride {
  return {
    ...(src.name !== undefined ? { name: src.name } : {}),
    ...(src.visible !== undefined ? { visible: src.visible } : {}),
    ...(src.deleted !== undefined ? { deleted: src.deleted } : {}),
    ...(src.transform ? { transform: { ...src.transform } } : {}),
    ...(src.meshRenderState ? { meshRenderState: { ...src.meshRenderState } } : {}),
    ...(src.pbr ? { pbr: { ...src.pbr } } : {}),
    ...(src.sharedMaterialId !== undefined ? { sharedMaterialId: src.sharedMaterialId } : {}),
  };
}

export function cloneGltfSubnodeOverrides(
  src?: Record<string, GltfSubnodeOverride>
): Record<string, GltfSubnodeOverride> | undefined {
  if (!src) return undefined;
  const keys = Object.keys(src);
  if (keys.length === 0) return undefined;
  const cloned: Record<string, GltfSubnodeOverride> = {};
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    cloned[key] = cloneGltfSubnodeOverride(src[key]);
  }
  return cloned;
}

export interface GltfSubnodeLabelCandidate {
  rawName: string;
  role?: GltfSubnodeRole;
  materialName?: string | null;
  primitiveIndex?: number | null;
}

export interface GltfSubnodeDisplayLabel {
  name: string;
  subLabel: string | null;
}

export interface GltfSubnodePrimitiveInfo {
  materialName?: string;
  primitiveIndex?: number;
}

export interface GltfJsonDataLike {
  scene?: number;
  scenes?: Array<{ nodes?: number[] }>;
  nodes?: Array<{ name?: string; mesh?: number; children?: number[] }>;
  meshes?: Array<{ name?: string; primitives?: Array<{ material?: number }> }>;
  materials?: Array<{ name?: string }>;
}

export interface GltfRuntimeNodeLike {
  name?: string;
  geometry?: unknown;
  children?: GltfRuntimeNodeLike[];
}

const AUTO_MATERIAL_NAME_RE = /^(?:PBRMaterial|ColorMaterial|PhongMaterial|BitmapMaterial)_Instance_\d+$/i;

function sanitizeMaterialDisplayName(name?: string | null): string | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (!trimmed || AUTO_MATERIAL_NAME_RE.test(trimmed)) return null;
  return trimmed;
}

export function extractGltfSubnodePrimitiveInfo(
  gltfData: GltfJsonDataLike | null | undefined,
  rootNode: GltfRuntimeNodeLike
): Map<object, GltfSubnodePrimitiveInfo> {
  const result = new Map<object, GltfSubnodePrimitiveInfo>();
  if (!gltfData || !Array.isArray(gltfData.nodes)) return result;

  const sceneIndex = typeof gltfData.scene === 'number' ? gltfData.scene : 0;
  const rootGltfNodeIndices = gltfData.scenes?.[sceneIndex]?.nodes;
  if (!Array.isArray(rootGltfNodeIndices) || rootGltfNodeIndices.length === 0) return result;

  const runtimeRootChildren = Array.isArray(rootNode.children) ? rootNode.children : [];

  const getMaterialName = (materialIdx?: number): string | undefined => {
    if (typeof materialIdx !== 'number') return undefined;
    const raw = gltfData.materials?.[materialIdx]?.name;
    return sanitizeMaterialDisplayName(raw) ?? undefined;
  };

  const walkPair = (gltfNodeIdx: number, runtimeNode: GltfRuntimeNodeLike | undefined) => {
    if (!runtimeNode) return;
    const gltfNode = gltfData.nodes?.[gltfNodeIdx];
    if (!gltfNode) return;

    const runtimeChildren = Array.isArray(runtimeNode.children) ? runtimeNode.children : [];
    const gltfChildIndices = Array.isArray(gltfNode.children) ? gltfNode.children : [];

    let childOffset = 0;

    if (typeof gltfNode.mesh === 'number') {
      const gltfMesh = gltfData.meshes?.[gltfNode.mesh];
      const primitives = Array.isArray(gltfMesh?.primitives) ? gltfMesh.primitives : [];

      if (primitives.length === 1 && runtimeNode.geometry) {
        result.set(runtimeNode, {
          primitiveIndex: 0,
          materialName: getMaterialName(primitives[0]?.material),
        });
      } else if (primitives.length > 0 && runtimeChildren.length >= primitives.length) {
        // RedGPU explodes multi-primitive glTF meshes into leading child Mesh nodes before child glTF nodes.
        let matchedPrimitives = 0;
        for (let p = 0; p < primitives.length; p += 1) {
          const primNode = runtimeChildren[p];
          if (!primNode || !primNode.geometry) break;
          result.set(primNode, {
            primitiveIndex: p,
            materialName: getMaterialName(primitives[p]?.material),
          });
          matchedPrimitives += 1;
        }
        childOffset = matchedPrimitives;
      }
    }

    for (let c = 0; c < gltfChildIndices.length; c += 1) {
      walkPair(gltfChildIndices[c], runtimeChildren[childOffset + c]);
    }
  };

  for (let i = 0; i < rootGltfNodeIndices.length; i += 1) {
    walkPair(rootGltfNodeIndices[i], runtimeRootChildren[i]);
  }

  return result;
}

function getRoleFallbackPrefix(role?: GltfSubnodeRole): string {
  if (role === GLTF_SUBNODE_ROLE.MESH) return 'Mesh';
  if (role === GLTF_SUBNODE_ROLE.JOINT) return 'Joint';
  return 'Group';
}

export function resolveGltfSubnodeDisplayLabels(
  candidates: GltfSubnodeLabelCandidate[]
): GltfSubnodeDisplayLabel[] {
  const results: GltfSubnodeDisplayLabel[] = new Array(candidates.length);
  const explicitNameGroups = new Map<string, number[]>();

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const trimmed = candidate.rawName.trim();
    const matLabel = sanitizeMaterialDisplayName(candidate.materialName);

    if (trimmed.length === 0) {
      const idx = typeof candidate.primitiveIndex === 'number' ? candidate.primitiveIndex : i;
      results[i] = {
        name: `${getRoleFallbackPrefix(candidate.role)} #${idx}`,
        subLabel: matLabel,
      };
    } else {
      results[i] = { name: trimmed, subLabel: matLabel };
      const group = explicitNameGroups.get(trimmed);
      if (group) {
        group.push(i);
      } else {
        explicitNameGroups.set(trimmed, [i]);
      }
    }
  }

  for (const indices of explicitNameGroups.values()) {
    if (indices.length < 2) continue;

    for (let i = 0; i < indices.length; i += 1) {
      const idx = indices[i];
      const primIdx = candidates[idx].primitiveIndex;
      const suffixIndex = typeof primIdx === 'number' ? primIdx : i;
      results[idx].name = `${results[idx].name} #${suffixIndex}`;
    }
  }

  return results;
}
