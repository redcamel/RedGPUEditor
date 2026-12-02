import type {
  RedDokiaStatusBarSchema,
  RedDokiaTopBarSchema,
  RedDokiaZoneLayoutSchema,
} from 'reddokia/react';

export const WORKSPACE_LAYOUT_PRESET = Object.freeze({
  DEFAULT: 'default',
  LOOK_DEV: 'lookdev',
  SHADER: 'shader',
  QUAD_VIEW: '4view',
  MINIMAL: 'minimal',
} as const);

export type WorkspaceLayoutPresetId =
  (typeof WORKSPACE_LAYOUT_PRESET)[keyof typeof WORKSPACE_LAYOUT_PRESET];

export function buildWorkspaceLayoutPreset(
  presetId: WorkspaceLayoutPresetId,
  topBar: RedDokiaTopBarSchema,
  statusBar: RedDokiaStatusBarSchema
): RedDokiaZoneLayoutSchema {
  if (presetId === WORKSPACE_LAYOUT_PRESET.LOOK_DEV) {
    return {
      topBar,
      leftTopEdgeBar: {
        children: ['hierarchy'],
        size: 240,
        minSize: 200,
      },
      contents: {
        children: ['viewport', 'shader'],
        activeViewId: 'viewport',
      },
      rightTopEdgeBar: {
        children: ['inspector', 'environment', 'rendering'],
        activeViewId: 'environment',
        size: 340,
        minSize: 240,
      },
      bottomLeftEdgeBar: {
        children: ['assets'],
        size: 210,
        minSize: 150,
      },
      bottomRightEdgeBar: {
        children: ['console', 'profiler'],
        activeViewId: 'profiler',
        size: 210,
        minSize: 150,
      },
      statusBar,
    };
  }

  if (presetId === WORKSPACE_LAYOUT_PRESET.SHADER) {
    return {
      topBar,
      leftTopEdgeBar: {
        children: ['hierarchy'],
        size: 240,
        minSize: 200,
        collapsed: true,
      },
      contents: {
        id: 'contents-shader-split',
        type: 'row',
        children: [
          {
            id: 'contents-viewport-pane',
            children: ['viewport'],
            size: 55,
          },
          {
            id: 'contents-shader-pane',
            children: ['shader'],
            size: 45,
          },
        ],
      },
      rightTopEdgeBar: {
        children: ['inspector', 'environment', 'rendering'],
        activeViewId: 'inspector',
        size: 300,
        minSize: 220,
      },
      bottomLeftEdgeBar: {
        children: ['assets'],
        size: 200,
        minSize: 150,
        collapsed: true,
      },
      bottomRightEdgeBar: {
        children: ['console', 'profiler'],
        activeViewId: 'console',
        size: 200,
        minSize: 150,
      },
      statusBar,
    };
  }

  if (presetId === WORKSPACE_LAYOUT_PRESET.QUAD_VIEW) {
    return {
      topBar,
      leftTopEdgeBar: {
        children: ['hierarchy'],
        size: 240,
        minSize: 200,
      },
      contents: {
        children: ['viewport', 'shader'],
        activeViewId: 'viewport',
      },
      rightTopEdgeBar: {
        children: ['inspector', 'environment', 'rendering'],
        activeViewId: 'inspector',
        size: 290,
        minSize: 220,
      },
      bottomLeftEdgeBar: {
        children: ['assets'],
        size: 200,
        minSize: 150,
        collapsed: true,
      },
      bottomRightEdgeBar: {
        children: ['console', 'profiler'],
        activeViewId: 'console',
        size: 200,
        minSize: 150,
        collapsed: true,
      },
      statusBar,
    };
  }

  if (presetId === WORKSPACE_LAYOUT_PRESET.MINIMAL) {
    return {
      topBar,
      leftTopEdgeBar: {
        children: ['hierarchy'],
        size: 240,
        minSize: 200,
        collapsed: true,
      },
      contents: {
        children: ['viewport', 'shader'],
        activeViewId: 'viewport',
      },
      rightTopEdgeBar: {
        children: ['inspector', 'environment', 'rendering'],
        activeViewId: 'inspector',
        size: 300,
        minSize: 220,
        collapsed: true,
      },
      bottomLeftEdgeBar: {
        children: ['assets'],
        size: 200,
        minSize: 150,
        collapsed: true,
      },
      bottomRightEdgeBar: {
        children: ['console', 'profiler'],
        activeViewId: 'console',
        size: 200,
        minSize: 150,
        collapsed: true,
      },
      statusBar,
    };
  }

  return {
    topBar,
    leftTopEdgeBar: {
      children: ['hierarchy'],
      size: 260,
      minSize: 200,
    },
    contents: {
      children: ['viewport', 'shader'],
      activeViewId: 'viewport',
    },
    rightTopEdgeBar: {
      children: ['inspector', 'environment', 'rendering'],
      activeViewId: 'inspector',
      size: 320,
      minSize: 240,
    },
    bottomLeftEdgeBar: {
      children: ['assets'],
      size: 220,
      minSize: 150,
    },
    bottomRightEdgeBar: {
      children: ['console', 'profiler'],
      activeViewId: 'console',
      size: 220,
      minSize: 150,
    },
    statusBar,
  };
}
