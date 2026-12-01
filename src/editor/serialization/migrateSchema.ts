import { SCENE_SCHEMA_VERSION, type SerializedScene } from './SceneSchema';

export function migrateSchema(raw: unknown): SerializedScene {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid scene JSON: expected an object.');
  }

  const candidate = raw as Partial<SerializedScene>;
  if (typeof candidate.schemaVersion !== 'string') {
    throw new Error('Invalid scene JSON: missing schemaVersion.');
  }

  if (candidate.schemaVersion !== SCENE_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported scene schemaVersion "${candidate.schemaVersion}". Expected "${SCENE_SCHEMA_VERSION}".`
    );
  }

  if (!candidate.assets || !Array.isArray(candidate.nodes)) {
    throw new Error('Invalid scene JSON: missing assets or nodes.');
  }

  return {
    schemaVersion: SCENE_SCHEMA_VERSION,
    sceneId: typeof candidate.sceneId === 'string' ? candidate.sceneId : 'imported-scene',
    assets: {
      geometries: { ...(candidate.assets.geometries ?? {}) },
      materials: { ...(candidate.assets.materials ?? {}) },
    },
    nodes: candidate.nodes,
  };
}
