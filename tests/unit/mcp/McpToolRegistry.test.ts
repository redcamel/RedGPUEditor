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
  it('exposes 38 whitelisted tool declarations and self-describing help payload', () => {
    const registry = new McpToolRegistry(createMockHost());
    const decls = registry.getDeclarations();
    expect(decls.length).toBe(38);
    expect(decls.map((d) => d.name)).toContain('batch_update_nodes');

    const help = registry.getHelpPayload();
    expect(Array.isArray(help.tools)).toBe(true);
    expect((help.tools as unknown[]).length).toBe(38);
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

  it('set_pbr_material returns compact summary by default, full snapshot with includeFull, and auto-enables repeat sampler on scale > 1', async () => {
    const host = createMockHost();
    const registry = new McpToolRegistry(host);
    const created = await registry.execute('create_node', { kind: 'box', name: 'TileBox' });
    const nodeId = (created.data as { id: string }).id;

    const compactRes = await registry.execute('set_pbr_material', {
      nodeId,
      baseColorHex: '#ffffff',
      textureScaleU: 4,
      textureScaleV: 2,
    });
    expect(compactRes.ok).toBe(true);
    const compactMat = (compactRes.data as { pbrMaterial: Record<string, unknown> }).pbrMaterial;
    expect(compactMat.textureScaleU).toBe(4);
    expect(compactMat.clearcoatFactor).toBeUndefined();
    expect(
      (compactMat.samplerOverrides as { baseColor?: { addressModeU: string; addressModeV: string } })
        ?.baseColor?.addressModeU
    ).toBe('repeat');
    expect(
      (compactMat.samplerOverrides as { baseColor?: { addressModeU: string; addressModeV: string } })
        ?.baseColor?.addressModeV
    ).toBe('repeat');

    const fullRes = await registry.execute('set_pbr_material', {
      nodeId,
      roughness: 0.4,
      includeFull: true,
    });
    expect(fullRes.ok).toBe(true);
    const fullMat = (fullRes.data as { pbrMaterial: Record<string, unknown> }).pbrMaterial;
    expect(typeof fullMat.clearcoatFactor).toBe('number');
  });

  it('list_assets filters out internal geometries and unshared materials by default', async () => {
    const host = createMockHost();
    host.listAssets = vi.fn(() => [
      { id: 'g1', kind: 'geometry' as const, name: 'BoxGeometry', resource: {}, refCount: 1, keepAliveWhenUnused: false },
      { id: 'm1', kind: 'material' as const, name: 'BoxMaterial', resource: {}, refCount: 1, keepAliveWhenUnused: false },
      { id: 'm2', kind: 'material' as const, name: 'GoldShared', resource: {}, refCount: 2, keepAliveWhenUnused: true },
      { id: 't1', kind: 'texture' as const, name: 'Brick.jpg', resource: {}, refCount: 1, keepAliveWhenUnused: true },
    ]);
    const registry = new McpToolRegistry(host);

    const defRes = await registry.execute('list_assets', {});
    expect(defRes.ok).toBe(true);
    const defData = defRes.data as {
      count: number;
      totalCount: number;
      byKind: Record<string, number>;
      assets: Array<{ id: string }>;
    };
    expect(defData.totalCount).toBe(4);
    expect(defData.count).toBe(2);
    expect(defData.assets.map((a) => a.id)).toEqual(['m2', 't1']);
    expect(defData.byKind.geometry).toBe(1);

    const allRes = await registry.execute('list_assets', { kind: 'all' });
    expect((allRes.data as { count: number }).count).toBe(4);
  });

  it('get_scene_summary returns compact environment/postEffect by default and full with includeFullEnv', async () => {
    const registry = new McpToolRegistry(createMockHost());
    const compact = await registry.execute('get_scene_summary', {});
    expect(compact.ok).toBe(true);
    const cEnv = (compact.data as { environment: Record<string, unknown> }).environment;
    const cPost = (compact.data as { postEffect: Record<string, unknown> }).postEffect;
    expect(cEnv.skyMode).toBeDefined();
    expect(cEnv.shadowMapSize).toBeUndefined();
    expect(cPost.aaMode).toBeDefined();
    expect(cPost.dofAperture).toBeUndefined();

    const full = await registry.execute('get_scene_summary', { includeFullEnv: true });
    const fEnv = (full.data as { environment: Record<string, unknown> }).environment;
    const fPost = (full.data as { postEffect: Record<string, unknown> }).postEffect;
    expect(fEnv.shadowMapSize).toBeDefined();
    expect(fPost.dofAperture).toBeDefined();
  });

  it('create_node(group) resets non-zero staggered origin to [0,0,0] only when needed', async () => {
    const host = createMockHost();
    host.getObjectTransform = vi.fn(() => ({
      x: 3.2,
      y: 0,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
    }));
    const registry = new McpToolRegistry(host);
    const res = await registry.execute('create_node', { kind: 'group', name: 'CampusRoot' });
    expect(res.ok).toBe(true);
    expect(host.setObjectTransform).toHaveBeenCalledWith(
      'node-1',
      expect.objectContaining({ x: 0, y: 0, z: 0 })
    );
  });

  it('batch_create_nodes supports inline baseColorTextureId and textureScale auto-repeat', async () => {
    const host = createMockHost();
    const registry = new McpToolRegistry(host);
    const res = await registry.execute('batch_create_nodes', {
      items: [
        {
          kind: 'box',
          name: 'TexturedWall',
          baseColorHex: '#ffffff',
          baseColorTextureId: 'tex-limestone',
          textureScaleU: 3,
          textureScaleV: 2,
        },
      ],
    });
    expect(res.ok).toBe(true);
    expect(host.setPBRMaterialState).toHaveBeenCalledWith(
      'node-1',
      expect.objectContaining({
        baseColorTextureId: 'tex-limestone',
        textureScaleU: 3,
        textureScaleV: 2,
        samplerOverrides: expect.objectContaining({
          baseColor: expect.objectContaining({
            addressModeU: 'repeat',
            addressModeV: 'repeat',
          }),
        }),
      })
    );
  });

  it('batch_create_nodes supports inline pbrPatch (transmission/clearcoat) and meshRenderState', async () => {
    const host = createMockHost();
    host.setMeshRenderState = vi.fn(() => true);
    const registry = new McpToolRegistry(host);
    const res = await registry.execute('batch_create_nodes', {
      items: [
        {
          kind: 'box',
          name: 'GlassPane',
          pbrPatch: {
            useTransmission: true,
            transmissionFactor: 0.9,
            useClearcoat: true,
            doubleSided: true,
          },
          meshRenderState: { castShadow: false },
        },
      ],
    });
    expect(res.ok).toBe(true);
    expect(host.setPBRMaterialState).toHaveBeenCalledWith(
      'node-1',
      expect.objectContaining({
        useTransmission: true,
        transmissionFactor: 0.9,
        useClearcoat: true,
        doubleSided: true,
      })
    );
    expect(host.setMeshRenderState).toHaveBeenCalledWith('node-1', { castShadow: false });
  });

  it('batch_update_nodes updates heterogeneous properties and reports partial errors', async () => {
    const host = createMockHost();
    host.setMeshRenderState = vi.fn(() => true);
    const registry = new McpToolRegistry(host);
    const created = await registry.execute('create_node', { kind: 'box', name: 'TargetBox' });
    expect(created.ok).toBe(true);
    const nodeId = (created.data as { id: string }).id;

    const res = await registry.execute('batch_update_nodes', {
      items: [
        {
          nodeId,
          name: 'RenamedGlass',
          position: [1, 2, 3],
          visible: false,
          pbrPatch: { useTransmission: true, transmissionFactor: 0.88 },
          meshRenderState: { castShadow: false },
        },
        {
          nodeId: '',
        },
      ],
    });
    expect(res.ok).toBe(true);
    const data = res.data as {
      updatedCount: number;
      errorCount: number;
      updated: Array<{ nodeId: string; applied: string[] }>;
    };
    expect(data.updatedCount).toBe(1);
    expect(data.errorCount).toBe(1);
    expect(data.updated[0].applied).toEqual(['name', 'transform', 'visible', 'pbr', 'meshRenderState']);
    expect(host.setMeshRenderState).toHaveBeenCalledWith(nodeId, { castShadow: false });
  });

  it('create_node accepts all 5 newly expanded RedGPU primitives', async () => {
    const host = createMockHost();
    const registry = new McpToolRegistry(host);
    const newKinds = ['cylinder', 'cone', 'capsule', 'torus', 'roundedBox'] as const;
    for (const kind of newKinds) {
      const res = await registry.execute('create_node', { kind, name: `Test_${kind}` });
      expect(res.ok).toBe(true);
      expect((res.data as { kind: string }).kind).toBe(kind);
    }
  });

  it('manage_timeline supports batch_upsert_keyframes and delete_clip', async () => {
    const host = createMockHost();
    const batchSpy = vi.fn((entries: Array<{ nodeId: string; property: string; time: number; value?: number }>) =>
      entries.map((e, idx) => ({
        trackId: `trk-${idx}`,
        keyframeId: `kf-${idx}`,
        nodeId: e.nodeId,
        property: e.property as 'transform.rotationY',
        time: e.time,
        value: e.value ?? 0,
      }))
    );
    const deleteClipSpy = vi.fn((clipId: string) => clipId === 'clip-2');
    host.timeline = {
      getClips: () => [],
      getActiveClipId: () => 'clip-1',
      getCurrentTime: () => 0,
      isPlaying: () => false,
      getAutoKeyEnabled: () => false,
      setAutoKeyEnabled: vi.fn(),
      createClip: vi.fn(() => 'clip-2'),
      deleteClip: deleteClipSpy,
      setActiveClip: vi.fn(() => true),
      updateClipMeta: vi.fn(() => true),
      addTrack: vi.fn(() => 'trk-1'),
      removeTrack: vi.fn(() => true),
      upsertKeyframe: vi.fn(() => true),
      upsertKeyframesMulti: batchSpy,
      updateKeyframeProps: vi.fn(() => true),
      removeKeyframes: vi.fn(() => true),
      applyEasingPreset: vi.fn(() => true),
      play: vi.fn(),
      pause: vi.fn(),
      stop: vi.fn(),
      seek: vi.fn(),
    };
    const registry = new McpToolRegistry(host);
    const batchRes = await registry.execute('manage_timeline', {
      action: 'batch_upsert_keyframes',
      keyframes: [
        { nodeId: 'doorL', property: 'transform.rotationY', time: 0, value: 0, easingPreset: 'easeInOut' },
        { nodeId: 'doorL', property: 'transform.rotationY', time: 1.5, value: -68 },
      ],
    });
    expect(batchRes.ok).toBe(true);
    expect(batchSpy).toHaveBeenCalledTimes(1);
    expect((batchRes.data as { count: number }).count).toBe(2);

    const delOk = await registry.execute('manage_timeline', {
      action: 'delete_clip',
      clipId: 'clip-2',
    });
    expect(delOk.ok).toBe(true);

    const delBlocked = await registry.execute('manage_timeline', {
      action: 'delete_clip',
      clipId: 'clip-1',
    });
    expect(delBlocked.ok).toBe(false);
  });

  it('get_scene_summary filters by parentId, nameContains, kind, includeTransform=false, and maxNodes', async () => {
    const host = createMockHost();
    host.exportSceneJson = () =>
      JSON.stringify({
        sceneName: 'FilterTest',
        nodes: [
          {
            id: 'grp-hall',
            name: 'Hall',
            nodeKind: 'group',
            visible: true,
            transform: { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1 },
            children: [
              { id: 'd1', name: 'Door_W1', nodeKind: 'box', visible: true, transform: { x: -5, y: 2, z: -10, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 2, scaleZ: 0.1 }, children: [] },
              { id: 'd2', name: 'Door_E1', nodeKind: 'box', visible: true, transform: { x: 5, y: 2, z: -10, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 2, scaleZ: 0.1 }, children: [] },
              { id: 'c1', name: 'Col_W1', nodeKind: 'cylinder', visible: true, transform: { x: -6, y: 3, z: -4, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 0.4, scaleY: 6, scaleZ: 0.4 }, children: [] },
            ],
          },
        ],
      });
    const registry = new McpToolRegistry(host);
    const res = await registry.execute('get_scene_summary', {
      parentId: 'grp-hall',
      nameContains: 'door_',
      kind: 'box',
      includeTransform: false,
      maxNodes: 1,
    });
    expect(res.ok).toBe(true);
    const data = res.data as {
      nodeCount: number;
      totalNodeCount: number;
      filteredCount: number;
      truncated: boolean;
      nodes: Array<{ id: string; position?: unknown }>;
    };
    expect(data.totalNodeCount).toBe(4);
    expect(data.filteredCount).toBe(2);
    expect(data.nodeCount).toBe(1);
    expect(data.truncated).toBe(true);
    expect(data.nodes[0].id).toBe('d1');
    expect(data.nodes[0].position).toBeUndefined();
  });

  it('get_node_detail includes worldBounds and supports batch nodeIds lookup', async () => {
    const host = createMockHost();
    host.getNodeWorldBounds = vi.fn((id: string) => ({
      min: [id === 'node-1' ? -1 : 1, 0, -1] as [number, number, number],
      max: [id === 'node-1' ? 1 : 3, 2, 1] as [number, number, number],
      size: [2, 2, 2] as [number, number, number],
      center: [id === 'node-1' ? 0 : 2, 1, 0] as [number, number, number],
    }));
    const registry = new McpToolRegistry(host);
    const created = await registry.execute('create_node', { kind: 'box', name: 'WallA' });
    const id1 = (created.data as { id: string }).id;

    const single = await registry.execute('get_node_detail', { nodeId: id1 });
    expect(single.ok).toBe(true);
    expect((single.data as { worldBounds: { size: number[] } }).worldBounds.size).toEqual([2, 2, 2]);

    const batch = await registry.execute('get_node_detail', { nodeIds: [id1, 'node-2'] });
    expect(batch.ok).toBe(true);
    const batchData = batch.data as { count: number; bounds: Array<{ nodeId: string; worldBounds: { center: number[] } }> };
    expect(batchData.count).toBe(2);
    expect(batchData.bounds[1].worldBounds.center).toEqual([2, 1, 0]);
  });

  it('capture_viewport_screenshot applies optional one-shot cameraPose before capture', async () => {
    const host = createMockHost();
    const poseSpy = vi.fn((pose) => ({
      centerX: pose.centerX ?? 0,
      centerY: pose.centerY ?? 0,
      centerZ: pose.centerZ ?? 0,
      pan: pose.pan ?? 0,
      tilt: pose.tilt ?? 0,
      distance: pose.distance ?? 10,
    }));
    host.setEditorCameraPose = poseSpy;
    const registry = new McpToolRegistry(host);
    const res = await registry.execute('capture_viewport_screenshot', {
      maxWidth: 480,
      cameraPose: { centerX: 1, centerY: 2, centerZ: -5, pan: 20, tilt: -15, distance: 8 },
    });
    expect(res.ok).toBe(true);
    expect(poseSpy).toHaveBeenCalledTimes(1);
    expect((res.data as { pose: { distance: number } }).pose.distance).toBe(8);
  });

  it('create_node and batch_create_nodes declarations document primitive default dimensions and axes', () => {
    const registry = new McpToolRegistry(createMockHost());
    const decls = registry.getDeclarations();
    const createDecl = decls.find((d) => d.name === 'create_node');
    const batchDecl = decls.find((d) => d.name === 'batch_create_nodes');
    expect(createDecl?.description).toContain('torus(XZ horizontal plane');
    expect(createDecl?.description).toContain('roundedBox');
    expect(batchDecl?.description).toContain('torus(XZ horizontal plane');
  });

  it('batch_create_nodes and batch_update_nodes wrap 60+ items in host.runBatchedEvents', async () => {
    let batchCalls = 0;
    const host = createMockHost();
    host.runBatchedEvents = async (fn) => {
      batchCalls += 1;
      return await fn();
    };
    const registry = new McpToolRegistry(host);

    const createItems = Array.from({ length: 65 }, (_, idx) => ({
      kind: 'box',
      name: `BatchBox_${idx}`,
      position: [idx, 0, 0],
    }));
    const createRes = await registry.execute('batch_create_nodes', { items: createItems });
    expect(createRes.ok).toBe(true);
    expect((createRes.data as { createdCount: number }).createdCount).toBe(65);
    expect(batchCalls).toBe(1);

    const updateItems = Array.from({ length: 65 }, (_, idx) => ({
      nodeId: 'node-1',
      name: `Updated_${idx}`,
    }));
    const updateRes = await registry.execute('batch_update_nodes', { items: updateItems });
    expect(updateRes.ok).toBe(true);
    expect((updateRes.data as { updatedCount: number }).updatedCount).toBe(65);
    expect(batchCalls).toBe(2);
  });
});
