import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import { ApplyEnvironmentCommand } from '../../../../src/editor/core/commands/ApplyEnvironmentCommand';
import { ApplyTextureCommand } from '../../../../src/editor/core/commands/ApplyTextureCommand';

describe('AssetCommands (ApplyTexture & ApplyEnvironment)', () => {
  it('executes, undoes, and redoes texture assignment deterministically', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const mesh = { textureId: null as string | null };
    const emitted: string[] = [];

    bus.on(EDITOR_EVENT.PROPERTY_CHANGED, (p) => emitted.push(`prop:${p.property}`));
    bus.on(EDITOR_EVENT.ASSETS_CHANGED, (p) => emitted.push(`asset:${p.reason}`));

    history.execute(
      new ApplyTextureCommand({
        node: mesh,
        nodeId: 'mesh-1',
        prevTextureAssetId: null,
        nextTextureAssetId: 'tex-uuid-1',
        applyFn: (target, assetId) => {
          (target as typeof mesh).textureId = assetId;
          return true;
        },
        eventBus: bus,
      })
    );

    expect(mesh.textureId).toBe('tex-uuid-1');
    expect(emitted).toEqual(['prop:material', 'asset:update']);

    history.undo();
    expect(mesh.textureId).toBeNull();

    history.redo();
    expect(mesh.textureId).toBe('tex-uuid-1');
  });

  it('executes, undoes, and redoes HDR environment assignment deterministically', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    let currentEnvId: string | null = 'hdr-old';

    history.execute(
      new ApplyEnvironmentCommand({
        sceneId: 'scene-1',
        prevEnvironmentAssetId: currentEnvId,
        nextEnvironmentAssetId: 'hdr-new',
        applyFn: (assetId) => {
          currentEnvId = assetId;
          return true;
        },
        eventBus: bus,
      })
    );

    expect(currentEnvId).toBe('hdr-new');

    history.undo();
    expect(currentEnvId).toBe('hdr-old');

    history.redo();
    expect(currentEnvId).toBe('hdr-new');
  });
});
