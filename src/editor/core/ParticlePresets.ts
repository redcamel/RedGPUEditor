import {
  cloneParticleEmitterSnapshot,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from './ParticleTypes';
import { particlePresetsStore } from './PresetStore';
import type { ParticlePresetDefinition } from './PresetTypes';

export type { ParticlePresetDefinition } from './PresetTypes';

export const PARTICLE_PRESETS: ParticlePresetDefinition[] = particlePresetsStore;

export function resolveParticlePresetSnapshot(
  presetId: string,
  preserveTextureAssetId?: string | null
): ParticleEmitterSnapshot | null {
  const preset = PARTICLE_PRESETS.find((item) => item.id === presetId);
  if (!preset) return null;
  const base = createDefaultParticleEmitterSnapshot();
  return cloneParticleEmitterSnapshot({
    ...base,
    ...preset.patch,
    ...(preserveTextureAssetId !== undefined ? { textureAssetId: preserveTextureAssetId } : {}),
  });
}
