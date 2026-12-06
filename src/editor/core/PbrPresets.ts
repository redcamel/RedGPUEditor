import {
  PBR_TEXTURE_CHANNELS,
  PBR_TEXTURE_NONE,
  clonePBRMaterialSnapshot,
  type EmbeddedPbrTextureLabels,
  type MaterialType,
  type PBRMaterialSnapshot,
} from './LookDevTypes';
import { pbrPresetsStore, standardMaterialPresetsStore } from './PresetStore';

export type PbrPresetBackdrop = 'checker' | 'black' | 'white';

export interface StandardMaterialPresetDefinition {
  id: string;
  label: string;
  materialType: MaterialType;
  metaTag: string;
  previewBackdrop: PbrPresetBackdrop;
  values: Partial<PBRMaterialSnapshot>;
}

export interface PbrPresetDefinition {
  id: string;
  label: string;
  group: 'Dielectric' | 'Metal' | 'Glass' | 'Coated & Fabric';
  previewBackdrop: PbrPresetBackdrop;
  values: Partial<PBRMaterialSnapshot>;
}

export const STANDARD_MATERIAL_PRESETS: StandardMaterialPresetDefinition[] =
  standardMaterialPresetsStore;

export const PBR_PRESETS: PbrPresetDefinition[] = pbrPresetsStore;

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
