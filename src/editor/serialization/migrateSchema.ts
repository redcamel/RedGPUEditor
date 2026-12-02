import { cloneEnvironmentSnapshot } from '../core/LookDevTypes';
import {
  clonePostEffectSnapshot,
  createDefaultPostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneLandscapeSnapshot,
  cloneWindSnapshot,
  createDefaultLandscapeSnapshot,
  createDefaultWindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { SCENE_SCHEMA_VERSION, type SerializedScene } from './SceneSchema';

const SUPPORTED_VERSIONS = new Set(['1.0.0', '1.1.0', '1.2.0', '1.3.0']);

export function migrateSchema(raw: unknown): SerializedScene {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid scene JSON: expected an object.');
  }

  const candidate = raw as Partial<SerializedScene>;
  if (typeof candidate.schemaVersion !== 'string') {
    throw new Error('Invalid scene JSON: missing schemaVersion.');
  }

  if (!SUPPORTED_VERSIONS.has(candidate.schemaVersion)) {
    throw new Error(
      `Unsupported scene schemaVersion "${candidate.schemaVersion}". Expected "${SCENE_SCHEMA_VERSION}".`
    );
  }

  if (!candidate.assets || !Array.isArray(candidate.nodes)) {
    throw new Error('Invalid scene JSON: missing assets or nodes.');
  }

  const result: SerializedScene = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    sceneId: typeof candidate.sceneId === 'string' ? candidate.sceneId : 'imported-scene',
    assets: {
      geometries: { ...(candidate.assets.geometries ?? {}) },
      materials: { ...(candidate.assets.materials ?? {}) },
      ...(candidate.assets.textures ? { textures: { ...candidate.assets.textures } } : {}),
      ...(candidate.assets.gltfModels ? { gltfModels: { ...candidate.assets.gltfModels } } : {}),
      ...(candidate.assets.hdrEnvironments
        ? { hdrEnvironments: { ...candidate.assets.hdrEnvironments } }
        : {}),
    },
    nodes: candidate.nodes,
  };

  if (typeof candidate.environmentAssetId === 'string') {
    result.environmentAssetId = candidate.environmentAssetId;
  }

  if (candidate.environment && typeof candidate.environment === 'object') {
    result.environment = cloneEnvironmentSnapshot(candidate.environment);
  }

  result.postEffect =
    candidate.postEffect && typeof candidate.postEffect === 'object'
      ? clonePostEffectSnapshot({
          ...createDefaultPostEffectSnapshot(),
          ...candidate.postEffect,
        })
      : createDefaultPostEffectSnapshot();

  result.wind =
    candidate.wind && typeof candidate.wind === 'object'
      ? cloneWindSnapshot({
          ...createDefaultWindSnapshot(),
          ...candidate.wind,
        })
      : createDefaultWindSnapshot();

  result.landscape =
    candidate.landscape && typeof candidate.landscape === 'object'
      ? cloneLandscapeSnapshot({
          ...createDefaultLandscapeSnapshot(),
          ...candidate.landscape,
        })
      : createDefaultLandscapeSnapshot();

  return result;
}
