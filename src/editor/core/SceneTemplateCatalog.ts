import { TONE_MAPPING_MODES, type ToneMappingModeValue } from './LookDevTypes';
import { AA_MODE, type AAMode } from './RenderDiagnosticsTypes';

export const DEFAULT_SCENE_NAME = 'Untitled Scene';

export const SCENE_TEMPLATE_ID = Object.freeze({
  EMPTY_3D: 'empty-3d',
  PRODUCT_STUDIO: 'product-studio',
  OUTDOOR_DAYLIGHT: 'outdoor-daylight',
} as const);

export type SceneTemplateId = (typeof SCENE_TEMPLATE_ID)[keyof typeof SCENE_TEMPLATE_ID];

export interface SceneTemplateDefinition {
  id: SceneTemplateId;
  label: string;
  description: string;
  defaultEnvironmentPresetId: string;
  defaultRenderingPresetId: string;
  defaultToneMappingMode: ToneMappingModeValue;
  defaultAAMode: AAMode;
  defaultIncludeGroundPlane: boolean;
  includeStudioThreePointRig: boolean;
}

export const SCENE_TEMPLATES: SceneTemplateDefinition[] = [
  {
    id: SCENE_TEMPLATE_ID.EMPTY_3D,
    label: 'Empty 3D',
    description: 'Clean blank scene with a single neutral directional light.',
    defaultEnvironmentPresetId: 'neutral',
    defaultRenderingPresetId: 'clean-neutral',
    defaultToneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
    defaultAAMode: AA_MODE.MSAA,
    defaultIncludeGroundPlane: false,
    includeStudioThreePointRig: false,
  },
  {
    id: SCENE_TEMPLATE_ID.PRODUCT_STUDIO,
    label: 'Product Studio',
    description: 'Three-point studio lighting (key, fill, rim) with matte ground stage.',
    defaultEnvironmentPresetId: 'studio-bright',
    defaultRenderingPresetId: 'studio-lookdev',
    defaultToneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
    defaultAAMode: AA_MODE.MSAA,
    defaultIncludeGroundPlane: true,
    includeStudioThreePointRig: true,
  },
  {
    id: SCENE_TEMPLATE_ID.OUTDOOR_DAYLIGHT,
    label: 'Outdoor Daylight',
    description: 'SkyAtmosphere sunlight with shadow-receiving ground plane.',
    defaultEnvironmentPresetId: 'outdoor-day',
    defaultRenderingPresetId: 'clean-neutral',
    defaultToneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
    defaultAAMode: AA_MODE.TAA,
    defaultIncludeGroundPlane: true,
    includeStudioThreePointRig: false,
  },
];

export interface NewSceneOptions {
  sceneName: string;
  templateId: SceneTemplateId;
  environmentPresetId: string;
  renderingPresetId: string;
  toneMappingMode: ToneMappingModeValue;
  aaMode: AAMode;
  includeGroundPlane: boolean;
}

const VALID_TONE_MAPPING_MODES = new Set<string>(Object.values(TONE_MAPPING_MODES));
const VALID_AA_MODES = new Set<string>(Object.values(AA_MODE));

function isToneMappingMode(value: unknown): value is ToneMappingModeValue {
  return typeof value === 'string' && VALID_TONE_MAPPING_MODES.has(value);
}

function isAAMode(value: unknown): value is AAMode {
  return typeof value === 'string' && VALID_AA_MODES.has(value);
}

export function getSceneTemplateById(id: string | null | undefined): SceneTemplateDefinition {
  if (id) {
    for (let i = 0; i < SCENE_TEMPLATES.length; i += 1) {
      if (SCENE_TEMPLATES[i].id === id) return SCENE_TEMPLATES[i];
    }
  }
  return SCENE_TEMPLATES[0];
}

export function normalizeSceneName(raw: string | null | undefined): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return trimmed.length > 0 ? trimmed : DEFAULT_SCENE_NAME;
}

export function sanitizeSceneFilename(sceneName: string | null | undefined): string {
  const normalized = normalizeSceneName(sceneName);
  const cleaned = normalized
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 64);
  return cleaned.length > 0 ? cleaned : 'scene';
}

export function resolveNewSceneOptions(partial?: Partial<NewSceneOptions>): NewSceneOptions {
  const template = getSceneTemplateById(partial?.templateId);
  return {
    sceneName: normalizeSceneName(partial?.sceneName),
    templateId: template.id,
    environmentPresetId:
      typeof partial?.environmentPresetId === 'string' && partial.environmentPresetId.trim()
        ? partial.environmentPresetId.trim()
        : template.defaultEnvironmentPresetId,
    renderingPresetId:
      typeof partial?.renderingPresetId === 'string' && partial.renderingPresetId.trim()
        ? partial.renderingPresetId.trim()
        : template.defaultRenderingPresetId,
    toneMappingMode: isToneMappingMode(partial?.toneMappingMode)
      ? partial.toneMappingMode
      : template.defaultToneMappingMode,
    aaMode: isAAMode(partial?.aaMode) ? partial.aaMode : template.defaultAAMode,
    includeGroundPlane:
      typeof partial?.includeGroundPlane === 'boolean'
        ? partial.includeGroundPlane
        : template.defaultIncludeGroundPlane,
  };
}
