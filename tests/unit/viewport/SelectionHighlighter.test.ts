import type * as RedGPU from 'redgpu';
import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { SelectionHighlighter } from '../../../src/editor/viewport/SelectionHighlighter';

interface MockMeshNode {
  enableDebugger: boolean;
  drawDebugger: { debugMode: 'OBB' | 'AABB' | 'BOTH' | 'COMBINED_AABB' };
  geometry: object | null;
  children: MockMeshNode[];
}

function createMockNode(
  hasGeometry: boolean,
  children: MockMeshNode[] = []
): MockMeshNode {
  return {
    enableDebugger: false,
    drawDebugger: { debugMode: 'OBB' },
    geometry: hasGeometry ? {} : null,
    children,
  };
}

describe('SelectionHighlighter', () => {
  it('uses OBB mode for a selected mesh with its own geometry', () => {
    const bus = new EditorEventBus();
    const mesh = createMockNode(true);
    let selected: MockMeshNode[] = [mesh];

    const highlighter = new SelectionHighlighter(
      bus,
      () => selected as unknown as RedGPU.Display.Mesh[]
    );

    expect(mesh.enableDebugger).toBe(true);
    expect(mesh.drawDebugger.debugMode).toBe('OBB');

    selected = [];
    bus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: [] });
    expect(mesh.enableDebugger).toBe(false);

    highlighter.dispose();
  });

  it('uses COMBINED_AABB mode for a container without geometry that has descendant geometry', () => {
    const bus = new EditorEventBus();
    const leafMesh = createMockNode(true);
    const subGroup = createMockNode(false, [leafMesh]);
    const rootContainer = createMockNode(false, [subGroup]);
    const selected: MockMeshNode[] = [rootContainer];

    const highlighter = new SelectionHighlighter(
      bus,
      () => selected as unknown as RedGPU.Display.Mesh[]
    );

    expect(rootContainer.enableDebugger).toBe(true);
    expect(rootContainer.drawDebugger.debugMode).toBe('COMBINED_AABB');

    highlighter.dispose();
    expect(rootContainer.enableDebugger).toBe(false);
  });

  it('keeps debugger disabled for an empty container with no descendant geometry', () => {
    const bus = new EditorEventBus();
    const emptyChild = createMockNode(false);
    const emptyGroup = createMockNode(false, [emptyChild]);
    const selected: MockMeshNode[] = [emptyGroup];

    const highlighter = new SelectionHighlighter(
      bus,
      () => selected as unknown as RedGPU.Display.Mesh[]
    );

    expect(emptyGroup.enableDebugger).toBe(false);

    emptyChild.geometry = {};
    highlighter.sync();
    expect(emptyGroup.enableDebugger).toBe(true);
    expect(emptyGroup.drawDebugger.debugMode).toBe('COMBINED_AABB');

    highlighter.dispose();
  });

  it('suppresses OBB debugger for billboard or pixel-size sprites and syncs on sprite property change', () => {
    const bus = new EditorEventBus();
    const sprite = {
      ...createMockNode(true),
      useBillboard: true,
      usePixelSize: false,
    };
    const selected = [sprite];

    const highlighter = new SelectionHighlighter(
      bus,
      () => selected as unknown as RedGPU.Display.Mesh[]
    );

    expect(sprite.enableDebugger).toBe(false);

    sprite.useBillboard = false;
    bus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: 'sprite-1',
      property: 'sprite',
      source: 'inspector',
    });
    expect(sprite.enableDebugger).toBe(true);
    expect(sprite.drawDebugger.debugMode).toBe('OBB');

    sprite.usePixelSize = true;
    bus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: 'sprite-1',
      property: 'sprite',
      source: 'inspector',
    });
    expect(sprite.enableDebugger).toBe(false);

    highlighter.dispose();
  });
});
