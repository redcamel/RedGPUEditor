import { ENVIRONMENT_PRESETS } from '../../core/EnvironmentPresets';
import {
  SHADOW_MAP_SIZES,
  SKY_MODE,
  TONE_MAPPING_MODES,
  createDefaultEnvironmentSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type ShadowMapSize,
  type SkyMode,
  type ToneMappingModeValue,
} from '../../core/LookDevTypes';
import {
  GENERAL_POST_EFFECT_KIND,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamValue,
} from '../../core/PostEffectCatalog';
import {
  AA_MODE,
  createDefaultPostEffectSnapshot,
  type AAMode,
  type PostEffectSnapshot,
} from '../../core/RenderDiagnosticsTypes';
import { RENDERING_PRESETS } from '../../core/RenderingPresets';
import type { WindSnapshot } from '../../core/RuntimeSimulationTypes';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import {
  asHexColor,
  asString,
  isFiniteNumber,
  isRecord,
  pickTypedPatch,
} from '../McpValidation';

const VALID_GENERAL_POST_EFFECT_KINDS: GeneralPostEffectKind[] = Object.values(
  GENERAL_POST_EFFECT_KIND
);
const VALID_SKY_MODES: Set<string> = new Set(Object.values(SKY_MODE));
const VALID_TONE_MAPPINGS: Set<string> = new Set(Object.values(TONE_MAPPING_MODES));
const VALID_AA_MODES: Set<string> = new Set(Object.values(AA_MODE));
const VALID_SHADOW_MAP_SIZES: Set<number> = new Set(SHADOW_MAP_SIZES);

const DEFAULT_ENV_TEMPLATE = createDefaultEnvironmentSnapshot();
const DEFAULT_POST_TEMPLATE = createDefaultPostEffectSnapshot();

export function createLookDevEnvMcpTools(host: McpToolHost): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'set_light',
      description:
        'Updates properties of a Directional, Point, or Spot light node (including enableDebugger).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target light node ID.' },
          colorHex: { type: 'string', description: 'Light color hex, e.g. "#fff3e0".' },
          intensity: {
            type: 'number',
            description:
              'Light intensity >= 0. Physical units: DirectionalLight uses Lux (daylight 55,000..100,000, overcast 15,000..30,000); Point/Spot lights use Lumen (500..5,000).',
          },
          radius: { type: 'number', description: 'Attenuation radius (Point/Spot).' },
          elevation: { type: 'number', description: 'Sun elevation angle in degrees (Directional).' },
          azimuth: { type: 'number', description: 'Sun azimuth angle in degrees (Directional).' },
          innerCutoff: { type: 'number', description: 'Spot inner cone angle in degrees.' },
          outerCutoff: { type: 'number', description: 'Spot outer cone angle in degrees.' },
          enableDebugger: { type: 'boolean', description: 'Show light helper visualizer.' },
        },
        required: ['nodeId'],
      },
    },
    {
      name: 'apply_environment',
      description:
        'Applies a built-in Environment preset, binds an HDR environment asset (hdrAssetId), or patches any of the 32 EnvironmentSnapshot properties (skyMode, IBL, SkyBox, Clouds/Atmosphere, ToneMapping, Ambient, Shadows).',
      parameters: {
        type: 'object',
        properties: {
          presetId: { type: 'string', description: 'Environment preset ID from list_presets.' },
          hdrAssetId: {
            type: 'string',
            description: 'HDR asset ID from list_assets (or null to clear HDR).',
          },
          backgroundColorHex: { type: 'string', description: 'Solid background hex.' },
          useSkyAtmosphere: { type: 'boolean', description: 'Enable procedural sky atmosphere.' },
          ambientLux: { type: 'number', description: 'Ambient light lux >= 0.' },
          patch: {
            type: 'object',
            description: 'Optional partial EnvironmentSnapshot patch for full control.',
          },
        },
      },
    },
    {
      name: 'apply_rendering',
      description:
        'Applies a built-in Rendering look preset or patches any PostEffectSnapshot property (AA, AutoExposure, Bloom, SSAO, SSR, DOF, Fog, HeightFog, LensFlare, LensDistortion, Vignetting, ChromaticAberration, FilmGrain).',
      parameters: {
        type: 'object',
        properties: {
          presetId: { type: 'string', description: 'Rendering preset ID from list_presets.' },
          bloomEnabled: { type: 'boolean', description: 'Enable Bloom post effect.' },
          bloomStrength: { type: 'number', description: 'Bloom intensity >= 0.' },
          ssaoEnabled: { type: 'boolean', description: 'Enable SSAO.' },
          ssrEnabled: { type: 'boolean', description: 'Enable SSR.' },
          vignetteEnabled: { type: 'boolean', description: 'Enable Vignette.' },
          exposureCompensation: { type: 'number', description: 'Auto-exposure EV compensation.' },
          patch: {
            type: 'object',
            description: 'Optional partial PostEffectSnapshot patch for all 70+ rendering settings.',
          },
        },
      },
    },
    {
      name: 'manage_post_effect',
      description:
        'Manages the general post-effect stack (17 effect kinds: adjustments, blurs, filters): list, add, remove, toggle, set_param, move, or reset.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'add', 'remove', 'toggle', 'set_param', 'move', 'reset'],
            description: 'Post-effect stack action.',
          },
          kind: {
            type: 'string',
            enum: VALID_GENERAL_POST_EFFECT_KINDS,
            description: 'Effect kind for add.',
          },
          effectId: { type: 'string', description: 'Target general effect entry ID.' },
          enabled: { type: 'boolean', description: 'Enable/disable flag for toggle.' },
          key: { type: 'string', description: 'Parameter key for set_param.' },
          value: { type: 'object', description: 'Parameter value (number, boolean, or string).' },
          direction: { type: 'number', description: 'Move direction: -1 (up) or 1 (down).' },
        },
        required: ['action'],
      },
    },
    {
      name: 'set_wind',
      description: 'Reads or updates scene wind simulation (enabled, directionAngle, speed, strength).',
      parameters: {
        type: 'object',
        properties: {
          enabled: { type: 'boolean', description: 'Enable wind simulation.' },
          directionAngle: { type: 'number', description: 'Wind direction angle in degrees.' },
          speed: { type: 'number', description: 'Wind speed >= 0.' },
          strength: { type: 'number', description: 'Wind strength >= 0.' },
        },
      },
    },
  ];

  const handlers: Record<
    string,
    (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>
  > = {
    set_light: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      if (!host.getLightState(nodeId)) {
        return { ok: false, error: `Light node "${nodeId}" not found.` };
      }
      const patch: Partial<LightSnapshot> = {};
      const hex = asHexColor(args.colorHex);
      if (hex) patch.colorHex = hex;
      if (isFiniteNumber(args.intensity)) patch.intensity = Math.max(0, args.intensity);
      if (isFiniteNumber(args.radius)) patch.radius = Math.max(0.1, args.radius);
      if (isFiniteNumber(args.elevation)) patch.elevation = args.elevation;
      if (isFiniteNumber(args.azimuth)) patch.azimuth = args.azimuth;
      if (isFiniteNumber(args.innerCutoff)) patch.innerCutoff = args.innerCutoff;
      if (isFiniteNumber(args.outerCutoff)) patch.outerCutoff = args.outerCutoff;
      if (typeof args.enableDebugger === 'boolean') patch.enableDebugger = args.enableDebugger;

      const ok = host.setLightState(nodeId, patch);
      return ok
        ? { ok: true, data: { nodeId, light: host.getLightState(nodeId) } }
        : { ok: false, error: `Failed to update light "${nodeId}".` };
    },

    apply_environment: (args) => {
      const presetId = asString(args.presetId);
      if (presetId) {
        const ok = host.applyEnvironmentPreset(presetId);
        if (!ok) {
          return {
            ok: false,
            error: `Unknown environment preset "${presetId}". Available: ${ENVIRONMENT_PRESETS.map((p) => p.id).join(', ')}`,
          };
        }
        return { ok: true, data: { presetId, environment: host.getEnvironmentState() } };
      }

      if (args.hdrAssetId !== undefined) {
        if (!host.applyEnvironmentAsset) {
          return { ok: false, error: 'applyEnvironmentAsset is not available.' };
        }
        const hdrId = args.hdrAssetId === null ? null : asString(args.hdrAssetId);
        const ok = host.applyEnvironmentAsset(hdrId);
        if (!ok) return { ok: false, error: `Failed to apply HDR environment asset "${hdrId}".` };
      }

      const patch: Partial<EnvironmentSnapshot> = isRecord(args.patch)
        ? pickTypedPatch(args.patch, DEFAULT_ENV_TEMPLATE)
        : {};
      if (patch.skyMode !== undefined && !VALID_SKY_MODES.has(patch.skyMode)) {
        delete patch.skyMode;
      }
      if (patch.toneMappingMode !== undefined && !VALID_TONE_MAPPINGS.has(patch.toneMappingMode)) {
        delete patch.toneMappingMode;
      }
      if (
        patch.shadowMapSize !== undefined &&
        !VALID_SHADOW_MAP_SIZES.has(patch.shadowMapSize as number)
      ) {
        delete patch.shadowMapSize;
      } else if (patch.shadowMapSize !== undefined) {
        patch.shadowMapSize = patch.shadowMapSize as ShadowMapSize;
      }
      if (patch.skyMode !== undefined) patch.skyMode = patch.skyMode as SkyMode;
      if (patch.toneMappingMode !== undefined) {
        patch.toneMappingMode = patch.toneMappingMode as ToneMappingModeValue;
      }

      const bgHex = asHexColor(args.backgroundColorHex);
      if (bgHex) patch.backgroundHex = bgHex;
      if (typeof args.useSkyAtmosphere === 'boolean') patch.useSkyAtmosphere = args.useSkyAtmosphere;
      if (isFiniteNumber(args.ambientLux)) patch.ambientLux = Math.max(0, args.ambientLux);

      if (Object.keys(patch).length > 0) {
        const ok = host.setEnvironmentState(patch);
        if (!ok) return { ok: false, error: 'Failed to update environment state.' };
      }
      return { ok: true, data: { environment: host.getEnvironmentState() } };
    },

    apply_rendering: (args) => {
      const presetId = asString(args.presetId);
      if (presetId) {
        const ok = host.applyRenderingPreset(presetId);
        if (!ok) {
          return {
            ok: false,
            error: `Unknown rendering preset "${presetId}". Available: ${RENDERING_PRESETS.map((p) => p.id).join(', ')}`,
          };
        }
        return { ok: true, data: { presetId, postEffect: host.getPostEffectState() } };
      }

      const patch: Partial<PostEffectSnapshot> = isRecord(args.patch)
        ? pickTypedPatch(args.patch, DEFAULT_POST_TEMPLATE)
        : {};
      if (patch.aaMode !== undefined && !VALID_AA_MODES.has(patch.aaMode)) {
        delete patch.aaMode;
      } else if (patch.aaMode !== undefined) {
        patch.aaMode = patch.aaMode as AAMode;
      }
      delete patch.generalEffects;

      if (typeof args.bloomEnabled === 'boolean') patch.useBloom = args.bloomEnabled;
      if (isFiniteNumber(args.bloomStrength)) patch.bloomIntensity = Math.max(0, args.bloomStrength);
      if (typeof args.ssaoEnabled === 'boolean') patch.useSSAO = args.ssaoEnabled;
      if (typeof args.ssrEnabled === 'boolean') patch.useSSR = args.ssrEnabled;
      if (typeof args.vignetteEnabled === 'boolean') patch.useVignetting = args.vignetteEnabled;
      if (isFiniteNumber(args.exposureCompensation)) {
        patch.autoExposureCompensation = args.exposureCompensation;
      }

      const ok = host.setPostEffectState(patch);
      return ok
        ? { ok: true, data: { postEffect: host.getPostEffectState() } }
        : { ok: false, error: 'Failed to update rendering state.' };
    },

    manage_post_effect: (args) => {
      const action = asString(args.action);
      if (action === 'list') {
        return { ok: true, data: { generalEffects: host.getPostEffectState().generalEffects } };
      }
      if (action === 'add') {
        const kind = asString(args.kind) as GeneralPostEffectKind | null;
        if (!kind || !VALID_GENERAL_POST_EFFECT_KINDS.includes(kind)) {
          return {
            ok: false,
            error: `Invalid effect kind. Allowed: ${VALID_GENERAL_POST_EFFECT_KINDS.join(', ')}`,
          };
        }
        if (!host.addGeneralPostEffect) {
          return { ok: false, error: 'addGeneralPostEffect is not available.' };
        }
        const effectId = host.addGeneralPostEffect(kind);
        return {
          ok: true,
          data: { effectId, kind, generalEffects: host.getPostEffectState().generalEffects },
        };
      }
      const effectId = asString(args.effectId);
      if (!effectId) return { ok: false, error: 'effectId is required.' };
      if (action === 'remove') {
        const ok = host.removeGeneralPostEffect?.(effectId) ?? false;
        return ok
          ? { ok: true, data: { removedId: effectId } }
          : { ok: false, error: `Failed to remove post effect "${effectId}".` };
      }
      if (action === 'toggle') {
        if (typeof args.enabled !== 'boolean') {
          return { ok: false, error: 'enabled (boolean) is required for toggle.' };
        }
        const ok = host.toggleGeneralPostEffect?.(effectId, args.enabled) ?? false;
        return ok
          ? { ok: true, data: { effectId, enabled: args.enabled } }
          : { ok: false, error: `Failed to toggle post effect "${effectId}".` };
      }
      if (action === 'set_param') {
        const key = asString(args.key);
        const val = args.value;
        const valid =
          typeof val === 'boolean' || typeof val === 'string' || isFiniteNumber(val);
        if (!key || !valid) {
          return { ok: false, error: 'key and number/boolean/string value are required.' };
        }
        const ok =
          host.updateGeneralPostEffectParam?.(
            effectId,
            key,
            val as GeneralPostEffectParamValue
          ) ?? false;
        return ok
          ? { ok: true, data: { effectId, key, value: val } }
          : { ok: false, error: `Failed to update param "${key}" on "${effectId}".` };
      }
      if (action === 'move') {
        const dir = args.direction === -1 ? -1 : args.direction === 1 ? 1 : null;
        if (!dir) return { ok: false, error: 'direction must be -1 or 1.' };
        const ok = host.moveGeneralPostEffect?.(effectId, dir) ?? false;
        return ok
          ? { ok: true, data: { effectId, direction: dir } }
          : { ok: false, error: `Failed to move post effect "${effectId}".` };
      }
      if (action === 'reset') {
        const ok = host.resetGeneralPostEffect?.(effectId) ?? false;
        return ok
          ? { ok: true, data: { effectId, reset: true } }
          : { ok: false, error: `Failed to reset post effect "${effectId}".` };
      }
      return {
        ok: false,
        error: 'action must be one of: list, add, remove, toggle, set_param, move, reset.',
      };
    },

    set_wind: (args) => {
      if (!host.getWindState || !host.setWindState) {
        return { ok: false, error: 'Wind controls are not available.' };
      }
      const patch: Partial<WindSnapshot> = {};
      if (typeof args.enabled === 'boolean') patch.enabled = args.enabled;
      if (isFiniteNumber(args.directionAngle)) patch.directionAngle = args.directionAngle;
      if (isFiniteNumber(args.speed)) patch.speed = Math.max(0, args.speed);
      if (isFiniteNumber(args.strength)) patch.strength = Math.max(0, args.strength);
      if (Object.keys(patch).length > 0) {
        const ok = host.setWindState(patch);
        if (!ok) return { ok: false, error: 'Failed to update wind state.' };
      }
      return { ok: true, data: { wind: host.getWindState() } };
    },
  };

  return { declarations, handlers };
}
