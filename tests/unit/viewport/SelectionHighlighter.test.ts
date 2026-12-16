import type * as RedGPU from 'redgpu';
import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import {
  OUTLINE_VERTEX_COUNT,
  OUTLINE_VERTEX_STRIDE,
  SelectionHighlighter,
  writeQuadBorderVertices,
  type SpriteOutlineSlot,
} from '../../../src/editor/viewport/visualizers/SelectionHighlighter';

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

  it('attaches, updates aspect/transform, detaches, and disposes billboard outline slots cleanly', () => {
    const bus = new EditorEventBus();
    const sprite = {
      ...createMockNode(true),
      x: 2,
      y: 3,
      z: -1,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      modelMatrix: null,
      useBillboard: true,
      usePixelSize: false,
      worldSize: 2.5,
      pixelSize: 128,
      renderRatioX: 4,
      renderRatioY: 2,
    };
    let selected: Array<typeof sprite> = [sprite];

    const attachedMeshes = new Set<object>();
    let vertexUploads = 0;
    let destroyedBuffers = 0;
    let disposedFactory = false;
    const createdMeshes: Array<Record<string, unknown>> = [];

    const highlighter = new SelectionHighlighter(
      bus,
      () => selected as unknown as RedGPU.Display.Mesh[],
      {
        scene: {
          addChild: (child) => attachedMeshes.add(child),
          removeChild: (child) => attachedMeshes.delete(child),
        },
        createSlot: (): SpriteOutlineSlot => {
          const outlineMesh = {
            x: 0,
            y: 0,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            useBillboard: true,
            usePixelSize: false,
            worldSize: 1,
            pixelSize: 128,
          };
          createdMeshes.push(outlineMesh);
          const vertexData = new Float32Array(OUTLINE_VERTEX_COUNT * OUTLINE_VERTEX_STRIDE);
          writeQuadBorderVertices(vertexData, 1);
          return {
            mesh: outlineMesh as unknown as RedGPU.Display.Sprite3D,
            vertexBuffer: {
              updateAllData: () => {
                vertexUploads += 1;
              },
              destroy: () => {
                destroyedBuffers += 1;
              },
            } as unknown as RedGPU.Resource.VertexBuffer,
            vertexData,
            lastAspect: 1,
            attached: false,
          };
        },
        disposeFactory: () => {
          disposedFactory = true;
        },
      }
    );

    expect(attachedMeshes.size).toBe(1);
    expect(vertexUploads).toBe(1);
    expect(createdMeshes).toHaveLength(1);
    expect(createdMeshes[0].x).toBe(2);
    expect(createdMeshes[0].y).toBe(3);
    expect(createdMeshes[0].worldSize).toBe(2.5);

    selected = [];
    bus.emit(EDITOR_EVENT.SELECTION_CHANGED, { selectedIds: [] });
    expect(attachedMeshes.size).toBe(0);

    highlighter.dispose();
    expect(destroyedBuffers).toBe(1);
    expect(disposedFactory).toBe(true);
  });
});
