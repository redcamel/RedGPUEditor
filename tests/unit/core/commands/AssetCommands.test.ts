import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  NODE_KIND,
  PRIMITIVE_KIND,
  isTextureTargetMetadata,
} from '../../../../src/editor/core/PrimitiveTypes';
import { ApplyEnvironmentCommand } from '../../../../src/editor/core/commands/ApplyEnvironmentCommand';

describe('AssetCommands (ApplyEnvironment & TextureTarget)', () => {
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
