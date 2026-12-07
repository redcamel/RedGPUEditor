import { useEffect, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import type { EditorApp } from '../../../editor/EditorApp';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { resolveGltfSubnodeDisplayLabels } from '../../../editor/core/GltfHierarchyUtils';
import {
  NODE_KIND,
  isGltfSubnodeMetadata,
  type GltfSubnodeRole,
} from '../../../editor/core/PrimitiveTypes';
import {
  HIERARCHY_FILTER,
  filterHierarchyTree,
  flattenHierarchyTree,
  type FlattenedHierarchyRow,
  type HierarchyFilter,
} from './hierarchyFilterUtils';
import type { HierarchyTreeEntry, HierarchyTrisSort } from './HierarchyTypes';

export interface UseHierarchyTreeStateParams {
  app: EditorApp;
  revision: number;
  selectedIds: string[];
  searchQuery: string;
  typeFilter: HierarchyFilter;
  trisSort?: HierarchyTrisSort;
}

function readMeshOwnTriangles(node: RedGPU.Display.Mesh): number {
  const geom = (
    node as unknown as {
      geometry?: {
        indexBuffer?: { indexCount?: number };
        vertexBuffer?: { vertexCount?: number };
      };
    }
  ).geometry;
  if (!geom) return 0;
  const indices = geom.indexBuffer?.indexCount ?? 0;
  if (indices > 0) return Math.round(indices / 3);
  const verts = geom.vertexBuffer?.vertexCount ?? 0;
  return verts > 0 ? Math.round(verts / 3) : 0;
}

function sortTreeByTriangles(
  entries: HierarchyTreeEntry[],
  direction: 'desc' | 'asc'
): HierarchyTreeEntry[] {
  return entries
    .map((entry) =>
      entry.children.length > 0
        ? { ...entry, children: sortTreeByTriangles(entry.children, direction) }
        : entry
    )
    .sort((a, b) =>
      direction === 'desc' ? b.triangleCount - a.triangleCount : a.triangleCount - b.triangleCount
    );
}

export interface UseHierarchyTreeStateResult {
  entryById: Map<string, HierarchyTreeEntry>;
  collapsedIds: Set<string>;
  normalizedQuery: string;
  flattenedRows: FlattenedHierarchyRow[];
  visibleOrderedIds: string[];
  expandAll: () => void;
  collapseAll: () => void;
  toggleCollapse: (id: string) => void;
  expandNode: (id: string) => void;
}

export function useHierarchyTreeState({
  app,
  revision,
  selectedIds,
  searchQuery,
  typeFilter,
  trisSort = 'none',
}: UseHierarchyTreeStateParams): UseHierarchyTreeStateResult {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [materialTick, setMaterialTick] = useState(0);
  const seenGltfRootsRef = useRef<Set<string>>(new Set());
  const lastSelectionKeyRef = useRef('');

  useEffect(() => {
    const offAssets = app.eventBus.on(EDITOR_EVENT.ASSETS_CHANGED, () => {
      setMaterialTick((prev) => prev + 1);
    });
    const offProperty = app.eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, ({ property }) => {
      if (property === 'sharedMaterial') {
        setMaterialTick((prev) => prev + 1);
      }
    });
    return () => {
      offAssets();
      offProperty();
    };
  }, [app]);

  const treeEntries = useMemo(() => {
    void revision;
    void materialTick;
    const buildEntries = (
      nodes: RedGPU.Display.Mesh[],
      parentId: string | null,
      ancestorHidden: boolean,
      ancestorLocked: boolean
    ): HierarchyTreeEntry[] => {
      const result: HierarchyTreeEntry[] = [];
      const gltfIndices: number[] = [];
      const gltfCandidates: Array<{
        rawName: string;
        role?: GltfSubnodeRole;
        materialName?: string | null;
        primitiveIndex?: number | null;
      }> = [];

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const id = app.idMap.register(node);
        const meta = app.viewport.getNodeMetadata(node);
        const flags = app.nodeMeta.getFlags(node);
        const isGltfSubnode = isGltfSubnodeMetadata(meta);
        const children = app.viewport.getHierarchyChildren(node);
        if (isGltfSubnode) {
          gltfIndices.push(result.length);
          gltfCandidates.push({
            rawName: node.name || '',
            role: meta?.gltfSubnodeRole,
            materialName: meta?.gltfMaterialName ?? app.getMaterialName(id),
            primitiveIndex: meta?.gltfPrimitiveIndex ?? null,
          });
        }
        const nextAncestorHidden = ancestorHidden || !flags.visible;
        const nextAncestorLocked = ancestorLocked || flags.locked;
        const nodeKind = meta?.nodeKind ?? NODE_KIND.BOX;
        let subLabel: string | null = null;
        if (!isGltfSubnode && nodeKind !== NODE_KIND.GLTF_MODEL) {
          const sharedMatId = app.getNodeSharedMaterialId(id);
          const sharedMatName = sharedMatId
            ? app.assetRegistry.get(sharedMatId)?.name?.trim()
            : undefined;
          subLabel = sharedMatName || app.getMaterialName(id);
        }
        const childEntries = buildEntries(children, id, nextAncestorHidden, nextAncestorLocked);
        let triangleCount = readMeshOwnTriangles(node);
        for (let c = 0; c < childEntries.length; c += 1) {
          triangleCount += childEntries[c].triangleCount;
        }
        result.push({
          node,
          id,
          parentId,
          name: node.name || id.slice(0, 8),
          subLabel,
          nodeKind,
          triangleCount,
          isGltfSubnode,
          gltfSubnodeRole: meta?.gltfSubnodeRole,
          visible: flags.visible,
          locked: flags.locked,
          inheritedHidden: ancestorHidden,
          inheritedLocked: ancestorLocked,
          children: childEntries,
        });
      }

      if (gltfCandidates.length > 0) {
        const resolved = resolveGltfSubnodeDisplayLabels(gltfCandidates);
        for (let i = 0; i < gltfIndices.length; i += 1) {
          const entry = result[gltfIndices[i]];
          entry.name = resolved[i].name;
          entry.subLabel = resolved[i].subLabel;
        }
      }
      return result;
    };
    return buildEntries(app.viewport.getHierarchyChildren(), null, false, false);
  }, [app, revision, materialTick]);

  const entryById = useMemo(() => {
    const map = new Map<string, HierarchyTreeEntry>();
    const walk = (entries: HierarchyTreeEntry[]) => {
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        map.set(entry.id, entry);
        if (entry.children.length > 0) {
          walk(entry.children);
        }
      }
    };
    walk(treeEntries);
    return map;
  }, [treeEntries]);

  useEffect(() => {
    const newGltfRoots: string[] = [];
    for (const entry of entryById.values()) {
      if (
        !entry.isGltfSubnode &&
        entry.nodeKind === NODE_KIND.GLTF_MODEL &&
        entry.children.length > 0 &&
        !seenGltfRootsRef.current.has(entry.id)
      ) {
        seenGltfRootsRef.current.add(entry.id);
        newGltfRoots.push(entry.id);
      }
    }
    if (newGltfRoots.length > 0) {
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        for (let i = 0; i < newGltfRoots.length; i += 1) {
          next.add(newGltfRoots[i]);
        }
        return next;
      });
    }
  }, [entryById]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  useEffect(() => {
    if (normalizedQuery.length > 0 || typeFilter !== HIERARCHY_FILTER.ALL) {
      setCollapsedIds((prev) => (prev.size === 0 ? prev : new Set()));
    }
  }, [normalizedQuery, typeFilter]);

  const filteredTree = useMemo(() => {
    const filtered = filterHierarchyTree(treeEntries, normalizedQuery, typeFilter);
    return trisSort === 'none' ? filtered : sortTreeByTriangles(filtered, trisSort);
  }, [treeEntries, normalizedQuery, typeFilter, trisSort]);

  const flattenedRows = useMemo(
    () => flattenHierarchyTree(filteredTree, collapsedIds),
    [filteredTree, collapsedIds]
  );

  const visibleOrderedIds = useMemo(
    () => flattenedRows.map((row) => row.entry.id),
    [flattenedRows]
  );

  useEffect(() => {
    const selectionKey = selectedIds.join('\0');
    if (selectionKey === lastSelectionKeyRef.current) return;
    lastSelectionKeyRef.current = selectionKey;

    if (selectedIds.length === 0) return;

    setCollapsedIds((prev) => {
      let next: Set<string> | null = null;
      for (let i = 0; i < selectedIds.length; i += 1) {
        let current = entryById.get(selectedIds[i]);
        let guard = 0;
        while (current?.parentId && guard < 128) {
          if (prev.has(current.parentId)) {
            if (!next) next = new Set(prev);
            next.delete(current.parentId);
          }
          current = entryById.get(current.parentId);
          guard += 1;
        }
      }
      return next ?? prev;
    });
  }, [selectedIds, entryById]);

  const expandAll = () => setCollapsedIds(new Set());

  const collapseAll = () => {
    const next = new Set<string>();
    for (const entry of entryById.values()) {
      if (entry.children.length > 0) {
        next.add(entry.id);
      }
    }
    setCollapsedIds(next);
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandNode = (id: string) => {
    setCollapsedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  return {
    entryById,
    collapsedIds,
    normalizedQuery,
    flattenedRows,
    visibleOrderedIds,
    expandAll,
    collapseAll,
    toggleCollapse,
    expandNode,
  };
}
