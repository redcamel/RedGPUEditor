import { TONE_MAPPING_MODES, type ToneMappingModeValue } from './LookDevTypes';
import { AA_MODE, type AAMode } from './RenderDiagnosticsTypes';

export const DEFAULT_SCENE_NAME = 'Untitled Scene';

export const SCENE_TEMPLATE_ID = Object.freeze({
  STUDIO_SHOWCASE: 'studio-showcase',
  EMPTY_3D: 'empty-3d',
  PRODUCT_TURNTABLE: 'product-turntable',
  OUTDOOR_DAYLIGHT: 'outdoor-daylight',
  UI_2D_OVERLAY: 'ui-2d-overlay',
  ANIMATION_STARTER: 'animation-starter',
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
  includeSampleBox: boolean;
  includeRimLight: boolean;
  includeUI2DStarter: boolean;
  includeStarterAnimation: boolean;
}

export const SCENE_TEMPLATES: SceneTemplateDefinition[] = [
  {
    id: SCENE_TEMPLATE_ID.STUDIO_SHOWCASE,
    label: 'Studio Showcase',
    description: 'Directional light and a starter cube in a dark studio.',
    defaultEnvironmentPresetId: 'studio',
    defaultRenderingPresetId: 'studio-lookdev',
    defaultToneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
    defaultAAMode: AA_MODE.MSAA,
    defaultIncludeGroundPlane: false,
    includeSampleBox: true,
    includeRimLight: false,
    includeUI2DStarter: false,
    includeStarterAnimation: false,
  },
  {
    id: SCENE_TEMPLATE_ID.EMPTY_3D,
    label: 'Empty 3D',
    description: 'Clean blank scene with a single neutral directional light.',
    defaultEnvironmentPresetId: 'neutral',
    defaultRenderingPresetId: 'clean-neutral',
    defaultToneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
    defaultAAMode: AA_MODE.MSAA,
    defaultIncludeGroundPlane: false,
    includeSampleBox: false,
    includeRimLight: false,
    includeUI2DStarter: false,
    includeStarterAnimation: false,
  },
  {
    id: SCENE_TEMPLATE_ID.PRODUCT_TURNTABLE,
    label: 'Product Turntable',
    description: 'Matte ground stage with studio key and rim lighting.',
    defaultEnvironmentPresetId: 'studio-bright',
    defaultRenderingPresetId: 'studio-lookdev',
    defaultToneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
    defaultAAMode: AA_MODE.MSAA,
    defaultIncludeGroundPlane: true,
    includeSampleBox: false,
    includeRimLight: true,
    includeUI2DStarter: false,
    includeStarterAnimation: false,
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
    includeSampleBox: false,
    includeRimLight: false,
    includeUI2DStarter: false,
    includeStarterAnimation: false,
  },
  {
    id: SCENE_TEMPLATE_ID.UI_2D_OVERLAY,
    label: 'UI 2D Overlay',
    description: 'Starter 3D stage paired with a 2D HUD text overlay layer.',
    defaultEnvironmentPresetId: 'studio',
    defaultRenderingPresetId: 'clean-neutral',
    defaultToneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
    defaultAAMode: AA_MODE.FXAA,
    defaultIncludeGroundPlane: false,
    includeSampleBox: true,
    includeRimLight: false,
    includeUI2DStarter: true,
    includeStarterAnimation: false,
  },
  {
    id: SCENE_TEMPLATE_ID.ANIMATION_STARTER,
    label: 'Animation Starter',
    description: 'Animated hero cube with 2s loop bounce and spin keyframes.',
    defaultEnvironmentPresetId: 'studio',
    defaultRenderingPresetId: 'studio-lookdev',
    defaultToneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
    defaultAAMode: AA_MODE.MSAA,
    defaultIncludeGroundPlane: true,
    includeSampleBox: true,
    includeRimLight: true,
    includeUI2DStarter: false,
    includeStarterAnimation: true,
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
