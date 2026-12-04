import type * as RedGPU from 'redgpu';
import type { SceneContainerLike } from './commands/AddObjectCommand';
import type { HierarchyNodeLike } from './commands/ReparentCommand';
import type { TransformSnapshot } from './commands/SetTransformCommand';

export function asSceneContainer<T = RedGPU.Display.Mesh>(
  container: unknown
): SceneContainerLike<T> {
  return container as SceneContainerLike<T>;
}

export function asHierarchyNode(node: unknown): HierarchyNodeLike {
  return node as HierarchyNodeLike;
}

export function asTransformTarget(node: unknown): TransformSnapshot {
  return node as TransformSnapshot;
}

export function getNodeParentContainer<T = HierarchyNodeLike>(
  node: unknown
): SceneContainerLike<T> | null {
  if (!node || typeof node !== 'object') return null;
  const candidate = node as { parent?: SceneContainerLike<T> | null };
  return candidate.parent ?? null;
}
