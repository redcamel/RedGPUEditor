import { describe, expect, it } from 'vitest';
import type { RedDokiaLayoutNodeSchema, RedDokiaZoneLayoutSchema } from 'reddokia/react';
import {
  WORKSPACE_LAYOUT_PRESET,
  buildWorkspaceLayoutPreset,
} from '../../../src/ui/layoutPresets';

const EXPECTED_CORE_VIEW_IDS = [
  'assets',
  'environment',
  'hierarchy',
  'inspector',
  'rendering',
  'viewport',
];

const EXPECTED_SHADER_PRESET_VIEW_IDS = [
  ...EXPECTED_CORE_VIEW_IDS,
  'shader',
].sort();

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
  const dummyTopBar = { logoText: 'REDGPU', title: 'Editor v0.0.10' };
  const dummyStatusBar = { left: () => null, right: () => null };

  it('registers core views without duplicates and reserves shader tab for Shader preset or on-demand open', () => {
    const presetIds = Object.values(WORKSPACE_LAYOUT_PRESET);
    for (let i = 0; i < presetIds.length; i += 1) {
      const presetId = presetIds[i];
      const layout = buildWorkspaceLayoutPreset(presetId, dummyTopBar, dummyStatusBar);
      const ids = collectAllLayoutViewIds(layout);
      const expected =
        presetId === WORKSPACE_LAYOUT_PRESET.SHADER
          ? EXPECTED_SHADER_PRESET_VIEW_IDS
          : EXPECTED_CORE_VIEW_IDS;
      expect([...ids].sort()).toEqual(expected);
      expect(layout.topBar).toBe(dummyTopBar);
      expect(layout.statusBar).toBe(dummyStatusBar);
    }
  });

  it('configures Default Studio layout with full-width bottom Asset Browser and viewport-only center', () => {
    const layout = buildWorkspaceLayoutPreset(
      WORKSPACE_LAYOUT_PRESET.DEFAULT,
      dummyTopBar,
      dummyStatusBar
    );

    expect(layout.leftTopEdgeBar).toMatchObject({ children: ['hierarchy'] });
    expect(layout.contents).toMatchObject({
      children: ['viewport'],
      activeViewId: 'viewport',
    });
    expect(layout.rightTopEdgeBar).toMatchObject({
      children: ['inspector', 'environment', 'rendering'],
      activeViewId: 'inspector',
    });
    expect(layout.bottomLeftEdgeBar).toMatchObject({ children: ['assets'] });
    expect(layout.bottomRightEdgeBar).toBeUndefined();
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
        { children: ['viewport'], size: 50 },
        { children: ['shader'], size: 50 },
      ],
    });
    expect(shaderLayout.leftTopEdgeBar).toMatchObject({ collapsed: true });
    expect(shaderLayout.rightTopEdgeBar).toMatchObject({ collapsed: true });
    expect(shaderLayout.bottomLeftEdgeBar).toMatchObject({ collapsed: true });

    const lookDevLayout = buildWorkspaceLayoutPreset(
      WORKSPACE_LAYOUT_PRESET.LOOK_DEV,
      dummyTopBar,
      dummyStatusBar
    );
    expect(lookDevLayout.rightTopEdgeBar).toMatchObject({ activeViewId: 'environment' });
    expect(lookDevLayout.bottomLeftEdgeBar).toMatchObject({ children: ['assets'] });

    const minimalLayout = buildWorkspaceLayoutPreset(
      WORKSPACE_LAYOUT_PRESET.MINIMAL,
      dummyTopBar,
      dummyStatusBar
    );
    expect(minimalLayout.leftTopEdgeBar).toMatchObject({ collapsed: true });
    expect(minimalLayout.rightTopEdgeBar).toMatchObject({ collapsed: true });
    expect(minimalLayout.bottomLeftEdgeBar).toMatchObject({ collapsed: true });
  });
});
