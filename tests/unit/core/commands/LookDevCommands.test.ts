import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  TONE_MAPPING_MODES,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
} from '../../../../src/editor/core/LookDevTypes';
import { SetEnvironmentPropertyCommand } from '../../../../src/editor/core/commands/SetEnvironmentPropertyCommand';
import { SetLightPropertyCommand } from '../../../../src/editor/core/commands/SetLightPropertyCommand';
import { SetMaterialPropertyCommand } from '../../../../src/editor/core/commands/SetMaterialPropertyCommand';
import { SetMeshShadowCommand } from '../../../../src/editor/core/commands/SetMeshShadowCommand';

describe('LookDev Undo/Redo & Merge Commands', () => {
  it('merges SetMaterialPropertyCommand drags, emits ASSETS_CHANGED when textures change, and restores cleanly', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    let current = createDefaultPBRMaterialSnapshot('#5b8def');
    const mesh = { id: 'mesh-1' };
    let assetChangeCount = 0;

    bus.on(EDITOR_EVENT.ASSETS_CHANGED, () => {
      assetChangeCount += 1;
    });

    const step1 = { ...current, metallicFactor: 0.4 };
    const step2 = { ...current, metallicFactor: 0.9, baseColorTextureId: 'tex-base-1' };

    history.execute(
      new SetMaterialPropertyCommand({
        node: mesh,
        nodeId: 'mesh-1',
        prev: current,
        next: step1,
        applyFn: (_n, s) => {
          current = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'drag-metallic',
        emitAssetsChanged: false,
      })
    );
    history.execute(
      new SetMaterialPropertyCommand({
        node: mesh,
        nodeId: 'mesh-1',
        prev: step1,
        next: step2,
        applyFn: (_n, s) => {
          current = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'drag-metallic',
        emitAssetsChanged: true,
      })
    );

    expect(history.undoCount).toBe(1);
    expect(current.metallicFactor).toBe(0.9);
    expect(current.baseColorTextureId).toBe('tex-base-1');
    expect(assetChangeCount).toBe(1);

    history.undo();
    expect(current.metallicFactor).toBe(0);
    expect(current.baseColorTextureId).toBeNull();
    expect(assetChangeCount).toBe(2);

    history.redo();
    expect(current.metallicFactor).toBe(0.9);
    expect(current.baseColorTextureId).toBe('tex-base-1');
  });

  it('executes, merges, undoes, and redoes SetLightPropertyCommand cleanly', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    let current = createDefaultLightSnapshot('spotLight');
    const node = { id: 'spot-1' };

    const s1 = { ...current, intensity: 2200 };
    const s2 = { ...current, intensity: 4000, enableDebugger: false };

    history.execute(
      new SetLightPropertyCommand({
        node,
        nodeId: 'spot-1',
        prev: current,
        next: s1,
        applyFn: (_n, s) => {
          current = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'spot-drag',
      })
    );
    history.execute(
      new SetLightPropertyCommand({
        node,
        nodeId: 'spot-1',
        prev: s1,
        next: s2,
        applyFn: (_n, s) => {
          current = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'spot-drag',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(current.intensity).toBe(4000);
    expect(current.enableDebugger).toBe(false);

    history.undo();
    expect(current.intensity).toBe(1500);
    expect(current.enableDebugger).toBe(true);

    history.redo();
    expect(current.intensity).toBe(4000);
  });

  it('executes, merges, undoes, and redoes SetEnvironmentPropertyCommand and SetMeshShadowCommand', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    let env = createDefaultEnvironmentSnapshot();

    const env1 = { ...env, ambientLux: 120 };
    const env2 = {
      ...env1,
      useAmbientLight: false,
      ambientLux: 200,
      toneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
    };

    history.execute(
      new SetEnvironmentPropertyCommand({
        sceneId: 'scene-1',
        prev: env,
        next: env1,
        applyFn: (s) => {
          env = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'env-drag',
      })
    );
    history.execute(
      new SetEnvironmentPropertyCommand({
        sceneId: 'scene-1',
        prev: env1,
        next: env2,
        applyFn: (s) => {
          env = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'env-drag',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(env.useAmbientLight).toBe(false);
    expect(env.ambientLux).toBe(200);
    expect(env.toneMappingMode).toBe(TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL);

    history.undo();
    expect(env.useAmbientLight).toBe(true);
    expect(env.ambientLux).toBe(50);
    expect(env.toneMappingMode).toBe(TONE_MAPPING_MODES.ACES_FILMIC_HILL);

    history.redo();
    expect(env.useAmbientLight).toBe(false);

    let shadow = { castShadow: true, receiveShadow: true };
    history.execute(
      new SetMeshShadowCommand({
        node: {},
        nodeId: 'box-1',
        prev: shadow,
        next: { castShadow: false, receiveShadow: true },
        applyFn: (_n, next) => {
          shadow = next;
          return true;
        },
        eventBus: bus,
      })
    );
    expect(shadow.castShadow).toBe(false);
    history.undo();
    expect(shadow.castShadow).toBe(true);
  });
});
