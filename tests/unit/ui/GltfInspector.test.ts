import { describe, expect, it } from 'vitest';
import { EditorObjectIdMap } from '../../../src/editor/core/EditorObjectIdMap';
import { NODE_KIND, type EditorNodeMetadata } from '../../../src/editor/core/PrimitiveTypes';
import { inspectGltfRoot } from '../../../src/editor/viewport/ViewportGltfInspector';
import { formatNodeKindLabel } from '../../../src/ui/panels/inspector/sections/InspectorObjectHeader';

describe('GLTF Inspector modernization helpers', () => {
  it('formats user-friendly node kind badges for root and GLTF subnodes', () => {
    expect(formatNodeKindLabel(NODE_KIND.GLTF_MODEL)).toBe('GLTF Model');
    expect(formatNodeKindLabel(NODE_KIND.DIRECTIONAL_LIGHT)).toBe('Directional Light');
    expect(formatNodeKindLabel(NODE_KIND.WATER_LAKE)).toBe('Water Lake');
    expect(formatNodeKindLabel(NODE_KIND.GLTF_MODEL, 'mesh')).toBe('GLTF Mesh');
    expect(formatNodeKindLabel(NODE_KIND.GLTF_MODEL, 'group')).toBe('GLTF Group');
  });

  it('aggregates totalTriangles, boundsSize, primitiveIndex, and material submeshNodeIds by reference', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();

    const truckMat = { name: 'truck', baseColorFactor: [0.8, 0.2, 0.2, 1], metallicFactor: 0.1, roughnessFactor: 0.6 };
    const glassMat = { name: 'glass', baseColorFactor: [0.5, 0.8, 1.0, 1], metallicFactor: 0.0, roughnessFactor: 0.1 };

    const sub0 = {
      name: 'Cesium_Milk_Truck',
      geometry: { indexBuffer: { indexCount: 300 } },
      material: truckMat,
      children: [],
    };
    const sub1 = {
      name: 'Cesium_Milk_Truck',
      geometry: { indexBuffer: { indexCount: 90 } },
      material: glassMat,
      children: [],
    };
    const sub2 = {
      name: 'Wheels',
      geometry: { indexBuffer: { indexCount: 150 } },
      material: truckMat,
      children: [],
    };
    const root = {
      name: 'CesiumMilkTruck.glb',
      combinedBoundingAABB: {
        minX: -1.2,
        minY: 0,
        minZ: -2.4,
        maxX: 1.2,
        maxY: 1.8,
        maxZ: 2.4,
      },
      children: [sub0, sub1, sub2],
    };

    const id0 = idMap.register(sub0, 'sub-0');
    const id1 = idMap.register(sub1, 'sub-1');
    const id2 = idMap.register(sub2, 'sub-2');
    metaMap.set(sub0, { nodeKind: NODE_KIND.GLTF_MODEL, gltfMaterialName: 'truck', gltfPrimitiveIndex: 0 });
    metaMap.set(sub1, { nodeKind: NODE_KIND.GLTF_MODEL, gltfMaterialName: 'glass', gltfPrimitiveIndex: 1 });
    metaMap.set(sub2, { nodeKind: NODE_KIND.GLTF_MODEL, gltfMaterialName: 'truck', gltfPrimitiveIndex: 0 });

    const mockLoader = {
      parsingResult: {
        materials: [truckMat, glassMat],
        animations: [{ name: 'Wheels' }],
      },
      materialVariants: [],
      activeMaterialVariant: null,
      activeAnimations: [],
    };

    const info = inspectGltfRoot(
      root as unknown as Parameters<typeof inspectGltfRoot>[0],
      mockLoader as unknown as Parameters<typeof inspectGltfRoot>[1],
      metaMap,
      idMap
    );

    expect(info.totalTriangles).toBe(180);
    expect(info.boundsSize).not.toBeNull();
    expect(info.boundsSize?.[0]).toBeCloseTo(2.4, 3);
    expect(info.boundsSize?.[1]).toBeCloseTo(1.8, 3);
    expect(info.boundsSize?.[2]).toBeCloseTo(4.8, 3);
    expect(info.submeshes.map((s) => s.primitiveIndex)).toEqual([0, 1, 0]);
    expect(info.materials[0].submeshNodeIds).toEqual([id0, id2]);
    expect(info.materials[1].submeshNodeIds).toEqual([id1]);
  });
});
