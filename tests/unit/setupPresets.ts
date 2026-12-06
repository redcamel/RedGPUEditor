import materialsJson from '../../public/presets/materials.json';
import environmentsJson from '../../public/presets/environments.json';
import renderingJson from '../../public/presets/rendering.json';
import {
  hydratePresetStore,
  type EnvironmentsPresetFile,
  type MaterialsPresetFile,
  type RenderingPresetFile,
} from '../../src/editor/core/PresetStore';

hydratePresetStore({
  materials: materialsJson as unknown as MaterialsPresetFile,
  environments: environmentsJson as unknown as EnvironmentsPresetFile,
  rendering: renderingJson as unknown as RenderingPresetFile,
});
