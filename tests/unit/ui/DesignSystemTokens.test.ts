import { describe, expect, it } from 'vitest';
import { ICON_SIZE } from '../../../src/ui/iconSizes';

interface FsDirentLite {
  name: string;
  isDirectory(): boolean;
}

interface NodeFsLite {
  readFileSync(filePath: string, encoding: 'utf8'): string;
  readdirSync(dirPath: string, options: { withFileTypes: true }): FsDirentLite[];
}

function isNodeFsLite(value: unknown): value is NodeFsLite {
  return (
    typeof value === 'object' &&
    value !== null &&
    'readFileSync' in value &&
    'readdirSync' in value &&
    typeof value.readFileSync === 'function' &&
    typeof value.readdirSync === 'function'
  );
}

async function loadFs(): Promise<NodeFsLite> {
  const modName = 'node:' + 'fs';
  const mod: unknown = await import(/* @vite-ignore */ modName);
  if (!isNodeFsLite(mod)) {
    throw new Error('node:fs unavailable in Vitest node environment');
  }
  return mod;
}

function walkCssFiles(fsMod: NodeFsLite, dir: string, out: string[] = []): string[] {
  for (const entry of fsMod.readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      walkCssFiles(fsMod, full, out);
    } else if (full.endsWith('.module.css')) {
      out.push(full);
    }
  }
  return out;
}

const GRAPHIC_FONT_EXCEPTIONS = new Set([
  'ViewportViewCube.module.css',
  'CompassDial.module.css',
  'ElevationDial.module.css',
]);

describe('Design System Tokens (v0.0.30 SSOT)', () => {
  it('locks ICON_SIZE to the 4-step studio scale (12 / 14 / 16 / 24)', () => {
    expect(ICON_SIZE).toEqual({
      XS: 12,
      SM: 14,
      MD: 16,
      LG: 24,
    });
  });

  it('defines all required typography, layout height, and radius tokens in tokens.css', async () => {
    const fsMod = await loadFs();
    const tokensCss = fsMod.readFileSync('src/ui/tokens.css', 'utf8');
    const required = [
      '--ed-text-3xs',
      '--ed-text-2xs',
      '--ed-text-xs',
      '--ed-text-sm',
      '--ed-text-md',
      '--ed-text-lg',
      '--ed-toolbar-height',
      '--ed-subbar-height',
      '--ed-col-header-height',
      '--ed-row-height',
      '--ed-control-height',
      '--ed-icon-btn-sm',
      '--ed-radius-xs',
      '--ed-radius-sm',
      '--ed-radius-md',
    ];
    for (const token of required) {
      expect(tokensCss).toContain(`${token}:`);
    }
  });

  it('has zero undefined var(--ed-*) references across src/ui CSS modules', async () => {
    const fsMod = await loadFs();
    const tokensCss = fsMod.readFileSync('src/ui/tokens.css', 'utf8');
    const defined = new Set(
      [...tokensCss.matchAll(/(--ed-[a-z0-9-]+)\s*:/g)].map((m) => m[1])
    );
    const undefinedRefs: string[] = [];
    for (const file of walkCssFiles(fsMod, 'src/ui')) {
      const content = fsMod.readFileSync(file, 'utf8');
      const base = file.split('/').pop() ?? file;
      for (const m of content.matchAll(/var\((--ed-[a-z0-9-]+)(?:\s*,[^)]+)?\)/g)) {
        if (!defined.has(m[1])) {
          undefinedRefs.push(`${base}: ${m[1]}`);
        }
      }
    }
    expect(undefinedRefs).toEqual([]);
  });

  it('has zero non-graphic hardcoded font-size px literals in src/ui CSS modules', async () => {
    const fsMod = await loadFs();
    const hardcoded: string[] = [];
    for (const file of walkCssFiles(fsMod, 'src/ui')) {
      const base = file.split('/').pop() ?? file;
      if (GRAPHIC_FONT_EXCEPTIONS.has(base)) continue;
      const content = fsMod.readFileSync(file, 'utf8');
      for (const m of content.matchAll(/font-size:\s*([^;]+);/g)) {
        const val = m[1].trim();
        if (!val.startsWith('var(') && val !== 'inherit') {
          hardcoded.push(`${base}: ${val}`);
        }
      }
    }
    expect(hardcoded).toEqual([]);
  });
});
