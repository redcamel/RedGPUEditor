import type { ShaderPresetDefinition } from './ShaderTypes';
import type {
  BuiltInEffectModePreset,
  EnvironmentPresetDefinition,
  LightKelvinPresetDefinition,
  ParticleGradientPresetDefinition,
  ParticlePresetDefinition,
  PbrPresetDefinition,
  PointLightPresetDefinition,
  RenderingPresetDefinition,
  SpotLightPresetDefinition,
  StandardMaterialPresetDefinition,
  TextFieldPresetDefinition,
} from './PresetTypes';

export const PRESET_SCHEMA_VERSION = 1 as const;

export interface MaterialsPresetFile {
  schemaVersion: number;
  standard: StandardMaterialPresetDefinition[];
  pbr: PbrPresetDefinition[];
}

export interface EnvironmentsPresetFile {
  schemaVersion: number;
  presets: EnvironmentPresetDefinition[];
}

export interface RenderingPresetFile {
  schemaVersion: number;
  presets: RenderingPresetDefinition[];
  modes: {
    bloom: BuiltInEffectModePreset[];
    dof: BuiltInEffectModePreset[];
    lensFlare: BuiltInEffectModePreset[];
    filmGrain: BuiltInEffectModePreset[];
  };
}

export interface LightsPresetFile {
  schemaVersion: number;
  kelvin: LightKelvinPresetDefinition[];
  point: PointLightPresetDefinition[];
  spot: SpotLightPresetDefinition[];
}

export interface ParticlesPresetFile {
  schemaVersion: number;
  presets: ParticlePresetDefinition[];
  gradients?: ParticleGradientPresetDefinition[];
}

export interface TextFieldsPresetFile {
  schemaVersion: number;
  presets: TextFieldPresetDefinition[];
}

export interface ShadersPresetFile {
  schemaVersion: number;
  presets: ShaderPresetDefinition[];
}

export interface PresetHydrationPayload {
  materials?: MaterialsPresetFile | null;
  environments?: EnvironmentsPresetFile | null;
  rendering?: RenderingPresetFile | null;
  lights?: LightsPresetFile | null;
  particles?: ParticlesPresetFile | null;
  textFields?: TextFieldsPresetFile | null;
  shaders?: ShadersPresetFile | null;
}

export const standardMaterialPresetsStore: StandardMaterialPresetDefinition[] = [];
export const pbrPresetsStore: PbrPresetDefinition[] = [];
export const environmentPresetsStore: EnvironmentPresetDefinition[] = [];
export const renderingPresetsStore: RenderingPresetDefinition[] = [];
export const bloomModePresetsStore: BuiltInEffectModePreset[] = [];
export const dofModePresetsStore: BuiltInEffectModePreset[] = [];
export const lensFlareModePresetsStore: BuiltInEffectModePreset[] = [];
export const filmGrainModePresetsStore: BuiltInEffectModePreset[] = [];
export const lightKelvinPresetsStore: LightKelvinPresetDefinition[] = [];
export const pointLightPresetsStore: PointLightPresetDefinition[] = [];
export const spotLightPresetsStore: SpotLightPresetDefinition[] = [];
export const particlePresetsStore: ParticlePresetDefinition[] = [];
export const particleGradientPresetsStore: ParticleGradientPresetDefinition[] = [];
export const textFieldPresetsStore: TextFieldPresetDefinition[] = [];
export const shaderPresetsStore: ShaderPresetDefinition[] = [];

let revision = 0;
const listeners = new Set<() => void>();

function notifyPresetListeners(): void {
  revision += 1;
  for (const listener of listeners) {
    listener();
  }
}

export function getPresetRevision(): number {
  return revision;
}

export function subscribePresetStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function replaceArrayContents<T>(target: T[], next: T[]): void {
  target.splice(0, target.length, ...next);
}

function isValidSchemaVersion(doc: { schemaVersion?: unknown } | null | undefined): boolean {
  return Boolean(doc && doc.schemaVersion === PRESET_SCHEMA_VERSION);
}

function filterValidEntries<T extends { id?: unknown }>(items: unknown): T[] {
  if (!Array.isArray(items)) return [];
  const valid: T[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i] as T | null | undefined;
    if (item && typeof item === 'object' && typeof item.id === 'string' && item.id.length > 0) {
      valid.push(item);
    }
  }
  return valid;
}

export function hydratePresetStore(payload: PresetHydrationPayload): void {
  let changed = false;

  if (payload.materials && isValidSchemaVersion(payload.materials)) {
    replaceArrayContents(
      standardMaterialPresetsStore,
      filterValidEntries<StandardMaterialPresetDefinition>(payload.materials.standard)
    );
    replaceArrayContents(
      pbrPresetsStore,
      filterValidEntries<PbrPresetDefinition>(payload.materials.pbr)
    );
    changed = true;
  }

  if (payload.environments && isValidSchemaVersion(payload.environments)) {
    replaceArrayContents(
      environmentPresetsStore,
      filterValidEntries<EnvironmentPresetDefinition>(payload.environments.presets)
    );
    changed = true;
  }

  if (payload.rendering && isValidSchemaVersion(payload.rendering)) {
    replaceArrayContents(
      renderingPresetsStore,
      filterValidEntries<RenderingPresetDefinition>(payload.rendering.presets)
    );
    const modes = payload.rendering.modes;
    if (modes && typeof modes === 'object') {
      replaceArrayContents(
        bloomModePresetsStore,
        filterValidEntries<BuiltInEffectModePreset>(modes.bloom)
      );
      replaceArrayContents(
        dofModePresetsStore,
        filterValidEntries<BuiltInEffectModePreset>(modes.dof)
      );
      replaceArrayContents(
        lensFlareModePresetsStore,
        filterValidEntries<BuiltInEffectModePreset>(modes.lensFlare)
      );
      replaceArrayContents(
        filmGrainModePresetsStore,
        filterValidEntries<BuiltInEffectModePreset>(modes.filmGrain)
      );
    }
    changed = true;
  }

  if (payload.lights && isValidSchemaVersion(payload.lights)) {
    replaceArrayContents(
      lightKelvinPresetsStore,
      filterValidEntries<LightKelvinPresetDefinition>(payload.lights.kelvin)
    );
    replaceArrayContents(
      pointLightPresetsStore,
      filterValidEntries<PointLightPresetDefinition>(payload.lights.point)
    );
    replaceArrayContents(
      spotLightPresetsStore,
      filterValidEntries<SpotLightPresetDefinition>(payload.lights.spot)
    );
    changed = true;
  }

  if (payload.particles && isValidSchemaVersion(payload.particles)) {
    replaceArrayContents(
      particlePresetsStore,
      filterValidEntries<ParticlePresetDefinition>(payload.particles.presets)
    );
    if (Array.isArray(payload.particles.gradients)) {
      replaceArrayContents(
        particleGradientPresetsStore,
        filterValidEntries<ParticleGradientPresetDefinition>(payload.particles.gradients)
      );
    }
    changed = true;
  }

  if (payload.textFields && isValidSchemaVersion(payload.textFields)) {
    replaceArrayContents(
      textFieldPresetsStore,
      filterValidEntries<TextFieldPresetDefinition>(payload.textFields.presets)
    );
    changed = true;
  }

  if (payload.shaders && isValidSchemaVersion(payload.shaders)) {
    replaceArrayContents(
      shaderPresetsStore,
      filterValidEntries<ShaderPresetDefinition>(payload.shaders.presets)
    );
    changed = true;
  }

  if (changed) {
    notifyPresetListeners();
  }
}

async function fetchPresetJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const parsed = (await response.json()) as T & { schemaVersion?: unknown };
    if (!isValidSchemaVersion(parsed)) {
      console.warn(`[PresetStore] Unsupported schemaVersion in ${url}:`, parsed?.schemaVersion);
      return null;
    }
    return parsed;
  } catch (err) {
    console.warn(`[PresetStore] Failed to load ${url}:`, err);
    return null;
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  if (!baseUrl) return '/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

export async function loadAllPresets(baseUrl: string = '/'): Promise<void> {
  const prefix = `${normalizeBaseUrl(baseUrl)}presets/`;
  const [
    materialsResult,
    environmentsResult,
    renderingResult,
    lightsResult,
    particlesResult,
    textFieldsResult,
    shadersResult,
  ] = await Promise.allSettled([
    fetchPresetJson<MaterialsPresetFile>(`${prefix}materials.json`),
    fetchPresetJson<EnvironmentsPresetFile>(`${prefix}environments.json`),
    fetchPresetJson<RenderingPresetFile>(`${prefix}rendering.json`),
    fetchPresetJson<LightsPresetFile>(`${prefix}lights.json`),
    fetchPresetJson<ParticlesPresetFile>(`${prefix}particles.json`),
    fetchPresetJson<TextFieldsPresetFile>(`${prefix}textFields.json`),
    fetchPresetJson<ShadersPresetFile>(`${prefix}shaders.json`),
  ]);

  hydratePresetStore({
    materials: materialsResult.status === 'fulfilled' ? materialsResult.value : null,
    environments: environmentsResult.status === 'fulfilled' ? environmentsResult.value : null,
    rendering: renderingResult.status === 'fulfilled' ? renderingResult.value : null,
    lights: lightsResult.status === 'fulfilled' ? lightsResult.value : null,
    particles: particlesResult.status === 'fulfilled' ? particlesResult.value : null,
    textFields: textFieldsResult.status === 'fulfilled' ? textFieldsResult.value : null,
    shaders: shadersResult.status === 'fulfilled' ? shadersResult.value : null,
  });
}
