import {
  MCP_BRIDGE_STATE,
  type McpBridgeInfoMessage,
  type McpBridgePeerInfo,
  type McpBridgeState,
  type McpCallMessage,
  type McpFocusMessage,
  type McpHelloMessage,
  type McpResultMessage,
} from './McpTypes';
import type { McpToolRegistry } from './McpToolRegistry';

const MCP_ENABLED_STORAGE_KEY = 'redgpu-editor.mcp-enabled.v1';
const DEFAULT_MCP_WS_URL = 'ws://127.0.0.1:41937';
const INITIAL_RETRY_MS = 1000;
const MAX_RETRY_MS = 10000;

export interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
}

export interface McpBridgeClientOptions {
  registry: McpToolRegistry;
  editorVersion: string;
  getSceneName: () => string;
  wsUrl?: string;
  webSocketFactory?: (url: string) => WebSocketLike;
}

function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `redgpu-tab-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function loadSavedEnabledFlag(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(MCP_ENABLED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveEnabledFlag(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (enabled) {
      window.localStorage.setItem(MCP_ENABLED_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(MCP_ENABLED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export class McpBridgeClient {
  #registry: McpToolRegistry;
  #editorVersion: string;
  #getSceneName: () => string;
  #wsUrl: string;
  #webSocketFactory: (url: string) => WebSocketLike;
  #clientId: string;

  #enabled: boolean = false;
  #state: McpBridgeState = MCP_BRIDGE_STATE.DISCONNECTED;
  #peerInfo: McpBridgePeerInfo | null = null;
  #socket: WebSocketLike | null = null;
  #retryTimer: ReturnType<typeof setTimeout> | null = null;
  #retryDelayMs: number = INITIAL_RETRY_MS;
  #disposed: boolean = false;
  #listeners: Set<(state: McpBridgeState, enabled: boolean) => void> = new Set();

  #boundOnFocus: (() => void) | null = null;

  constructor(options: McpBridgeClientOptions) {
    this.#registry = options.registry;
    this.#editorVersion = options.editorVersion;
    this.#getSceneName = options.getSceneName;
    this.#wsUrl = options.wsUrl ?? DEFAULT_MCP_WS_URL;
    this.#webSocketFactory =
      options.webSocketFactory ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
    this.#clientId = generateClientId();

    if (typeof window !== 'undefined') {
      this.#boundOnFocus = () => {
        this.#sendFocus();
      };
      window.addEventListener('focus', this.#boundOnFocus);
    }

    if (loadSavedEnabledFlag()) {
      this.setEnabled(true);
    }
  }

  get state(): McpBridgeState {
    return this.#state;
  }

  get enabled(): boolean {
    return this.#enabled;
  }

  get wsUrl(): string {
    return this.#wsUrl;
  }

  get peerInfo(): McpBridgePeerInfo | null {
    return this.#peerInfo;
  }

  subscribe(listener: (state: McpBridgeState, enabled: boolean) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  setEnabled(nextEnabled: boolean): void {
    if (this.#disposed) return;
    if (this.#enabled === nextEnabled) return;
    this.#enabled = nextEnabled;
    saveEnabledFlag(nextEnabled);
    if (nextEnabled) {
      this.#retryDelayMs = INITIAL_RETRY_MS;
      this.#connect();
    } else {
      this.#clearRetryTimer();
      this.#closeSocket();
      this.#peerInfo = null;
      this.#setState(MCP_BRIDGE_STATE.DISCONNECTED);
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.#enabled);
    return this.#enabled;
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#enabled = false;
    this.#peerInfo = null;
    this.#clearRetryTimer();
    this.#closeSocket();
    if (typeof window !== 'undefined' && this.#boundOnFocus) {
      window.removeEventListener('focus', this.#boundOnFocus);
      this.#boundOnFocus = null;
    }
    this.#listeners.clear();
  }

  #setState(next: McpBridgeState): void {
    this.#state = next;
    this.#notifyListeners();
  }

  #notifyListeners(): void {
    for (const listener of this.#listeners) {
      listener(this.#state, this.#enabled);
    }
  }

  #clearRetryTimer(): void {
    if (this.#retryTimer !== null) {
      clearTimeout(this.#retryTimer);
      this.#retryTimer = null;
    }
  }

  #closeSocket(): void {
    if (!this.#socket) return;
    const sock = this.#socket;
    this.#socket = null;
    try {
      sock.close();
    } catch {
      // Ignore close errors
    }
  }

  #connect(): void {
    if (this.#disposed || !this.#enabled) return;
    this.#clearRetryTimer();
    this.#closeSocket();
    this.#setState(MCP_BRIDGE_STATE.CONNECTING);

    let sock: WebSocketLike;
    try {
      sock = this.#webSocketFactory(this.#wsUrl);
    } catch {
      this.#scheduleReconnect();
      return;
    }

    this.#socket = sock;

    const onOpen = () => {
      if (this.#socket !== sock || this.#disposed) return;
      this.#retryDelayMs = INITIAL_RETRY_MS;
      this.#setState(MCP_BRIDGE_STATE.CONNECTED);
      this.#sendHello(sock);
    };

    const onMessage = (event: unknown) => {
      if (this.#socket !== sock || this.#disposed) return;
      const raw = (event as { data?: unknown })?.data;
      if (typeof raw !== 'string') return;
      void this.#handleIncomingMessage(sock, raw);
    };

    const onCloseOrError = () => {
      if (this.#socket !== sock) return;
      sock.removeEventListener('open', onOpen);
      sock.removeEventListener('message', onMessage);
      sock.removeEventListener('close', onCloseOrError);
      sock.removeEventListener('error', onCloseOrError);
      this.#socket = null;
      this.#peerInfo = null;
      if (!this.#disposed && this.#enabled) {
        this.#scheduleReconnect();
      } else {
        this.#setState(MCP_BRIDGE_STATE.DISCONNECTED);
      }
    };

    sock.addEventListener('open', onOpen);
    sock.addEventListener('message', onMessage);
    sock.addEventListener('close', onCloseOrError);
    sock.addEventListener('error', onCloseOrError);
  }

  #scheduleReconnect(): void {
    if (this.#disposed || !this.#enabled) return;
    this.#setState(MCP_BRIDGE_STATE.CONNECTING);
    this.#clearRetryTimer();
    const delay = this.#retryDelayMs;
    this.#retryDelayMs = Math.min(MAX_RETRY_MS, this.#retryDelayMs * 2);
    this.#retryTimer = setTimeout(() => {
      this.#retryTimer = null;
      this.#connect();
    }, delay);
  }

  #sendHello(sock: WebSocketLike): void {
    const msg: McpHelloMessage = {
      type: 'hello',
      clientId: this.#clientId,
      editorVersion: this.#editorVersion,
      sceneName: this.#getSceneName(),
      tools: this.#registry.getDeclarations(),
    };
    this.#safeSend(sock, msg);
  }

  #sendFocus(): void {
    if (!this.#socket || this.#state !== MCP_BRIDGE_STATE.CONNECTED) return;
    const msg: McpFocusMessage = {
      type: 'focus',
      clientId: this.#clientId,
      sceneName: this.#getSceneName(),
    };
    this.#safeSend(this.#socket, msg);
  }

  #safeSend(sock: WebSocketLike, payload: McpHelloMessage | McpFocusMessage | McpResultMessage): void {
    try {
      sock.send(JSON.stringify(payload));
    } catch {
      // Socket closed before send; close handler will reconnect if enabled
    }
  }

  async #handleIncomingMessage(sock: WebSocketLike, raw: string): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;
    const rawType = (parsed as { type?: unknown }).type;
    if (rawType === 'bridge_info') {
      const info = parsed as McpBridgeInfoMessage;
      this.#peerInfo = {
        clientName:
          typeof info.clientName === 'string' && info.clientName.trim().length > 0
            ? info.clientName.trim()
            : null,
        clientVersion:
          typeof info.clientVersion === 'string' && info.clientVersion.trim().length > 0
            ? info.clientVersion.trim()
            : null,
        bridgeVersion:
          typeof info.bridgeVersion === 'string' && info.bridgeVersion.trim().length > 0
            ? info.bridgeVersion.trim()
            : null,
      };
      this.#notifyListeners();
      return;
    }

    const msg = parsed as Partial<McpCallMessage>;
    if (msg.type !== 'call' || typeof msg.id !== 'string' || typeof msg.name !== 'string') {
      return;
    }

    const args =
      msg.args && typeof msg.args === 'object' && !Array.isArray(msg.args)
        ? msg.args
        : {};
    const res = await this.#registry.execute(msg.name, args);
    if (this.#socket !== sock || this.#disposed) return;

    const reply: McpResultMessage = {
      type: 'result',
      id: msg.id,
      ok: res.ok,
      ...(res.data !== undefined ? { data: res.data } : {}),
      ...(res.error !== undefined ? { error: res.error } : {}),
    };
    this.#safeSend(sock, reply);
  }
}
