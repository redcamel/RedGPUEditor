import { describe, expect, it, vi } from 'vitest';
import { MCP_BRIDGE_STATE } from '../../../src/editor/mcp/McpTypes';
import {
  McpToolRegistry,
  type McpToolHost,
} from '../../../src/editor/mcp/McpToolRegistry';
import {
  McpBridgeClient,
  type WebSocketLike,
} from '../../../src/editor/mcp/McpBridgeClient';
import {
  createDefaultEnvironmentSnapshot,
  createDefaultPBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { createDefaultPostEffectSnapshot } from '../../../src/editor/core/RenderDiagnosticsTypes';

class FakeWebSocket implements WebSocketLike {
  readyState: number = 0;
  sent: string[] = [];
  closed: boolean = false;
  #listeners: Map<string, Set<(event: unknown) => void>> = new Map();

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    let set = this.#listeners.get(type);
    if (!set) {
      set = new Set();
      this.#listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.#listeners.get(type)?.delete(listener);
  }

  emit(type: string, event: unknown = {}): void {
    if (type === 'open') this.readyState = 1;
    if (type === 'close') this.readyState = 3;
    const set = this.#listeners.get(type);
    if (!set) return;
    for (const fn of Array.from(set)) {
      fn(event);
    }
  }
}

function createStubRegistry(): McpToolRegistry {
  const host: McpToolHost = {
    exportSceneJson: vi.fn(() => JSON.stringify({ sceneName: 'Demo', nodes: [] })),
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
    addNode: vi.fn(() => 'sphere-1'),
    renameObject: vi.fn(() => true),
    removeSelectedObjects: vi.fn(),
    reparentRelative: vi.fn(() => true),
    setNodeVisibility: vi.fn(() => true),
    importAssetFiles: vi.fn(async () => []),
    instantiateGltfAsset: vi.fn(async () => 'gltf-1'),
    captureViewportScreenshot: vi.fn(async () => null),
    undo: vi.fn(() => true),
    redo: vi.fn(() => true),
  };
  return new McpToolRegistry(host);
}

describe('McpBridgeClient', () => {
  it('starts disconnected by default (Opt-in OFF) and creates zero sockets until enabled', () => {
    const factory = vi.fn(() => new FakeWebSocket());
    const client = new McpBridgeClient({
      registry: createStubRegistry(),
      editorVersion: '0.0.37',
      getSceneName: () => 'Demo',
      webSocketFactory: factory,
    });

    expect(client.enabled).toBe(false);
    expect(client.state).toBe(MCP_BRIDGE_STATE.DISCONNECTED);
    expect(factory).not.toHaveBeenCalled();
    client.dispose();
  });

  it('sends hello on open and dispatches JSON-RPC call -> result round-trip', async () => {
    const fakeWs = new FakeWebSocket();
    const client = new McpBridgeClient({
      registry: createStubRegistry(),
      editorVersion: '0.0.37',
      getSceneName: () => 'StudioScene',
      webSocketFactory: () => fakeWs,
    });

    client.setEnabled(true);
    expect(client.state).toBe(MCP_BRIDGE_STATE.CONNECTING);

    fakeWs.emit('open');
    expect(client.state).toBe(MCP_BRIDGE_STATE.CONNECTED);
    expect(fakeWs.sent.length).toBe(1);
    const hello = JSON.parse(fakeWs.sent[0]) as {
      type: string;
      sceneName: string;
      tools: unknown[];
    };
    expect(hello.type).toBe('hello');
    expect(hello.sceneName).toBe('StudioScene');
    expect(hello.tools.length).toBe(38);

    // Malformed JSON should be ignored safely
    fakeWs.emit('message', { data: '{invalid-json' });

    // Valid call message
    fakeWs.emit('message', {
      data: JSON.stringify({
        type: 'call',
        id: 'req-42',
        name: 'get_scene_summary',
        args: {},
      }),
    });

    await new Promise((r) => setTimeout(r, 10));
    expect(fakeWs.sent.length).toBe(2);
    const reply = JSON.parse(fakeWs.sent[1]) as {
      type: string;
      id: string;
      ok: boolean;
      data: { sceneName: string };
    };
    expect(reply.type).toBe('result');
    expect(reply.id).toBe('req-42');
    expect(reply.ok).toBe(true);
    expect(reply.data.sceneName).toBe('Demo');

    client.dispose();
    expect(fakeWs.closed).toBe(true);
  });

  it('reconnects after socket close and stops cleanly on dispose()', () => {
    vi.useFakeTimers();
    try {
      const sockets: FakeWebSocket[] = [];
      const client = new McpBridgeClient({
        registry: createStubRegistry(),
        editorVersion: '0.0.37',
        getSceneName: () => 'Demo',
        webSocketFactory: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      });

      client.setEnabled(true);
      expect(sockets.length).toBe(1);

      sockets[0].emit('close');
      expect(client.state).toBe(MCP_BRIDGE_STATE.CONNECTING);

      vi.advanceTimersByTime(1000);
      expect(sockets.length).toBe(2);

      client.dispose();
      vi.advanceTimersByTime(20000);
      expect(sockets.length).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tracks connected MCP peer clientInfo from bridge_info and clears it on disconnect', () => {
    const fakeWs = new FakeWebSocket();
    const client = new McpBridgeClient({
      registry: createStubRegistry(),
      editorVersion: '0.0.40-alpha',
      getSceneName: () => 'Demo',
      webSocketFactory: () => fakeWs,
    });

    const listener = vi.fn();
    client.subscribe(listener);

    expect(client.peerInfo).toBeNull();
    client.setEnabled(true);
    fakeWs.emit('open');

    fakeWs.emit('message', {
      data: JSON.stringify({
        type: 'bridge_info',
        clientName: 'antigravity-client',
        clientVersion: '1.2.3',
        bridgeVersion: '0.0.40-alpha',
      }),
    });

    expect(client.peerInfo).toEqual({
      clientName: 'antigravity-client',
      clientVersion: '1.2.3',
      bridgeVersion: '0.0.40-alpha',
    });
    expect(listener).toHaveBeenCalled();

    client.setEnabled(false);
    expect(client.peerInfo).toBeNull();
    client.dispose();
  });
});
