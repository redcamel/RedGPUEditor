export const MCP_BRIDGE_STATE = Object.freeze({
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
} as const);

export type McpBridgeState = (typeof MCP_BRIDGE_STATE)[keyof typeof MCP_BRIDGE_STATE];

export interface McpToolJsonSchemaProperty {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description: string;
  enum?: string[];
  items?: { type: 'string' | 'number' | 'boolean' | 'object' };
}

export interface McpToolDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, McpToolJsonSchemaProperty>;
    required?: string[];
  };
}

export interface McpToolResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

export interface EditorWindowMcpBridge {
  version: string;
  help: () => Record<string, unknown>;
  listTools: () => McpToolDeclaration[];
  call: (name: string, args?: Record<string, unknown>) => Promise<McpToolResult>;
  getSceneSummary: () => Promise<McpToolResult>;
  captureScreenshot: (maxWidth?: number) => Promise<McpToolResult>;
  undo: () => Promise<McpToolResult>;
  redo: () => Promise<McpToolResult>;
}

export interface McpHelloMessage {
  type: 'hello';
  clientId: string;
  editorVersion: string;
  sceneName: string;
  tools: McpToolDeclaration[];
}

export interface McpFocusMessage {
  type: 'focus';
  clientId: string;
  sceneName: string;
}

export interface McpCallMessage {
  type: 'call';
  id: string;
  name: string;
  args?: Record<string, unknown>;
}

export interface McpBridgePeerInfo {
  clientName: string | null;
  clientVersion: string | null;
  bridgeVersion: string | null;
}

export interface McpBridgeInfoMessage {
  type: 'bridge_info';
  clientName?: string | null;
  clientVersion?: string | null;
  bridgeVersion?: string | null;
}

export interface McpResultMessage {
  type: 'result';
  id: string;
  ok: boolean;
  data?: unknown;
  error?: string;
}
