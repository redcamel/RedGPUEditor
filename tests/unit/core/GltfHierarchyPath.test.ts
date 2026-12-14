import { describe, expect, it } from 'vitest';
import { createDefaultPBRMaterialSnapshot } from '../../../src/editor/core/LookDevTypes';
import {
  assignGltfNodePaths,
  buildGltfSubnodeId,
  cloneGltfSubnodeOverrides,
  computeGltfSubnodeOverride,
  extractGltfSubnodePrimitiveInfo,
  parseGltfSubnodeId,
  resolveGltfSubnodeDisplayLabels,
} from '../../../src/editor/core/GltfHierarchyUtils';
import { GLTF_SUBNODE_ROLE } from '../../../src/editor/core/PrimitiveTypes';
import type { TransformSnapshot } from '../../../src/editor/core/commands/SetTransformCommand';

function makeTransform(partial?: Partial<TransformSnapshot>): TransformSnapshot {
  return {
    x: 0,
    y: 0,
    z: 0,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    ...partial,
  };
}

describe('GltfHierarchyUtils', () => {
  it('assigns deterministic nodePaths across nested CesiumMilkTruck trees and duplicate/unnamed siblings', () => {
    const fakeTree = {
      name: 'CesiumMilkTruck.glb',
      children: [
        {
          name: 'Cesium_Milk_Truck',
          children: [
            { name: 'Node', children: [{ name: 'Wheels' }] },
            { name: 'Node', children: [{ name: 'Wheels' }] },
            { name: '', children: [] },
            { name: 'Node.001', children: [{ name: 'Wheels.001' }] },
          ],
        },
      ],
    };

    const indexed = assignGltfNodePaths(fakeTree);
    expect(indexed.map((entry) => entry.nodePath)).toEqual([
      'Cesium_Milk_Truck',
      'Cesium_Milk_Truck/Node',
      'Cesium_Milk_Truck/Node/Wheels',
      'Cesium_Milk_Truck/Node#1',
      'Cesium_Milk_Truck/Node#1/Wheels',
      'Cesium_Milk_Truck/Node#2',
      'Cesium_Milk_Truck/Node.001',
      'Cesium_Milk_Truck/Node.001/Wheels.001',
    ]);
    expect(indexed[2].parentPath).toBe('Cesium_Milk_Truck/Node');
    expect(indexed[2].depth).toBe(3);

    const subId = buildGltfSubnodeId('root-uuid-123', indexed[7].nodePath);
    expect(subId).toBe('root-uuid-123::gltf::Cesium_Milk_Truck/Node.001/Wheels.001');
    expect(parseGltfSubnodeId(subId)).toEqual({
      rootId: 'root-uuid-123',
      nodePath: 'Cesium_Milk_Truck/Node.001/Wheels.001',
    });
    expect(parseGltfSubnodeId('plain-id')).toBeNull();
  });

  it('computes minimal delta overrides and returns null when subnode is unchanged', () => {
    const initial = makeTransform({ y: 0.4, scaleX: 1, scaleY: 1, scaleZ: 1 });
    expect(computeGltfSubnodeOverride(initial, { ...initial, y: 0.400001 }, true)).toBeNull();

    const hiddenOnly = computeGltfSubnodeOverride(initial, initial, false);
    expect(hiddenOnly).toEqual({ visible: false });

    const rotatedAndHidden = computeGltfSubnodeOverride(
      initial,
      { ...initial, rotationY: 45, x: 1.25 },
      false
    );
    expect(rotatedAndHidden).toEqual({
      visible: false,
      transform: { x: 1.25, rotationY: 45 },
    });

    const cloned = cloneGltfSubnodeOverrides({
      'Cesium_Milk_Truck/Node/Wheels': rotatedAndHidden ?? {},
    });
    expect(cloned).toEqual({
      'Cesium_Milk_Truck/Node/Wheels': {
        visible: false,
        transform: { x: 1.25, rotationY: 45 },
      },
    });
    if (cloned?.['Cesium_Milk_Truck/Node/Wheels']?.transform && rotatedAndHidden?.transform) {
      cloned['Cesium_Milk_Truck/Node/Wheels'].transform.x = 999;
      expect(rotatedAndHidden.transform.x).toBe(1.25);
    }

    const basePbr = createDefaultPBRMaterialSnapshot('#ffffff');
    expect(
      computeGltfSubnodeOverride(initial, initial, true, 1e-5, undefined, undefined, basePbr, {
        ...basePbr,
      })
    ).toBeNull();

    const pbrEdited = computeGltfSubnodeOverride(
      initial,
      initial,
      true,
      1e-5,
      undefined,
      undefined,
      basePbr,
      {
        ...basePbr,
        baseColorHex: '#ff3344',
        metallicFactor: 0.9,
        roughnessFactor: 0.15,
      }
    );
    expect(pbrEdited).toEqual({
      pbr: {
        baseColorHex: '#ff3344',
        metallicFactor: 0.9,
        roughnessFactor: 0.15,
      },
    });

    const sharedAssigned = computeGltfSubnodeOverride(
      initial,
      initial,
      true,
      1e-5,
      undefined,
      undefined,
      basePbr,
      {
        ...basePbr,
        baseColorHex: '#2244ff',
      },
      'Wheels',
      'Wheels',
      'shared-mat-ppp'
    );
    expect(sharedAssigned).toEqual({
      sharedMaterialId: 'shared-mat-ppp',
    });

    const clonedShared = cloneGltfSubnodeOverrides({
      'Cesium_Milk_Truck/Node/Wheels': sharedAssigned ?? {},
    });
    expect(clonedShared).toEqual({
      'Cesium_Milk_Truck/Node/Wheels': {
        sharedMaterialId: 'shared-mat-ppp',
      },
    });

    const deletedOverride = computeGltfSubnodeOverride(
      initial,
      initial,
      true,
      1e-5,
      undefined,
      undefined,
      basePbr,
      basePbr,
      'Wheels',
      'Wheels',
      null,
      true
    );
    expect(deletedOverride).toEqual({ deleted: true });
    expect(
      cloneGltfSubnodeOverrides({
        'Cesium_Milk_Truck/Node/Wheels': deletedOverride ?? {},
      })
    ).toEqual({
      'Cesium_Milk_Truck/Node/Wheels': { deleted: true },
    });
  });

  it('extracts glTF material names & primitive indices and formats display labels with badges', () => {
    const prim0 = { name: 'Cesium_Milk_Truck', geometry: {} };
    const prim1 = { name: 'Cesium_Milk_Truck', geometry: {} };
    const prim2 = { name: 'Cesium_Milk_Truck', geometry: {} };
    const wheel1 = { name: 'Wheels', geometry: {} };
    const wheel2 = { name: 'Wheels', geometry: {} };
    const runtimeRoot = {
      name: 'CesiumMilkTruck.glb',
      children: [
        {
          name: 'Yup2Zup',
          children: [
            {
              name: 'Cesium_Milk_Truck',
              children: [
                prim0,
                prim1,
                prim2,
                { name: 'Node', children: [wheel1] },
                { name: 'Node.001', children: [wheel2] },
              ],
            },
          ],
        },
      ],
    };
    const gltfData = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [
        { name: 'Yup2Zup', children: [1] },
        { name: 'Cesium_Milk_Truck', mesh: 0, children: [2, 4] },
        { name: 'Node', children: [3] },
        { name: 'Wheels', mesh: 1 },
        { name: 'Node.001', children: [5] },
        { name: 'Wheels.001', mesh: 1 },
      ],
      meshes: [
        {
          name: 'Cesium_Milk_Truck',
          primitives: [{ material: 0 }, { material: 1 }, { material: 2 }],
        },
        {
          name: 'Wheels',
          primitives: [{ material: 3 }],
        },
      ],
      materials: [
        { name: 'truck' },
        { name: 'glass' },
        { name: 'window_trim' },
        { name: 'wheels' },
      ],
    };

    const primMap = extractGltfSubnodePrimitiveInfo(gltfData, runtimeRoot);
    expect(primMap.get(prim0)).toEqual({ primitiveIndex: 0, materialName: 'truck' });
    expect(primMap.get(prim1)).toEqual({ primitiveIndex: 1, materialName: 'glass' });
    expect(primMap.get(prim2)).toEqual({ primitiveIndex: 2, materialName: 'window_trim' });
    expect(primMap.get(wheel1)).toEqual({ primitiveIndex: 0, materialName: 'wheels' });
    expect(primMap.get(wheel2)).toEqual({ primitiveIndex: 0, materialName: 'wheels' });

    // Multi-primitive siblings get #index suffix AND material badge; unique named mesh also gets material badge
    expect(
      resolveGltfSubnodeDisplayLabels([
        { rawName: 'Cesium_Milk_Truck', role: GLTF_SUBNODE_ROLE.MESH, materialName: 'truck', primitiveIndex: 0 },
        { rawName: 'Cesium_Milk_Truck', role: GLTF_SUBNODE_ROLE.MESH, materialName: 'glass', primitiveIndex: 1 },
        { rawName: 'Cesium_Milk_Truck', role: GLTF_SUBNODE_ROLE.MESH, materialName: 'window_trim', primitiveIndex: 2 },
        { rawName: 'Wheels', role: GLTF_SUBNODE_ROLE.MESH, materialName: 'wheels', primitiveIndex: 0 },
        { rawName: 'Node', role: GLTF_SUBNODE_ROLE.GROUP, materialName: null },
      ])
    ).toEqual([
      { name: 'Cesium_Milk_Truck #0', subLabel: 'truck' },
      { name: 'Cesium_Milk_Truck #1', subLabel: 'glass' },
      { name: 'Cesium_Milk_Truck #2', subLabel: 'window_trim' },
      { name: 'Wheels', subLabel: 'wheels' },
      { name: 'Node', subLabel: null },
    ]);

    // Auto-generated RedGPU material names are suppressed; unnamed nodes fall back to role + index
    expect(
      resolveGltfSubnodeDisplayLabels([
        { rawName: '', role: GLTF_SUBNODE_ROLE.MESH, materialName: 'PBRMaterial_Instance_4', primitiveIndex: 0 },
        { rawName: '   ', role: GLTF_SUBNODE_ROLE.JOINT, materialName: null },
        { rawName: 'Body', role: GLTF_SUBNODE_ROLE.MESH, materialName: 'PBRMaterial_Instance_5' },
        { rawName: 'Body', role: GLTF_SUBNODE_ROLE.MESH, materialName: 'PBRMaterial_Instance_6' },
      ])
    ).toEqual([
      { name: 'Mesh #0', subLabel: null },
      { name: 'Joint #1', subLabel: null },
      { name: 'Body #0', subLabel: null },
      { name: 'Body #1', subLabel: null },
    ]);
  });
});
