export const GENERAL_POST_EFFECT_CATEGORY = Object.freeze({
  ADJUSTMENTS: 'adjustments',
  BLUR: 'blur',
  FILTER: 'filter',
} as const);

export type GeneralPostEffectCategory =
  (typeof GENERAL_POST_EFFECT_CATEGORY)[keyof typeof GENERAL_POST_EFFECT_CATEGORY];

export const GENERAL_POST_EFFECT_KIND = Object.freeze({
  BRIGHTNESS_CONTRAST: 'brightnessContrast',
  COLOR_BALANCE: 'colorBalance',
  COLOR_TEMPERATURE_TINT: 'colorTemperatureTint',
  GRAYSCALE: 'grayscale',
  HUE_SATURATION: 'hueSaturation',
  INVERT: 'invert',
  THRESHOLD: 'threshold',
  VIBRANCE: 'vibrance',
  BLUR: 'blur',
  GAUSSIAN_BLUR: 'gaussianBlur',
  BLUR_X: 'blurX',
  BLUR_Y: 'blurY',
  DIRECTIONAL_BLUR: 'directionalBlur',
  RADIAL_BLUR: 'radialBlur',
  ZOOM_BLUR: 'zoomBlur',
  SHARPEN: 'sharpen',
  CONVOLUTION: 'convolution',
} as const);

export type GeneralPostEffectKind =
  (typeof GENERAL_POST_EFFECT_KIND)[keyof typeof GENERAL_POST_EFFECT_KIND];

export const CONVOLUTION_PRESET = Object.freeze({
  NORMAL: 'normal',
  SHARPEN: 'sharpen',
  BLUR: 'blur',
  EDGE: 'edge',
  EMBOSS: 'emboss',
} as const);

export type ConvolutionPreset =
  (typeof CONVOLUTION_PRESET)[keyof typeof CONVOLUTION_PRESET];

export type GeneralPostEffectParamValue = number | boolean | string;

export interface GeneralPostEffectSelectOption {
  value: string;
  label: string;
}

export interface GeneralPostEffectParamSpec {
  key: string;
  label: string;
  control: 'number' | 'boolean' | 'select';
  defaultValue: GeneralPostEffectParamValue;
  min?: number;
  max?: number;
  step?: number;
  options?: GeneralPostEffectSelectOption[];
}

export interface GeneralPostEffectDefinition {
  kind: GeneralPostEffectKind;
  label: string;
  category: GeneralPostEffectCategory;
  params: GeneralPostEffectParamSpec[];
}

export interface GeneralPostEffectEntry {
  id: string;
  kind: GeneralPostEffectKind;
  enabled: boolean;
  params: Record<string, GeneralPostEffectParamValue>;
}

export const GENERAL_POST_EFFECT_DEFINITIONS: GeneralPostEffectDefinition[] = [
  {
    kind: GENERAL_POST_EFFECT_KIND.BRIGHTNESS_CONTRAST,
    label: 'Brightness / Contrast',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'brightness',
        label: 'Brightness',
        control: 'number',
        defaultValue: 0,
        min: -150,
        max: 150,
        step: 1,
      },
      {
        key: 'contrast',
        label: 'Contrast',
        control: 'number',
        defaultValue: 0,
        min: -50,
        max: 100,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.COLOR_BALANCE,
    label: 'Color Balance',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'shadowCyanRed',
        label: 'Shadow C-R',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'shadowMagentaGreen',
        label: 'Shadow M-G',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'shadowYellowBlue',
        label: 'Shadow Y-B',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'midtoneCyanRed',
        label: 'Mid Cyan-Red',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'midtoneMagentaGreen',
        label: 'Mid Mag-Grn',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'midtoneYellowBlue',
        label: 'Mid Yel-Blu',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'highlightCyanRed',
        label: 'High Cyan-Red',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'highlightMagentaGreen',
        label: 'High Mag-Grn',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'highlightYellowBlue',
        label: 'High Yel-Blu',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'preserveLuminosity',
        label: 'Keep Luma',
        control: 'boolean',
        defaultValue: true,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.COLOR_TEMPERATURE_TINT,
    label: 'Color Temp & Tint',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'amount',
        label: 'Amount',
        control: 'number',
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.02,
      },
      {
        key: 'temperature',
        label: 'Temperature',
        control: 'number',
        defaultValue: 6500,
        min: 1000,
        max: 20000,
        step: 50,
      },
      {
        key: 'tint',
        label: 'Tint',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.GRAYSCALE,
    label: 'Grayscale',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'amount',
        label: 'Amount',
        control: 'number',
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.02,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.HUE_SATURATION,
    label: 'Hue / Saturation',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'hue',
        label: 'Hue',
        control: 'number',
        defaultValue: 0,
        min: -180,
        max: 180,
        step: 1,
      },
      {
        key: 'saturation',
        label: 'Saturation',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.INVERT,
    label: 'Invert',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'amount',
        label: 'Amount',
        control: 'number',
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.02,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.THRESHOLD,
    label: 'Threshold',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'threshold',
        label: 'Threshold',
        control: 'number',
        defaultValue: 128,
        min: 1,
        max: 255,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.VIBRANCE,
    label: 'Vibrance',
    category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS,
    params: [
      {
        key: 'vibrance',
        label: 'Vibrance',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
      {
        key: 'saturation',
        label: 'Saturation',
        control: 'number',
        defaultValue: 0,
        min: -100,
        max: 100,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.BLUR,
    label: 'Blur (Box)',
    category: GENERAL_POST_EFFECT_CATEGORY.BLUR,
    params: [],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.GAUSSIAN_BLUR,
    label: 'Gaussian Blur',
    category: GENERAL_POST_EFFECT_CATEGORY.BLUR,
    params: [
      {
        key: 'size',
        label: 'Size',
        control: 'number',
        defaultValue: 32,
        min: 0,
        max: 512,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.BLUR_X,
    label: 'Blur X',
    category: GENERAL_POST_EFFECT_CATEGORY.BLUR,
    params: [
      {
        key: 'size',
        label: 'Size',
        control: 'number',
        defaultValue: 32,
        min: 0,
        max: 512,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.BLUR_Y,
    label: 'Blur Y',
    category: GENERAL_POST_EFFECT_CATEGORY.BLUR,
    params: [
      {
        key: 'size',
        label: 'Size',
        control: 'number',
        defaultValue: 32,
        min: 0,
        max: 512,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.DIRECTIONAL_BLUR,
    label: 'Directional Blur',
    category: GENERAL_POST_EFFECT_CATEGORY.BLUR,
    params: [
      {
        key: 'amount',
        label: 'Amount',
        control: 'number',
        defaultValue: 15,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        key: 'angle',
        label: 'Angle',
        control: 'number',
        defaultValue: 0,
        min: 0,
        max: 360,
        step: 1,
      },
      {
        key: 'sampleCount',
        label: 'Samples',
        control: 'number',
        defaultValue: 16,
        min: 1,
        max: 100,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.RADIAL_BLUR,
    label: 'Radial Blur',
    category: GENERAL_POST_EFFECT_CATEGORY.BLUR,
    params: [
      {
        key: 'amount',
        label: 'Amount',
        control: 'number',
        defaultValue: 50,
        min: 0,
        max: 150,
        step: 1,
      },
      {
        key: 'centerX',
        label: 'Center X',
        control: 'number',
        defaultValue: 0,
        min: -512,
        max: 512,
        step: 2,
      },
      {
        key: 'centerY',
        label: 'Center Y',
        control: 'number',
        defaultValue: 0,
        min: -512,
        max: 512,
        step: 2,
      },
      {
        key: 'sampleCount',
        label: 'Samples',
        control: 'number',
        defaultValue: 16,
        min: 2,
        max: 100,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.ZOOM_BLUR,
    label: 'Zoom Blur',
    category: GENERAL_POST_EFFECT_CATEGORY.BLUR,
    params: [
      {
        key: 'amount',
        label: 'Amount',
        control: 'number',
        defaultValue: 10,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        key: 'centerX',
        label: 'Center X',
        control: 'number',
        defaultValue: 0,
        min: -512,
        max: 512,
        step: 2,
      },
      {
        key: 'centerY',
        label: 'Center Y',
        control: 'number',
        defaultValue: 0,
        min: -512,
        max: 512,
        step: 2,
      },
      {
        key: 'sampleCount',
        label: 'Samples',
        control: 'number',
        defaultValue: 16,
        min: 1,
        max: 100,
        step: 1,
      },
    ],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.SHARPEN,
    label: 'Sharpen',
    category: GENERAL_POST_EFFECT_CATEGORY.FILTER,
    params: [],
  },
  {
    kind: GENERAL_POST_EFFECT_KIND.CONVOLUTION,
    label: 'Convolution',
    category: GENERAL_POST_EFFECT_CATEGORY.FILTER,
    params: [
      {
        key: 'preset',
        label: 'Kernel',
        control: 'select',
        defaultValue: CONVOLUTION_PRESET.EDGE,
        options: [
          { value: CONVOLUTION_PRESET.EDGE, label: 'Edge' },
          { value: CONVOLUTION_PRESET.SHARPEN, label: 'Sharpen' },
          { value: CONVOLUTION_PRESET.BLUR, label: 'Blur' },
          { value: CONVOLUTION_PRESET.EMBOSS, label: 'Emboss' },
          { value: CONVOLUTION_PRESET.NORMAL, label: 'Normal (Identity)' },
        ],
      },
    ],
  },
];

const DEFINITION_MAP = new Map<GeneralPostEffectKind, GeneralPostEffectDefinition>(
  GENERAL_POST_EFFECT_DEFINITIONS.map((def) => [def.kind, def])
);

let fallbackIdCounter = 0;

function nextEffectId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  fallbackIdCounter += 1;
  return `gefx-${Date.now().toString(36)}-${fallbackIdCounter}`;
}

export function getGeneralPostEffectDefinition(
  kind: GeneralPostEffectKind
): GeneralPostEffectDefinition | undefined {
  return DEFINITION_MAP.get(kind);
}

export function createDefaultGeneralPostEffectParams(
  kind: GeneralPostEffectKind
): Record<string, GeneralPostEffectParamValue> {
  const def = DEFINITION_MAP.get(kind);
  const params: Record<string, GeneralPostEffectParamValue> = {};
  if (!def) return params;
  for (let i = 0; i < def.params.length; i += 1) {
    const spec = def.params[i];
    params[spec.key] = spec.defaultValue;
  }
  return params;
}

export function createGeneralPostEffectEntry(
  kind: GeneralPostEffectKind,
  id?: string
): GeneralPostEffectEntry {
  return {
    id: id && id.trim().length > 0 ? id : nextEffectId(),
    kind,
    enabled: true,
    params: createDefaultGeneralPostEffectParams(kind),
  };
}

export function cloneGeneralPostEffectEntry(
  src: GeneralPostEffectEntry
): GeneralPostEffectEntry {
  return {
    id: src.id,
    kind: src.kind,
    enabled: src.enabled !== false,
    params: { ...(src.params ?? {}) },
  };
}

export type GeneralPostEffectDropPosition = 'before' | 'after';

export function reorderGeneralPostEffects(
  entries: GeneralPostEffectEntry[],
  sourceId: string,
  targetId: string,
  position: GeneralPostEffectDropPosition
): GeneralPostEffectEntry[] | null {
  if (!sourceId || !targetId || sourceId === targetId) return null;

  const sourceIndex = entries.findIndex((item) => item.id === sourceId);
  const targetExists = entries.some((item) => item.id === targetId);
  if (sourceIndex < 0 || !targetExists) return null;

  const source = entries[sourceIndex];
  const remaining = entries.filter((item) => item.id !== sourceId);
  const targetIndexInRemaining = remaining.findIndex((item) => item.id === targetId);
  if (targetIndexInRemaining < 0) return null;

  const insertIndex =
    position === 'before' ? targetIndexInRemaining : targetIndexInRemaining + 1;
  const next = remaining.slice();
  next.splice(insertIndex, 0, source);

  let unchanged = true;
  for (let i = 0; i < entries.length; i += 1) {
    if (entries[i].id !== next[i].id) {
      unchanged = false;
      break;
    }
  }
  return unchanged ? null : next;
}
