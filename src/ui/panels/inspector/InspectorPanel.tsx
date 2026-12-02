import { useEffect, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import type { BatchTransformItem } from '../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';
import { NODE_KIND } from '../../../editor/core/PrimitiveTypes';
import { AssetSlot } from '../../components/AssetSlot';
import { PropertyRow } from '../../components/PropertyRow';
import { VectorInput } from '../../components/VectorInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  usePropertyRevision,
  useSelectedIds,
} from '../../hooks/useEditorState';
import styles from './InspectorPanel.module.css';

export function InspectorPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const targetId = selectedIds.length > 0 ? selectedIds[0] : null;
  const revision = usePropertyRevision(targetId);
  const assetsRevision = useAssetsRevision();

  const textureAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.TEXTURE);
  }, [app, assetsRevision]);

  const hdrAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.HDR);
  }, [app, assetsRevision]);

  const mesh = targetId ? app.idMap.getObject<RedGPU.Display.Mesh>(targetId) : null;
  const currentName = mesh ? mesh.name || '' : '';

  const [nameDraft, setNameDraft] = useState(currentName);
  const [isEditingName, setIsEditingName] = useState(false);
  const skipBlurNameRef = useRef(false);

  useEffect(() => {
    if (!isEditingName) {
      setNameDraft(currentName);
    }
  }, [currentName, targetId, revision, isEditingName]);

  const environmentSection = (
    <>
      <div className={styles.sectionHeader}>Scene Environment</div>
      <div className={styles.sectionBody}>
        <PropertyRow label="IBL (HDR)">
          <AssetSlot
            acceptKind={ASSET_KIND.HDR}
            assetId={app.environmentAssetId}
            assets={hdrAssets}
            placeholder="None (Drop HDR)"
            onChange={(assetId) => {
              app.applyEnvironmentAsset(assetId);
            }}
          />
        </PropertyRow>
      </div>
    </>
  );

  if (!targetId) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Select an object in the Viewport or Hierarchy.</div>
        {environmentSection}
      </div>
    );
  }

  const transform = app.getObjectTransform(targetId);
  if (!mesh || !transform) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Selected object is no longer in the scene.</div>
        {environmentSection}
      </div>
    );
  }

  const isMultiSelect = selectedIds.length > 1;
  const nodeMeta = app.viewport.getNodeMetadata(mesh);
  const flags = app.nodeMeta.getFlags(mesh);
  const isLocked = !isMultiSelect && flags.locked;

  const commitName = () => {
    app.renameObject(targetId, nameDraft);
  };

  const updateTransformField = (
    key: keyof TransformSnapshot,
    nextValue: number,
    mergeKey?: string
  ) => {
    if (isLocked) return;

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      if (!current) return;
      const next = { ...current, [key]: nextValue };
      app.setObjectTransform(targetId, current, next, mergeKey, 'inspector');
      return;
    }

    const baseCurrent = app.getObjectTransform(targetId);
    if (!baseCurrent) return;
    const delta = nextValue - baseCurrent[key];
    const batchItems: BatchTransformItem[] = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.nodeMeta.isLocked(itemMesh)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: { ...itemCurrent, [key]: itemCurrent[key] + delta },
      });
    }

    app.applyBatchTransform(batchItems, mergeKey, 'inspector');
  };

  return (
    <div className={styles.panel}>
      <div className={styles.sectionHeader}>
        <span>{isMultiSelect ? `Selection (${selectedIds.length} objects)` : 'Object'}</span>
        {isLocked ? (
          <span className={styles.lockedBadge}>Locked</span>
        ) : !isMultiSelect ? (
          <span className={styles.kindBadge}>{nodeMeta?.nodeKind ?? NODE_KIND.BOX}</span>
        ) : null}
      </div>
      <div className={styles.sectionBody}>
        <PropertyRow label="Name">
          {isMultiSelect ? (
            <div className={styles.nameDisplay}>{selectedIds.length} objects selected</div>
          ) : (
            <input
              type="text"
              className={styles.nameInput}
              disabled={isLocked}
              value={nameDraft}
              onFocus={() => setIsEditingName(true)}
              onChange={(event) => setNameDraft(event.target.value)}
              onBlur={() => {
                setIsEditingName(false);
                if (skipBlurNameRef.current) {
                  skipBlurNameRef.current = false;
                  return;
                }
                commitName();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  skipBlurNameRef.current = true;
                  setNameDraft(currentName);
                  event.currentTarget.blur();
                }
              }}
            />
          )}
        </PropertyRow>
        {!isMultiSelect ? (
          <PropertyRow label="UUID">
            <div className={styles.nameDisplay}>{targetId.slice(0, 13)}</div>
          </PropertyRow>
        ) : null}
      </div>

      <div className={styles.sectionHeader}>Transform</div>
      <div className={styles.sectionBody}>
        <PropertyRow label="Position">
          <VectorInput
            x={transform.x}
            y={transform.y}
            z={transform.z}
            step={0.1}
            disabled={isLocked}
            onChange={(axis, value, mergeKey) => updateTransformField(axis, value, mergeKey)}
          />
        </PropertyRow>
        <PropertyRow label="Rotation">
          <VectorInput
            x={transform.rotationX}
            y={transform.rotationY}
            z={transform.rotationZ}
            step={1}
            disabled={isLocked}
            onChange={(axis, value, mergeKey) => {
              const field =
                axis === 'x' ? 'rotationX' : axis === 'y' ? 'rotationY' : 'rotationZ';
              updateTransformField(field, value, mergeKey);
            }}
          />
        </PropertyRow>
        <PropertyRow label="Scale">
          <VectorInput
            x={transform.scaleX}
            y={transform.scaleY}
            z={transform.scaleZ}
            step={0.05}
            disabled={isLocked}
            onChange={(axis, value, mergeKey) => {
              const field = axis === 'x' ? 'scaleX' : axis === 'y' ? 'scaleY' : 'scaleZ';
              updateTransformField(field, value, mergeKey);
            }}
          />
        </PropertyRow>
      </div>

      {!isMultiSelect &&
      nodeMeta &&
      nodeMeta.nodeKind !== NODE_KIND.GROUP &&
      nodeMeta.nodeKind !== NODE_KIND.GLTF_MODEL ? (
        <>
          <div className={styles.sectionHeader}>Material</div>
          <div className={styles.sectionBody}>
            <PropertyRow label="Diffuse">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={nodeMeta.textureAssetId ?? null}
                assets={textureAssets}
                placeholder="None (Drop Texture)"
                disabled={isLocked}
                onChange={(assetId) => {
                  app.applyTextureAsset(targetId, assetId);
                }}
              />
            </PropertyRow>
          </div>
        </>
      ) : null}

      {environmentSection}
    </div>
  );
}
