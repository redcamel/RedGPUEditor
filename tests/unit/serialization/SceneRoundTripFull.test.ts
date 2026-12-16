import { describe, expect, it } from 'vitest';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  createDefaultAnimationClip,
  createDefaultKeyframe,
  type AnimationClip,
} from '../../../src/editor/core/AnimationTypes';
import { markEditorInternal } from '../../../src/editor/core/EditorInternalTag';
import {
  MATERIAL_TYPE,
  TONE_MAPPING_MODES,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { NODE_KIND, PRIMITIVE_KIND, type EditorNodeMetadata } from '../../../src/editor/core/PrimitiveTypes';
import {
  AA_MODE,
  createDefaultPostEffectSnapshot,
} from '../../../src/editor/core/RenderDiagnosticsTypes';
import { createDefaultTextField2DSnapshot, createDefaultTransform2DSnapshot } from '../../../src/editor/core/UI2DTypes';
import {
  createDefaultCustomShaderSnapshot,
  createDefaultWindSnapshot,
} from '../../../src/editor/core/RuntimeSimulationTypes';
import {
  packRedgpuProjectPackage,
  unpackRedgpuProjectPackage,
} from '../../../src/editor/serialization/RedgpuProjectPackage';
import { deserializeScene } from '../../../src/editor/serialization/SceneDeserializer';
import {
  SCENE_SCHEMA_VERSION,
  type SerializedSharedMaterial,
} from '../../../src/editor/serialization/SceneSchema';
import {
  serializeScene,
  type SerializableNodeLike,
} from '../../../src/editor/serialization/SceneSerializer';

interface MockNode extends SerializableNodeLike {
  id: string;
  meta: EditorNodeMetadata;
}

describe('SceneSchema v1.4.0 Full Round-Trip Audit', () => {
  it('round-trips GROUND, Shared WGSL Material, AA, ToneMapping, UI 2D, Animations, and excludes EditorInternal', () => {
    const sharedMat: SerializedSharedMaterial = {
      id: 'smat-wgsl-1',
      name: 'Neon Shader',
      pbr: {
        ...createDefaultPBRMaterialSnapshot('#ff3366'),
        materialType: MATERIAL_TYPE.SHADER,
        customShader: createDefaultCustomShaderSnapshot(),
      },
    };

    const groundNode: MockNode = {
      id: 'node-ground',
      name: 'Ground',
      x: 0,
      y: 0,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 2,
      scaleY: 1,
      scaleZ: 2,
      meta: {
        nodeKind: NODE_KIND.GROUND,
        primitiveKind: PRIMITIVE_KIND.PLANE,
        geometryAssetId: 'geo-ground',
        materialAssetId: 'mat-ground',
        colorHex: '#3a414d',
        pbrState: createDefaultPBRMaterialSnapshot('#3a414d'),
      },
    };

    const heroBox: MockNode = {
      id: 'node-hero',
      name: 'HeroCube',
      x: 1,
      y: 0.5,
      z: -2,
      rotationX: 0,
      rotationY: 45,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      meta: {
        nodeKind: NODE_KIND.BOX,
        primitiveKind: PRIMITIVE_KIND.BOX,
        geometryAssetId: 'geo-box',
        materialAssetId: 'mat-box',
        sharedMaterialId: sharedMat.id,
        colorHex: '#ff3366',
      },
    };

    const dirLight: MockNode = {
      id: 'node-sun',
      name: 'Sun',
      x: 3,
      y: 6,
      z: 2,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      meta: {
        nodeKind: NODE_KIND.DIRECTIONAL_LIGHT,
        lightState: createDefaultLightSnapshot(NODE_KIND.DIRECTIONAL_LIGHT),
      },
    };

    const internalGizmo: MockNode = markEditorInternal({
      id: 'editor-gizmo-internal',
      name: '__TransformGizmo__',
      x: 0,
      y: 0,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      meta: { nodeKind: NODE_KIND.GROUP },
    });

    const hud2D: MockNode = {
      id: 'node-hud-2d',
      name: 'HUD Title',
      x: 0,
      y: 0,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      meta: {
        nodeKind: NODE_KIND.TEXT_FIELD_2D,
        transform2DState: createDefaultTransform2DSnapshot(),
        textField2DState: {
          ...createDefaultTextField2DSnapshot(),
          text: 'RedGPU v0.1.0',
        },
      },
    };

    const clip: AnimationClip = createDefaultAnimationClip('Hero Bounce');
    clip.duration = 2;
    clip.tracks.push({
      id: 'trk-1',
      nodeId: heroBox.id,
      property: ANIMATION_PROPERTY.POS_Y,
      enabled: true,
      keyframes: [
        createDefaultKeyframe(0, 0.5, { interpolation: ANIMATION_INTERPOLATION.BEZIER }),
        createDefaultKeyframe(1, 1.5, { interpolation: ANIMATION_INTERPOLATION.BEZIER }),
      ],
    });

    const env = {
      ...createDefaultEnvironmentSnapshot(),
      toneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
    };
    const post = {
      ...createDefaultPostEffectSnapshot(),
      aaMode: AA_MODE.TAA,
    };
    const wind = createDefaultWindSnapshot();

    const first = serializeScene([groundNode, heroBox, dirLight, internalGizmo], {
      sceneId: 'scene-full-v14',
      sceneName: 'Full Audit Scene',
      environment: env,
      postEffect: post,
      wind,
      animations: [clip],
      activeAnimationId: clip.id,
      getNodeId: (n) => (n as MockNode).id,
      getNodeMetadata: (n) => (n as MockNode).meta,
      getSharedMaterial: (id) => (id === sharedMat.id ? sharedMat : null),
      listSharedMaterials: () => [sharedMat],
      root2DChildren: [hud2D],
    });

    expect(first.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(first.sceneName).toBe('Full Audit Scene');
    expect(first.nodes.map((n) => n.id)).toEqual(['node-ground', 'node-hero', 'node-sun']);
    expect(first.nodes.find((n) => n.id === 'editor-gizmo-internal')).toBeUndefined();
    expect(first.ui2d?.map((n) => n.id)).toEqual(['node-hud-2d']);
    expect(first.environment?.toneMappingMode).toBe(TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL);
    expect(first.postEffect?.aaMode).toBe(AA_MODE.TAA);
    expect(first.animations?.[0].tracks[0].keyframes).toHaveLength(2);

    // Deserialize and verify all callbacks receive exact values
    const restoredNodes: string[] = [];
    const restored2D: string[] = [];
    const restoredSharedMats: string[] = [];
    let restoredToneMapping: string | null = null;
    let restoredAA: string | null = null;
    let restoredAnimCount = 0;

    deserializeScene(JSON.stringify(first), {
      createNode: (p) => {
        restoredNodes.push(`${p.id}:${p.nodeKind}`);
        return p;
      },
      attachChild: () => {},
      createNode2D: (p) => {
        restored2D.push(`${p.id}:${p.nodeKind}:${p.textField2D?.text ?? ''}`);
        return p;
      },
      attachChild2D: () => {},
      restoreSharedMaterial: (m) => {
        restoredSharedMats.push(`${m.id}:${m.pbr.materialType}`);
      },
      applyEnvironmentState: (e) => {
        restoredToneMapping = e.toneMappingMode;
      },
      applyPostEffectState: (p) => {
        restoredAA = p.aaMode;
      },
      applyAnimations: (clips) => {
        restoredAnimCount = clips.length;
      },
    });

    expect(restoredNodes).toEqual([
      'node-ground:ground',
      'node-hero:box',
      'node-sun:directionalLight',
    ]);
    expect(restored2D).toEqual([`node-hud-2d:${NODE_KIND.TEXT_FIELD_2D}:RedGPU v0.1.0`]);
    expect(restoredSharedMats).toEqual(['smat-wgsl-1:shader']);
    expect(restoredToneMapping).toBe(TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL);
    expect(restoredAA).toBe(AA_MODE.TAA);
    expect(restoredAnimCount).toBe(1);
  });

  it('round-trips .redgpu ZIP package with binary assets and v1.4.0 scene JSON losslessly', async () => {
    const sceneJson = JSON.stringify({
      schemaVersion: SCENE_SCHEMA_VERSION,
      sceneId: 'pkg-scene',
      sceneName: 'Pkg Test',
      nodes: [],
      assets: { geometries: {}, materials: {} },
    });
    const dummyBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pkgBlob = packRedgpuProjectPackage(sceneJson, [
      {
        assetId: 'tex-1',
        kind: 'texture',
        name: 'albedo.png',
        extension: 'png',
        mimeType: 'image/png',
        byteLength: dummyBytes.byteLength,
        contentKey: 'sha-test-tex-1',
        thumbnailDataUrl: null,
        createdAt: Date.now(),
        buffer: dummyBytes.buffer.slice(0),
      },
    ]);

    const unpacked = await unpackRedgpuProjectPackage(await pkgBlob.arrayBuffer());
    expect(unpacked.warnings).toEqual([]);
    expect(JSON.parse(unpacked.sceneJson).sceneName).toBe('Pkg Test');
    expect(unpacked.assets).toHaveLength(1);
    expect(unpacked.assets[0].assetId).toBe('tex-1');
    const restoredBytes = new Uint8Array(unpacked.assets[0].buffer);
    expect(Array.from(restoredBytes)).toEqual(Array.from(dummyBytes));
  });

  it('round-trips all 5 newly expanded RedGPU primitives (cylinder, cone, capsule, torus, roundedBox)', () => {
    const expandedKinds = [
      PRIMITIVE_KIND.CYLINDER,
      PRIMITIVE_KIND.CONE,
      PRIMITIVE_KIND.CAPSULE,
      PRIMITIVE_KIND.TORUS,
      PRIMITIVE_KIND.ROUNDED_BOX,
    ] as const;

    const nodes: MockNode[] = expandedKinds.map((kind, idx) => ({
      id: `prim-${idx}`,
      name: `Node_${kind}`,
      x: idx,
      y: 0,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      meta: {
        nodeKind: kind,
        primitiveKind: kind,
        geometryAssetId: `geom-${kind}`,
        materialAssetId: `mat-${kind}`,
        colorHex: '#88aaff',
        pbrState: createDefaultPBRMaterialSnapshot('#88aaff'),
      },
    }));

    const serialized = serializeScene(nodes, {
      sceneId: 'scene-prim-5',
      sceneName: 'Expanded Primitives',
      getNodeId: (n) => (n as MockNode).id,
      getNodeMetadata: (n) => (n as MockNode).meta,
    });

    const restored: Array<{ id: string; nodeKind: string; primitiveKind?: string }> = [];
    deserializeScene(JSON.stringify(serialized), {
      createNode: (p) => {
        restored.push({ id: p.id, nodeKind: p.nodeKind, primitiveKind: p.primitiveKind });
        return p;
      },
      attachChild: () => {},
    });

    expect(restored.map((r) => r.nodeKind)).toEqual([...expandedKinds]);
    expect(restored.map((r) => r.primitiveKind)).toEqual([...expandedKinds]);
  });
});
