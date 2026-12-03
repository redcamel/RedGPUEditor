import { describe, expect, it } from 'vitest';
import { createDefaultPBRMaterialSnapshot } from '../../../src/editor/core/LookDevTypes';
import {
  assignGltfNodePaths,
  buildGltfSubnodeId,
  cloneGltfSubnodeOverrides,
  computeGltfSubnodeOverride,
  parseGltfSubnodeId,
} from '../../../src/editor/core/GltfHierarchyUtils';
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
  });
});
