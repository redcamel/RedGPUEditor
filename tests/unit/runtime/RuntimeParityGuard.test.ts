import { describe, expect, it } from 'vitest';
import { ANIMATION_PROPERTY } from '../../../src/editor/core/AnimationTypes';
import { MATERIAL_TYPE } from '../../../src/editor/core/LookDevTypes';
import { GENERAL_POST_EFFECT_KIND } from '../../../src/editor/core/PostEffectCatalog';
import { NODE_KIND, PRIMITIVE_KIND } from '../../../src/editor/core/PrimitiveTypes';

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
  if (!isNodeFsLite(mod)) throw new Error('node:fs unavailable');
  return mod;
}

const FORBIDDEN_APPLIER_DEPS = [
  'ViewportBridge',
  'ViewportNodeFactory',
  'ViewportEnvSimBridge',
  'ViewportPostEffectBridge',
  'ViewportBillboardNodeHelper',
  'ViewportParticleNodeHelper',
  'Viewport2DNodeHelper',
  'EditorApp',
  'HistoryManager',
  'TransformGizmo',
  'react',
  'reddokia',
];

describe('Runtime Parity & SSOT DAG Guard', () => {
  it('enforces unidirectional DAG in src/runtime/appliers/ (zero editor bridge/UI imports)', async () => {
    const fsMod = await loadFs();
    const entries = fsMod.readdirSync('src/runtime/appliers', { withFileTypes: true });
    const files = entries.filter((e) => !e.isDirectory() && e.name.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(4);

    const violations: string[] = [];
    const importRegex = /^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm;
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const src = fsMod.readFileSync(`src/runtime/appliers/${file.name}`, 'utf8');
      let match: RegExpExecArray | null = importRegex.exec(src);
      while (match !== null) {
        const spec = match[1];
        for (const forbidden of FORBIDDEN_APPLIER_DEPS) {
          if (spec.includes(forbidden)) {
            violations.push(`${file.name} imports forbidden ${forbidden} (${spec})`);
          }
        }
        match = importRegex.exec(src);
      }
      importRegex.lastIndex = 0;
    }
    expect(violations).toEqual([]);
  });

  it('verifies exhaustive coverage of NODE_KIND, PRIMITIVE_KIND, MATERIAL_TYPE, ANIMATION_PROPERTY, and GENERAL_POST_EFFECT_KIND', async () => {
    const fsMod = await loadFs();

    const nodeFactorySrc = fsMod.readFileSync('src/runtime/RuntimeNodeFactory.ts', 'utf8');
    const ui2dFactorySrc = fsMod.readFileSync('src/runtime/RuntimeUI2DFactory.ts', 'utf8');
    for (const key of Object.keys(NODE_KIND)) {
      expect(nodeFactorySrc).toContain(`NODE_KIND.${key}`);
      expect(ui2dFactorySrc).toContain(`NODE_KIND.${key}`);
    }

    const primFactorySrc = fsMod.readFileSync(
      'src/runtime/appliers/PrimitiveGeometryFactory.ts',
      'utf8'
    );
    for (const key of Object.keys(PRIMITIVE_KIND)) {
      expect(primFactorySrc).toContain(`PRIMITIVE_KIND.${key}`);
    }

    const matBridgeSrc = fsMod.readFileSync(
      'src/editor/viewport/material/ViewportMaterialBridge.ts',
      'utf8'
    );
    for (const key of Object.keys(MATERIAL_TYPE)) {
      expect(matBridgeSrc).toContain(`MATERIAL_TYPE.${key}`);
    }

    const animPlayerSrc = fsMod.readFileSync('src/runtime/RuntimeAnimationPlayer.ts', 'utf8');
    const editorAnimSrc = fsMod.readFileSync(
      'src/editor/viewport/ViewportAnimationApplier.ts',
      'utf8'
    );
    for (const key of Object.keys(ANIMATION_PROPERTY)) {
      expect(animPlayerSrc).toContain(`ANIMATION_PROPERTY.${key}`);
      expect(editorAnimSrc).toContain(`ANIMATION_PROPERTY.${key}`);
    }

    const postEffectSrc = fsMod.readFileSync('src/runtime/appliers/PostEffectApplier.ts', 'utf8');
    for (const key of Object.keys(GENERAL_POST_EFFECT_KIND)) {
      expect(postEffectSrc).toContain(`GENERAL_POST_EFFECT_KIND.${key}`);
    }
  });
});
