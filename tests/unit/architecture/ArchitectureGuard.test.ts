import { describe, expect, it } from 'vitest';

interface FsDirentLite {
  name: string;
  isDirectory(): boolean;
}

interface FsStatLite {
  isFile(): boolean;
}

interface NodeFsLite {
  readFileSync(filePath: string, encoding: 'utf8'): string;
  readdirSync(dirPath: string, options: { withFileTypes: true }): FsDirentLite[];
  existsSync(filePath: string): boolean;
  statSync(filePath: string): FsStatLite;
}

interface NodePathLite {
  resolve(...segments: string[]): string;
  join(...segments: string[]): string;
  dirname(p: string): string;
  relative(from: string, to: string): string;
}

async function loadNodeModules(): Promise<{ fs: NodeFsLite; path: NodePathLite }> {
  const fsName = 'node:' + 'fs';
  const pathName = 'node:' + 'path';
  const fsMod = (await import(/* @vite-ignore */ fsName)) as NodeFsLite;
  const pathMod = (await import(/* @vite-ignore */ pathName)) as NodePathLite;
  return { fs: fsMod, path: pathMod };
}

const ALLOWED_DOUBLE_CAST_FILES = new Set([
  'editor/viewport/redgpuInternalTypes.ts',
  'editor/mcp/McpBridgeClient.ts',
]);

const ALLOWED_DYNAMIC_OR_SHARED_CSS = new Set([
  'ui/components/dialogs/EditorDialogShell.module.css:.btnSecondary',
  'ui/components/dialogs/EditorDialogShell.module.css:.btnPrimary',
  'ui/components/dialogs/EditorDialogShell.module.css:.btnDanger',
  'ui/panels/timeline/TimelinePanel.module.css:.nodeKindIcon_light',
  'ui/panels/timeline/TimelinePanel.module.css:.nodeKindIcon_particle',
  'ui/panels/timeline/TimelinePanel.module.css:.nodeKindIcon_camera',
  'ui/panels/timeline/TimelinePanel.module.css:.nodeKindIcon_display',
  'ui/panels/timeline/TimelinePanel.module.css:.nodeKindIcon_text',
  'ui/panels/timeline/TimelinePanel.module.css:.nodeKindIcon_gltf',
]);

function walkFiles(
  fs: NodeFsLite,
  path: NodePathLite,
  dir: string,
  extRe: RegExp,
  out: string[] = []
): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fs, path, full, extRe, out);
    } else if (extRe.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function resolveImportToSrcRel(
  fs: NodeFsLite,
  path: NodePathLite,
  srcRoot: string,
  fromFileAbs: string,
  spec: string
): string | null {
  let base: string | null = null;
  if (spec.startsWith('.')) {
    base = path.resolve(path.dirname(fromFileAbs), spec);
  } else if (spec.startsWith('@core/')) {
    base = path.resolve(srcRoot, 'editor/core', spec.slice('@core/'.length));
  } else if (spec.startsWith('@editor/')) {
    base = path.resolve(srcRoot, 'editor', spec.slice('@editor/'.length));
  } else if (spec.startsWith('@ui/')) {
    base = path.resolve(srcRoot, 'ui', spec.slice('@ui/'.length));
  } else if (spec.startsWith('@runtime/')) {
    base = path.resolve(srcRoot, 'runtime', spec.slice('@runtime/'.length));
  }
  if (!base) return null;

  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      const rel = path.relative(srcRoot, c).replace(/\\/g, '/');
      if (!rel.startsWith('..')) return rel;
    }
  }
  return null;
}

function getLayer(rel: string): string {
  if (rel.startsWith('runtime/')) return 'runtime';
  if (rel.startsWith('editor/core/')) return 'editor/core';
  if (rel.startsWith('editor/assets/')) return 'editor/assets';
  if (rel.startsWith('editor/serialization/')) return 'editor/serialization';
  if (rel.startsWith('editor/viewport/')) return 'editor/viewport';
  if (rel.startsWith('editor/controllers/')) return 'editor/controllers';
  if (rel.startsWith('editor/mcp/')) return 'editor/mcp';
  if (rel.startsWith('editor/')) return 'editor(root)';
  if (rel.startsWith('ui/')) return 'ui';
  return 'root';
}

describe('Architecture & Coding Constitution Guard (src/)', () => {
  it('maintains 0 circular dependencies across all src/ TypeScript modules', async () => {
    const { fs, path } = await loadNodeModules();
    const srcRoot = path.resolve('src');
    const tsFiles = walkFiles(fs, path, srcRoot, /\.(ts|tsx)$/);

    const graph = new Map<string, Set<string>>();
    const importRe = /(?:from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\))/g;

    for (const fileAbs of tsFiles) {
      const rel = path.relative(srcRoot, fileAbs).replace(/\\/g, '/');
      const deps = new Set<string>();
      graph.set(rel, deps);
      const text = fs.readFileSync(fileAbs, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = importRe.exec(text)) !== null) {
        const spec = match[1] || match[2];
        const target = resolveImportToSrcRel(fs, path, srcRoot, fileAbs, spec);
        if (target && /\.(ts|tsx)$/.test(target)) {
          deps.add(target);
        }
      }
    }

    const state = new Map<string, number>();
    const cycles: string[] = [];
    const visit = (node: string): void => {
      state.set(node, 1);
      for (const next of graph.get(node) ?? []) {
        const nextState = state.get(next) ?? 0;
        if (nextState === 1) {
          cycles.push(`${node} -> ${next}`);
        } else if (nextState === 0) {
          visit(next);
        }
      }
      state.set(node, 2);
    };

    for (const node of graph.keys()) {
      if ((state.get(node) ?? 0) === 0) visit(node);
    }

    expect(cycles).toEqual([]);
  });

  it('enforces layer DAG boundaries (no upward imports from core/viewport/assets/serialization)', async () => {
    const { fs, path } = await loadNodeModules();
    const srcRoot = path.resolve('src');
    const tsFiles = walkFiles(fs, path, srcRoot, /\.(ts|tsx)$/);

    const violations: string[] = [];
    const importRe = /(?:from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\))/g;

    for (const fileAbs of tsFiles) {
      const rel = path.relative(srcRoot, fileAbs).replace(/\\/g, '/');
      const fromLayer = getLayer(rel);
      const text = fs.readFileSync(fileAbs, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = importRe.exec(text)) !== null) {
        const spec = match[1] || match[2];
        const target = resolveImportToSrcRel(fs, path, srcRoot, fileAbs, spec);
        if (!target || !/\.(ts|tsx)$/.test(target)) continue;
        const toLayer = getLayer(target);
        if (fromLayer === toLayer) continue;

        if (
          fromLayer === 'editor/core' &&
          ['ui', 'editor/viewport', 'editor/controllers', 'editor/mcp', 'editor(root)'].includes(
            toLayer
          )
        ) {
          violations.push(`[${fromLayer} -> ${toLayer}] ${rel} -> ${target}`);
        }
        if (
          ['editor/viewport', 'editor/assets', 'editor/serialization'].includes(fromLayer) &&
          ['ui', 'editor/controllers', 'editor/mcp'].includes(toLayer)
        ) {
          violations.push(`[${fromLayer} -> ${toLayer}] ${rel} -> ${target}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('forbids banned TypeScript syntax, debug leftovers, unapproved double-casts, and UI EventBus leaks', async () => {
    const { fs, path } = await loadNodeModules();
    const srcRoot = path.resolve('src');
    const tsFiles = walkFiles(fs, path, srcRoot, /\.(ts|tsx)$/);
    const violations: string[] = [];

    for (const fileAbs of tsFiles) {
      const rel = path.relative(srcRoot, fileAbs).replace(/\\/g, '/');
      const lines = fs.readFileSync(fileAbs, 'utf8').split(/\r?\n/);

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;

        if (/^\s*(?:export\s+)?enum\s+\w+/.test(line)) {
          violations.push(`${rel}:${i + 1} [enum] ${trimmed}`);
        }
        if (/^\s*(?:private|protected)\s+(?!#)[a-zA-Z_]/.test(line)) {
          violations.push(`${rel}:${i + 1} [private/protected] ${trimmed}`);
        }
        if (/\breadonly\s+[a-zA-Z_#]/.test(line)) {
          violations.push(`${rel}:${i + 1} [readonly] ${trimmed}`);
        }
        if (/:\s*any\b|\bas\s+any\b/.test(line)) {
          violations.push(`${rel}:${i + 1} [any] ${trimmed}`);
        }
        if (/\bconsole\.log\s*\(/.test(line)) {
          violations.push(`${rel}:${i + 1} [console.log] ${trimmed}`);
        }
        if (/\b(?:TODO|FIXME|HACK)\b/.test(line)) {
          violations.push(`${rel}:${i + 1} [TODO/FIXME/HACK] ${trimmed}`);
        }
        if (!ALLOWED_DOUBLE_CAST_FILES.has(rel) && /\bas\s+unknown\s+as\b/.test(line)) {
          violations.push(`${rel}:${i + 1} [double-cast] ${trimmed}`);
        }
        const prevTrimmed = i > 0 ? lines[i - 1].trim() : '';
        if (
          rel.startsWith('ui/') &&
          /^\s*(?:app|editor)\.eventBus\.on\s*\(/.test(line) &&
          !prevTrimmed.endsWith('=>') &&
          !trimmed.endsWith(',')
        ) {
          violations.push(`${rel}:${i + 1} [eventBus-leak] ${trimmed}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('prevents empty leaf directories and single-file micro-directories under src/', async () => {
    const { fs, path } = await loadNodeModules();
    const srcRoot = path.resolve('src');
    const badDirs: string[] = [];

    const checkDir = (dir: string): void => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files = entries.filter((e) => !e.isDirectory());
      const subdirs = entries.filter((e) => e.isDirectory());
      const rel = path.relative(srcRoot, dir).replace(/\\/g, '/') || '.';
      if (subdirs.length === 0 && files.length <= 1) {
        badDirs.push(`src/${rel} (${files.length} files)`);
      }
      for (const s of subdirs) {
        checkDir(path.join(dir, s.name));
      }
    };

    checkDir(srcRoot);
    expect(badDirs).toEqual([]);
  });

  it('prevents dead CSS module classes under src/', async () => {
    const { fs, path } = await loadNodeModules();
    const srcRoot = path.resolve('src');
    const tsFiles = walkFiles(fs, path, srcRoot, /\.(ts|tsx)$/);
    const cssFiles = walkFiles(fs, path, srcRoot, /\.module\.css$/);
    const usedIdentifiers = new Set<string>();
    const refRe = /(?:\.([a-zA-Z_][a-zA-Z0-9_-]*)|\[['"]([a-zA-Z_][a-zA-Z0-9_-]*)['"]\])/g;

    for (const tsAbs of tsFiles) {
      const content = fs.readFileSync(tsAbs, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = refRe.exec(content)) !== null) {
        usedIdentifiers.add(match[1] || match[2]);
      }
    }

    const deadClasses: string[] = [];
    for (const cssAbs of cssFiles) {
      const rel = path.relative(srcRoot, cssAbs).replace(/\\/g, '/');
      const css = fs.readFileSync(cssAbs, 'utf8');
      const seen = new Set<string>();
      const classRe = /\.([a-zA-Z_][a-zA-Z0-9_-]*)/g;
      let match: RegExpExecArray | null;
      while ((match = classRe.exec(css)) !== null) {
        seen.add(match[1]);
      }

      for (const cls of seen) {
        const key = `${rel}:.${cls}`;
        if (ALLOWED_DYNAMIC_OR_SHARED_CSS.has(key)) continue;
        if (!usedIdentifiers.has(cls)) {
          deadClasses.push(key);
        }
      }
    }

    expect(deadClasses).toEqual([]);
  });
});
