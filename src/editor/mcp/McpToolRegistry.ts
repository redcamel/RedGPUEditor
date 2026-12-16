import type { McpToolHandler, McpToolHost, McpToolModule } from './McpHostTypes';
import type {
  EditorWindowMcpBridge,
  McpToolDeclaration,
  McpToolResult,
} from './McpTypes';
import { createLookDevEnvMcpTools } from './tools/LookDevEnvMcpTools';
import { createMaterialShaderMcpTools } from './tools/MaterialShaderMcpTools';
import { createMedia3DMcpTools } from './tools/Media3DMcpTools';
import { createNodeTransformMcpTools } from './tools/NodeTransformMcpTools';
import {
  buildPresetsHelpPayload,
  createSceneQueryMcpTools,
} from './tools/SceneQueryMcpTools';
import { createViewportCameraMcpTools } from './tools/ViewportCameraMcpTools';
import { createUI2DTimelineMcpTools } from './tools/UI2DTimelineMcpTools';

export type { McpToolHost } from './McpHostTypes';

export interface McpToolActivityEvent {
  phase: 'start' | 'end';
  toolName: string;
  ok?: boolean;
  activeCount: number;
}

export type McpToolActivityListener = (event: McpToolActivityEvent) => void;

export class McpToolRegistry {
  #declarations: McpToolDeclaration[] = [];
  #handlers: Map<string, McpToolHandler> = new Map();
  #activityListeners: Set<McpToolActivityListener> = new Set();
  #activeExecutions: number = 0;

  constructor(host: McpToolHost) {
    const modules: McpToolModule[] = [
      createSceneQueryMcpTools(host, () => this.#declarations),
      createNodeTransformMcpTools(host),
      createViewportCameraMcpTools(host),
      createMaterialShaderMcpTools(host),
      createLookDevEnvMcpTools(host),
      createMedia3DMcpTools(host),
      createUI2DTimelineMcpTools(host),
    ];

    for (let i = 0; i < modules.length; i += 1) {
      const mod = modules[i];
      for (let d = 0; d < mod.declarations.length; d += 1) {
        this.#declarations.push(mod.declarations[d]);
      }
      const names = Object.keys(mod.handlers);
      for (let n = 0; n < names.length; n += 1) {
        const name = names[n];
        this.#handlers.set(name, mod.handlers[name]);
      }
    }
  }

  getDeclarations(): McpToolDeclaration[] {
    return this.#declarations;
  }

  getHelpPayload(): Record<string, unknown> {
    return buildPresetsHelpPayload(this.#declarations);
  }

  subscribeActivity(listener: McpToolActivityListener): () => void {
    this.#activityListeners.add(listener);
    return () => {
      this.#activityListeners.delete(listener);
    };
  }

  #emitActivity(event: McpToolActivityEvent): void {
    for (const listener of this.#activityListeners) {
      listener(event);
    }
  }

  createWindowBridge(version: string): EditorWindowMcpBridge {
    return {
      version,
      help: () => this.getHelpPayload(),
      listTools: () => this.getDeclarations(),
      call: (name: string, args?: Record<string, unknown>) => this.execute(name, args ?? {}),
      getSceneSummary: () => this.execute('get_scene_summary', {}),
      captureScreenshot: (maxWidth?: number) =>
        this.execute('capture_viewport_screenshot', maxWidth ? { maxWidth } : {}),
      undo: () => this.execute('undo_or_redo', { action: 'undo' }),
      redo: () => this.execute('undo_or_redo', { action: 'redo' }),
    };
  }

  async execute(name: string, rawArgs: Record<string, unknown> = {}): Promise<McpToolResult> {
    const handler = this.#handlers.get(name);
    if (!handler) {
      return {
        ok: false,
        error: `Unknown tool "${name}". Available: ${this.#declarations.map((d) => d.name).join(', ')}`,
      };
    }
    this.#activeExecutions += 1;
    this.#emitActivity({
      phase: 'start',
      toolName: name,
      activeCount: this.#activeExecutions,
    });
    let resultOk = false;
    try {
      const result = await handler(rawArgs);
      resultOk = result.ok;
      return result;
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    } finally {
      this.#activeExecutions = Math.max(0, this.#activeExecutions - 1);
      this.#emitActivity({
        phase: 'end',
        toolName: name,
        ok: resultOk,
        activeCount: this.#activeExecutions,
      });
    }
  }
}
