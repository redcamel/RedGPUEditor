import {
  MATERIAL_TYPE,
  PBR_TEXTURE_CHANNELS,
  PBR_TEXTURE_NONE,
  clonePBRMaterialSnapshot,
  type EmbeddedPbrTextureLabels,
  type MaterialType,
  type PBRMaterialSnapshot,
} from './LookDevTypes';

export type PbrPresetBackdrop = 'checker' | 'black' | 'white';

export interface StandardMaterialPresetDefinition {
  id: string;
  label: string;
  materialType: MaterialType;
  metaTag: string;
  previewBackdrop: PbrPresetBackdrop;
  values: Partial<PBRMaterialSnapshot>;
}

export const STANDARD_MATERIAL_PRESETS: StandardMaterialPresetDefinition[] = [
  {
    id: 'default-pbr',
    label: 'PBR Material',
    materialType: MATERIAL_TYPE.PBR,
    metaTag: 'PBR',
    previewBackdrop: 'black',
    values: {
      materialType: MATERIAL_TYPE.PBR,
      baseColorHex: '#5b8def',
      metallicFactor: 0,
      roughnessFactor: 0.45,
    },
  },
  {
    id: 'default-phong',
    label: 'Phong Material',
    materialType: MATERIAL_TYPE.PHONG,
    metaTag: 'Phong',
    previewBackdrop: 'black',
    values: {
      materialType: MATERIAL_TYPE.PHONG,
      baseColorHex: '#60a5fa',
      shininess: 32,
      specularColorHex: '#ffffff',
      specularFactor: 1,
    },
  },
  {
    id: 'default-color',
    label: 'Color Material',
    materialType: MATERIAL_TYPE.COLOR,
    metaTag: 'Unlit',
    previewBackdrop: 'black',
    values: {
      materialType: MATERIAL_TYPE.COLOR,
      baseColorHex: '#f59e0b',
    },
  },
  {
    id: 'default-bitmap',
    label: 'Bitmap Material',
    materialType: MATERIAL_TYPE.BITMAP,
    metaTag: 'Unlit Map',
    previewBackdrop: 'black',
    values: {
      materialType: MATERIAL_TYPE.BITMAP,
      baseColorHex: '#ffffff',
    },
  },
];

export interface PbrPresetDefinition {
  id: string;
  label: string;
  group: 'Dielectric' | 'Metal' | 'Glass' | 'Coated & Fabric';
  previewBackdrop: PbrPresetBackdrop;
  values: Partial<PBRMaterialSnapshot>;
}

export const PBR_PRESETS: PbrPresetDefinition[] = [
  {
    id: 'matte-plastic',
    label: 'Matte Plastic',
    group: 'Dielectric',
    previewBackdrop: 'black',
    values: {
      baseColorHex: '#d8dee9',
      metallicFactor: 0,
      roughnessFactor: 0.55,
      ior: 1.46,
    },
  },
  {
    id: 'rubber',
    label: 'Rubber',
    group: 'Dielectric',
    previewBackdrop: 'white',
    values: {
      baseColorHex: '#2e3440',
      metallicFactor: 0,
      roughnessFactor: 0.88,
      ior: 1.52,
    },
  },
  {
    id: 'chrome',
    label: 'Chrome',
    group: 'Metal',
    previewBackdrop: 'black',
    values: {
      baseColorHex: '#f0f4f8',
      metallicFactor: 1,
      roughnessFactor: 0.06,
    },
  },
  {
    id: 'brushed-metal',
    label: 'Brushed Metal',
    group: 'Metal',
    previewBackdrop: 'black',
    values: {
      baseColorHex: '#c8d0d8',
      metallicFactor: 1,
      roughnessFactor: 0.28,
      useAnisotropy: true,
      anisotropyStrength: 0.75,
      anisotropyRotation: 0,
    },
  },
  {
    id: 'gold',
    label: 'Gold',
    group: 'Metal',
    previewBackdrop: 'black',
    values: {
      baseColorHex: '#f5c542',
      metallicFactor: 1,
      roughnessFactor: 0.18,
    },
  },
  {
    id: 'copper',
    label: 'Copper',
    group: 'Metal',
    previewBackdrop: 'black',
    values: {
      baseColorHex: '#d97a54',
      metallicFactor: 1,
      roughnessFactor: 0.22,
    },
  },
  {
    id: 'clear-glass',
    label: 'Clear Glass',
    group: 'Glass',
    previewBackdrop: 'checker',
    values: {
      baseColorHex: '#ffffff',
      metallicFactor: 0,
      roughnessFactor: 0.04,
      ior: 1.52,
      useTransmission: true,
      transmissionFactor: 0.98,
      useVolume: true,
      use2PathRender: true,
      thicknessFactor: 0.6,
      attenuationDistance: 4.0,
      attenuationColorHex: '#eaf6ff',
    },
  },
  {
    id: 'frosted-glass',
    label: 'Frosted Glass',
    group: 'Glass',
    previewBackdrop: 'checker',
    values: {
      baseColorHex: '#f1f5f9',
      metallicFactor: 0,
      roughnessFactor: 0.34,
      ior: 1.5,
      useTransmission: true,
      transmissionFactor: 0.9,
      useVolume: true,
      use2PathRender: true,
      thicknessFactor: 0.8,
      attenuationDistance: 2.5,
      attenuationColorHex: '#e2e8f0',
    },
  },
  {
    id: 'car-paint',
    label: 'Metallic Car Paint',
    group: 'Coated & Fabric',
    previewBackdrop: 'black',
    values: {
      baseColorHex: '#c81e3a',
      metallicFactor: 0.65,
      roughnessFactor: 0.28,
      useClearcoat: true,
      clearcoatFactor: 1.0,
      clearcoatRoughnessFactor: 0.06,
    },
  },
  {
    id: 'velvet',
    label: 'Velvet Fabric',
    group: 'Coated & Fabric',
    previewBackdrop: 'black',
    values: {
      baseColorHex: '#3b4c7a',
      metallicFactor: 0,
      roughnessFactor: 0.85,
      useSheen: true,
      sheenColorHex: '#a5b4fc',
      sheenRoughnessFactor: 0.45,
    },
  },
];

export interface BuildPbrPresetOptions {
  embeddedTextures?: EmbeddedPbrTextureLabels;
  clearAllEmbedded?: boolean;
}

export function buildPbrPresetPatch(
  presetId: string,
  options?: BuildPbrPresetOptions
): PBRMaterialSnapshot | null {
  const preset = PBR_PRESETS.find((item) => item.id === presetId);
  if (!preset) return null;
  const snapshot = clonePBRMaterialSnapshot(preset.values);
  if (options?.clearAllEmbedded) {
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      snapshot[PBR_TEXTURE_CHANNELS[i]] = PBR_TEXTURE_NONE;
    }
  } else if (options?.embeddedTextures) {
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const ch = PBR_TEXTURE_CHANNELS[i];
      if (options.embeddedTextures[ch]) {
        snapshot[ch] = PBR_TEXTURE_NONE;
      }
    }
  }
  return snapshot;
}
