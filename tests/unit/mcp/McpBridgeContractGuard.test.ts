import { describe, expect, it, vi } from 'vitest';
import { McpToolRegistry, type McpToolHost } from '../../../src/editor/mcp/McpToolRegistry';

interface NodeFsLite {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}

async function loadFs(): Promise<NodeFsLite> {
  const modName = 'node:' + 'fs';
  return (await import(/* @vite-ignore */ modName)) as NodeFsLite;
}

function createMinimalDeclarationHost(): McpToolHost {
  const noop = vi.fn(() => null);
  return new Proxy({} as McpToolHost, {
    get: () => noop,
  });
}

describe('MCP Bridge ↔ Editor 1:1 Contract & Version SSOT Guard', () => {
  it('keeps mcp/redgpu-editor-mcp.mjs FALLBACK_TOOLS 1:1 synchronized with McpToolRegistry declarations', async () => {
    const fs = await loadFs();
    const registry = new McpToolRegistry(createMinimalDeclarationHost());
    const editorToolNames = registry
      .getDeclarations()
      .map((d) => d.name)
      .sort();

    const bridgeSrc = fs.readFileSync('mcp/redgpu-editor-mcp.mjs', 'utf8');
    const blockMatch = bridgeSrc.match(/const FALLBACK_TOOLS = \[([\s\S]*?)\n\];/);
    expect(blockMatch).not.toBeNull();

    const fallbackNames = [...(blockMatch?.[1] ?? '').matchAll(/name:\s*'([^']+)'/g)]
      .map((m) => m[1])
      .sort();

    expect(fallbackNames).toEqual(editorToolNames);
  });

  it('keeps root package.json version synchronized with mcp/package.json and MCP bridge SSOT', async () => {
    const fs = await loadFs();
    const rootPkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version: string };
    const mcpPkg = JSON.parse(fs.readFileSync('mcp/package.json', 'utf8')) as {
      name: string;
      version: string;
      private?: boolean;
    };
    const bridgeSrc = fs.readFileSync('mcp/redgpu-editor-mcp.mjs', 'utf8');
    const popoverSrc = fs.readFileSync('src/ui/components/overlays/McpStatusPopover.tsx', 'utf8');
    const mcpReadme = fs.readFileSync('mcp/README.md', 'utf8');
    const rootReadme = fs.readFileSync('README.md', 'utf8');
    const rootReadmeKo = fs.readFileSync('README.ko.md', 'utf8');

    const badgeVersion = rootPkg.version.replace(/-/g, '--');

    expect(mcpPkg.version).toBe(rootPkg.version);
    expect(mcpPkg.private).not.toBe(true);
    expect(bridgeSrc).toContain("new URL('./package.json', import.meta.url)");
    expect(bridgeSrc).not.toMatch(/version:\s*'0\.0\.\d+'/);
    expect(popoverSrc).toContain(`${mcpPkg.name}@latest`);
    expect(mcpReadme).toContain(`${mcpPkg.name}@latest`);
    expect(mcpReadme).toContain(`v${rootPkg.version}`);
    expect(rootReadme).toContain(`${mcpPkg.name}@latest`);
    expect(rootReadme).toContain(`badge/version-${badgeVersion}-`);
    expect(rootReadme).toContain(`v${rootPkg.version}`);
    expect(rootReadmeKo).toContain(`${mcpPkg.name}@latest`);
    expect(rootReadmeKo).toContain(`badge/version-${badgeVersion}-`);
    expect(rootReadmeKo).toContain(`v${rootPkg.version}`);
  });

  it('keeps mcp/README.md tool count synchronized with registered MCP tool count', async () => {
    const fs = await loadFs();
    const registry = new McpToolRegistry(createMinimalDeclarationHost());
    const toolCount = registry.getDeclarations().length;
    const readme = fs.readFileSync('mcp/README.md', 'utf8');

    expect(readme).toContain(`${toolCount}개 MCP 도구`);
  });
});
