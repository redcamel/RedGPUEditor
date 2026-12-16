import { describe, expect, it, vi } from 'vitest';
import { McpManager, type McpGlobalTarget } from '../../../src/editor/mcp/McpManager';
import type { McpToolHost } from '../../../src/editor/mcp/McpToolRegistry';
import { MCP_BRIDGE_STATE } from '../../../src/editor/mcp/McpTypes';
import type { WebSocketLike } from '../../../src/editor/mcp/McpBridgeClient';
import {
  createDefaultEnvironmentSnapshot,
  createDefaultPBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { createDefaultPostEffectSnapshot } from '../../../src/editor/core/RenderDiagnosticsTypes';

function createStubHost(): McpToolHost {
  return {
    exportSceneJson: vi.fn(() => JSON.stringify({ sceneName: 'MgrScene', nodes: [] })),
    getSelectedIds: vi.fn(() => []),
    setSelection: vi.fn(),
    getObjectTransform: vi.fn(() => null),
    setObjectTransform: vi.fn(() => false),
    getPBRMaterialState: vi.fn(() => createDefaultPBRMaterialSnapshot()),
    setPBRMaterialState: vi.fn(() => true),
    getLightState: vi.fn(() => null),
    setLightState: vi.fn(() => false),
    getCameraState: vi.fn(() => null),
    getEnvironmentState: vi.fn(() => createDefaultEnvironmentSnapshot()),
    setEnvironmentState: vi.fn(() => true),
    applyEnvironmentPreset: vi.fn(() => true),
    getPostEffectState: vi.fn(() => createDefaultPostEffectSnapshot()),
    setPostEffectState: vi.fn(() => true),
    applyRenderingPreset: vi.fn(() => true),
    setShadingMode: vi.fn(),
    listAssets: vi.fn(() => []),
    addNode: vi.fn(() => 'box-1'),
    renameObject: vi.fn(() => true),
    removeSelectedObjects: vi.fn(),
    reparentRelative: vi.fn(() => true),
    setNodeVisibility: vi.fn(() => true),
    importAssetFiles: vi.fn(async () => []),
    instantiateGltfAsset: vi.fn(async () => 'gltf-1'),
    captureViewportScreenshot: vi.fn(async () => 'data:image/jpeg;base64,AAAA'),
    undo: vi.fn(() => true),
    redo: vi.fn(() => true),
  };
}

function createNoopSocket(): WebSocketLike {
  return {
    readyState: 0,
    send: vi.fn(),
    close: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
}

describe('McpManager', () => {
  it('encapsulates registry, bridge client, and window.__REDGPU_EDITOR__ lifecycle cleanly', async () => {
    const fakeGlobal: McpGlobalTarget = {};
    const host = createStubHost();
    const manager = new McpManager({
      host,
      editorVersion: '0.0.37',
      getSceneName: () => 'MgrScene',
      webSocketFactory: () => createNoopSocket(),
      globalTarget: fakeGlobal,
    });

    expect(manager.toolCount).toBe(38);
    expect(manager.state).toBe(MCP_BRIDGE_STATE.DISCONNECTED);
    expect(manager.enabled).toBe(false);
    expect(fakeGlobal.__REDGPU_EDITOR__?.version).toBe('0.0.37');
    expect(fakeGlobal.__REDGPU_EDITOR__?.listTools().length).toBe(38);

    const activities: Array<{ phase: string; toolName: string; activeCount: number }> = [];
    const unsubActivity = manager.subscribeActivity((ev) => {
      activities.push({ phase: ev.phase, toolName: ev.toolName, activeCount: ev.activeCount });
    });
    const summary = await manager.executeTool('get_scene_summary');
    expect(summary.ok).toBe(true);
    expect((summary.data as { sceneName: string }).sceneName).toBe('MgrScene');
    expect(activities).toEqual([
      { phase: 'start', toolName: 'get_scene_summary', activeCount: 1 },
      { phase: 'end', toolName: 'get_scene_summary', activeCount: 0 },
    ]);
    unsubActivity();

    expect(manager.toggle()).toBe(true);
    expect(manager.enabled).toBe(true);
    expect(manager.state).toBe(MCP_BRIDGE_STATE.CONNECTING);

    // Idempotent dispose removes global bridge cleanly
    manager.dispose();
    expect(fakeGlobal.__REDGPU_EDITOR__).toBeUndefined();
    expect(manager.toggle()).toBe(false);
    manager.dispose();
  });
});
