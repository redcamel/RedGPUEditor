import { PARTICLE_PRESETS } from '../../core/ParticlePresets';
import {
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../../core/ParticleTypes';
import {
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  createDefaultTextField3DSnapshot,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
} from '../../core/RuntimeSimulationTypes';
import type { ParticlePlaybackAction } from '../../viewport/ViewportParticleNodeHelper';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import {
  asString,
  clampNumber,
  importAssetFromUrl,
  isFiniteNumber,
  isRecord,
  pickTypedPatch,
} from '../McpValidation';

const VALID_PARTICLE_PLAYBACK: ParticlePlaybackAction[] = [
  'play',
  'pause',
  'stop',
  'clear',
  'reset',
];
const VALID_SPRITE_PLAYBACK: string[] = ['play', 'pause', 'stop'];

const DEFAULT_TEXT3D_TEMPLATE = createDefaultTextField3DSnapshot();
const DEFAULT_SPRITE3D_TEMPLATE = createDefaultSprite3DSnapshot();
const DEFAULT_SPRITE_SHEET3D_TEMPLATE = createDefaultSpriteSheet3DSnapshot();
const DEFAULT_PARTICLE_TEMPLATE = createDefaultParticleEmitterSnapshot();

export function createMedia3DMcpTools(host: McpToolHost): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'list_assets',
      description:
        'Lists assets in the AssetRegistry. By default returns user assets (textures, glTF models, HDR environments, and shared materials) plus totalCount/byKind summary; pass kind or includeInternal=true to inspect internal geometries/materials.',
      parameters: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['all', 'texture', 'gltf', 'hdr', 'material', 'geometry'],
            description: 'Optional asset kind filter.',
          },
          includeInternal: {
            type: 'boolean',
            description: 'If true, includes auto-generated primitive geometries and unshared materials.',
          },
        },
      },
    },
    {
      name: 'manage_assets',
      description:
        'Manages AssetRegistry items: import_url (image/HDR/glTF from URL or data URL), rename, find_references, select_references, delete_unused, or purge_unused.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'import_url',
              'rename',
              'find_references',
              'select_references',
              'delete_unused',
              'purge_unused',
            ],
            description: 'Asset management action.',
          },
          url: { type: 'string', description: 'URL or data URL for import_url.' },
          name: { type: 'string', description: 'Filename for import_url or new name for rename.' },
          assetId: { type: 'string', description: 'Target asset ID.' },
        },
        required: ['action'],
      },
    },
    {
      name: 'set_text_field_3d',
      description:
        'Updates a 3D TextField3D node (text, fontFamily, fontSize, fontWeight, fontStyle, color, background, backgroundOpacity, borderWidth, borderColor, padding, borderRadius, letterSpacing, lineHeight, textAlign, useBillboard, usePixelSize, worldSize, tint).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target TextField3D node ID.' },
          patch: {
            type: 'object',
            description: 'Partial TextField3DSnapshot patch.',
          },
        },
        required: ['nodeId', 'patch'],
      },
    },
    {
      name: 'set_sprite_3d',
      description:
        'Updates a 3D Sprite3D or SpriteSheet3D node properties and optional SpriteSheet playback (play, pause, stop).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target Sprite3D or SpriteSheet3D node ID.' },
          mode: {
            type: 'string',
            enum: ['sprite3D', 'spriteSheet3D'],
            description: 'Target sprite mode (default sprite3D).',
          },
          patch: {
            type: 'object',
            description: 'Partial Sprite3DSnapshot or SpriteSheet3DSnapshot patch.',
          },
          playbackAction: {
            type: 'string',
            enum: ['play', 'pause', 'stop'],
            description: 'Optional playback action for spriteSheet3D.',
          },
        },
        required: ['nodeId'],
      },
    },
    {
      name: 'set_particle_emitter',
      description:
        'Reads or controls a ParticleEmitter node: get, update (ParticleEmitterSnapshot patch), apply_preset, playback (play/pause/stop/clear/reset), or burst (1..10000).',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['get', 'update', 'apply_preset', 'playback', 'burst'],
            description: 'Particle emitter action.',
          },
          nodeId: { type: 'string', description: 'Target ParticleEmitter node ID.' },
          patch: { type: 'object', description: 'Partial ParticleEmitterSnapshot for update.' },
          presetId: { type: 'string', description: 'Built-in particle preset ID from list_presets.' },
          playbackAction: {
            type: 'string',
            enum: VALID_PARTICLE_PLAYBACK,
            description: 'Playback action for playback.',
          },
          count: { type: 'number', description: 'Particle burst count (1..10000) for burst.' },
        },
        required: ['action', 'nodeId'],
      },
    },
    {
      name: 'control_gltf',
      description:
        'Inspects or controls a glTF model or subnode: inspect, inspect_subnode, select_root, set_variant, or play_animation.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['inspect', 'inspect_subnode', 'select_root', 'set_variant', 'play_animation'],
            description: 'glTF action.',
          },
          nodeId: { type: 'string', description: 'Target glTF root or subnode ID.' },
          variant: {
            type: 'string',
            description: 'Material variant name for set_variant (or null for default).',
          },
          clipIndex: {
            type: 'number',
            description: 'Animation clip index for play_animation (or null to stop).',
          },
        },
        required: ['action', 'nodeId'],
      },
    },
  ];

  const handlers: Record<
    string,
    (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>
  > = {
    list_assets: (args) => {
      const all = host.listAssets();
      const byKind: Record<string, number> = {};
      for (let i = 0; i < all.length; i += 1) {
        const k = all[i].kind;
        byKind[k] = (byKind[k] ?? 0) + 1;
      }

      const kindFilter = asString(args.kind);
      const includeInternal = args.includeInternal === true;
      const filtered = all.filter((a) => {
        if (kindFilter && kindFilter !== 'all') {
          if (a.kind !== kindFilter) return false;
          if (kindFilter === 'material' && !includeInternal && !a.keepAliveWhenUnused) {
            return false;
          }
          return true;
        }
        if (kindFilter === 'all' || includeInternal) return true;
        if (a.kind === 'texture' || a.kind === 'gltf' || a.kind === 'hdr') return true;
        if (a.kind === 'material' && a.keepAliveWhenUnused) return true;
        return false;
      });

      const assets = filtered.map((a) => ({
        id: a.id,
        name: a.name,
        kind: a.kind,
        refCount: a.refCount,
      }));
      return {
        ok: true,
        data: {
          count: assets.length,
          totalCount: all.length,
          byKind,
          assets,
        },
      };
    },

    manage_assets: async (args) => {
      const action = asString(args.action);
      if (action === 'import_url') {
        const url = asString(args.url);
        if (!url) return { ok: false, error: 'url is required for import_url.' };
        const res = await importAssetFromUrl(host, url, asString(args.name));
        return res.ok
          ? { ok: true, data: { assetId: res.assetId, name: res.name } }
          : { ok: false, error: res.error };
      }
      if (action === 'purge_unused') {
        if (!host.purgeUnusedAssets) {
          return { ok: false, error: 'purgeUnusedAssets is not available.' };
        }
        const purgedIds = await host.purgeUnusedAssets();
        return { ok: true, data: { purgedCount: purgedIds.length, purgedIds } };
      }
      const assetId = asString(args.assetId);
      if (!assetId) return { ok: false, error: 'assetId is required.' };

      if (action === 'rename') {
        const name = asString(args.name);
        if (!name || !host.renameAsset) {
          return { ok: false, error: 'name is required for rename.' };
        }
        const ok = host.renameAsset(assetId, name);
        return ok
          ? { ok: true, data: { assetId, name } }
          : { ok: false, error: `Failed to rename asset "${assetId}".` };
      }
      if (action === 'find_references') {
        const nodeIds = host.findAssetReferenceNodeIds?.(assetId) ?? [];
        return { ok: true, data: { assetId, count: nodeIds.length, nodeIds } };
      }
      if (action === 'select_references') {
        const count = host.selectAssetReferences?.(assetId) ?? 0;
        return { ok: true, data: { assetId, selectedCount: count } };
      }
      if (action === 'delete_unused') {
        if (!host.deleteUnusedAsset) {
          return { ok: false, error: 'deleteUnusedAsset is not available.' };
        }
        const ok = await host.deleteUnusedAsset(assetId);
        return ok
          ? { ok: true, data: { deletedAssetId: assetId } }
          : { ok: false, error: `Asset "${assetId}" is in use or not found.` };
      }
      return {
        ok: false,
        error:
          'action must be one of: import_url, rename, find_references, select_references, delete_unused, purge_unused.',
      };
    },

    set_text_field_3d: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId || !isRecord(args.patch)) {
        return { ok: false, error: 'nodeId and patch object are required.' };
      }
      if (!host.setTextField3DState) {
        return { ok: false, error: 'setTextField3DState is not available.' };
      }
      const safePatch: Partial<TextField3DSnapshot> = pickTypedPatch(
        args.patch,
        DEFAULT_TEXT3D_TEMPLATE
      );
      if (
        Array.isArray(args.patch.borderRadius) &&
        args.patch.borderRadius.length === 4 &&
        args.patch.borderRadius.every((v) => isFiniteNumber(v))
      ) {
        safePatch.borderRadius = [
          args.patch.borderRadius[0],
          args.patch.borderRadius[1],
          args.patch.borderRadius[2],
          args.patch.borderRadius[3],
        ];
      }
      const ok = host.setTextField3DState(nodeId, safePatch);
      return ok
        ? { ok: true, data: { nodeId, textField3D: host.getTextField3DState?.(nodeId) ?? safePatch } }
        : { ok: false, error: `Failed to update TextField3D "${nodeId}".` };
    },

    set_sprite_3d: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      const mode = args.mode === 'spriteSheet3D' ? 'spriteSheet3D' : 'sprite3D';

      if (mode === 'spriteSheet3D') {
        if (isRecord(args.patch)) {
          if (!host.setSpriteSheet3DState) {
            return { ok: false, error: 'setSpriteSheet3DState is not available.' };
          }
          const safePatch: Partial<SpriteSheet3DSnapshot> = pickTypedPatch(
            args.patch,
            DEFAULT_SPRITE_SHEET3D_TEMPLATE
          );
          const ok = host.setSpriteSheet3DState(nodeId, safePatch);
          if (!ok) return { ok: false, error: `Failed to update SpriteSheet3D "${nodeId}".` };
        }
        const pb = asString(args.playbackAction);
        if (pb && VALID_SPRITE_PLAYBACK.includes(pb)) {
          host.controlSpriteSheetPlayback?.(nodeId, pb as 'play' | 'pause' | 'stop');
        }
        return {
          ok: true,
          data: {
            nodeId,
            mode,
            spriteSheet3D: host.getSpriteSheet3DState?.(nodeId) ?? null,
          },
        };
      }

      if (!isRecord(args.patch)) {
        return { ok: false, error: 'patch object is required for sprite3D.' };
      }
      if (!host.setSprite3DState) {
        return { ok: false, error: 'setSprite3DState is not available.' };
      }
      const safePatch: Partial<Sprite3DSnapshot> = pickTypedPatch(
        args.patch,
        DEFAULT_SPRITE3D_TEMPLATE
      );
      const ok = host.setSprite3DState(nodeId, safePatch);
      return ok
        ? { ok: true, data: { nodeId, mode, sprite3D: host.getSprite3DState?.(nodeId) ?? safePatch } }
        : { ok: false, error: `Failed to update Sprite3D "${nodeId}".` };
    },

    set_particle_emitter: (args) => {
      const action = asString(args.action);
      const nodeId = asString(args.nodeId);
      if (!action || !nodeId) return { ok: false, error: 'action and nodeId are required.' };

      if (action === 'get') {
        const state = host.getParticleEmitterState?.(nodeId) ?? null;
        return state
          ? { ok: true, data: { nodeId, particleEmitter: state } }
          : { ok: false, error: `ParticleEmitter "${nodeId}" not found.` };
      }
      if (action === 'update') {
        if (!isRecord(args.patch) || !host.setParticleEmitterState) {
          return { ok: false, error: 'patch object is required for update.' };
        }
        const safePatch: Partial<ParticleEmitterSnapshot> = pickTypedPatch(
          args.patch,
          DEFAULT_PARTICLE_TEMPLATE
        );
        const ok = host.setParticleEmitterState(nodeId, safePatch);
        return ok
          ? { ok: true, data: { nodeId, particleEmitter: host.getParticleEmitterState?.(nodeId) ?? safePatch } }
          : { ok: false, error: `Failed to update ParticleEmitter "${nodeId}".` };
      }
      if (action === 'apply_preset') {
        const presetId = asString(args.presetId);
        if (!presetId || !host.applyParticlePreset) {
          return { ok: false, error: 'presetId is required for apply_preset.' };
        }
        const ok = host.applyParticlePreset(nodeId, presetId);
        return ok
          ? { ok: true, data: { nodeId, presetId, particleEmitter: host.getParticleEmitterState?.(nodeId) ?? null } }
          : {
              ok: false,
              error: `Failed to apply particle preset "${presetId}". Available: ${PARTICLE_PRESETS.map((p) => p.id).join(', ')}`,
            };
      }
      if (action === 'playback') {
        const pb = asString(args.playbackAction) as ParticlePlaybackAction | null;
        if (!pb || !VALID_PARTICLE_PLAYBACK.includes(pb) || !host.controlParticlePlayback) {
          return {
            ok: false,
            error: `playbackAction must be one of: ${VALID_PARTICLE_PLAYBACK.join(', ')}`,
          };
        }
        const ok = host.controlParticlePlayback(nodeId, pb);
        return ok
          ? { ok: true, data: { nodeId, playbackAction: pb } }
          : { ok: false, error: `Failed to control particle playback on "${nodeId}".` };
      }
      if (action === 'burst') {
        if (!isFiniteNumber(args.count) || !host.burstParticleEmitter) {
          return { ok: false, error: 'count (1..10000) is required for burst.' };
        }
        const clamped = Math.round(clampNumber(args.count, 1, 10000));
        const ok = host.burstParticleEmitter(nodeId, clamped);
        return ok
          ? { ok: true, data: { nodeId, count: clamped } }
          : { ok: false, error: `Failed to burst particles on "${nodeId}".` };
      }
      return {
        ok: false,
        error: 'action must be one of: get, update, apply_preset, playback, burst.',
      };
    },

    control_gltf: (args) => {
      const action = asString(args.action);
      const nodeId = asString(args.nodeId);
      if (!action || !nodeId) return { ok: false, error: 'action and nodeId are required.' };

      if (action === 'inspect') {
        const info = host.getGltfInspection?.(nodeId) ?? null;
        return info
          ? { ok: true, data: { nodeId, gltfInspection: info } }
          : { ok: false, error: `glTF root node "${nodeId}" not found.` };
      }
      if (action === 'inspect_subnode') {
        const info = host.getGltfSubnodeInspection?.(nodeId) ?? null;
        return info
          ? { ok: true, data: { nodeId, gltfSubnode: info } }
          : { ok: false, error: `glTF subnode "${nodeId}" not found.` };
      }
      if (action === 'select_root') {
        const ok = host.selectGltfRoot?.(nodeId) ?? false;
        return ok
          ? { ok: true, data: { nodeId, selectedIds: host.getSelectedIds() } }
          : { ok: false, error: `Failed to select glTF root for "${nodeId}".` };
      }
      if (action === 'set_variant') {
        if (!host.applyGltfVariant) {
          return { ok: false, error: 'applyGltfVariant is not available.' };
        }
        const variant = args.variant === null ? null : asString(args.variant);
        const ok = host.applyGltfVariant(nodeId, variant);
        return ok
          ? { ok: true, data: { nodeId, variant } }
          : { ok: false, error: `Failed to set glTF variant "${variant}" on "${nodeId}".` };
      }
      if (action === 'play_animation') {
        if (!host.playGltfAnimation) {
          return { ok: false, error: 'playGltfAnimation is not available.' };
        }
        const clipIndex =
          args.clipIndex === null
            ? null
            : isFiniteNumber(args.clipIndex)
              ? Math.max(0, Math.round(args.clipIndex))
              : null;
        const ok = host.playGltfAnimation(nodeId, clipIndex);
        return ok
          ? { ok: true, data: { nodeId, clipIndex } }
          : { ok: false, error: `Failed to play glTF animation on "${nodeId}".` };
      }
      return {
        ok: false,
        error:
          'action must be one of: inspect, inspect_subnode, select_root, set_variant, play_animation.',
      };
    },
  };

  return { declarations, handlers };
}
