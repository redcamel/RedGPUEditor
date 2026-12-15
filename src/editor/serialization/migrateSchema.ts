import { normalizeAnimationClip, type AnimationClip } from '../core/AnimationTypes';
import {
  cloneEnvironmentSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultPBRMaterialSnapshot,
} from '../core/LookDevTypes';
import type { MeshRenderStateSnapshot } from '../core/PrimitiveTypes';
import {
  clonePostEffectSnapshot,
  createDefaultPostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneWindSnapshot,
  createDefaultWindSnapshot,
} from '../core/RuntimeSimulationTypes';
import {
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
} from '../core/UI2DTypes';
import {
  SCENE_SCHEMA_VERSION,
  type SerializedAssetTable,
  type SerializedNode,
  type SerializedNode2D,
  type SerializedScene,
} from './SceneSchema';

const SUPPORTED_VERSIONS = new Set(['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0']);

interface LegacySerializedNodeInput extends SerializedNode {
  castShadow?: boolean;
  receiveShadow?: boolean;
  textureAssetId?: string;
  physics?: unknown;
}

function normalizeNodeRecursive(
  rawNode: LegacySerializedNodeInput,
  assets: SerializedAssetTable
): SerializedNode {
  const { castShadow, receiveShadow, textureAssetId, physics: droppedPhysics, children, ...rest } =
    rawNode;
  void droppedPhysics;
  const next: SerializedNode = {
    ...rest,
    children: Array.isArray(children)
      ? children.map((child) => normalizeNodeRecursive(child as LegacySerializedNodeInput, assets))
      : [],
  };

  if (typeof castShadow === 'boolean' || typeof receiveShadow === 'boolean') {
    const merged: Partial<MeshRenderStateSnapshot> = { ...(next.meshRenderState ?? {}) };
    if (typeof castShadow === 'boolean' && merged.castShadow === undefined) {
      merged.castShadow = castShadow;
    }
    if (typeof receiveShadow === 'boolean' && merged.receiveShadow === undefined) {
      merged.receiveShadow = receiveShadow;
    }
    next.meshRenderState = merged;
  }

  if (typeof textureAssetId === 'string' && textureAssetId.length > 0) {
    const matId = next.materialId ?? `migrated-mat-${next.id}`;
    next.materialId = matId;
    const existingMat = assets.materials[matId];
    if (existingMat) {
      const nextPbr = existingMat.pbr
        ? clonePBRMaterialSnapshot(existingMat.pbr)
        : createDefaultPBRMaterialSnapshot(existingMat.colorHex ?? next.colorHex);
      if (!nextPbr.baseColorTextureId) {
        nextPbr.baseColorTextureId = textureAssetId;
      }
      assets.materials[matId] = { ...existingMat, pbr: nextPbr };
    } else {
      const nextPbr = createDefaultPBRMaterialSnapshot(next.colorHex);
      nextPbr.baseColorTextureId = textureAssetId;
      assets.materials[matId] = {
        id: matId,
        kind: 'material',
        colorHex: next.colorHex ?? nextPbr.baseColorHex,
        pbr: nextPbr,
      };
    }
  }

  return next;
}

function normalizeNode2DRecursive(rawNode: SerializedNode2D): SerializedNode2D {
  return {
    id: rawNode.id,
    name: rawNode.name || rawNode.id,
    nodeKind: rawNode.nodeKind,
    ...(typeof rawNode.visible === 'boolean' ? { visible: rawNode.visible } : {}),
    ...(typeof rawNode.locked === 'boolean' ? { locked: rawNode.locked } : {}),
    transform2D: cloneTransform2DSnapshot(rawNode.transform2D),
    ...(rawNode.sprite2D ? { sprite2D: cloneSprite2DSnapshot(rawNode.sprite2D) } : {}),
    ...(rawNode.spriteSheet2D
      ? { spriteSheet2D: cloneSpriteSheet2DSnapshot(rawNode.spriteSheet2D) }
      : {}),
    ...(rawNode.textField2D
      ? { textField2D: cloneTextField2DSnapshot(rawNode.textField2D) }
      : {}),
    children: Array.isArray(rawNode.children)
      ? rawNode.children.map((child) => normalizeNode2DRecursive(child))
      : [],
  };
}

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

  const normalizedAssets: SerializedAssetTable = {
    geometries: { ...(candidate.assets.geometries ?? {}) },
    materials: { ...(candidate.assets.materials ?? {}) },
    ...(candidate.assets.textures ? { textures: { ...candidate.assets.textures } } : {}),
    ...(candidate.assets.gltfModels ? { gltfModels: { ...candidate.assets.gltfModels } } : {}),
    ...(candidate.assets.hdrEnvironments
      ? { hdrEnvironments: { ...candidate.assets.hdrEnvironments } }
      : {}),
  };

  const result: SerializedScene = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    sceneId: typeof candidate.sceneId === 'string' ? candidate.sceneId : 'imported-scene',
    ...(typeof candidate.sceneName === 'string' && candidate.sceneName.trim()
      ? { sceneName: candidate.sceneName.trim() }
      : {}),
    assets: normalizedAssets,
    nodes: candidate.nodes.map((node) =>
      normalizeNodeRecursive(node as LegacySerializedNodeInput, normalizedAssets)
    ),
  };

  if (candidate.sharedMaterials && typeof candidate.sharedMaterials === 'object') {
    const normalizedShared: NonNullable<SerializedScene['sharedMaterials']> = {};
    const entries = Object.entries(candidate.sharedMaterials);
    for (let i = 0; i < entries.length; i += 1) {
      const [key, item] = entries[i];
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' && item.id.length > 0 ? item.id : key;
      const name = typeof item.name === 'string' && item.name.length > 0 ? item.name : id;
      const pbr = item.pbr
        ? clonePBRMaterialSnapshot(item.pbr)
        : createDefaultPBRMaterialSnapshot();
      const previewBackdrop =
        item.previewBackdrop === 'checker' ||
        item.previewBackdrop === 'black' ||
        item.previewBackdrop === 'white'
          ? item.previewBackdrop
          : undefined;
      normalizedShared[id] = previewBackdrop ? { id, name, pbr, previewBackdrop } : { id, name, pbr };
    }
    if (Object.keys(normalizedShared).length > 0) {
      result.sharedMaterials = normalizedShared;
    }
  }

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

  if (Array.isArray(candidate.ui2d) && candidate.ui2d.length > 0) {
    result.ui2d = candidate.ui2d.map((node) => normalizeNode2DRecursive(node));
  }

  if (Array.isArray(candidate.animations) && candidate.animations.length > 0) {
    const normalizedClips: AnimationClip[] = [];
    for (let i = 0; i < candidate.animations.length; i += 1) {
      const clip = normalizeAnimationClip(candidate.animations[i]);
      if (clip) normalizedClips.push(clip);
    }
    if (normalizedClips.length > 0) {
      result.animations = normalizedClips;
      if (typeof candidate.activeAnimationId === 'string' && candidate.activeAnimationId.trim()) {
        result.activeAnimationId = candidate.activeAnimationId.trim();
      }
    }
  }

  return result;
}
