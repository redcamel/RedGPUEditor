import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  EASING_PRESET,
  TANGENT_MODE,
  isValidAnimationProperty,
  type AnimationInterpolation,
  type EasingPreset,
  type TangentMode,
} from '../../core/AnimationTypes';
import {
  createDefaultSprite2DSnapshot,
  createDefaultSpriteSheet2DSnapshot,
  createDefaultTextField2DSnapshot,
  createDefaultTransform2DSnapshot,
  type Sprite2DSnapshot,
  type SpriteSheet2DSnapshot,
  type TextField2DSnapshot,
  type Transform2DSnapshot,
} from '../../core/UI2DTypes';
import type {
  BatchKeyframeInput,
  KeyframeRef,
} from '../../controllers/TimelineController';
import {
  LAYER_ORDER_2D_ACTION,
  type LayerOrder2DAction,
} from '../../core/commands/Reorder2DLayerCommand';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import {
  asString,
  asStringArray,
  asVec2,
  isFiniteNumber,
  isRecord,
  pickTypedPatch,
} from '../McpValidation';

const VALID_LAYER_ORDER_ACTIONS: LayerOrder2DAction[] = Object.values(LAYER_ORDER_2D_ACTION);
const VALID_SPRITE2D_PLAYBACK: string[] = ['play', 'pause', 'stop'];
const VALID_INTERPOLATIONS: Set<string> = new Set(Object.values(ANIMATION_INTERPOLATION));
const VALID_TANGENT_MODES: Set<string> = new Set(Object.values(TANGENT_MODE));
const VALID_EASING_PRESETS: EasingPreset[] = Object.values(EASING_PRESET);
const MAX_BATCH_KEYFRAMES = 200;
const KEYFRAME_TIME_EPSILON = 1e-4;

const DEFAULT_TRANSFORM2D_TEMPLATE = createDefaultTransform2DSnapshot();
const DEFAULT_SPRITE2D_TEMPLATE = createDefaultSprite2DSnapshot();
const DEFAULT_SPRITE_SHEET2D_TEMPLATE = createDefaultSpriteSheet2DSnapshot();
const DEFAULT_TEXT2D_TEMPLATE = createDefaultTextField2DSnapshot();

function parseKeyframeRefs(raw: unknown): KeyframeRef[] {
  if (!Array.isArray(raw)) return [];
  const out: KeyframeRef[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!isRecord(item)) continue;
    const trackId = asString(item.trackId);
    const keyframeId = asString(item.keyframeId);
    if (trackId && keyframeId) {
      out.push({ trackId, keyframeId });
    }
  }
  return out;
}

export function createUI2DTimelineMcpTools(host: McpToolHost): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'manage_ui2d',
      description:
        'Controls 2D UI Overlay (View2D): overlay visibility, Transform2D, Sprite2D, SpriteSheet2D, TextField2D, layer reordering, and 2D sprite-sheet playback.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'get_overlay',
              'set_overlay_visible',
              'set_transform',
              'set_sprite',
              'set_sprite_sheet',
              'set_text',
              'reorder',
              'playback',
            ],
            description: '2D UI action.',
          },
          visible: { type: 'boolean', description: 'Overlay visibility for set_overlay_visible.' },
          nodeId: { type: 'string', description: 'Target 2D node ID.' },
          nodeIds: {
            type: 'array',
            description: 'Optional target 2D node IDs for reorder.',
            items: { type: 'string' },
          },
          patch: {
            type: 'object',
            description:
              'Partial Transform2DSnapshot, Sprite2DSnapshot, SpriteSheet2DSnapshot, or TextField2DSnapshot.',
          },
          orderAction: {
            type: 'string',
            enum: VALID_LAYER_ORDER_ACTIONS,
            description: 'Layer reorder action for reorder.',
          },
          playbackAction: {
            type: 'string',
            enum: VALID_SPRITE2D_PLAYBACK,
            description: 'SpriteSheet2D playback action for playback.',
          },
        },
        required: ['action'],
      },
    },
    {
      name: 'manage_timeline',
      description:
        'Controls keyframe animation timeline: get_state, create_clip, delete_clip, set_active_clip, update_clip, set_auto_key, add_track, remove_track, upsert_keyframe, batch_upsert_keyframes, update_keyframe, remove_keyframes, apply_easing, or playback (play/pause/stop/seek).',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'get_state',
              'create_clip',
              'delete_clip',
              'set_active_clip',
              'update_clip',
              'set_auto_key',
              'add_track',
              'remove_track',
              'upsert_keyframe',
              'batch_upsert_keyframes',
              'update_keyframe',
              'remove_keyframes',
              'apply_easing',
              'playback',
            ],
            description: 'Timeline action.',
          },
          clipId: { type: 'string', description: 'Clip ID for set_active_clip or delete_clip.' },
          name: { type: 'string', description: 'Clip name for create_clip or update_clip.' },
          duration: { type: 'number', description: 'Clip duration in seconds for update_clip.' },
          fps: { type: 'number', description: 'Clip FPS (1..120) for update_clip.' },
          loop: { type: 'boolean', description: 'Clip loop flag for update_clip.' },
          autoKeyEnabled: { type: 'boolean', description: 'Auto-key toggle for set_auto_key.' },
          nodeId: { type: 'string', description: 'Target node ID for add_track or upsert_keyframe.' },
          property: {
            type: 'string',
            enum: Object.values(ANIMATION_PROPERTY),
            description: 'Animatable property path.',
          },
          trackId: { type: 'string', description: 'Track ID for remove_track or update_keyframe.' },
          keyframeId: { type: 'string', description: 'Keyframe ID for update_keyframe.' },
          time: { type: 'number', description: 'Time in seconds.' },
          value: { type: 'number', description: 'Keyframe numeric value.' },
          interpolation: {
            type: 'string',
            enum: Object.values(ANIMATION_INTERPOLATION),
            description: 'Keyframe interpolation mode.',
          },
          tangentMode: {
            type: 'string',
            enum: Object.values(TANGENT_MODE),
            description: 'Bezier tangent mode.',
          },
          inTangent: {
            type: 'array',
            description: '[dt, dv] incoming tangent for update_keyframe.',
            items: { type: 'number' },
          },
          outTangent: {
            type: 'array',
            description: '[dt, dv] outgoing tangent for update_keyframe.',
            items: { type: 'number' },
          },
          refs: {
            type: 'array',
            description: 'Array of { trackId, keyframeId } for remove_keyframes or apply_easing.',
          },
          keyframes: {
            type: 'array',
            description:
              'Array of { nodeId, property, time, value?, interpolation?, easingPreset? } (max 200) for batch_upsert_keyframes (single Undo step).',
            items: { type: 'object' },
          },
          easingPreset: {
            type: 'string',
            enum: VALID_EASING_PRESETS,
            description: 'Easing preset for apply_easing.',
          },
          playbackAction: {
            type: 'string',
            enum: ['play', 'pause', 'stop', 'seek'],
            description: 'Playback action for playback.',
          },
        },
        required: ['action'],
      },
    },
  ];

  const handlers: Record<
    string,
    (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>
  > = {
    manage_ui2d: (args) => {
      const action = asString(args.action);
      if (action === 'get_overlay') {
        return {
          ok: true,
          data: { visible: host.getUI2DOverlayVisible?.() ?? true },
        };
      }
      if (action === 'set_overlay_visible') {
        if (typeof args.visible !== 'boolean' || !host.setUI2DOverlayVisible) {
          return { ok: false, error: 'visible (boolean) is required.' };
        }
        host.setUI2DOverlayVisible(args.visible);
        return { ok: true, data: { visible: args.visible } };
      }
      if (action === 'reorder') {
        const orderAction = asString(args.orderAction) as LayerOrder2DAction | null;
        if (!orderAction || !VALID_LAYER_ORDER_ACTIONS.includes(orderAction) || !host.reorder2DNodes) {
          return {
            ok: false,
            error: `orderAction must be one of: ${VALID_LAYER_ORDER_ACTIONS.join(', ')}`,
          };
        }
        const ids = asStringArray(args.nodeIds);
        const single = asString(args.nodeId);
        const targets = ids.length > 0 ? ids : single ? [single] : undefined;
        const ok = host.reorder2DNodes(orderAction, targets);
        return ok
          ? { ok: true, data: { orderAction, targetIds: targets ?? host.getSelectedIds() } }
          : { ok: false, error: 'Failed to reorder 2D nodes.' };
      }

      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };

      if (action === 'playback') {
        const pb = asString(args.playbackAction);
        if (!pb || !VALID_SPRITE2D_PLAYBACK.includes(pb) || !host.controlSpriteSheet2DPlayback) {
          return { ok: false, error: 'playbackAction must be play, pause, or stop.' };
        }
        const ok = host.controlSpriteSheet2DPlayback(nodeId, pb as 'play' | 'pause' | 'stop');
        return ok
          ? { ok: true, data: { nodeId, playbackAction: pb } }
          : { ok: false, error: `Failed to control SpriteSheet2D playback on "${nodeId}".` };
      }

      if (!isRecord(args.patch)) {
        return { ok: false, error: 'patch object is required.' };
      }

      if (action === 'set_transform') {
        if (!host.setTransform2DState) {
          return { ok: false, error: 'setTransform2DState is not available.' };
        }
        const safePatch: Partial<Transform2DSnapshot> = pickTypedPatch(
          args.patch,
          DEFAULT_TRANSFORM2D_TEMPLATE
        );
        const ok = host.setTransform2DState(nodeId, safePatch);
        return ok
          ? { ok: true, data: { nodeId, transform2D: host.getTransform2DState?.(nodeId) ?? safePatch } }
          : { ok: false, error: `Failed to update Transform2D on "${nodeId}".` };
      }
      if (action === 'set_sprite') {
        if (!host.setSprite2DState) {
          return { ok: false, error: 'setSprite2DState is not available.' };
        }
        const safePatch: Partial<Sprite2DSnapshot> = pickTypedPatch(
          args.patch,
          DEFAULT_SPRITE2D_TEMPLATE
        );
        const ok = host.setSprite2DState(nodeId, safePatch);
        return ok
          ? { ok: true, data: { nodeId, sprite2D: host.getSprite2DState?.(nodeId) ?? safePatch } }
          : { ok: false, error: `Failed to update Sprite2D on "${nodeId}".` };
      }
      if (action === 'set_sprite_sheet') {
        if (!host.setSpriteSheet2DState) {
          return { ok: false, error: 'setSpriteSheet2DState is not available.' };
        }
        const safePatch: Partial<SpriteSheet2DSnapshot> = pickTypedPatch(
          args.patch,
          DEFAULT_SPRITE_SHEET2D_TEMPLATE
        );
        const ok = host.setSpriteSheet2DState(nodeId, safePatch);
        return ok
          ? { ok: true, data: { nodeId, spriteSheet2D: host.getSpriteSheet2DState?.(nodeId) ?? safePatch } }
          : { ok: false, error: `Failed to update SpriteSheet2D on "${nodeId}".` };
      }
      if (action === 'set_text') {
        if (!host.setTextField2DState) {
          return { ok: false, error: 'setTextField2DState is not available.' };
        }
        const safePatch: Partial<TextField2DSnapshot> = pickTypedPatch(
          args.patch,
          DEFAULT_TEXT2D_TEMPLATE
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
        const ok = host.setTextField2DState(nodeId, safePatch);
        return ok
          ? { ok: true, data: { nodeId, textField2D: host.getTextField2DState?.(nodeId) ?? safePatch } }
          : { ok: false, error: `Failed to update TextField2D on "${nodeId}".` };
      }

      return {
        ok: false,
        error:
          'action must be one of: get_overlay, set_overlay_visible, set_transform, set_sprite, set_sprite_sheet, set_text, reorder, playback.',
      };
    },

    manage_timeline: (args) => {
      const timeline = host.timeline;
      if (!timeline) return { ok: false, error: 'Timeline controller is not available.' };
      const action = asString(args.action);

      if (action === 'get_state') {
        return {
          ok: true,
          data: {
            activeClipId: timeline.getActiveClipId(),
            currentTime: timeline.getCurrentTime(),
            isPlaying: timeline.isPlaying(),
            autoKeyEnabled: timeline.getAutoKeyEnabled(),
            clips: timeline.getClips(),
          },
        };
      }
      if (action === 'create_clip') {
        const clipId = timeline.createClip(asString(args.name) ?? undefined);
        return { ok: true, data: { clipId, activeClipId: timeline.getActiveClipId() } };
      }
      if (action === 'delete_clip') {
        const clipId = asString(args.clipId);
        if (!clipId) return { ok: false, error: 'clipId is required.' };
        if (!timeline.deleteClip) {
          return { ok: false, error: 'deleteClip is not available.' };
        }
        const ok = timeline.deleteClip(clipId);
        return ok
          ? { ok: true, data: { deletedClipId: clipId, activeClipId: timeline.getActiveClipId() } }
          : { ok: false, error: `Cannot delete clip "${clipId}" (not found or last remaining clip).` };
      }
      if (action === 'set_active_clip') {
        const clipId = asString(args.clipId);
        if (!clipId) return { ok: false, error: 'clipId is required.' };
        const ok = timeline.setActiveClip(clipId);
        return ok
          ? { ok: true, data: { activeClipId: clipId } }
          : { ok: false, error: `Clip "${clipId}" not found or already active.` };
      }
      if (action === 'update_clip') {
        const patch: { name?: string; duration?: number; fps?: number; loop?: boolean } = {};
        const name = asString(args.name);
        if (name) patch.name = name;
        if (isFiniteNumber(args.duration)) patch.duration = args.duration;
        if (isFiniteNumber(args.fps)) patch.fps = args.fps;
        if (typeof args.loop === 'boolean') patch.loop = args.loop;
        const ok = timeline.updateClipMeta(patch);
        return ok
          ? { ok: true, data: { activeClipId: timeline.getActiveClipId(), patch } }
          : { ok: false, error: 'Failed to update active clip metadata.' };
      }
      if (action === 'set_auto_key') {
        if (typeof args.autoKeyEnabled !== 'boolean') {
          return { ok: false, error: 'autoKeyEnabled (boolean) is required.' };
        }
        timeline.setAutoKeyEnabled(args.autoKeyEnabled);
        return { ok: true, data: { autoKeyEnabled: timeline.getAutoKeyEnabled() } };
      }
      if (action === 'add_track') {
        const nodeId = asString(args.nodeId);
        const prop = asString(args.property);
        if (!nodeId || !prop || !isValidAnimationProperty(prop)) {
          return { ok: false, error: 'Valid nodeId and property path are required.' };
        }
        const trackId = timeline.addTrack(nodeId, prop);
        return trackId
          ? { ok: true, data: { trackId, nodeId, property: prop } }
          : { ok: false, error: 'Failed to add animation track.' };
      }
      if (action === 'remove_track') {
        const trackId = asString(args.trackId);
        if (!trackId) return { ok: false, error: 'trackId is required.' };
        const ok = timeline.removeTrack(trackId);
        return ok
          ? { ok: true, data: { removedTrackId: trackId } }
          : { ok: false, error: `Track "${trackId}" not found.` };
      }
      if (action === 'upsert_keyframe') {
        const nodeId = asString(args.nodeId);
        const prop = asString(args.property);
        if (!nodeId || !prop || !isValidAnimationProperty(prop) || !isFiniteNumber(args.time)) {
          return { ok: false, error: 'nodeId, valid property, and finite time are required.' };
        }
        const safeTime = Math.max(0, args.time);
        const val = isFiniteNumber(args.value) ? args.value : undefined;
        const ok = timeline.upsertKeyframe(nodeId, prop, safeTime, val);
        if (!ok) return { ok: false, error: 'Failed to upsert keyframe.' };
        const activeClip = timeline
          .getClips()
          .find((c) => c.id === timeline.getActiveClipId());
        const track = activeClip?.tracks.find((t) => t.nodeId === nodeId && t.property === prop);
        const kf = track?.keyframes.find((k) => Math.abs(k.time - safeTime) <= KEYFRAME_TIME_EPSILON);
        return {
          ok: true,
          data: {
            nodeId,
            property: prop,
            time: safeTime,
            value: kf?.value ?? val ?? null,
            trackId: track?.id ?? null,
            keyframeId: kf?.id ?? null,
          },
        };
      }
      if (action === 'batch_upsert_keyframes') {
        if (!Array.isArray(args.keyframes) || args.keyframes.length === 0) {
          return { ok: false, error: 'keyframes (non-empty array) is required.' };
        }
        if (args.keyframes.length > MAX_BATCH_KEYFRAMES) {
          return {
            ok: false,
            error: `keyframes length (${args.keyframes.length}) exceeds maximum limit of ${MAX_BATCH_KEYFRAMES}.`,
          };
        }
        const entries: BatchKeyframeInput[] = [];
        const errors: Array<{ index: number; error: string }> = [];
        for (let i = 0; i < args.keyframes.length; i += 1) {
          const raw = args.keyframes[i];
          if (!isRecord(raw)) {
            errors.push({ index: i, error: 'Keyframe entry must be an object.' });
            continue;
          }
          const nodeId = asString(raw.nodeId);
          const prop = asString(raw.property);
          if (!nodeId || !prop || !isValidAnimationProperty(prop) || !isFiniteNumber(raw.time)) {
            errors.push({ index: i, error: 'nodeId, valid property, and finite time are required.' });
            continue;
          }
          const entry: BatchKeyframeInput = {
            nodeId,
            property: prop,
            time: Math.max(0, raw.time),
          };
          if (isFiniteNumber(raw.value)) entry.value = raw.value;
          const interp = asString(raw.interpolation);
          if (interp && VALID_INTERPOLATIONS.has(interp)) {
            entry.interpolation = interp as AnimationInterpolation;
          }
          const preset = asString(raw.easingPreset) as EasingPreset | null;
          if (preset && VALID_EASING_PRESETS.includes(preset)) {
            entry.easingPreset = preset;
          }
          entries.push(entry);
        }
        if (entries.length === 0) {
          return {
            ok: false,
            error: errors[0]?.error ?? 'No valid keyframes provided.',
            data: { keyframes: [], errors, count: 0, errorCount: errors.length },
          };
        }
        if (timeline.upsertKeyframesMulti) {
          const results = timeline.upsertKeyframesMulti(entries);
          if (results.length === 0) {
            return {
              ok: false,
              error: 'Failed to batch-upsert keyframes.',
              data: { keyframes: [], errors, count: 0, errorCount: errors.length },
            };
          }
          return {
            ok: true,
            data: {
              keyframes: results,
              errors,
              count: results.length,
              errorCount: errors.length,
            },
          };
        }
        let appliedCount = 0;
        for (let i = 0; i < entries.length; i += 1) {
          const e = entries[i];
          if (timeline.upsertKeyframe(e.nodeId, e.property, e.time, e.value)) {
            appliedCount += 1;
          }
        }
        return appliedCount > 0
          ? { ok: true, data: { count: appliedCount, errors, errorCount: errors.length } }
          : { ok: false, error: 'Failed to batch-upsert keyframes.' };
      }
      if (action === 'update_keyframe') {
        const trackId = asString(args.trackId);
        const keyframeId = asString(args.keyframeId);
        if (!trackId || !keyframeId) {
          return { ok: false, error: 'trackId and keyframeId are required.' };
        }
        const patch: {
          time?: number;
          value?: number;
          interpolation?: AnimationInterpolation;
          tangentMode?: TangentMode;
          inTangent?: [number, number];
          outTangent?: [number, number];
        } = {};
        if (isFiniteNumber(args.time)) patch.time = Math.max(0, args.time);
        if (isFiniteNumber(args.value)) patch.value = args.value;
        const interp = asString(args.interpolation);
        if (interp && VALID_INTERPOLATIONS.has(interp)) {
          patch.interpolation = interp as AnimationInterpolation;
        }
        const tMode = asString(args.tangentMode);
        if (tMode && VALID_TANGENT_MODES.has(tMode)) {
          patch.tangentMode = tMode as TangentMode;
        }
        const inT = asVec2(args.inTangent);
        if (inT) patch.inTangent = inT;
        const outT = asVec2(args.outTangent);
        if (outT) patch.outTangent = outT;
        const ok = timeline.updateKeyframeProps(trackId, keyframeId, patch);
        return ok
          ? { ok: true, data: { trackId, keyframeId, patch } }
          : { ok: false, error: 'Failed to update keyframe properties.' };
      }
      if (action === 'remove_keyframes') {
        const refs = parseKeyframeRefs(args.refs);
        if (refs.length === 0) return { ok: false, error: 'refs (array of {trackId, keyframeId}) is required.' };
        const ok = timeline.removeKeyframes(refs);
        return ok
          ? { ok: true, data: { removedCount: refs.length } }
          : { ok: false, error: 'Failed to remove keyframes.' };
      }
      if (action === 'apply_easing') {
        const refs = parseKeyframeRefs(args.refs);
        const preset = asString(args.easingPreset) as EasingPreset | null;
        if (refs.length === 0 || !preset || !VALID_EASING_PRESETS.includes(preset)) {
          return {
            ok: false,
            error: `refs and valid easingPreset (${VALID_EASING_PRESETS.join(', ')}) are required.`,
          };
        }
        const ok = timeline.applyEasingPreset(refs, preset);
        return ok
          ? { ok: true, data: { easingPreset: preset, count: refs.length } }
          : { ok: false, error: 'Failed to apply easing preset.' };
      }
      if (action === 'playback') {
        const pb = asString(args.playbackAction);
        if (pb === 'play') {
          timeline.play();
        } else if (pb === 'pause') {
          timeline.pause();
        } else if (pb === 'stop') {
          timeline.stop();
        } else if (pb === 'seek') {
          if (!isFiniteNumber(args.time)) {
            return { ok: false, error: 'time (number) is required for seek.' };
          }
          timeline.seek(Math.max(0, args.time));
        } else {
          return { ok: false, error: 'playbackAction must be play, pause, stop, or seek.' };
        }
        return {
          ok: true,
          data: {
            playbackAction: pb,
            currentTime: timeline.getCurrentTime(),
            isPlaying: timeline.isPlaying(),
          },
        };
      }

      return {
        ok: false,
        error:
          'action must be one of: get_state, create_clip, delete_clip, set_active_clip, update_clip, set_auto_key, add_track, remove_track, upsert_keyframe, batch_upsert_keyframes, update_keyframe, remove_keyframes, apply_easing, playback.',
      };
    },
  };

  return { declarations, handlers };
}
