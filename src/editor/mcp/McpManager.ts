import { McpBridgeClient, type WebSocketLike } from './McpBridgeClient';
import {
  McpToolRegistry,
  type McpToolActivityListener,
  type McpToolHost,
} from './McpToolRegistry';
import type {
  EditorWindowMcpBridge,
  McpBridgePeerInfo,
  McpBridgeState,
  McpToolDeclaration,
  McpToolResult,
} from './McpTypes';
import { WebMcpAdapter } from './WebMcpAdapter';

export interface McpGlobalTarget {
  __REDGPU_EDITOR__?: EditorWindowMcpBridge;
}

export interface McpManagerOptions {
  host: McpToolHost;
  editorVersion: string;
  getSceneName: () => string;
  wsUrl?: string;
  webSocketFactory?: (url: string) => WebSocketLike;
  registerGlobals?: boolean;
  globalTarget?: McpGlobalTarget;
}

export class McpManager {
  #registry: McpToolRegistry;
  #bridgeClient: McpBridgeClient;
  #webMcp: WebMcpAdapter;
  #windowBridge: EditorWindowMcpBridge | null = null;
  #globalTarget: McpGlobalTarget | null = null;
  #disposed: boolean = false;

  constructor(options: McpManagerOptions) {
    this.#registry = new McpToolRegistry(options.host);
    this.#bridgeClient = new McpBridgeClient({
      registry: this.#registry,
      editorVersion: options.editorVersion,
      getSceneName: options.getSceneName,
      wsUrl: options.wsUrl,
      webSocketFactory: options.webSocketFactory,
    });
    this.#webMcp = new WebMcpAdapter();

    if (options.registerGlobals !== false) {
      this.#webMcp.register(this.#registry);
      this.#registerWindowBridge(options.editorVersion, options.globalTarget);
    }
  }

  get state(): McpBridgeState {
    return this.#bridgeClient.state;
  }

  get enabled(): boolean {
    return this.#bridgeClient.enabled;
  }

  get wsUrl(): string {
    return this.#bridgeClient.wsUrl;
  }

  get peerInfo(): McpBridgePeerInfo | null {
    return this.#bridgeClient.peerInfo;
  }

  get toolCount(): number {
    return this.#registry.getDeclarations().length;
  }

  get registry(): McpToolRegistry {
    return this.#registry;
  }

  setEnabled(enabled: boolean): void {
    if (this.#disposed) return;
    this.#bridgeClient.setEnabled(enabled);
  }

  toggle(): boolean {
    if (this.#disposed) return false;
    return this.#bridgeClient.toggle();
  }

  subscribe(listener: (state: McpBridgeState, enabled: boolean) => void): () => void {
    return this.#bridgeClient.subscribe(listener);
  }

  subscribeActivity(listener: McpToolActivityListener): () => void {
    return this.#registry.subscribeActivity(listener);
  }

  getDeclarations(): McpToolDeclaration[] {
    return this.#registry.getDeclarations();
  }

  executeTool(name: string, args: Record<string, unknown> = {}): Promise<McpToolResult> {
    return this.#registry.execute(name, args);
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#unregisterWindowBridge();
    this.#webMcp.dispose();
    this.#bridgeClient.dispose();
  }

  #registerWindowBridge(version: string, explicitTarget?: McpGlobalTarget): void {
    const target =
      explicitTarget ?? (typeof window !== 'undefined' ? (window as McpGlobalTarget) : null);
    if (!target) return;
    const bridge = this.#registry.createWindowBridge(version);
    this.#windowBridge = bridge;
    this.#globalTarget = target;
    target.__REDGPU_EDITOR__ = bridge;
  }

  #unregisterWindowBridge(): void {
    if (this.#globalTarget && this.#windowBridge) {
      if (this.#globalTarget.__REDGPU_EDITOR__ === this.#windowBridge) {
        delete this.#globalTarget.__REDGPU_EDITOR__;
      }
    }
    this.#windowBridge = null;
    this.#globalTarget = null;
  }
}
