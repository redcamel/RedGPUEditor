import type { TransformSnapshot } from './commands/SetTransformCommand';
import type { PBRMaterialSnapshot } from './LookDevTypes';
import type { MeshRenderStateSnapshot } from './PrimitiveTypes';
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
  current: MeshRenderStateSnapshot,
  epsilon: number = 1e-4
): Partial<MeshRenderStateSnapshot> | undefined {
  const diff: Partial<MeshRenderStateSnapshot> = {};
  let hasDiff = false;
  if (Math.abs(current.opacity - baseline.opacity) > epsilon) {
    diff.opacity = current.opacity;
    hasDiff = true;
  }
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
  currentPbr?: PBRMaterialSnapshot
): GltfSubnodeOverride | null {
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

  const pbrDiff =
    initialPbr && currentPbr
      ? computePbrMaterialDelta(initialPbr, currentPbr)
      : undefined;

  if (visible && !hasTransformDiff && !renderStateDiff && !pbrDiff) {
    return null;
  }

  const override: GltfSubnodeOverride = {};
  if (!visible) {
    override.visible = false;
  }
  if (hasTransformDiff) {
    override.transform = transformDiff;
  }
  if (renderStateDiff) {
    override.meshRenderState = renderStateDiff;
  }
  if (pbrDiff) {
    override.pbr = pbrDiff;
  }
  return override;
}

function cloneGltfSubnodeOverride(src: GltfSubnodeOverride): GltfSubnodeOverride {
  return {
    ...(src.visible !== undefined ? { visible: src.visible } : {}),
    ...(src.transform ? { transform: { ...src.transform } } : {}),
    ...(src.meshRenderState ? { meshRenderState: { ...src.meshRenderState } } : {}),
    ...(src.pbr ? { pbr: { ...src.pbr } } : {}),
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
