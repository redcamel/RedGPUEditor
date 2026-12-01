import { describe, expect, it } from 'vitest';
import { markEditorInternal } from '../../../src/editor/core/EditorInternalTag';
import { EditorObjectIdMap } from '../../../src/editor/core/EditorObjectIdMap';
import { SCENE_SCHEMA_VERSION } from '../../../src/editor/serialization/SceneSchema';
import { deserializeScene } from '../../../src/editor/serialization/SceneDeserializer';
import {
  serializeScene,
  type SerializableNodeLike,
} from '../../../src/editor/serialization/SceneSerializer';
import {
  PRIMITIVE_KIND,
  type EditorPrimitiveMetadata,
} from '../../../src/editor/core/PrimitiveTypes';

interface MockNode extends SerializableNodeLike {
  name: string;
  children: MockNode[];
}

function createMockNode(name: string, overrides?: Partial<MockNode>): MockNode {
  return {
    name,
    x: 0,
    y: 0,
    z: 0,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    children: [],
    ...overrides,
  };
}

describe('SceneSerializer & SceneDeserializer v1.0.0', () => {
  it('excludes editor-internal helper objects and preserves full Round-Trip integrity', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorPrimitiveMetadata>();

    const editorGrid = markEditorInternal(createMockNode('EditorGrid'));
    const editorAxis = markEditorInternal(createMockNode('EditorAxis'));

    const parentBox = createMockNode('HeroBox', { x: 2, y: 1.5, z: -3, rotationY: 45 });
    const childSphere = createMockNode('ChildSphere', { x: 0.5, scaleX: 2, scaleY: 2, scaleZ: 2 });
    parentBox.children.push(childSphere);

    const boxId = idMap.register(parentBox, 'node-box-1');
    const sphereId = idMap.register(childSphere, 'node-sphere-1');

    metaMap.set(parentBox, {
      primitiveKind: PRIMITIVE_KIND.BOX,
      geometryAssetId: 'geo-box',
      materialAssetId: 'mat-blue',
      colorHex: '#5b8def',
    });
    metaMap.set(childSphere, {
      primitiveKind: PRIMITIVE_KIND.SPHERE,
      geometryAssetId: 'geo-sphere',
      materialAssetId: 'mat-red',
      colorHex: '#e03e52',
    });

    const firstJson = serializeScene([editorGrid, parentBox, editorAxis], {
      sceneId: 'studio-scene',
      getNodeId: (node) => idMap.register(node),
      getPrimitiveMetadata: (node) => metaMap.get(node) ?? null,
    });

    expect(firstJson.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(firstJson.nodes).toHaveLength(1);
    expect(firstJson.nodes[0].id).toBe(boxId);
    expect(firstJson.nodes[0].children[0].id).toBe(sphereId);
    expect(JSON.stringify(firstJson)).not.toContain('EditorGrid');
    expect(JSON.stringify(firstJson)).not.toContain('EditorAxis');

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorPrimitiveMetadata>();

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({ id, name, transform, primitiveKind, colorHex }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        if (primitiveKind) {
          restoredMetaMap.set(node, {
            primitiveKind,
            geometryAssetId: primitiveKind === PRIMITIVE_KIND.BOX ? 'geo-box' : 'geo-sphere',
            materialAssetId: primitiveKind === PRIMITIVE_KIND.BOX ? 'mat-blue' : 'mat-red',
            colorHex: colorHex ?? '#ffffff',
          });
        }
        return node;
      },
      attachChild: (parent, child) => {
        if (parent) {
          parent.children.push(child);
        } else {
          restoredRoots.push(child);
        }
      },
    });

    const secondJson = serializeScene(restoredRoots, {
      sceneId: firstJson.sceneId,
      getNodeId: (node) => restoredIdMap.register(node),
      getPrimitiveMetadata: (node) => restoredMetaMap.get(node) ?? null,
    });

    expect(secondJson).toEqual(firstJson);
  });

  it('throws on unsupported schemaVersion', () => {
    expect(() =>
      deserializeScene(
        JSON.stringify({ schemaVersion: '9.9.9', sceneId: 'x', assets: {}, nodes: [] }),
        {
          createNode: () => null,
          attachChild: () => {},
        }
      )
    ).toThrow(/Unsupported scene schemaVersion/);
  });
});
