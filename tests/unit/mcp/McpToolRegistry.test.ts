import { describe, expect, it, vi } from 'vitest';
import {
  McpToolRegistry,
  type McpToolHost,
} from '../../../src/editor/mcp/McpToolRegistry';
import type { TransformSnapshot } from '../../../src/editor/core/commands/SetTransformCommand';
import {
  createDefaultEnvironmentSnapshot,
  createDefaultPBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { createDefaultPostEffectSnapshot } from '../../../src/editor/core/RenderDiagnosticsTypes';

function createMockHost(customSceneJson?: string): McpToolHost {
  const transforms = new Map<string, TransformSnapshot>();
  const materials = new Map<string, ReturnType<typeof createDefaultPBRMaterialSnapshot>>();
  let selectedIds: string[] = [];
  let seq = 1;

  return {
    exportSceneJson: vi.fn(
      () =>
        customSceneJson ??
        JSON.stringify({
          schemaVersion: '1.4.0',
          sceneName: 'TestScene',
          nodes: Array.from(transforms.keys()).map((id) => ({
            id,
            name: `Node_${id}`,
            nodeKind: 'sphere',
            transform: transforms.get(id),
          })),
        })
    ),
    getSelectedIds: vi.fn(() => selectedIds),
    setSelection: vi.fn((ids) => {
      selectedIds = [...ids];
    }),
    getObjectTransform: vi.fn((id) => transforms.get(id) ?? null),
    setObjectTransform: vi.fn((id, next) => {
      if (!transforms.has(id)) return false;
      transforms.set(id, next);
      return true;
    }),
    getPBRMaterialState: vi.fn((id) => materials.get(id) ?? null),
    setPBRMaterialState: vi.fn((id, next) => {
      if (!materials.has(id)) return false;
      materials.set(id, next);
      return true;
    }),
    getLightState: vi.fn(() => null),
    setLightState: vi.fn(() => false),
    getCameraState: vi.fn(() => null),
    getEnvironmentState: vi.fn(() => createDefaultEnvironmentSnapshot()),
    setEnvironmentState: vi.fn(() => true),
    applyEnvironmentPreset: vi.fn((presetId) => presetId === 'outdoor-day'),
    getPostEffectState: vi.fn(() => createDefaultPostEffectSnapshot()),
    setPostEffectState: vi.fn(() => true),
    applyRenderingPreset: vi.fn((presetId) => presetId === 'warm-cinema'),
    setShadingMode: vi.fn(),
    listAssets: vi.fn(() => []),
    addNode: vi.fn(() => {
      const id = `node-${seq++}`;
      transforms.set(id, {
        x: 0,
        y: 0,
        z: 0,
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
      });
      materials.set(id, createDefaultPBRMaterialSnapshot());
      return id;
    }),
    renameObject: vi.fn(() => true),
    removeSelectedObjects: vi.fn(),
    reparentRelative: vi.fn(() => true),
    setNodeVisibility: vi.fn(() => true),
    importAssetFiles: vi.fn(async () => []),
    instantiateGltfAsset: vi.fn(async () => 'gltf-1'),
    captureViewportScreenshot: vi.fn(async () => 'data:image/jpeg;base64,AAAA'),
    undo: vi.fn(() => true),
    redo: vi.fn(() => true),
  };
}

describe('McpToolRegistry', () => {
  it('exposes 37 whitelisted tool declarations and self-describing help payload', () => {
    const registry = new McpToolRegistry(createMockHost());
    const decls = registry.getDeclarations();
    expect(decls.length).toBe(37);

    const help = registry.getHelpPayload();
    expect(Array.isArray(help.tools)).toBe(true);
    expect((help.tools as unknown[]).length).toBe(37);
  });

  it('executes create_node, set_transform, reparent_node, set_pbr_material, and undo_or_redo', async () => {
    const host = createMockHost();
    const registry = new McpToolRegistry(host);

    const created = await registry.execute('create_node', {
      kind: 'sphere',
      name: 'GoldOrb',
      position: [1, 2, 3],
    });
    expect(created.ok).toBe(true);
    const nodeId = (created.data as { id: string }).id;
    expect(nodeId).toBe('node-1');
    expect(host.renameObject).toHaveBeenCalledWith('node-1', 'GoldOrb');
    expect(host.setObjectTransform).toHaveBeenCalledWith('node-1', {
      x: 1,
      y: 2,
      z: 3,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
    });

    const reparentRes = await registry.execute('reparent_node', {
      nodeId,
      placement: 'inside',
    });
    expect(reparentRes.ok).toBe(true);
    expect(host.reparentRelative).toHaveBeenCalledWith('node-1', null, 'inside', true);

    const matRes = await registry.execute('set_pbr_material', {
      nodeId,
      baseColorHex: '#ffd700',
      emissiveColorHex: '#331100',
      metallic: 1,
      roughness: 0.15,
      textureScaleU: 2,
      textureScaleV: 3,
    });
    expect(matRes.ok).toBe(true);

    const undoRes = await registry.execute('undo_or_redo', { action: 'undo' });
    expect(undoRes.ok).toBe(true);
    expect(host.undo).toHaveBeenCalledTimes(1);
  });

  it('deduplicates descendants when parent and child are both passed to delete_nodes', async () => {
    const nestedScene = JSON.stringify({
      sceneName: 'Nested',
      nodes: [
        {
          id: 'parent-1',
          name: 'GroupA',
          nodeKind: 'group',
          children: [
            {
              id: 'child-1',
              name: 'BoxChild',
              nodeKind: 'box',
              children: [{ id: 'grandchild-1', name: 'Leaf', nodeKind: 'sphere', children: [] }],
            },
          ],
        },
        { id: 'sibling-1', name: 'Sibling', nodeKind: 'box', children: [] },
      ],
    });
    const host = createMockHost(nestedScene);
    const registry = new McpToolRegistry(host);

    const summary = await registry.execute('get_scene_summary', {});
    expect(summary.ok).toBe(true);
    const nodes = (summary.data as { nodes: Array<{ id: string; parentId: string | null }> }).nodes;
    expect(nodes.find((n) => n.id === 'child-1')?.parentId).toBe('parent-1');
    expect(nodes.find((n) => n.id === 'grandchild-1')?.parentId).toBe('child-1');

    const del = await registry.execute('delete_nodes', {
      nodeIds: ['parent-1', 'child-1', 'grandchild-1', 'sibling-1'],
    });
    expect(del.ok).toBe(true);
    expect(host.setSelection).toHaveBeenCalledWith(['parent-1', 'sibling-1']);
    expect(host.removeSelectedObjects).toHaveBeenCalledTimes(1);
  });

  it('instantiates GLTF assets via create_node kind="gltfModel"', async () => {
    const host = createMockHost();
    const registry = new McpToolRegistry(host);
    const res = await registry.execute('create_node', {
      kind: 'gltfModel',
      assetId: 'asset-hero',
      name: 'Hero',
    });
    expect(res.ok).toBe(true);
    expect(host.instantiateGltfAsset).toHaveBeenCalledWith('asset-hero');
    expect(host.renameObject).toHaveBeenCalledWith('gltf-1', 'Hero');
  });

  it('rejects unknown tools and invalid node kinds safely', async () => {
    const registry = new McpToolRegistry(createMockHost());
    expect((await registry.execute('eval_code', { code: '1+1' })).ok).toBe(false);
    expect((await registry.execute('create_node', { kind: 'invalid_kind' })).ok).toBe(false);
  });

  it('batch_create_nodes supports refId/parentRef linking, inline PBR, and partial errors', async () => {
    const host = createMockHost();
    const registry = new McpToolRegistry(host);

    const res = await registry.execute('batch_create_nodes', {
      items: [
        { refId: 'root_grp', kind: 'group', name: 'PropsGroup' },
        {
          refId: 'pillar_1',
          parentRef: 'root_grp',
          kind: 'box',
          name: 'PillarA',
          position: [2, 1, -3],
          scale: [0.5, 2, 0.5],
          baseColorHex: '#ccaa88',
          metallic: 0.2,
          roughness: 0.7,
        },
        {
          parentRef: 'missing_ref',
          kind: 'box',
          name: 'ShouldFail',
        },
      ],
    });

    expect(res.ok).toBe(true);
    const data = res.data as {
      createdCount: number;
      errorCount: number;
      created: Array<{ refId: string | null; id: string; parentId: string | null }>;
      errors: Array<{ index: number; error: string }>;
    };
    expect(data.createdCount).toBe(2);
    expect(data.errorCount).toBe(1);
    expect(data.created[0].refId).toBe('root_grp');
    expect(data.created[1].parentId).toBe(data.created[0].id);
    expect(host.addNode).toHaveBeenNthCalledWith(1, 'group', null);
    expect(host.addNode).toHaveBeenNthCalledWith(2, 'box', 'node-1');
    expect(host.setPBRMaterialState).toHaveBeenCalledWith(
      'node-2',
      expect.objectContaining({
        baseColorHex: '#ccaa88',
        metallicFactor: 0.2,
        roughnessFactor: 0.7,
      })
    );
    expect(data.errors[0].index).toBe(2);
  });

  it('batch_create_nodes enforces empty check and 100-item upper bound', async () => {
    const registry = new McpToolRegistry(createMockHost());
    expect((await registry.execute('batch_create_nodes', { items: [] })).ok).toBe(false);

    const tooMany = Array.from({ length: 101 }, (_, i) => ({ kind: 'box', name: `B${i}` }));
    const overLimit = await registry.execute('batch_create_nodes', { items: tooMany });
    expect(overLimit.ok).toBe(false);
    expect(overLimit.error).toContain('100');
  });

  it('capture_viewport_screenshot returns clear timeout/visibility diagnostic when null', async () => {
    const host = createMockHost();
    host.captureViewportScreenshot = vi.fn(async () => null);
    const registry = new McpToolRegistry(host);

    const res = await registry.execute('capture_viewport_screenshot', { maxWidth: 640 });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('timed out');
  });
});
