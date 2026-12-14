import { afterEach, describe, expect, it } from 'vitest';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../../../src/editor/core/EditorState';
import {
  SHADING_MODE,
  VIEW_GIZMO_STYLE,
  VIEWPORT_LAYOUT,
} from '../../../src/editor/core/RenderDiagnosticsTypes';
import {
  DEFAULT_VIEWPORT_PREFS,
  loadViewportPrefs,
  normalizeCameraPose,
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
        shadingMode: 'invalid-mode',
        showGrid: false,
        showAxis: false,
        showViewCube: false,
        viewGizmoStyle: 'invalid-style',
        gizmoMode: GIZMO_MODE.ROTATE,
        transformSpace: TRANSFORM_SPACE.LOCAL,
        snapEnabled: true,
        viewportLayout: VIEWPORT_LAYOUT.QUAD,
      })
    ).toEqual({
      shadingMode: SHADING_MODE.LIT,
      showGrid: false,
      showAxis: false,
      showViewCube: false,
      viewGizmoStyle: VIEW_GIZMO_STYLE.AXIS,
      gizmoMode: GIZMO_MODE.ROTATE,
      transformSpace: TRANSFORM_SPACE.LOCAL,
      snapEnabled: true,
      viewportLayout: VIEWPORT_LAYOUT.QUAD,
    });
  });

  it('persists and restores all 8 viewport toolbar preferences via localStorage', () => {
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
      shadingMode: SHADING_MODE.UNLIT,
      showGrid: false,
      showAxis: false,
      showViewCube: false,
      viewGizmoStyle: VIEW_GIZMO_STYLE.CUBE,
      gizmoMode: GIZMO_MODE.SCALE,
      transformSpace: TRANSFORM_SPACE.LOCAL,
      snapEnabled: true,
      viewportLayout: VIEWPORT_LAYOUT.QUAD,
    };

    saveViewportPrefs(custom);
    expect(loadViewportPrefs()).toEqual(custom);
  });

  it('persists, clamps, and rejects invalid cameraPose payloads safely', () => {
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    };

    const withPose: ViewportPrefsSnapshot = {
      ...DEFAULT_VIEWPORT_PREFS,
      cameraPose: {
        centerX: 2.5,
        centerY: 1.25,
        centerZ: -4.0,
        pan: 142.5,
        tilt: -18.2,
        distance: 8.75,
      },
    };
    saveViewportPrefs(withPose);
    expect(loadViewportPrefs()).toEqual(withPose);

    // Clamps extreme tilt and distance safely
    expect(
      normalizeCameraPose({
        centerX: 0,
        centerY: 0,
        centerZ: 0,
        pan: 10,
        tilt: 120,
        distance: -5,
      })
    ).toEqual({
      centerX: 0,
      centerY: 0,
      centerZ: 0,
      pan: 10,
      tilt: 89.9,
      distance: 0.1,
    });

    // Rejects NaN / Infinity / incomplete payloads
    expect(
      normalizeCameraPose({
        centerX: Number.NaN,
        centerY: 0,
        centerZ: 0,
        pan: 0,
        tilt: 0,
        distance: 10,
      })
    ).toBeUndefined();
    expect(normalizeViewportPrefs({ cameraPose: { pan: 10 } }).cameraPose).toBeUndefined();
  });
});
