import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { EditorState } from '../../../src/editor/core/EditorState';
import { TONE_MAPPING_MODES } from '../../../src/editor/core/LookDevTypes';
import { AA_MODE } from '../../../src/editor/core/RenderDiagnosticsTypes';
import {
  DEFAULT_SCENE_NAME,
  SCENE_TEMPLATE_ID,
  SCENE_TEMPLATES,
  getSceneTemplateById,
  normalizeSceneName,
  resolveNewSceneOptions,
  sanitizeSceneFilename,
} from '../../../src/editor/core/SceneTemplateCatalog';
import { deserializeScene } from '../../../src/editor/serialization/SceneDeserializer';
import { serializeScene } from '../../../src/editor/serialization/SceneSerializer';

describe('SceneTemplateCatalog & sceneName Round-Trip', () => {
  it('provides 3 distinct practical templates with valid preset, AA, and tone-mapping defaults', () => {
    expect(SCENE_TEMPLATES).toHaveLength(3);
    const ids = new Set(SCENE_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(3);

    const empty3d = getSceneTemplateById(SCENE_TEMPLATE_ID.EMPTY_3D);
    expect(empty3d.defaultIncludeGroundPlane).toBe(false);
    expect(empty3d.includeStudioThreePointRig).toBe(false);

    const studio = getSceneTemplateById(SCENE_TEMPLATE_ID.PRODUCT_STUDIO);
    expect(studio.defaultIncludeGroundPlane).toBe(true);
    expect(studio.includeStudioThreePointRig).toBe(true);
    expect(studio.defaultToneMappingMode).toBe(TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL);
    expect(studio.defaultAAMode).toBe(AA_MODE.MSAA);

    expect(getSceneTemplateById(SCENE_TEMPLATE_ID.OUTDOOR_DAYLIGHT).defaultAAMode).toBe(
      AA_MODE.TAA
    );
    expect(getSceneTemplateById('unknown-id').id).toBe(SCENE_TEMPLATE_ID.EMPTY_3D);
  });

  it('normalizes scene names and sanitizes export filenames safely', () => {
    expect(normalizeSceneName('  Hero Car  ')).toBe('Hero Car');
    expect(normalizeSceneName('   ')).toBe(DEFAULT_SCENE_NAME);
    expect(normalizeSceneName(null)).toBe(DEFAULT_SCENE_NAME);

    expect(sanitizeSceneFilename('Hero Car / v2:final?')).toBe('Hero_Car_v2final');
    expect(sanitizeSceneFilename('...   ...')).toBe('scene');
    expect(sanitizeSceneFilename('Product Showcase')).toBe('Product_Showcase');
  });

  it('resolves partial NewSceneOptions with template defaults and explicit overrides', () => {
    const resolved = resolveNewSceneOptions({
      sceneName: 'Outdoor Demo',
      templateId: SCENE_TEMPLATE_ID.OUTDOOR_DAYLIGHT,
      renderingPresetId: 'warm-cinema',
      toneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
      aaMode: AA_MODE.FXAA,
    });
    expect(resolved).toEqual({
      sceneName: 'Outdoor Demo',
      templateId: SCENE_TEMPLATE_ID.OUTDOOR_DAYLIGHT,
      environmentPresetId: 'outdoor-day',
      renderingPresetId: 'warm-cinema',
      toneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
      aaMode: AA_MODE.FXAA,
      includeGroundPlane: true,
    });
  });

  it('emits SCENE_NAME_CHANGED without firing SCENE_CHANGED on rename', () => {
    const bus = new EditorEventBus();
    const state = new EditorState(bus);
    let sceneChangedCalls = 0;
    const renamedValues: string[] = [];

    bus.on(EDITOR_EVENT.SCENE_CHANGED, () => {
      sceneChangedCalls += 1;
    });
    bus.on(EDITOR_EVENT.SCENE_NAME_CHANGED, ({ sceneName }) => {
      renamedValues.push(sceneName);
    });

    expect(state.sceneName).toBe(DEFAULT_SCENE_NAME);
    state.setSceneName('Showroom A');
    state.setSceneName('Showroom A'); // duplicate no-op
    expect(state.sceneName).toBe('Showroom A');
    expect(sceneChangedCalls).toBe(0);
    expect(renamedValues).toEqual(['Showroom A']);
  });

  it('round-trips sceneName in SceneSerializer/SceneDeserializer while omitting when unset', () => {
    const withoutName = serializeScene([], {
      sceneId: 'scene-legacy',
      getNodeId: () => 'unused',
    });
    expect(withoutName.sceneName).toBeUndefined();

    const withName = serializeScene([], {
      sceneId: 'scene-named',
      sceneName: 'Cyber Garage',
      getNodeId: () => 'unused',
    });
    expect(withName.sceneName).toBe('Cyber Garage');

    let restoredName: string | null = null;
    deserializeScene(JSON.stringify(withName), {
      createNode: () => null,
      attachChild: () => {},
      applySceneName: (name) => {
        restoredName = name;
      },
    });
    expect(restoredName).toBe('Cyber Garage');
  });
});
