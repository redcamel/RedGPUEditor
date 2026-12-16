import type { McpToolRegistry } from './McpToolRegistry';

interface WebMcpToolRegistration {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
}

interface NavigatorModelContextLike {
  registerTool?: (tool: WebMcpToolRegistration) => void;
  unregisterTool?: (name: string) => void;
}

export class WebMcpAdapter {
  #registeredNames: string[] = [];

  register(registry: McpToolRegistry): void {
    if (typeof navigator === 'undefined') return;
    const ctx = (navigator as Navigator & { modelContext?: NavigatorModelContextLike })
      .modelContext;
    if (!ctx || typeof ctx.registerTool !== 'function') return;

    const decls = registry.getDeclarations();
    for (let i = 0; i < decls.length; i += 1) {
      const decl = decls[i];
      try {
        ctx.registerTool({
          name: `redgpu_${decl.name}`,
          description: decl.description,
          inputSchema: decl.parameters as unknown as Record<string, unknown>,
          execute: async (args) => registry.execute(decl.name, args ?? {}),
        });
        this.#registeredNames.push(`redgpu_${decl.name}`);
      } catch {
        // Ignore duplicate or unsupported WebMCP registrations
      }
    }
  }

  dispose(): void {
    if (this.#registeredNames.length === 0 || typeof navigator === 'undefined') return;
    const ctx = (navigator as Navigator & { modelContext?: NavigatorModelContextLike })
      .modelContext;
    if (ctx && typeof ctx.unregisterTool === 'function') {
      for (let i = 0; i < this.#registeredNames.length; i += 1) {
        try {
          ctx.unregisterTool(this.#registeredNames[i]);
        } catch {
          // Ignore
        }
      }
    }
    this.#registeredNames.length = 0;
  }
}
