import { describe, expect, it } from 'vitest';
import { NODE_KIND } from '../../../src/editor/core/PrimitiveTypes';
import { computeVirtualWindow } from '../../../src/ui/hooks/useVirtualRows';
import {
  HIERARCHY_FILTER,
  filterHierarchyTree,
  flattenHierarchyTree,
} from '../../../src/ui/panels/hierarchy/hierarchyFilterUtils';
import type { HierarchyTreeEntry } from '../../../src/ui/panels/hierarchy/HierarchyTypes';

function makeEntry(
  id: string,
  name: string,
  nodeKind: HierarchyTreeEntry['nodeKind'],
  children: HierarchyTreeEntry[] = []
): HierarchyTreeEntry {
  return {
    node: {} as HierarchyTreeEntry['node'],
    id,
    parentId: null,
    name,
    subLabel: null,
    nodeKind,
    triangleCount: 0,
    isGltfSubnode: false,
    visible: true,
    locked: false,
    inheritedHidden: false,
    inheritedLocked: false,
    children,
  };
}

describe('computeVirtualWindow', () => {
  it('computes accurate slice indices and offsetTop for 2000 rows', () => {
    const win = computeVirtualWindow(2000, 28, 2800, 280, 5);
    // scrollTop=2800 -> row 100, viewport=280 -> 10 rows (100..110), overscan=5 -> [95, 115]
    expect(win.startIndex).toBe(95);
    expect(win.endIndex).toBe(115);
    expect(win.offsetTop).toBe(95 * 28);
    expect(win.totalHeight).toBe(2000 * 28);
  });

  it('clamps boundaries cleanly at top, bottom, and empty list', () => {
    expect(computeVirtualWindow(0, 28, 0, 300, 8)).toEqual({
      startIndex: 0,
      endIndex: 0,
      offsetTop: 0,
      totalHeight: 0,
    });

    const topWin = computeVirtualWindow(10, 28, 0, 140, 8);
    expect(topWin.startIndex).toBe(0);
    expect(topWin.endIndex).toBe(10);

    const botWin = computeVirtualWindow(50, 28, 1200, 280, 4);
    expect(botWin.endIndex).toBe(50);
  });
});

describe('hierarchyFilterUtils', () => {
  it('filters by node type while preserving parent group hierarchy', () => {
    const tree: HierarchyTreeEntry[] = [
      makeEntry('grp-1', 'LightingRig', NODE_KIND.GROUP, [
        makeEntry('light-1', 'SunLight', NODE_KIND.DIRECTIONAL_LIGHT),
        makeEntry('box-1', 'HelperBox', NODE_KIND.BOX),
      ]),
      makeEntry('cam-1', 'MainCamera', NODE_KIND.CAMERA),
      makeEntry('gltf-1', 'CarModel', NODE_KIND.GLTF_MODEL),
    ];

    const lights = filterHierarchyTree(tree, '', HIERARCHY_FILTER.LIGHT);
    expect(lights).toHaveLength(1);
    expect(lights[0].id).toBe('grp-1');
    expect(lights[0].children.map((c) => c.id)).toEqual(['light-1']);

    const cameras = filterHierarchyTree(tree, '', HIERARCHY_FILTER.CAMERA);
    expect(cameras.map((c) => c.id)).toEqual(['cam-1']);

    const allMeshes = filterHierarchyTree(tree, '', HIERARCHY_FILTER.MESH);
    expect(allMeshes.map((c) => c.id)).toEqual(['grp-1', 'gltf-1']);
    expect(allMeshes[0].children.map((c) => c.id)).toEqual(['box-1']);

    const meshes = filterHierarchyTree(tree, 'HeLpEr', HIERARCHY_FILTER.MESH);
    expect(meshes).toHaveLength(1);
    expect(meshes[0].children.map((c) => c.id)).toEqual(['box-1']);

    const upperCaseSearch = filterHierarchyTree(tree, 'SUNLIGHT', HIERARCHY_FILTER.ALL);
    expect(upperCaseSearch).toHaveLength(1);
    expect(upperCaseSearch[0].children.map((c) => c.id)).toEqual(['light-1']);
  });

  it('flattens tree respecting collapsed state and preserves depth/guide flags', () => {
    const tree: HierarchyTreeEntry[] = [
      makeEntry('grp-1', 'GroupA', NODE_KIND.GROUP, [
        makeEntry('box-1', 'Box1', NODE_KIND.BOX),
        makeEntry('box-2', 'Box2', NODE_KIND.BOX),
      ]),
      makeEntry('box-3', 'Box3', NODE_KIND.BOX),
    ];

    const collapsed = new Set<string>(['grp-1']);
    const collapsedFlat = flattenHierarchyTree(tree, collapsed);
    expect(collapsedFlat.map((r) => r.entry.id)).toEqual(['grp-1', 'box-3']);
    expect(collapsedFlat[0].isExpanded).toBe(false);

    const expandedFlat = flattenHierarchyTree(tree, new Set());
    expect(expandedFlat.map((r) => `${r.entry.id}:d${r.depth}`)).toEqual([
      'grp-1:d0',
      'box-1:d1',
      'box-2:d1',
      'box-3:d0',
    ]);
    expect(expandedFlat[0].isExpanded).toBe(true);
    expect(expandedFlat[1].isLastChild).toBe(false);
    expect(expandedFlat[2].isLastChild).toBe(true);
  });
});
