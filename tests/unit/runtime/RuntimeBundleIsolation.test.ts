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

function collectTsFilesRecursive(fsMod: NodeFsLite, dir: string, out: string[]): void {
  const entries = fsMod.readdirSync(dir, { withFileTypes: true });
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const fullPath = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      collectTsFilesRecursive(fsMod, fullPath, out);
    } else if (entry.name.endsWith('.ts')) {
      out.push(fullPath);
    }
  }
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
  it('forbids any editor/UI/React/RedDokia imports recursively inside src/runtime/', async () => {
    const fsMod = await loadFs();
    const files: string[] = [];
    collectTsFilesRecursive(fsMod, 'src/runtime', files);
    expect(files.length).toBeGreaterThanOrEqual(10);

    const violations: string[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const filePath = files[i];
      const content = fsMod.readFileSync(filePath, 'utf8');
      for (const forbidden of FORBIDDEN_IMPORTS) {
        if (content.includes(forbidden)) {
          violations.push(`${filePath} references ${forbidden}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('verifies built public/runtime/redgpu-scene-loader.js contains zero editor symbols and stays lightweight (< 150 KiB)', async () => {
    const fsMod = await loadFs();
    const bundlePath = 'public/runtime/redgpu-scene-loader.js';
    if (!fsMod.existsSync(bundlePath)) {
      return;
    }
    const content = fsMod.readFileSync(bundlePath, 'utf8');
    expect(content.length).toBeLessThan(150 * 1024);
    for (const forbidden of FORBIDDEN_IMPORTS) {
      expect(content).not.toContain(forbidden);
    }

    const dtsPath = 'public/runtime/redgpu-scene-loader.d.ts';
    expect(fsMod.existsSync(dtsPath)).toBe(true);
    const dts = fsMod.readFileSync(dtsPath, 'utf8');
    expect(dts).toContain('export declare function loadRedGPUScene');
    expect(dts).toContain('LoadRedGPUSceneProgress');
    expect(dts).toContain('signal?: AbortSignal');
  });
});
