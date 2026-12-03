import { afterEach, describe, expect, it } from 'vitest';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../../../src/editor/core/EditorState';
import {
  CAMERA_PRESET,
  SHADING_MODE,
  VIEWPORT_LAYOUT,
} from '../../../src/editor/core/RenderDiagnosticsTypes';
import {
  DEFAULT_VIEWPORT_PREFS,
  loadViewportPrefs,
  normalizeViewportPrefs,
  saveViewportPrefs,
  type ViewportPrefsSnapshot,
} from '../../../src/editor/serialization/ViewportPrefsStore';

describe('ViewportPrefsStore', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  it('normalizes valid and invalid partial payloads safely', () => {
    expect(normalizeViewportPrefs(null)).toEqual(DEFAULT_VIEWPORT_PREFS);
    expect(
      normalizeViewportPrefs({
        cameraPreset: 'invalid-preset',
        shadingMode: SHADING_MODE.WIREFRAME,
        showGrid: false,
        showAxis: false,
        showViewCube: false,
        gizmoMode: GIZMO_MODE.ROTATE,
        transformSpace: TRANSFORM_SPACE.LOCAL,
        snapEnabled: true,
        viewportLayout: VIEWPORT_LAYOUT.QUAD,
      })
    ).toEqual({
      cameraPreset: CAMERA_PRESET.PERSPECTIVE,
      shadingMode: SHADING_MODE.WIREFRAME,
      showGrid: false,
      showAxis: false,
      showViewCube: false,
      gizmoMode: GIZMO_MODE.ROTATE,
      transformSpace: TRANSFORM_SPACE.LOCAL,
      snapEnabled: true,
      viewportLayout: VIEWPORT_LAYOUT.QUAD,
    });
  });

  it('persists and restores all 9 viewport toolbar preferences via localStorage', () => {
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    };

    const custom: ViewportPrefsSnapshot = {
      cameraPreset: CAMERA_PRESET.ISOMETRIC,
      shadingMode: SHADING_MODE.UNLIT,
      showGrid: false,
      showAxis: false,
      showViewCube: false,
      gizmoMode: GIZMO_MODE.SCALE,
      transformSpace: TRANSFORM_SPACE.LOCAL,
      snapEnabled: true,
      viewportLayout: VIEWPORT_LAYOUT.QUAD,
    };

    saveViewportPrefs(custom);
    expect(loadViewportPrefs()).toEqual(custom);
  });
});
