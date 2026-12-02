import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  NODE_KIND,
  PRIMITIVE_KIND,
  isTextureTargetMetadata,
} from '../../../../src/editor/core/PrimitiveTypes';
import { ApplyEnvironmentCommand } from '../../../../src/editor/core/commands/ApplyEnvironmentCommand';
import { ApplyTextureCommand } from '../../../../src/editor/core/commands/ApplyTextureCommand';

describe('AssetCommands (ApplyTexture & ApplyEnvironment)', () => {
  it('executes, undoes, and redoes texture assignment with matching assetId event payloads', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const mesh = { textureId: 'tex-uuid-prev' as string | null };
    const emitted: string[] = [];
    const assetEvents: Array<{ reason: string; assetId?: string }> = [];

    bus.on(EDITOR_EVENT.PROPERTY_CHANGED, (p) => emitted.push(`prop:${p.property}`));
    bus.on(EDITOR_EVENT.ASSETS_CHANGED, (p) => {
      emitted.push(`asset:${p.reason}`);
      assetEvents.push({ reason: p.reason, assetId: p.assetId });
    });

    history.execute(
      new ApplyTextureCommand({
        node: mesh,
        nodeId: 'mesh-1',
        prevTextureAssetId: 'tex-uuid-prev',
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
    expect(assetEvents[0]).toEqual({ reason: 'update', assetId: 'tex-uuid-1' });

    history.undo();
    expect(mesh.textureId).toBe('tex-uuid-prev');
    expect(assetEvents[1]).toEqual({ reason: 'update', assetId: 'tex-uuid-prev' });

    history.redo();
    expect(mesh.textureId).toBe('tex-uuid-1');
    expect(assetEvents[2]).toEqual({ reason: 'update', assetId: 'tex-uuid-1' });
  });

  it('clears texture assetId in ASSETS_CHANGED payload when undoing from null initial texture', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const mesh = { textureId: null as string | null };
    const assetIds: Array<string | undefined> = [];

    bus.on(EDITOR_EVENT.ASSETS_CHANGED, (p) => {
      assetIds.push(p.assetId);
    });

    history.execute(
      new ApplyTextureCommand({
        node: mesh,
        nodeId: 'mesh-2',
        prevTextureAssetId: null,
        nextTextureAssetId: 'tex-uuid-1',
        applyFn: (target, assetId) => {
          (target as typeof mesh).textureId = assetId;
          return true;
        },
        eventBus: bus,
      })
    );
    history.undo();

    expect(assetIds).toEqual(['tex-uuid-1', undefined]);
  });

  it('restricts texture target eligibility strictly to primitive meshes', () => {
    expect(
      isTextureTargetMetadata({ nodeKind: NODE_KIND.BOX, primitiveKind: PRIMITIVE_KIND.BOX })
    ).toBe(true);
    expect(
      isTextureTargetMetadata({ nodeKind: NODE_KIND.SPHERE, primitiveKind: PRIMITIVE_KIND.SPHERE })
    ).toBe(true);
    expect(
      isTextureTargetMetadata({ nodeKind: NODE_KIND.PLANE, primitiveKind: PRIMITIVE_KIND.PLANE })
    ).toBe(true);

    expect(isTextureTargetMetadata({ nodeKind: NODE_KIND.GROUP })).toBe(false);
    expect(
      isTextureTargetMetadata({ nodeKind: NODE_KIND.GLTF_MODEL, modelAssetId: 'glb-1' })
    ).toBe(false);
    expect(isTextureTargetMetadata({ nodeKind: NODE_KIND.POINT_LIGHT })).toBe(false);
    expect(isTextureTargetMetadata({ nodeKind: NODE_KIND.SPOT_LIGHT })).toBe(false);
    expect(isTextureTargetMetadata({ nodeKind: NODE_KIND.DIRECTIONAL_LIGHT })).toBe(false);
    expect(isTextureTargetMetadata({ nodeKind: NODE_KIND.CAMERA })).toBe(false);
    expect(isTextureTargetMetadata(null)).toBe(false);
    expect(isTextureTargetMetadata(undefined)).toBe(false);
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
