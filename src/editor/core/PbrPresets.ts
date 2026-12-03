import type { PBRMaterialSnapshot } from './LookDevTypes';

export interface PbrPresetDefinition {
  id: string;
  label: string;
  group: 'Dielectric' | 'Metal' | 'Glass' | 'Coated & Fabric';
  values: Partial<PBRMaterialSnapshot>;
}

const BASE_PBR_RESET: Partial<PBRMaterialSnapshot> = {
  opacity: 1,
  metallicFactor: 0,
  roughnessFactor: 0.5,
  emissiveHex: '#000000',
  emissiveStrength: 1,
  unlit: false,
  ior: 1.5,
  useClearcoat: false,
  clearcoatFactor: 0,
  clearcoatRoughnessFactor: 0,
  useTransmission: false,
  transmissionFactor: 0,
  useVolume: false,
  thicknessFactor: 0,
  attenuationDistance: 1000000,
  attenuationColorHex: '#ffffff',
  dispersion: 0,
  useDiffuseTransmission: false,
  diffuseTransmissionFactor: 0,
  useSheen: false,
  sheenColorHex: '#000000',
  sheenRoughnessFactor: 0,
  useIridescence: false,
  iridescenceFactor: 0,
  useSpecular: false,
  specularFactor: 1,
  specularColorHex: '#ffffff',
  useAnisotropy: false,
  anisotropyStrength: 0,
  anisotropyRotation: 0,
};

export const PBR_PRESETS: PbrPresetDefinition[] = [
  {
    id: 'matte-plastic',
    label: 'Matte Plastic',
    group: 'Dielectric',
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
    values: {
      baseColorHex: '#ffffff',
      metallicFactor: 0,
      roughnessFactor: 0.04,
      ior: 1.52,
      useTransmission: true,
      transmissionFactor: 0.98,
      useVolume: true,
      thicknessFactor: 0.6,
      attenuationDistance: 4.0,
      attenuationColorHex: '#eaf6ff',
    },
  },
  {
    id: 'frosted-glass',
    label: 'Frosted Glass',
    group: 'Glass',
    values: {
      baseColorHex: '#f1f5f9',
      metallicFactor: 0,
      roughnessFactor: 0.34,
      ior: 1.5,
      useTransmission: true,
      transmissionFactor: 0.9,
      useVolume: true,
      thicknessFactor: 0.8,
      attenuationDistance: 2.5,
      attenuationColorHex: '#e2e8f0',
    },
  },
  {
    id: 'car-paint',
    label: 'Metallic Car Paint',
    group: 'Coated & Fabric',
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

export function buildPbrPresetPatch(presetId: string): Partial<PBRMaterialSnapshot> | null {
  const preset = PBR_PRESETS.find((item) => item.id === presetId);
  if (!preset) return null;
  return {
    ...BASE_PBR_RESET,
    ...preset.values,
  };
}
