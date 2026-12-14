import { Palette } from 'lucide-react';
import { useCallback } from 'react';
import type { EditorApp } from '../../../../editor/EditorApp';
import type { AssetEntry } from '../../../../editor/core/AssetRegistry';
import type { PBRMaterialSnapshot } from '../../../../editor/core/LookDevTypes';
import type { PreviewBackdrop } from '../../../../editor/viewport/OffscreenPreviewRenderer';
import styles from '../InspectorPanel.module.css';
import { InspectorMaterialSection } from './InspectorMaterialSection';

export interface InspectorStandaloneMaterialViewProps {
  app: EditorApp;
  selectedAssetId: string;
  selectedAssetRevision: number;
  envRevision: number;
  textureAssets: AssetEntry[];
  sharedMaterials: AssetEntry[];
  onRenderPresetPreview: (
    state: PBRMaterialSnapshot,
    backdrop?: PreviewBackdrop
  ) => Promise<string | null>;
}

export function InspectorStandaloneMaterialView({
  app,
  selectedAssetId,
  selectedAssetRevision,
  envRevision,
  textureAssets,
  sharedMaterials,
  onRenderPresetPreview,
}: InspectorStandaloneMaterialViewProps) {
  void selectedAssetRevision;

  const handleUpdateStandaloneMaterial = useCallback(
    (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => {
      app.setSharedMaterialPbrState(selectedAssetId, patch, mergeKey);
    },
    [app, selectedAssetId]
  );

  const handleRenderStandalonePreview = useCallback(
    (state: PBRMaterialSnapshot) => app.renderMaterialPreview(state, null, selectedAssetId),
    [app, selectedAssetId]
  );

  const handleChangeBackdrop = useCallback(
    (mode: PreviewBackdrop) => {
      app.setSharedMaterialBackdrop(selectedAssetId, mode);
    },
    [app, selectedAssetId]
  );

  const assetEntry = app.assetRegistry.get(selectedAssetId);
  const standalonePbr = app.getSharedMaterialPbrState(selectedAssetId);
  if (!assetEntry || !standalonePbr) {
    return (
      <div className={styles.panel} data-testid="inspector-panel">
        <div className={styles.empty}>Selected material asset is no longer available.</div>
      </div>
    );
  }

  const standaloneBackdrop = app.getSharedMaterialBackdrop(selectedAssetId);

  return (
    <div className={styles.panel} data-testid="inspector-panel">
      <div className={styles.objectHeader} data-testid="inspector-material-asset-header">
        <div className={styles.objectMetaRow}>
          <div className={styles.objectHeaderRow}>
            <Palette size={14} />
            <span className={styles.multiSelectTitle}>{assetEntry.name}</span>
          </div>
          <span className={styles.kindBadge}>Material Asset</span>
        </div>
      </div>
      <InspectorMaterialSection
        targetId={selectedAssetId}
        pbrState={standalonePbr}
        materialName={assetEntry.name}
        textureAssets={textureAssets}
        sharedMaterials={sharedMaterials}
        sharedMaterialId={selectedAssetId}
        sharedMaterialUserCount={assetEntry.refCount}
        allowSharedMaterial={false}
        isStandaloneAsset
        isLocked={false}
        onUpdatePbr={handleUpdateStandaloneMaterial}
        onRenameSharedMaterial={(id, nextName) => {
          app.renameAsset(id, nextName);
        }}
        onRenderPreview={handleRenderStandalonePreview}
        onRenderPresetPreview={onRenderPresetPreview}
        previewBackdrop={standaloneBackdrop}
        onChangePreviewBackdrop={handleChangeBackdrop}
        previewRevision={`${envRevision}:${standaloneBackdrop}`}
        onOpenShaderEditor={() => app.openShaderEditor({ assetId: selectedAssetId })}
      />
    </div>
  );
}
