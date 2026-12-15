import { describe, expect, it } from 'vitest';

interface FsDirentLite {
  name: string;
  isDirectory(): boolean;
}

interface NodeFsLite {
  readFileSync(filePath: string, encoding: 'utf8'): string;
  readdirSync(dirPath: string, options: { withFileTypes: true }): FsDirentLite[];
  existsSync(filePath: string): boolean;
}

function isNodeFsLite(value: unknown): value is NodeFsLite {
  return (
    typeof value === 'object' &&
    value !== null &&
    'readFileSync' in value &&
    'readdirSync' in value &&
    'existsSync' in value &&
    typeof value.readFileSync === 'function' &&
    typeof value.readdirSync === 'function' &&
    typeof value.existsSync === 'function'
  );
}

async function loadFs(): Promise<NodeFsLite> {
  const modName = 'node:' + 'fs';
  const mod: unknown = await import(/* @vite-ignore */ modName);
  if (!isNodeFsLite(mod)) throw new Error('node:fs unavailable');
  return mod;
}

const FORBIDDEN_IMPORTS = [
  'react',
  'react-dom',
  'reddokia',
  'EditorApp',
  'HistoryManager',
  'TransformGizmo',
  'ViewportBridge',
  'lucide-react',
  'radix-ui',
];

describe('Runtime Bundle Isolation (Zero Editor Code Leak)', () => {
  it('forbids any editor/UI/React/RedDokia imports inside src/runtime/', async () => {
    const fsMod = await loadFs();
    const entries = fsMod.readdirSync('src/runtime', { withFileTypes: true });
    const violations: string[] = [];
    for (const entry of entries) {
      if (!entry.name.endsWith('.ts')) continue;
      const content = fsMod.readFileSync(`src/runtime/${entry.name}`, 'utf8');
      for (const forbidden of FORBIDDEN_IMPORTS) {
        if (content.includes(forbidden)) {
          violations.push(`${entry.name} references ${forbidden}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('verifies built public/runtime/redgpu-scene-loader.js contains zero editor symbols and stays lightweight (< 120 KB)', async () => {
    const fsMod = await loadFs();
    const bundlePath = 'public/runtime/redgpu-scene-loader.js';
    if (!fsMod.existsSync(bundlePath)) {
      return;
    }
    const content = fsMod.readFileSync(bundlePath, 'utf8');
    expect(content.length).toBeLessThan(120 * 1024);
    for (const forbidden of FORBIDDEN_IMPORTS) {
      expect(content).not.toContain(forbidden);
    }
  });
});
