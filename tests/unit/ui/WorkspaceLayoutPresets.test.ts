import { describe, expect, it } from 'vitest';
import type { RedDokiaLayoutNodeSchema, RedDokiaZoneLayoutSchema } from 'reddokia/react';
import {
  WORKSPACE_LAYOUT_PRESET,
  buildWorkspaceLayoutPreset,
} from '../../../src/ui/layoutPresets';

const EXPECTED_VIEW_IDS = [
  'assets',
  'console',
  'environment',
  'hierarchy',
  'inspector',
  'profiler',
  'rendering',
  'shader',
  'viewport',
];

function collectZoneViewIds(
  node: RedDokiaLayoutNodeSchema | RedDokiaLayoutNodeSchema[] | string[] | undefined
): string[] {
  if (!node) return [];
  if (Array.isArray(node)) {
    const out: string[] = [];
    for (let i = 0; i < node.length; i += 1) {
      const item = node[i];
      if (typeof item === 'string') {
        out.push(item);
      } else {
        out.push(...collectZoneViewIds(item));
      }
    }
    return out;
  }
  if ('children' in node && Array.isArray(node.children)) {
    return collectZoneViewIds(node.children as RedDokiaLayoutNodeSchema[] | string[]);
  }
  return [];
}

function collectAllLayoutViewIds(layout: RedDokiaZoneLayoutSchema): string[] {
  return [
    ...collectZoneViewIds(layout.leftTopEdgeBar),
    ...collectZoneViewIds(layout.leftBottomEdgeBar),
    ...collectZoneViewIds(layout.contents),
    ...collectZoneViewIds(layout.rightTopEdgeBar),
    ...collectZoneViewIds(layout.rightBottomEdgeBar),
    ...collectZoneViewIds(layout.bottomLeftEdgeBar),
    ...collectZoneViewIds(layout.bottomRightEdgeBar),
  ];
}

describe('WorkspaceLayoutPresets (6-Zone Unity/UE5 Architecture)', () => {
  const dummyTopBar = { logoText: 'REDGPU', title: 'Editor v0.0.8' };
  const dummyStatusBar = { left: () => null, right: () => null };

  it('registers all 9 core views without duplicates across every layout preset', () => {
    const presetIds = Object.values(WORKSPACE_LAYOUT_PRESET);
    for (let i = 0; i < presetIds.length; i += 1) {
      const layout = buildWorkspaceLayoutPreset(presetIds[i], dummyTopBar, dummyStatusBar);
      const ids = collectAllLayoutViewIds(layout);
      expect([...ids].sort()).toEqual(EXPECTED_VIEW_IDS);
      expect(layout.topBar).toBe(dummyTopBar);
      expect(layout.statusBar).toBe(dummyStatusBar);
    }
  });

  it('configures Default Studio in standard 6-Zone layout with separated Environment/Rendering/Console', () => {
    const layout = buildWorkspaceLayoutPreset(
      WORKSPACE_LAYOUT_PRESET.DEFAULT,
      dummyTopBar,
      dummyStatusBar
    );

    expect(layout.leftTopEdgeBar).toMatchObject({ children: ['hierarchy'] });
    expect(layout.contents).toMatchObject({
      children: ['viewport', 'shader'],
      activeViewId: 'viewport',
    });
    expect(layout.rightTopEdgeBar).toMatchObject({
      children: ['inspector', 'environment', 'rendering'],
      activeViewId: 'inspector',
    });
    expect(layout.bottomLeftEdgeBar).toMatchObject({ children: ['assets'] });
    expect(layout.bottomRightEdgeBar).toMatchObject({
      children: ['console', 'profiler'],
      activeViewId: 'console',
    });
  });

  it('configures Shader Coding as horizontal side-by-side split and Look-Dev/Minimal edgeBar states', () => {
    const shaderLayout = buildWorkspaceLayoutPreset(
      WORKSPACE_LAYOUT_PRESET.SHADER,
      dummyTopBar,
      dummyStatusBar
    );
    expect(shaderLayout.contents).toMatchObject({
      type: 'row',
      children: [
        { children: ['viewport'], size: 55 },
        { children: ['shader'], size: 45 },
      ],
    });
    expect(shaderLayout.leftTopEdgeBar).toMatchObject({ collapsed: true });
    expect(shaderLayout.bottomLeftEdgeBar).toMatchObject({ collapsed: true });

    const lookDevLayout = buildWorkspaceLayoutPreset(
      WORKSPACE_LAYOUT_PRESET.LOOK_DEV,
      dummyTopBar,
      dummyStatusBar
    );
    expect(lookDevLayout.rightTopEdgeBar).toMatchObject({ activeViewId: 'environment' });
    expect(lookDevLayout.bottomRightEdgeBar).toMatchObject({ activeViewId: 'profiler' });

    const minimalLayout = buildWorkspaceLayoutPreset(
      WORKSPACE_LAYOUT_PRESET.MINIMAL,
      dummyTopBar,
      dummyStatusBar
    );
    expect(minimalLayout.leftTopEdgeBar).toMatchObject({ collapsed: true });
    expect(minimalLayout.rightTopEdgeBar).toMatchObject({ collapsed: true });
    expect(minimalLayout.bottomLeftEdgeBar).toMatchObject({ collapsed: true });
    expect(minimalLayout.bottomRightEdgeBar).toMatchObject({ collapsed: true });
  });
});
