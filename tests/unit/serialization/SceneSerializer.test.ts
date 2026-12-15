import { describe, expect, it } from 'vitest';
import { markEditorInternal } from '../../../src/editor/core/EditorInternalTag';
import { EditorObjectIdMap } from '../../../src/editor/core/EditorObjectIdMap';
import {
  MATERIAL_TYPE,
  PBR_TEXTURE_NONE,
  TONE_MAPPING_MODES,
  clonePBRMaterialSnapshot,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
  type EnvironmentSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { collectReferencedAssetIdsFromSceneJson } from '../../../src/editor/serialization/SceneAssetRefCollector';
import {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
  NODE_KIND,
  PRIMITIVE_KIND,
  type EditorNodeMetadata,
} from '../../../src/editor/core/PrimitiveTypes';
import {
  CONVOLUTION_PRESET,
  GENERAL_POST_EFFECT_KIND,
  createGeneralPostEffectEntry,
} from '../../../src/editor/core/PostEffectCatalog';
import {
  AA_MODE,
  createDefaultCameraSnapshot,
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
} from '../../../src/editor/core/RenderDiagnosticsTypes';
import {
  PARTICLE_BLEND_MODE,
  PARTICLE_BUILTIN_TEXTURE,
  PARTICLE_COLLISION_MODE,
  PARTICLE_RENDER_MODE,
  PARTICLE_SHAPE_TYPE,
  createDefaultParticleEmitterSnapshot,
} from '../../../src/editor/core/ParticleTypes';
import {
  BLEND_MODE_2D,
  UI_ANCHOR_2D,
  createDefaultSprite2DSnapshot,
  createDefaultSpriteSheet2DSnapshot,
  createDefaultTextField2DSnapshot,
  createDefaultTransform2DSnapshot,
} from '../../../src/editor/core/UI2DTypes';
import {
  SHADER_PRESET_ID,
  createDefaultCustomShaderSnapshot,
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  createDefaultTextField3DSnapshot,
  createDefaultWindSnapshot,
  type WindSnapshot,
} from '../../../src/editor/core/RuntimeSimulationTypes';
import { SceneNodeMeta } from '../../../src/editor/core/SceneNodeMeta';
import { SCENE_SCHEMA_VERSION } from '../../../src/editor/serialization/SceneSchema';
import { deserializeScene } from '../../../src/editor/serialization/SceneDeserializer';
import { migrateSchema } from '../../../src/editor/serialization/migrateSchema';
import {
  serializeScene,
  type SerializableNodeLike,
} from '../../../src/editor/serialization/SceneSerializer';

interface MockNode extends SerializableNodeLike {
  name: string;
  visible?: boolean;
  children: MockNode[];
}

function createMockNode(name: string, overrides?: Partial<MockNode>): MockNode {
  return {
    name,
    visible: true,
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
  it('excludes editor-internal helper objects and preserves full Round-Trip integrity across all node kinds & flags', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const nodeMeta = new SceneNodeMeta();

    const editorGrid = markEditorInternal(createMockNode('EditorGrid'));
    const editorAxis = markEditorInternal(createMockNode('EditorAxis'));

    const groupNode = createMockNode('MainGroup', { x: 1, y: 2, z: 3 });
    const boxNode = createMockNode('HeroBox', { x: 2, y: 1.5, z: -3, rotationY: 45 });
    const sphereNode = createMockNode('ChildSphere', { x: 0.5, scaleX: 2, scaleY: 2, scaleZ: 2 });
    const planeNode = createMockNode('FloorPlane');
    const pointLightNode = createMockNode('KeyPointLight', { y: 4 });
    const spotLightNode = createMockNode('RimSpotLight', { x: -3, y: 5 });
    const dirLightNode = createMockNode('SunDirLight', { y: 8 });
    const cameraNode = createMockNode('CutsceneCam', { z: 6 });

    groupNode.children.push(boxNode, pointLightNode, spotLightNode, dirLightNode, cameraNode);
    boxNode.children.push(sphereNode);

    idMap.register(groupNode, 'node-group-1');
    idMap.register(boxNode, 'node-box-1');
    idMap.register(sphereNode, 'node-sphere-1');
    idMap.register(planeNode, 'node-plane-1');
    idMap.register(pointLightNode, 'node-pl-1');
    idMap.register(spotLightNode, 'node-sl-1');
    idMap.register(dirLightNode, 'node-dl-1');
    idMap.register(cameraNode, 'node-cam-1');

    metaMap.set(groupNode, { nodeKind: NODE_KIND.GROUP });
    metaMap.set(boxNode, {
      nodeKind: NODE_KIND.BOX,
      primitiveKind: PRIMITIVE_KIND.BOX,
      geometryAssetId: 'geo-box',
      materialAssetId: 'mat-blue',
      colorHex: '#5b8def',
    });
    metaMap.set(sphereNode, {
      nodeKind: NODE_KIND.SPHERE,
      primitiveKind: PRIMITIVE_KIND.SPHERE,
      geometryAssetId: 'geo-sphere',
      materialAssetId: 'mat-red',
      colorHex: '#e03e52',
    });
    metaMap.set(planeNode, {
      nodeKind: NODE_KIND.PLANE,
      primitiveKind: PRIMITIVE_KIND.PLANE,
      geometryAssetId: 'geo-plane',
      materialAssetId: 'mat-cyan',
      colorHex: '#38bdf8',
    });
    metaMap.set(pointLightNode, { nodeKind: NODE_KIND.POINT_LIGHT, colorHex: '#facc15' });
    metaMap.set(spotLightNode, { nodeKind: NODE_KIND.SPOT_LIGHT, colorHex: '#fb923c' });
    metaMap.set(dirLightNode, { nodeKind: NODE_KIND.DIRECTIONAL_LIGHT, colorHex: '#fde68a' });
    metaMap.set(cameraNode, { nodeKind: NODE_KIND.CAMERA, colorHex: '#38bdf8' });

    nodeMeta.setVisible(sphereNode, false);
    nodeMeta.setLocked(boxNode, true);

    const firstJson = serializeScene([editorGrid, groupNode, planeNode, editorAxis], {
      sceneId: 'studio-scene',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getNodeFlags: (node) => nodeMeta.getFlags(node),
    });

    expect(firstJson.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(firstJson.nodes).toHaveLength(2);
    expect(firstJson.nodes[0].nodeKind).toBe(NODE_KIND.GROUP);
    expect(firstJson.nodes[0].children[0].locked).toBe(true);
    expect(firstJson.nodes[0].children[0].children[0].visible).toBe(false);
    expect(JSON.stringify(firstJson)).not.toContain('EditorGrid');
    expect(JSON.stringify(firstJson)).not.toContain('EditorAxis');

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorNodeMetadata>();
    const restoredNodeMeta = new SceneNodeMeta();

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({ id, name, nodeKind, visible, locked, transform, primitiveKind, colorHex }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        restoredNodeMeta.setVisible(node, visible);
        restoredNodeMeta.setLocked(node, locked);

        if (primitiveKind) {
          restoredMetaMap.set(node, {
            nodeKind,
            primitiveKind,
            geometryAssetId: `geo-${primitiveKind}`,
            materialAssetId:
              primitiveKind === PRIMITIVE_KIND.BOX
                ? 'mat-blue'
                : primitiveKind === PRIMITIVE_KIND.SPHERE
                  ? 'mat-red'
                  : 'mat-cyan',
            colorHex: colorHex ?? '#ffffff',
          });
        } else {
          restoredMetaMap.set(node, {
            nodeKind,
            colorHex,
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
      getNodeMetadata: (node) => restoredMetaMap.get(node) ?? null,
      getNodeFlags: (node) => restoredNodeMeta.getFlags(node),
    });

    expect(secondJson).toEqual(firstJson);
  });

  it('preserves UUID references for gltfModel, PBR baseColorTextureId, and environmentAssetId across Round-Trip', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();

    const gltfNode = createMockNode('HeroCar', { x: 4, y: 0, z: -2 });
    const internalSubMesh = createMockNode('Wheel_FL');
    gltfNode.children.push(internalSubMesh);

    const boxNode = createMockNode('TexturedCrate', { y: 1 });
    const cratePbr = createDefaultPBRMaterialSnapshot('#5b8def');
    cratePbr.baseColorTextureId = 'uuid-wood-png';

    idMap.register(gltfNode, 'node-car');
    idMap.register(boxNode, 'node-crate');

    metaMap.set(gltfNode, {
      nodeKind: NODE_KIND.GLTF_MODEL,
      modelAssetId: 'uuid-car-glb',
    });
    metaMap.set(boxNode, {
      nodeKind: NODE_KIND.BOX,
      primitiveKind: PRIMITIVE_KIND.BOX,
      geometryAssetId: 'geo-box-1',
      materialAssetId: 'mat-box-1',
      pbrState: cratePbr,
      colorHex: '#5b8def',
    });

    const assetCatalog: Record<string, { name: string; mimeType: string }> = {
      'uuid-car-glb': { name: 'hero_car.glb', mimeType: 'model/gltf-binary' },
      'uuid-wood-png': { name: 'wood.png', mimeType: 'image/png' },
      'uuid-studio-hdr': { name: 'studio.hdr', mimeType: 'image/vnd.radiance' },
    };

    const firstJson = serializeScene([gltfNode, boxNode], {
      sceneId: 'asset-scene',
      environmentAssetId: 'uuid-studio-hdr',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getAssetInfo: (id) => assetCatalog[id] ?? null,
      shouldSkipChild: (node) => node === internalSubMesh,
    });

    expect(firstJson.environmentAssetId).toBe('uuid-studio-hdr');
    expect(firstJson.assets.gltfModels?.['uuid-car-glb']?.name).toBe('hero_car.glb');
    expect(firstJson.assets.textures?.['uuid-wood-png']?.name).toBe('wood.png');
    expect(firstJson.assets.hdrEnvironments?.['uuid-studio-hdr']?.name).toBe('studio.hdr');
    expect(firstJson.nodes[0].children).toHaveLength(0);

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorNodeMetadata>();
    let restoredEnvId: string | null = null;

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({ id, name, nodeKind, transform, primitiveKind, colorHex, modelAssetId, pbr }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        if (primitiveKind) {
          restoredMetaMap.set(node, {
            nodeKind,
            primitiveKind,
            geometryAssetId: 'geo-box-1',
            materialAssetId: 'mat-box-1',
            pbrState: pbr,
            colorHex,
          });
        } else {
          restoredMetaMap.set(node, {
            nodeKind,
            modelAssetId,
          });
        }
        return node;
      },
      attachChild: (parent, child) => {
        if (!parent) restoredRoots.push(child);
      },
      applyEnvironment: (envId) => {
        restoredEnvId = envId;
      },
    });

    expect(restoredEnvId).toBe('uuid-studio-hdr');
    const secondJson = serializeScene(restoredRoots, {
      sceneId: firstJson.sceneId,
      environmentAssetId: restoredEnvId,
      getNodeId: (node) => restoredIdMap.register(node),
      getNodeMetadata: (node) => restoredMetaMap.get(node) ?? null,
      getAssetInfo: (id) => assetCatalog[id] ?? null,
    });

    expect(secondJson).toEqual(firstJson);
  });

  it('preserves v1.1.0 Look-Dev state (PBR 5 textures + KHR, Light, Shadow, Environment) and migrates v1.0.0 cleanly', () => {
    const legacyV100Json = JSON.stringify({
      schemaVersion: '1.0.0',
      sceneId: 'legacy-scene',
      assets: { geometries: {}, materials: {} },
      nodes: [
        {
          id: 'legacy-box',
          name: 'LegacyBox',
          type: 'mesh',
          transform: {
            x: 0,
            y: 0,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
          },
          children: [],
        },
      ],
    });

    const migrated = deserializeScene(legacyV100Json, {
      createNode: () => null,
      attachChild: () => {},
    });
    expect(migrated.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(migrated.nodes).toHaveLength(1);

    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const pbrBox = createMockNode('LookDevBox', { y: 1 });
    const dirLight = createMockNode('SunLight', { y: 5 });

    idMap.register(pbrBox, 'box-lookdev');
    idMap.register(dirLight, 'dir-light-1');

    const pbrState = createDefaultPBRMaterialSnapshot('#ff5533');
    pbrState.metallicFactor = 0.85;
    pbrState.roughnessFactor = 0.2;
    pbrState.useClearcoat = true;
    pbrState.clearcoatFactor = 0.75;
    pbrState.clearcoatNormalScale = 1.4;
    pbrState.clearcoatTextureId = 'tex-clearcoat';
    pbrState.useVolume = true;
    pbrState.thicknessFactor = 2.5;
    pbrState.attenuationDistance = 12;
    pbrState.attenuationColorHex = '#88ddff';
    pbrState.dispersion = 1.25;
    pbrState.useDiffuseTransmission = true;
    pbrState.diffuseTransmissionFactor = 0.6;
    pbrState.diffuseTransmissionColorHex = '#ffdd99';
    pbrState.useIridescence = true;
    pbrState.iridescenceThicknessMin = 150;
    pbrState.iridescenceThicknessMax = 550;
    pbrState.baseColorTextureId = 'tex-albedo';
    pbrState.normalTextureId = 'tex-normal';
    pbrState.metallicRoughnessTextureId = 'tex-orm';
    pbrState.occlusionTextureId = 'tex-ao';
    pbrState.emissiveTextureId = 'tex-emissive';
    pbrState.textureOffsetU = 0.25;
    pbrState.textureOffsetV = -0.5;
    pbrState.textureScaleU = 3;
    pbrState.textureScaleV = 2;
    pbrState.alphaBlend = 1;
    pbrState.useCutOff = true;
    pbrState.cutOff = 0.35;
    pbrState.use2PathRender = true;
    pbrState.useVertexColor = true;
    pbrState.useTint = true;
    pbrState.tintHex = '#33aa88';
    pbrState.tintAlpha = 0.7;
    pbrState.tintBlendMode = 'OVERLAY';

    const lightState = createDefaultLightSnapshot('directionalLight', '#ffe4b5');
    lightState.intensity = 85000;
    lightState.elevation = 32;
    lightState.azimuth = 140;
    lightState.enableDebugger = true;

    const envState = createDefaultEnvironmentSnapshot();
    envState.useSkyAtmosphere = true;
    envState.cloudCoverage = 0.6;
    envState.toneMappingMode = TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL;
    envState.shadowStrength = 0.85;
    envState.useAmbientLight = false;

    metaMap.set(pbrBox, {
      nodeKind: NODE_KIND.BOX,
      primitiveKind: PRIMITIVE_KIND.BOX,
      geometryAssetId: 'geo-box',
      materialAssetId: 'mat-box',
      colorHex: pbrState.baseColorHex,
      pbrState,
      meshRenderState: { ...DEFAULT_MESH_RENDER_STATE, castShadow: false, receiveShadow: true },
    });
    metaMap.set(dirLight, {
      nodeKind: NODE_KIND.DIRECTIONAL_LIGHT,
      colorHex: lightState.colorHex,
      lightState,
    });

    const firstJson = serializeScene([pbrBox, dirLight], {
      sceneId: 'lookdev-scene',
      environment: envState,
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
    });

    expect(firstJson.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(Object.keys(firstJson.assets.textures ?? {}).sort()).toEqual([
      'tex-albedo',
      'tex-ao',
      'tex-clearcoat',
      'tex-emissive',
      'tex-normal',
      'tex-orm',
    ]);
    expect(firstJson.assets.materials['mat-box']?.pbr?.clearcoatFactor).toBe(0.75);
    expect(firstJson.assets.materials['mat-box']?.pbr?.useVolume).toBe(true);
    expect(firstJson.assets.materials['mat-box']?.pbr?.dispersion).toBe(1.25);
    expect(firstJson.assets.materials['mat-box']?.pbr?.iridescenceThicknessMax).toBe(550);
    expect(firstJson.assets.materials['mat-box']?.pbr?.textureOffsetU).toBe(0.25);
    expect(firstJson.assets.materials['mat-box']?.pbr?.textureScaleU).toBe(3);
    expect(firstJson.assets.materials['mat-box']?.pbr?.useCutOff).toBe(true);
    expect(firstJson.assets.materials['mat-box']?.pbr?.cutOff).toBe(0.35);
    expect(firstJson.assets.materials['mat-box']?.pbr?.alphaBlend).toBe(1);
    expect(firstJson.assets.materials['mat-box']?.pbr?.use2PathRender).toBe(true);
    expect(firstJson.assets.materials['mat-box']?.pbr?.useVertexColor).toBe(true);
    expect(firstJson.assets.materials['mat-box']?.pbr?.useTint).toBe(true);
    expect(firstJson.assets.materials['mat-box']?.pbr?.tintHex).toBe('#33aa88');
    expect(firstJson.assets.materials['mat-box']?.pbr?.tintAlpha).toBe(0.7);
    expect(firstJson.assets.materials['mat-box']?.pbr?.tintBlendMode).toBe('OVERLAY');
    expect(firstJson.nodes[0].meshRenderState?.castShadow).toBe(false);
    expect(firstJson.nodes[1].light?.intensity).toBe(85000);
    expect(firstJson.environment?.useSkyAtmosphere).toBe(true);
    expect(firstJson.environment?.useAmbientLight).toBe(false);

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorNodeMetadata>();
    let restoredEnv: EnvironmentSnapshot | null = null;

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({
        id,
        name,
        nodeKind,
        transform,
        primitiveKind,
        colorHex,
        pbr,
        light,
        meshRenderState,
      }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        if (primitiveKind) {
          restoredMetaMap.set(node, {
            nodeKind,
            primitiveKind,
            geometryAssetId: 'geo-box',
            materialAssetId: 'mat-box',
            colorHex: pbr?.baseColorHex ?? colorHex,
            pbrState: pbr,
            meshRenderState: meshRenderState
              ? { ...DEFAULT_MESH_RENDER_STATE, ...meshRenderState }
              : undefined,
          });
        } else {
          restoredMetaMap.set(node, {
            nodeKind,
            colorHex,
            lightState: light,
          });
        }
        return node;
      },
      attachChild: (_parent, child) => {
        restoredRoots.push(child);
      },
      applyEnvironmentState: (env) => {
        restoredEnv = env;
      },
    });

    const secondJson = serializeScene(restoredRoots, {
      sceneId: firstJson.sceneId,
      environment: restoredEnv,
      getNodeId: (node) => restoredIdMap.register(node),
      getNodeMetadata: (node) => restoredMetaMap.get(node) ?? null,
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

  it('migrates v1.0.0 and v1.1.0 to v1.2.0 losslessly with default postEffect snapshot', () => {
    const legacyV110 = JSON.stringify({
      schemaVersion: '1.1.0',
      sceneId: 'lookdev-v110',
      environmentAssetId: 'hdr-1',
      assets: { geometries: {}, materials: {} },
      nodes: [
        {
          id: 'cam-legacy',
          name: 'MainCam',
          type: 'mesh',
          nodeKind: NODE_KIND.CAMERA,
          transform: {
            x: 0,
            y: 3,
            z: 8,
            rotationX: -15,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
          },
          children: [],
        },
      ],
    });

    let restoredPostEffect: PostEffectSnapshot | null = null;
    const migrated = deserializeScene(legacyV110, {
      createNode: () => null,
      attachChild: () => {},
      applyPostEffectState: (pfx) => {
        restoredPostEffect = pfx;
      },
    });

    expect(migrated.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(migrated.environmentAssetId).toBe('hdr-1');
    expect(migrated.nodes[0]?.nodeKind).toBe(NODE_KIND.CAMERA);
    expect(migrated.postEffect).toEqual(createDefaultPostEffectSnapshot());
    expect(migrated.wind).toEqual(createDefaultWindSnapshot());
    expect(restoredPostEffect).toEqual(createDefaultPostEffectSnapshot());
  });

  it('preserves v1.2.0 PostEffect state and CAMERA node projection across Round-Trip', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const cameraNode = createMockNode('CineCam', { x: 4, y: 2, z: -6, rotationY: 135 });
    idMap.register(cameraNode, 'cam-cine');

    const cameraState = {
      ...createDefaultCameraSnapshot(),
      projection: 'orthographic' as const,
      fov: 45,
      near: 0.25,
      far: 2500,
      orthoZoom: 2.5,
    };
    metaMap.set(cameraNode, {
      nodeKind: NODE_KIND.CAMERA,
      colorHex: '#38bdf8',
      cameraState,
    });

    const postEffectState: PostEffectSnapshot = {
      ...createDefaultPostEffectSnapshot(),
      aaMode: AA_MODE.TAA,
      useBloom: true,
      bloomIntensity: 1.45,
      useFog: true,
      fogDensity: 0.08,
      fogColorHex: '#1e293b',
      useVignetting: true,
      vignettingIntensity: 0.65,
    };

    const firstJson = serializeScene([cameraNode], {
      sceneId: 'diag-scene-v120',
      postEffect: postEffectState,
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
    });

    expect(firstJson.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(firstJson.postEffect?.aaMode).toBe(AA_MODE.TAA);
    expect(firstJson.postEffect?.bloomIntensity).toBe(1.45);
    expect(firstJson.nodes[0]?.camera?.projection).toBe('orthographic');
    expect(firstJson.nodes[0]?.camera?.orthoZoom).toBe(2.5);

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorNodeMetadata>();
    let restoredPostEffect: PostEffectSnapshot | null = null;

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({ id, name, nodeKind, transform, colorHex, camera }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        restoredMetaMap.set(node, {
          nodeKind,
          colorHex,
          cameraState: camera,
        });
        return node;
      },
      attachChild: (_parent, child) => {
        restoredRoots.push(child);
      },
      applyPostEffectState: (pfx) => {
        restoredPostEffect = pfx;
      },
    });

    const secondJson = serializeScene(restoredRoots, {
      sceneId: firstJson.sceneId,
      postEffect: restoredPostEffect,
      getNodeId: (node) => restoredIdMap.register(node),
      getNodeMetadata: (node) => restoredMetaMap.get(node) ?? null,
    });

    expect(secondJson).toEqual(firstJson);
  });

  it('migrates v1.2.0 to current schema with default wind and preserves full Round-Trip', () => {
    expect(SCENE_SCHEMA_VERSION).toBe('1.4.0');

    const legacyV120 = JSON.stringify({
      schemaVersion: '1.2.0',
      sceneId: 'legacy-120',
      postEffect: createDefaultPostEffectSnapshot(),
      assets: { geometries: {}, materials: {} },
      nodes: [],
    });

    let migratedWind: WindSnapshot | null = null;
    const migrated = deserializeScene(legacyV120, {
      createNode: () => null,
      attachChild: () => {},
      applyWindState: (wind) => {
        migratedWind = wind;
      },
    });

    expect(migrated.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(migrated.wind).toEqual(createDefaultWindSnapshot());
    expect(migratedWind).toEqual(createDefaultWindSnapshot());

    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const shaderBox = createMockNode('ShaderBox', { y: 3 });

    idMap.register(shaderBox, 'shader-box-1');

    const customShaderState = {
      ...createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE),
      enabled: true,
    };

    metaMap.set(shaderBox, {
      nodeKind: NODE_KIND.BOX,
      primitiveKind: PRIMITIVE_KIND.BOX,
      geometryAssetId: 'geo-box',
      materialAssetId: 'mat-box',
      colorHex: '#5b8af0',
      customShaderState,
    });

    const windState: WindSnapshot = {
      enabled: true,
      directionAngle: 135,
      speed: 2.8,
      strength: 1.75,
    };

    const firstJson = serializeScene([shaderBox], {
      sceneId: 'runtime-world-v130',
      wind: windState,
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
    });

    expect(firstJson.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(firstJson.wind).toEqual(windState);
    expect(firstJson.nodes[0]?.customShader?.enabled).toBe(true);

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorNodeMetadata>();
    let restoredWind: WindSnapshot | null = null;

    // Also verify legacy removed node kinds (e.g. "waterLake") are safely skipped without error.
    const jsonWithLegacyNode = {
      ...firstJson,
      nodes: [
        ...firstJson.nodes,
        {
          id: 'legacy-lake-1',
          name: 'LegacyLake',
          type: 'mesh',
          nodeKind: 'waterLake',
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          children: [],
        },
      ],
    };

    deserializeScene<MockNode>(JSON.stringify(jsonWithLegacyNode), {
      createNode: ({
        id,
        name,
        nodeKind,
        transform,
        primitiveKind,
        colorHex,
        customShader,
      }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        restoredMetaMap.set(node, {
          nodeKind,
          ...(primitiveKind
            ? {
                primitiveKind,
                geometryAssetId: 'geo-box',
                materialAssetId: 'mat-box',
              }
            : {}),
          ...(colorHex ? { colorHex } : {}),
          ...(customShader ? { customShaderState: customShader } : {}),
        });
        return node;
      },
      attachChild: (_parent, child) => {
        restoredRoots.push(child);
      },
      applyWindState: (wind) => {
        restoredWind = wind;
      },
    });

    expect(restoredRoots).toHaveLength(1);

    const secondJson = serializeScene(restoredRoots, {
      sceneId: firstJson.sceneId,
      wind: restoredWind,
      getNodeId: (node) => restoredIdMap.register(node),
      getNodeMetadata: (node) => restoredMetaMap.get(node) ?? null,
    });

    expect(secondJson).toEqual(firstJson);
  });

  it('preserves Built-in (HeightFog/LensFlare/LensDistortion) and ordered General Post Effects across Round-Trip', () => {
    const bcEntry = createGeneralPostEffectEntry(
      GENERAL_POST_EFFECT_KIND.BRIGHTNESS_CONTRAST,
      'gefx-bc-1'
    );
    bcEntry.params.brightness = 25;
    bcEntry.params.contrast = 12;

    const blurEntry = createGeneralPostEffectEntry(
      GENERAL_POST_EFFECT_KIND.DIRECTIONAL_BLUR,
      'gefx-dblur-1'
    );
    blurEntry.enabled = false;
    blurEntry.params.angle = 45;
    blurEntry.params.amount = 22;

    const convEntry = createGeneralPostEffectEntry(
      GENERAL_POST_EFFECT_KIND.CONVOLUTION,
      'gefx-conv-1'
    );
    convEntry.params.preset = CONVOLUTION_PRESET.SHARPEN;

    const postEffectState: PostEffectSnapshot = {
      ...createDefaultPostEffectSnapshot(),
      useHeightFog: true,
      heightFogDensity: 0.06,
      heightFogBaseHeight: 1.5,
      heightFogHeight: 18,
      heightFogFar: 80,
      heightFogColorHex: '#93c5fd',
      useLensFlare: true,
      lensFlareIntensity: 1.6,
      lensFlareThreshold: 2.2,
      useLensDistortion: true,
      lensDistortionStrength: -0.25,
      generalEffects: [bcEntry, blurEntry, convEntry],
    };

    const firstJson = serializeScene([], {
      sceneId: 'postfx-roundtrip',
      postEffect: postEffectState,
      getNodeId: () => 'unused',
    });

    let restoredPostEffect: PostEffectSnapshot | null = null;
    deserializeScene(JSON.stringify(firstJson), {
      createNode: () => null,
      attachChild: () => {},
      applyPostEffectState: (pfx) => {
        restoredPostEffect = pfx;
      },
    });

    const secondJson = serializeScene([], {
      sceneId: firstJson.sceneId,
      postEffect: restoredPostEffect,
      getNodeId: () => 'unused',
    });

    expect(restoredPostEffect).toEqual(postEffectState);
    expect(secondJson).toEqual(firstJson);
  });

  it('preserves GLTF gltfSubnodeOverrides across Round-Trip while skipping unedited GLTFs', () => {
    const truckRoot = createMockNode('CesiumMilkTruck.glb');
    const cleanRoot = createMockNode('CleanModel.glb');
    const internalChild = createMockNode('Wheels');
    truckRoot.children.push(internalChild);

    const internalSet = new WeakSet<object>([internalChild]);
    const metaMap = new WeakMap<object, EditorNodeMetadata>([
      [truckRoot, { nodeKind: NODE_KIND.GLTF_MODEL, modelAssetId: 'uuid-truck-glb' }],
      [cleanRoot, { nodeKind: NODE_KIND.GLTF_MODEL, modelAssetId: 'uuid-clean-glb' }],
    ]);

    const overridesStore = new WeakMap<object, Record<string, { visible?: boolean; transform?: { rotationY?: number } }>>([
      [
        truckRoot,
        {
          'Cesium_Milk_Truck/Node/Wheels': {
            visible: false,
            transform: { rotationY: 30 },
          },
        },
      ],
    ]);

    const firstJson = serializeScene([truckRoot, cleanRoot], {
      sceneId: 'gltf-overrides-roundtrip',
      getNodeId: (node) => (node === truckRoot ? 'truck-1' : 'clean-1'),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      shouldSkipChild: (node) => internalSet.has(node),
      getGltfSubnodeOverrides: (node) => overridesStore.get(node),
    });

    expect(firstJson.nodes).toHaveLength(2);
    expect(firstJson.nodes[0]?.children).toEqual([]);
    expect(firstJson.nodes[0]?.gltfSubnodeOverrides).toEqual({
      'Cesium_Milk_Truck/Node/Wheels': {
        visible: false,
        transform: { rotationY: 30 },
      },
    });
    expect(firstJson.nodes[1]?.gltfSubnodeOverrides).toBeUndefined();

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorNodeMetadata>();
    const restoredOverridesStore = new WeakMap<
      object,
      NonNullable<(typeof firstJson.nodes)[number]['gltfSubnodeOverrides']>
    >();

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({ id, name, nodeKind, transform, modelAssetId, gltfSubnodeOverrides }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        restoredMetaMap.set(node, { nodeKind, modelAssetId });
        if (gltfSubnodeOverrides) {
          restoredOverridesStore.set(node, gltfSubnodeOverrides);
        }
        return node;
      },
      attachChild: (parent, child) => {
        if (!parent) restoredRoots.push(child);
      },
    });

    const secondJson = serializeScene(restoredRoots, {
      sceneId: firstJson.sceneId,
      getNodeId: (node) => restoredIdMap.register(node),
      getNodeMetadata: (node) => restoredMetaMap.get(node) ?? null,
      getGltfSubnodeOverrides: (node) => restoredOverridesStore.get(node),
    });

    expect(secondJson).toEqual(firstJson);
  });

  it('round-trips meshRenderState deltas and omits field when matching defaults', () => {
    const defaultBox = createMockNode('DefaultBox');
    const customMesh = createMockNode('GlassBox');
    const gltfTruck = createMockNode('Truck.glb');

    const metaMap = new WeakMap<object, EditorNodeMetadata>([
      [
        defaultBox,
        {
          nodeKind: NODE_KIND.BOX,
          primitiveKind: PRIMITIVE_KIND.BOX,
          geometryAssetId: 'geo-1',
          materialAssetId: 'mat-1',
          colorHex: '#ffffff',
          meshRenderState: { ...DEFAULT_MESH_RENDER_STATE },
        },
      ],
      [
        customMesh,
        {
          nodeKind: NODE_KIND.BOX,
          primitiveKind: PRIMITIVE_KIND.BOX,
          geometryAssetId: 'geo-2',
          materialAssetId: 'mat-2',
          colorHex: '#66ccff',
          meshRenderState: {
            transparent: true,
            castShadow: false,
            receiveShadow: true,
            cullMode: MESH_CULL_MODE.NONE,
            ignoreFrustumCulling: true,
          },
        },
      ],
      [
        gltfTruck,
        {
          nodeKind: NODE_KIND.GLTF_MODEL,
          modelAssetId: 'gltf-truck',
          meshRenderState: {
            ...DEFAULT_MESH_RENDER_STATE,
            transparent: true,
          },
        },
      ],
    ]);

    const overridesStore = new WeakMap<
      object,
      Record<string, { meshRenderState: { castShadow: boolean; cullMode: 'none' } }>
    >([
      [
        gltfTruck,
        {
          'Cesium_Milk_Truck/Node/Wheels': {
            meshRenderState: {
              castShadow: false,
              cullMode: MESH_CULL_MODE.NONE,
            },
          },
        },
      ],
    ]);

    const idLookup = new Map<object, string>([
      [defaultBox, 'box-default'],
      [customMesh, 'box-glass'],
      [gltfTruck, 'truck-root'],
    ]);

    const firstJson = serializeScene([defaultBox, customMesh, gltfTruck], {
      sceneId: 'mesh-render-state-roundtrip',
      getNodeId: (node) => idLookup.get(node) ?? 'unknown',
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getGltfSubnodeOverrides: (node) => overridesStore.get(node),
    });

    // Default values must be omitted for v1.3.0 backwards compatibility
    expect(firstJson.nodes[0]?.meshRenderState).toBeUndefined();
    expect(firstJson.nodes[1]?.meshRenderState).toEqual({
      transparent: true,
      castShadow: false,
      cullMode: MESH_CULL_MODE.NONE,
      ignoreFrustumCulling: true,
    });
    expect(firstJson.nodes[2]?.meshRenderState).toEqual({
      transparent: true,
    });
    expect(firstJson.nodes[2]?.gltfSubnodeOverrides).toEqual({
      'Cesium_Milk_Truck/Node/Wheels': {
        meshRenderState: {
          castShadow: false,
          cullMode: MESH_CULL_MODE.NONE,
        },
      },
    });

    const restoredRoots: MockNode[] = [];
    const restoredIdMap = new EditorObjectIdMap();
    const restoredMetaMap = new WeakMap<object, EditorNodeMetadata>();
    const restoredOverrides = new WeakMap<
      object,
      NonNullable<(typeof firstJson.nodes)[number]['gltfSubnodeOverrides']>
    >();

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({
        id,
        name,
        nodeKind,
        transform,
        primitiveKind,
        colorHex,
        modelAssetId,
        meshRenderState,
        gltfSubnodeOverrides,
      }) => {
        const node = createMockNode(name, transform);
        restoredIdMap.register(node, id);
        restoredMetaMap.set(node, {
          nodeKind,
          primitiveKind,
          geometryAssetId: primitiveKind ? `geo-${id === 'box-default' ? '1' : '2'}` : undefined,
          materialAssetId: primitiveKind ? `mat-${id === 'box-default' ? '1' : '2'}` : undefined,
          colorHex,
          modelAssetId,
          meshRenderState: meshRenderState
            ? { ...DEFAULT_MESH_RENDER_STATE, ...meshRenderState }
            : undefined,
        });
        if (gltfSubnodeOverrides) {
          restoredOverrides.set(node, gltfSubnodeOverrides);
        }
        return node;
      },
      attachChild: (parent, child) => {
        if (!parent) restoredRoots.push(child);
      },
    });

    const secondJson = serializeScene(restoredRoots, {
      sceneId: firstJson.sceneId,
      getNodeId: (node) => restoredIdMap.register(node),
      getNodeMetadata: (node) => restoredMetaMap.get(node) ?? null,
      getGltfSubnodeOverrides: (node) => restoredOverrides.get(node),
    });

    expect(secondJson).toEqual(firstJson);
  });

  it('migrates legacy v1.1.0 node castShadow, receiveShadow, and textureAssetId into canonical fields', () => {
    const legacyScene = {
      schemaVersion: '1.1.0',
      sceneId: 'legacy-scene',
      assets: {
        geometries: { 'geo-1': { id: 'geo-1', type: 'BoxGeometry', primitiveKind: 'box' } },
        materials: { 'mat-1': { id: 'mat-1', type: 'PBRMaterial', colorHex: '#ffaa00' } },
      },
      nodes: [
        {
          id: 'legacy-box',
          name: 'LegacyBox',
          type: 'mesh',
          nodeKind: 'box',
          geometryId: 'geo-1',
          materialId: 'mat-1',
          colorHex: '#ffaa00',
          textureAssetId: 'uuid-legacy-tex',
          castShadow: false,
          receiveShadow: false,
          physics: { enabled: true, bodyType: 'dynamic', shape: 'box', mass: 2 },
          transform: {
            x: 0,
            y: 0,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
          },
          children: [],
        },
      ],
    };

    const migrated = migrateSchema(legacyScene);
    expect(migrated.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
    expect(migrated.nodes[0].meshRenderState).toEqual({
      castShadow: false,
      receiveShadow: false,
    });
    expect(migrated.assets.materials['mat-1']?.pbr?.baseColorTextureId).toBe('uuid-legacy-tex');
    expect('castShadow' in migrated.nodes[0]).toBe(false);
    expect('receiveShadow' in migrated.nodes[0]).toBe(false);
    expect('textureAssetId' in migrated.nodes[0]).toBe(false);
    expect('physics' in migrated.nodes[0]).toBe(false);
  });

  it('round-trips per-node scaleLocked flag and omits it when false', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const lockedBox = createMockNode('LockedScaleBox');
    const unlockedBox = createMockNode('UnlockedScaleBox', { x: 2 });

    metaMap.set(lockedBox, { nodeKind: NODE_KIND.BOX, primitiveKind: PRIMITIVE_KIND.BOX });
    metaMap.set(unlockedBox, { nodeKind: NODE_KIND.BOX, primitiveKind: PRIMITIVE_KIND.BOX });

    const serialized = serializeScene([lockedBox, unlockedBox], {
      sceneId: 'scale-lock-scene',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getNodeFlags: (node) => ({
        visible: true,
        locked: false,
        scaleLocked: node === lockedBox,
      }),
    });

    expect(serialized.nodes[0].scaleLocked).toBe(true);
    expect('scaleLocked' in serialized.nodes[1]).toBe(false);

    const restoredScaleLocks = new Map<string, boolean>();
    deserializeScene<MockNode>(JSON.stringify(serialized), {
      createNode: ({ name, scaleLocked }) => {
        restoredScaleLocks.set(name, scaleLocked);
        return createMockNode(name);
      },
      attachChild: () => {},
    });

    expect(restoredScaleLocks.get('LockedScaleBox')).toBe(true);
    expect(restoredScaleLocks.get('UnlockedScaleBox')).toBe(false);
  });

  it('round-trips sharedMaterials table and sharedMaterialId node references', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const boxA = createMockNode('SharedBoxA');
    const boxB = createMockNode('SharedBoxB', { x: 2 });

    const sharedPbr = createDefaultPBRMaterialSnapshot('#d4af37');
    sharedPbr.metallicFactor = 1;
    sharedPbr.roughnessFactor = 0.2;

    metaMap.set(boxA, {
      nodeKind: NODE_KIND.BOX,
      primitiveKind: PRIMITIVE_KIND.BOX,
      sharedMaterialId: 'shared-mat-gold',
      pbrState: sharedPbr,
    });
    metaMap.set(boxB, {
      nodeKind: NODE_KIND.BOX,
      primitiveKind: PRIMITIVE_KIND.BOX,
      sharedMaterialId: 'shared-mat-gold',
      pbrState: sharedPbr,
    });

    const unusedPbr = createDefaultPBRMaterialSnapshot('#22cc88');
    const serialized = serializeScene([boxA, boxB], {
      sceneId: 'shared-mat-scene',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getSharedMaterial: (id) =>
        id === 'shared-mat-gold'
          ? { id, name: 'GoldShared', pbr: sharedPbr }
          : null,
      listSharedMaterials: () => [
        { id: 'shared-mat-gold', name: 'GoldShared', pbr: sharedPbr },
        { id: 'shared-mat-unused', name: 'UnusedEmerald', pbr: unusedPbr },
      ],
    });

    expect(serialized.sharedMaterials?.['shared-mat-gold']?.name).toBe('GoldShared');
    expect(serialized.sharedMaterials?.['shared-mat-unused']?.name).toBe('UnusedEmerald');
    expect(serialized.nodes[0].sharedMaterialId).toBe('shared-mat-gold');
    expect(serialized.nodes[1].sharedMaterialId).toBe('shared-mat-gold');

    const restoredShared: string[] = [];
    const restoredRefs = new Map<string, string | undefined>();
    deserializeScene<MockNode>(JSON.stringify(serialized), {
      restoreSharedMaterial: (mat) => {
        restoredShared.push(`${mat.id}:${mat.name}:${mat.pbr.baseColorHex}`);
      },
      createNode: ({ name, sharedMaterialId }) => {
        restoredRefs.set(name, sharedMaterialId);
        return createMockNode(name);
      },
      attachChild: () => {},
    });

    expect(restoredShared).toEqual([
      'shared-mat-gold:GoldShared:#d4af37',
      'shared-mat-unused:UnusedEmerald:#22cc88',
    ]);
    expect(restoredRefs.get('SharedBoxA')).toBe('shared-mat-gold');
    expect(restoredRefs.get('SharedBoxB')).toBe('shared-mat-gold');
  });

  it('preserves v0.0.11 extended EnvironmentSnapshot fields (skyMode, IBL, SkyAtmosphere, CSM) across Round-Trip', () => {
    const envState = {
      ...createDefaultEnvironmentSnapshot(),
      skyMode: 'atmosphere' as const,
      useSkyAtmosphere: true,
      useCustomBackground: true,
      backgroundHex: '#1a2233',
      showSkybox: false,
      iblLuminance: 42000,
      iblIntensity: 1.75,
      skyboxLuminance: 36000,
      cloudCoverage: 0.62,
      cloudDensity: 0.85,
      cloudHeight: 8.5,
      cloudTimeMultiplier: 1.2,
      sunSize: 1.4,
      sunLimbDarkening: 0.75,
      mieAnisotropy: 0.88,
      multiScatteringFactor: 1.35,
      aerialPerspectiveDistanceScale: 180,
      aerialPerspectiveStartDepth: 12,
      shadowMapSize: 4096 as const,
      shadowCascadeCount: 3,
      shadowMaxDistance: 320,
    };

    const firstJson = serializeScene([], {
      sceneId: 'env-v011-scene',
      environment: envState,
      getNodeId: () => 'unused',
      getNodeMetadata: () => null,
    });

    let restoredEnv: ReturnType<typeof createDefaultEnvironmentSnapshot> | null = null;
    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      createNode: ({ name }) => createMockNode(name),
      attachChild: () => {},
      applyEnvironmentState: (state) => {
        restoredEnv = state;
      },
    });

    expect(restoredEnv).toEqual(envState);
  });

  it('preserves Sprite3D and SpriteSheet3D states and registers texture assets across Round-Trip', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const spriteNode = createMockNode('IconSprite', { x: 1, y: 2, z: 3 });
    const sheetNode = createMockNode('FlameSheet', { x: -2, y: 1, z: 0 });
    idMap.register(spriteNode, 'sprite-node-1');
    idMap.register(sheetNode, 'sheet-node-1');

    const spriteState = {
      ...createDefaultSprite3DSnapshot(),
      textureAssetId: 'tex-sprite-1',
      useBillboard: true,
      usePixelSize: true,
      pixelSize: 96,
    };
    const spriteSheetState = {
      ...createDefaultSpriteSheet3DSnapshot(),
      textureAssetId: 'tex-sheet-1',
      segmentW: 5,
      segmentH: 3,
      startIndex: 2,
      endIndex: 11,
      loop: false,
      frameRate: 24,
      worldSize: 2.5,
    };
    metaMap.set(spriteNode, { nodeKind: NODE_KIND.SPRITE_3D, spriteState });
    metaMap.set(sheetNode, { nodeKind: NODE_KIND.SPRITE_SHEET_3D, spriteSheetState });

    const serialized = serializeScene([spriteNode, sheetNode], {
      sceneId: 'sprite-v014-scene',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getAssetInfo: (assetId) => ({ name: `${assetId}.png`, mimeType: 'image/png' }),
    });

    expect(serialized.assets.textures?.['tex-sprite-1']?.name).toBe('tex-sprite-1.png');
    expect(serialized.assets.textures?.['tex-sheet-1']?.name).toBe('tex-sheet-1.png');

    const restoredSprites: Record<string, unknown> = {};
    deserializeScene<MockNode>(JSON.stringify(serialized), {
      createNode: ({ id, name, nodeKind, sprite, spriteSheet }) => {
        restoredSprites[id] = { nodeKind, sprite, spriteSheet };
        return createMockNode(name);
      },
      attachChild: () => {},
    });

    expect(restoredSprites['sprite-node-1']).toEqual({
      nodeKind: NODE_KIND.SPRITE_3D,
      sprite: spriteState,
      spriteSheet: undefined,
    });
    expect(restoredSprites['sheet-node-1']).toEqual({
      nodeKind: NODE_KIND.SPRITE_SHEET_3D,
      sprite: undefined,
      spriteSheet: spriteSheetState,
    });
  });

  it('preserves TextField3D multiline text and typography styles across Round-Trip', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();

    const textNode = createMockNode('PoiLabel', { x: 0, y: 2.5, z: -1 });
    idMap.register(textNode, 'text-node-1');

    const textFieldState = {
      ...createDefaultTextField3DSnapshot(),
      text: 'Zone A\n<Gate 01> & Info',
      fontSize: 44,
      fontStyle: 'italic' as const,
      color: '#f8fafc',
      background: '#0f172a',
      backgroundOpacity: 0.85,
      padding: 16,
      borderRadius: 12,
      letterSpacing: 1.5,
      lineHeight: 1.4,
      textAlign: 'left' as const,
      useBillboard: false,
      usePixelSize: true,
      worldSize: 2.0,
    };
    metaMap.set(textNode, { nodeKind: NODE_KIND.TEXT_FIELD_3D, textFieldState });

    const serialized = serializeScene([textNode], {
      sceneId: 'textfield-v015-scene',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
    });

    const restored: Record<string, unknown> = {};
    deserializeScene<MockNode>(JSON.stringify(serialized), {
      createNode: ({ id, name, nodeKind, textField }) => {
        restored[id] = { nodeKind, textField };
        return createMockNode(name);
      },
      attachChild: () => {},
    });

    expect(restored['text-node-1']).toEqual({
      nodeKind: NODE_KIND.TEXT_FIELD_3D,
      textField: textFieldState,
    });
  });

  it('preserves ParticleEmitter 6-module state, LUT stops, and textureAssetId across Round-Trip', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();

    const particleNode = createMockNode('CampfireVFX', { x: 2, y: 0.5, z: -3 });
    idMap.register(particleNode, 'particle-node-1');

    const particleState = {
      ...createDefaultParticleEmitterSnapshot(),
      maxParticles: 3500,
      renderMode: PARTICLE_RENDER_MODE.STRETCHED_BILLBOARD,
      builtinTexture: PARTICLE_BUILTIN_TEXTURE.SMOKE_PUFF,
      blendMode: PARTICLE_BLEND_MODE.ALPHA,
      softParticleDistance: 0.65,
      textureAssetId: 'tex-particle-glow',
      rate: 220,
      shapeType: PARTICLE_SHAPE_TYPE.CONE,
      angle: 32,
      colorOverLifetimeEnabled: true,
      colorStops: [
        { time: 0.0, color: [1.0, 0.9, 0.4, 1.0] as [number, number, number, number] },
        { time: 0.5, color: [1.0, 0.35, 0.05, 0.8] as [number, number, number, number] },
        { time: 1.0, color: [0.2, 0.02, 0.0, 0.0] as [number, number, number, number] },
      ],
      flipbookColumns: 4,
      flipbookRows: 2,
      curlNoiseStrength: 1.6,
      useWind: true,
      windMultiplier: 0.75,
      collisionMode: PARTICLE_COLLISION_MODE.PLANE,
      collisionPlaneY: 0.2,
      collisionBounce: 0.6,
    };
    metaMap.set(particleNode, { nodeKind: NODE_KIND.PARTICLE_EMITTER, particleState });

    const serialized = serializeScene([particleNode], {
      sceneId: 'particle-v017-scene',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getAssetInfo: (assetId) => ({ name: `${assetId}.png`, mimeType: 'image/png' }),
    });

    expect(serialized.assets.textures?.['tex-particle-glow']?.name).toBe('tex-particle-glow.png');

    const restored: Record<string, unknown> = {};
    deserializeScene<MockNode>(JSON.stringify(serialized), {
      createNode: ({ id, name, nodeKind, particle }) => {
        restored[id] = { nodeKind, particle };
        return createMockNode(name);
      },
      attachChild: () => {},
    });

    expect(restored['particle-node-1']).toEqual({
      nodeKind: NODE_KIND.PARTICLE_EMITTER,
      particle: particleState,
    });

    // Legacy scene JSON without builtinTexture falls back cleanly to softGlow
    const legacySerialized = JSON.parse(JSON.stringify(serialized));
    delete legacySerialized.nodes[0].particle.builtinTexture;
    let legacyRestoredBuiltin: string | undefined;
    deserializeScene<MockNode>(JSON.stringify(legacySerialized), {
      createNode: ({ name, particle }) => {
        legacyRestoredBuiltin = particle?.builtinTexture;
        return createMockNode(name);
      },
      attachChild: () => {},
    });
    expect(legacyRestoredBuiltin).toBe(PARTICLE_BUILTIN_TEXTURE.SOFT_GLOW);
  });

  it('preserves nested View2D ui2d hierarchy (Group2D, Sprite2D, SpriteSheet2D, TextField2D) across Round-Trip', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();

    const group2D = createMockNode('HUD_Root');
    const sprite2D = createMockNode('HUD_Badge');
    const sheet2D = createMockNode('HUD_AnimIcon');
    const text2D = createMockNode('HUD_Score');
    group2D.children = [sprite2D, sheet2D, text2D];

    idMap.register(group2D, 'ui-group-1');
    idMap.register(sprite2D, 'ui-sprite-1');
    idMap.register(sheet2D, 'ui-sheet-1');
    idMap.register(text2D, 'ui-text-1');

    const groupTransform = {
      ...createDefaultTransform2DSnapshot(),
      anchor: UI_ANCHOR_2D.TOP_LEFT,
      offsetX: 32,
      offsetY: 24,
    };
    const spriteState = {
      ...createDefaultSprite2DSnapshot(),
      width: 120,
      height: 48,
      textureAssetId: 'tex-hud-badge',
      blendMode: BLEND_MODE_2D.SCREEN,
      useTint: true,
      tintHex: '#22c55e',
      tintAlpha: 0.65,
      tintBlendMode: 'OVERLAY' as const,
    };
    const sheetState = {
      ...createDefaultSpriteSheet2DSnapshot(),
      textureAssetId: 'tex-hud-sheet',
      segmentW: 4,
      segmentH: 2,
      startIndex: 1,
      endIndex: 6,
      frameRate: 20,
      useTint: true,
      tintHex: '#38bdf8',
      tintAlpha: 0.8,
      tintBlendMode: 'SCREEN' as const,
    };
    const textState = {
      ...createDefaultTextField2DSnapshot(),
      text: 'HP 100%',
      fontSize: 24,
      useSmoothing: false,
      useTint: true,
      tintHex: '#f59e0b',
      tintAlpha: 0.5,
      tintBlendMode: 'MULTIPLY' as const,
    };

    metaMap.set(group2D, { nodeKind: NODE_KIND.GROUP_2D, transform2DState: groupTransform });
    metaMap.set(sprite2D, {
      nodeKind: NODE_KIND.SPRITE_2D,
      transform2DState: createDefaultTransform2DSnapshot(),
      sprite2DState: spriteState,
    });
    metaMap.set(sheet2D, {
      nodeKind: NODE_KIND.SPRITE_SHEET_2D,
      transform2DState: createDefaultTransform2DSnapshot(),
      spriteSheet2DState: sheetState,
    });
    metaMap.set(text2D, {
      nodeKind: NODE_KIND.TEXT_FIELD_2D,
      transform2DState: createDefaultTransform2DSnapshot(),
      textField2DState: textState,
    });

    const serialized = serializeScene([], {
      sceneId: 'view2d-v018-scene',
      root2DChildren: [group2D],
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getAssetInfo: (assetId) => ({ name: `${assetId}.png`, mimeType: 'image/png' }),
    });

    expect(serialized.ui2d).toHaveLength(1);
    expect(serialized.assets.textures?.['tex-hud-badge']?.name).toBe('tex-hud-badge.png');
    expect(serialized.assets.textures?.['tex-hud-sheet']?.name).toBe('tex-hud-sheet.png');

    const restored2D: Record<string, unknown> = {};
    const parentEdges: Array<[string | null, string]> = [];
    deserializeScene<MockNode>(JSON.stringify(serialized), {
      createNode: ({ name }) => createMockNode(name),
      attachChild: () => {},
      createNode2D: ({ id, name, nodeKind, transform2D, sprite2D, spriteSheet2D, textField2D }) => {
        restored2D[id] = { nodeKind, transform2D, sprite2D, spriteSheet2D, textField2D };
        return createMockNode(name);
      },
      attachChild2D: (parent, child) => {
        parentEdges.push([
          parent ? (parent as MockNode).name : null,
          (child as MockNode).name,
        ]);
      },
    });

    expect(restored2D['ui-group-1']).toEqual({
      nodeKind: NODE_KIND.GROUP_2D,
      transform2D: groupTransform,
      sprite2D: undefined,
      spriteSheet2D: undefined,
      textField2D: undefined,
    });
    expect(restored2D['ui-sprite-1']).toMatchObject({
      nodeKind: NODE_KIND.SPRITE_2D,
      sprite2D: spriteState,
    });
    expect(restored2D['ui-sheet-1']).toMatchObject({
      nodeKind: NODE_KIND.SPRITE_SHEET_2D,
      spriteSheet2D: sheetState,
    });
    expect(restored2D['ui-text-1']).toMatchObject({
      nodeKind: NODE_KIND.TEXT_FIELD_2D,
      textField2D: textState,
    });
    expect(parentEdges).toEqual([
      [null, 'HUD_Root'],
      ['HUD_Root', 'HUD_Badge'],
      ['HUD_Root', 'HUD_AnimIcon'],
      ['HUD_Root', 'HUD_Score'],
    ]);
  });

  it('round-trips shared MATERIAL_TYPE.SHADER materials with custom WGSL and texture uniforms', () => {
    const idMap = new EditorObjectIdMap();
    const metaMap = new WeakMap<object, EditorNodeMetadata>();
    const meshA = createMockNode('ShaderSphereA', { x: -1.5 });
    const meshB = createMockNode('ShaderSphereB', { x: 1.5 });
    idMap.register(meshA, 'mesh-a');
    idMap.register(meshB, 'mesh-b');

    const sharedShaderPbr = clonePBRMaterialSnapshot({
      materialType: MATERIAL_TYPE.SHADER,
      baseColorHex: '#38bdf8',
      customShader: {
        ...createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.GRID_HOLOGRAM, true),
        uniforms: [
          { name: 'uTime', kind: 'float', value: 0 },
          { name: 'uScale', kind: 'float', value: 14 },
          { name: 'uNoiseTex', kind: 'texture', value: 'tex-noise-1' },
        ],
      },
    });

    metaMap.set(meshA, {
      nodeKind: NODE_KIND.SPHERE,
      primitiveKind: PRIMITIVE_KIND.SPHERE,
      geometryAssetId: 'geo-sphere',
      materialAssetId: 'mat-inline-a',
      sharedMaterialId: 'shared-shader-1',
      pbrState: sharedShaderPbr,
    });
    metaMap.set(meshB, {
      nodeKind: NODE_KIND.SPHERE,
      primitiveKind: PRIMITIVE_KIND.SPHERE,
      geometryAssetId: 'geo-sphere',
      materialAssetId: 'mat-inline-b',
      sharedMaterialId: 'shared-shader-1',
      pbrState: sharedShaderPbr,
    });

    const firstJson = serializeScene([meshA, meshB], {
      sceneId: 'shader-asset-roundtrip',
      getNodeId: (node) => idMap.register(node),
      getNodeMetadata: (node) => metaMap.get(node) ?? null,
      getSharedMaterial: (id) =>
        id === 'shared-shader-1'
          ? { id, name: 'HoloGridShader', pbr: sharedShaderPbr, previewBackdrop: 'black' }
          : null,
      getAssetInfo: (id) =>
        id === 'tex-noise-1' ? { name: 'noise.png', mimeType: 'image/png' } : null,
    });

    expect(firstJson.sharedMaterials?.['shared-shader-1']?.pbr.materialType).toBe(
      MATERIAL_TYPE.SHADER
    );
    expect(firstJson.sharedMaterials?.['shared-shader-1']?.pbr.customShader?.enabled).toBe(true);
    expect(firstJson.assets.textures?.['tex-noise-1']?.name).toBe('noise.png');

    const restoredShared: Record<string, { name: string; pbr: ReturnType<typeof clonePBRMaterialSnapshot> }> = {};
    const restoredNodeIds: string[] = [];

    deserializeScene<MockNode>(JSON.stringify(firstJson), {
      restoreSharedMaterial: (mat) => {
        restoredShared[mat.id] = { name: mat.name, pbr: clonePBRMaterialSnapshot(mat.pbr) };
      },
      createNode: ({ id, name, transform, pbr }) => {
        restoredNodeIds.push(id);
        expect(pbr?.materialType).toBe(MATERIAL_TYPE.SHADER);
        expect(pbr?.customShader?.uniforms).toHaveLength(3);
        return createMockNode(name, transform);
      },
      attachChild: () => undefined,
    });

    expect(restoredNodeIds).toEqual(['mesh-a', 'mesh-b']);
    expect(restoredShared['shared-shader-1']?.pbr.materialType).toBe(MATERIAL_TYPE.SHADER);
    expect(restoredShared['shared-shader-1']?.pbr.customShader?.uniforms[2]).toEqual({
      name: 'uNoiseTex',
      kind: 'texture',
      value: 'tex-noise-1',
    });
  });

  it('collects all referenced asset IDs from scene JSON for preload while ignoring sentinel none', () => {
    const rawJson = JSON.stringify({
      environmentAssetId: 'hdr-env-1',
      assets: {
        textures: {
          'tex-manifest-1': { id: 'tex-manifest-1', kind: 'texture', name: 'manifest.png' },
        },
        gltfModels: {
          'gltf-manifest-1': { id: 'gltf-manifest-1', kind: 'gltf', name: 'truck.glb' },
        },
        materials: {
          'mat-inline-1': {
            id: 'mat-inline-1',
            pbr: {
              baseColorTextureId: 'tex-inline-base',
              normalTextureId: PBR_TEXTURE_NONE,
              metallicRoughnessTextureId: 'tex-inline-orm',
              customShader: {
                uniforms: [{ name: 'uTex', kind: 'texture', value: 'tex-inline-shader' }],
              },
            },
          },
        },
      },
      sharedMaterials: {
        'shared-1': {
          id: 'shared-1',
          name: 'SharedMat',
          pbr: {
            baseColorTextureId: 'tex-shared-base',
            emissiveTextureId: 'tex-shared-emissive',
            occlusionTextureId: PBR_TEXTURE_NONE,
          },
        },
      },
      nodes: [
        {
          id: 'node-gltf',
          modelAssetId: 'gltf-node-1',
          gltfSubnodeOverrides: {
            'Wheels': {
              pbr: {
                baseColorTextureId: 'tex-gltf-override',
                normalTextureId: PBR_TEXTURE_NONE,
              },
            },
          },
          children: [
            { id: 'sprite-1', sprite: { textureAssetId: 'tex-sprite-3d' } },
            { id: 'particle-1', particle: { textureAssetId: 'tex-particle' } },
          ],
        },
      ],
      ui2dNodes: [{ id: 'ui-1', sprite2D: { textureAssetId: 'tex-ui-2d' } }],
    });

    const ids = new Set(collectReferencedAssetIdsFromSceneJson(rawJson));
    expect(ids.has('hdr-env-1')).toBe(true);
    expect(ids.has('tex-manifest-1')).toBe(true);
    expect(ids.has('gltf-manifest-1')).toBe(true);
    expect(ids.has('tex-inline-base')).toBe(true);
    expect(ids.has('tex-inline-orm')).toBe(true);
    expect(ids.has('tex-inline-shader')).toBe(true);
    expect(ids.has('tex-shared-base')).toBe(true);
    expect(ids.has('tex-shared-emissive')).toBe(true);
    expect(ids.has('gltf-node-1')).toBe(true);
    expect(ids.has('tex-gltf-override')).toBe(true);
    expect(ids.has('tex-sprite-3d')).toBe(true);
    expect(ids.has('tex-particle')).toBe(true);
    expect(ids.has('tex-ui-2d')).toBe(true);
    expect(ids.has(PBR_TEXTURE_NONE)).toBe(false);
  });
});
