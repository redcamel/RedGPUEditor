import { GLTF_SUBNODE_ROLE, NODE_KIND } from '../../../editor/core/PrimitiveTypes';
import { NODE_KIND_FILTER_CATEGORY, NODE_KIND_UI_META } from '../../nodeKindMeta';
import type { HierarchyTreeEntry } from './HierarchyTypes';

export const HIERARCHY_FILTER = Object.freeze({
  ALL: 'all',
  MESH: 'mesh',
  LIGHT: 'light',
  CAMERA: 'camera',
  SPRITE: 'sprite',
  PARTICLE: 'particle',
} as const);

export type HierarchyFilter = (typeof HIERARCHY_FILTER)[keyof typeof HIERARCHY_FILTER];

export interface FlattenedHierarchyRow {
  entry: HierarchyTreeEntry;
  depth: number;
  isLastChild: boolean;
  ancestorContinues: boolean[];
  isExpanded: boolean;
}

function matchesHierarchyTypeFilter(
  entry: Pick<HierarchyTreeEntry, 'nodeKind' | 'isGltfSubnode' | 'gltfSubnodeRole'>,
  filter: HierarchyFilter
): boolean {
  if (filter === HIERARCHY_FILTER.ALL) return true;
  if (entry.isGltfSubnode) {
    return (
      filter === HIERARCHY_FILTER.MESH && entry.gltfSubnodeRole === GLTF_SUBNODE_ROLE.MESH
    );
  }
  const category = entry.nodeKind ? NODE_KIND_UI_META[entry.nodeKind]?.filterCategory : undefined;
  if (filter === HIERARCHY_FILTER.MESH) return category === NODE_KIND_FILTER_CATEGORY.MESH;
  if (filter === HIERARCHY_FILTER.LIGHT) return category === NODE_KIND_FILTER_CATEGORY.LIGHT;
  if (filter === HIERARCHY_FILTER.CAMERA) return category === NODE_KIND_FILTER_CATEGORY.CAMERA;
  if (filter === HIERARCHY_FILTER.SPRITE) {
    return (
      entry.nodeKind === NODE_KIND.SPRITE_3D ||
      entry.nodeKind === NODE_KIND.SPRITE_SHEET_3D ||
      entry.nodeKind === NODE_KIND.TEXT_FIELD_3D
    );
  }
  if (filter === HIERARCHY_FILTER.PARTICLE) {
    return entry.nodeKind === NODE_KIND.PARTICLE_EMITTER;
  }
  return true;
}

export function filterHierarchyTree(
  entries: HierarchyTreeEntry[],
  query: string,
  typeFilter: HierarchyFilter
): HierarchyTreeEntry[] {
  const normalizedQuery = query.trim().toLowerCase();
  const hasQuery = normalizedQuery.length > 0;
  const hasType = typeFilter !== HIERARCHY_FILTER.ALL;
  if (!hasQuery && !hasType) return entries;

  const filterEntries = (nodes: HierarchyTreeEntry[]): HierarchyTreeEntry[] => {
    const matched: HierarchyTreeEntry[] = [];
    for (let i = 0; i < nodes.length; i += 1) {
      const entry = nodes[i];
      const filteredChildren = filterEntries(entry.children);
      const textMatches =
        !hasQuery ||
        entry.name.toLowerCase().includes(normalizedQuery) ||
        Boolean(entry.subLabel && entry.subLabel.toLowerCase().includes(normalizedQuery));
      const typeMatches = !hasType || matchesHierarchyTypeFilter(entry, typeFilter);
      const selfMatches = textMatches && typeMatches;

      if (selfMatches || filteredChildren.length > 0) {
        matched.push({
          ...entry,
          children:
            selfMatches && !hasType && filteredChildren.length === 0
              ? entry.children
              : filteredChildren,
        });
      }
    }
    return matched;
  };

  return filterEntries(entries);
}

export function flattenHierarchyTree(
  entries: HierarchyTreeEntry[],
  collapsedIds: Set<string>
): FlattenedHierarchyRow[] {
  const rows: FlattenedHierarchyRow[] = [];

  const walk = (
    nodes: HierarchyTreeEntry[],
    depth: number,
    ancestorContinues: boolean[]
  ) => {
    for (let i = 0; i < nodes.length; i += 1) {
      const entry = nodes[i];
      const isLastChild = i === nodes.length - 1;
      const isExpanded = !collapsedIds.has(entry.id);
      rows.push({
        entry,
        depth,
        isLastChild,
        ancestorContinues,
        isExpanded,
      });
      if (isExpanded && entry.children.length > 0) {
        const nextAncestors = depth > 0 ? [...ancestorContinues, !isLastChild] : [];
        walk(entry.children, depth + 1, nextAncestors);
      }
    }
  };

  walk(entries, 0, []);
  return rows;
}
