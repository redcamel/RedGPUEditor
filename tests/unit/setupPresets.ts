import materialsJson from '../../public/presets/materials.json';
import environmentsJson from '../../public/presets/environments.json';
import renderingJson from '../../public/presets/rendering.json';
import lightsJson from '../../public/presets/lights.json';
import particlesJson from '../../public/presets/particles.json';
import textFieldsJson from '../../public/presets/textFields.json';
import shadersJson from '../../public/presets/shaders.json';
import {
  hydratePresetStore,
  type EnvironmentsPresetFile,
  type LightsPresetFile,
  type MaterialsPresetFile,
  type ParticlesPresetFile,
  type RenderingPresetFile,
  type ShadersPresetFile,
  type TextFieldsPresetFile,
} from '../../src/editor/core/PresetStore';

hydratePresetStore({
  materials: materialsJson as unknown as MaterialsPresetFile,
  environments: environmentsJson as unknown as EnvironmentsPresetFile,
  rendering: renderingJson as unknown as RenderingPresetFile,
  lights: lightsJson as unknown as LightsPresetFile,
  particles: particlesJson as unknown as ParticlesPresetFile,
  textFields: textFieldsJson as unknown as TextFieldsPresetFile,
  shaders: shadersJson as unknown as ShadersPresetFile,
});
