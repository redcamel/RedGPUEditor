import { ICON_SIZE } from '../../iconSizes';
import {
  Copy,
  FolderInput,
  Image,
  Paintbrush,
  Palette,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
import type { EditorApp } from '../../../editor/EditorApp';
import type { AssetFolder } from '../../../editor/assets/AssetFolderStore';
import { ASSET_KIND, type AssetEntry } from '../../../editor/core/AssetRegistry';
import { PREVIEW_BACKDROP } from '../../../editor/viewport/material/OffscreenPreviewRenderer';
import type { ContextMenuEntry } from '../../components/overlays/ContextMenu';

export interface BuildAssetContextMenuParams {
  app: EditorApp;
  entry: AssetEntry;
  folders: AssetFolder[];
  selectedIds: string[];
  selectedAssetIds?: string[];
  onStartRename: (entry: AssetEntry) => void;
  onRequestDeleteAssets?: (assetIds: string[]) => void;
}

export function buildAssetContextMenu({
  app,
  entry,
  folders,
  selectedIds,
  selectedAssetIds,
  onStartRename,
  onRequestDeleteAssets,
}: BuildAssetContextMenuParams): ContextMenuEntry[] {
  const isBatchSelection = Boolean(
    selectedAssetIds && selectedAssetIds.length > 1 && selectedAssetIds.includes(entry.id)
  );
  if (isBatchSelection && selectedAssetIds) {
    const targetIds = selectedAssetIds;
    const deletableIds = targetIds.filter((id) => {
      const item = app.assetRegistry.get(id);
      return Boolean(item && item.refCount === 0);
    });
    const batchMoveItems: ContextMenuEntry[] = [
      {
        id: 'batch-move-folder-root',
        label: 'Unfiled (Root)',
        onSelect: () => {
          for (let i = 0; i < targetIds.length; i += 1) {
            app.setAssetFolder(targetIds[i], null);
          }
        },
      },
      ...folders.map((folder) => ({
        id: `batch-move-folder-${folder.id}`,
        label: folder.name,
        onSelect: () => {
          for (let i = 0; i < targetIds.length; i += 1) {
            app.setAssetFolder(targetIds[i], folder.id);
          }
        },
      })),
    ];

    const batchGltfIds = targetIds.filter(
      (id) => app.assetRegistry.get(id)?.kind === ASSET_KIND.GLTF
    );
    const batchEntries: ContextMenuEntry[] = [];
    if (batchGltfIds.length > 0) {
      batchEntries.push(
        {
          id: 'batch-add-models-to-scene',
          label: `Add ${batchGltfIds.length} Model${batchGltfIds.length > 1 ? 's' : ''} to Scene`,
          icon: <Plus size={ICON_SIZE.SM} />,
          onSelect: () => {
            void app.instantiateGltfAssetBatch(batchGltfIds, { x: 0, y: 0, z: 0 });
          },
        },
        { type: 'divider', id: 'div-batch-add' }
      );
    }

    batchEntries.push(
      {
        id: 'batch-move-to-folder',
        label: `Move ${targetIds.length} Assets to Folder`,
        icon: <FolderInput size={ICON_SIZE.SM} />,
        children: batchMoveItems,
      },
      { type: 'divider', id: 'div-batch' },
      {
        id: 'batch-delete-assets',
        label: `Delete ${targetIds.length} Assets`,
        icon: <Trash2 size={ICON_SIZE.SM} />,
        danger: true,
        onSelect: () => {
          if (onRequestDeleteAssets) {
            onRequestDeleteAssets(targetIds);
          } else {
            for (let i = 0; i < deletableIds.length; i += 1) {
              void app.deleteUnusedAsset(deletableIds[i]);
            }
          }
        },
      }
    );
    return batchEntries;
  }

  const entries: ContextMenuEntry[] = [];
  if (entry.kind === ASSET_KIND.MATERIAL) {
    entries.push(
      {
        id: 'inspect-material',
        label: 'Inspect Material',
        icon: <Palette size={ICON_SIZE.SM} />,
        onSelect: () => {
          app.inspectMaterialAsset(entry.id);
        },
      },
      {
        id: 'apply-material',
        label: 'Apply to Selection',
        icon: <Paintbrush size={ICON_SIZE.SM} />,
        disabled: selectedIds.length === 0,
        onSelect: () => {
          app.assignSharedMaterial(selectedIds, entry.id);
        },
      },
      {
        id: 'duplicate-material',
        label: 'Duplicate',
        icon: <Copy size={ICON_SIZE.SM} />,
        onSelect: () => {
          app.duplicateSharedMaterial(entry.id);
        },
      },
      {
        id: 'material-backdrop',
        label: 'Preview Backdrop',
        icon: <Image size={ICON_SIZE.SM} />,
        children: [
          {
            id: 'backdrop-checker',
            label: 'Checkerboard',
            checked: app.getSharedMaterialBackdrop(entry.id) === PREVIEW_BACKDROP.CHECKER,
            onSelect: () => {
              app.setSharedMaterialBackdrop(entry.id, PREVIEW_BACKDROP.CHECKER);
            },
          },
          {
            id: 'backdrop-black',
            label: 'Black',
            checked: app.getSharedMaterialBackdrop(entry.id) === PREVIEW_BACKDROP.BLACK,
            onSelect: () => {
              app.setSharedMaterialBackdrop(entry.id, PREVIEW_BACKDROP.BLACK);
            },
          },
          {
            id: 'backdrop-white',
            label: 'White',
            checked: app.getSharedMaterialBackdrop(entry.id) === PREVIEW_BACKDROP.WHITE,
            onSelect: () => {
              app.setSharedMaterialBackdrop(entry.id, PREVIEW_BACKDROP.WHITE);
            },
          },
        ],
      },
      { type: 'divider', id: 'div-mat' }
    );
  } else if (entry.kind === ASSET_KIND.GLTF) {
    entries.push(
      {
        id: 'instantiate-gltf',
        label: 'Add to Scene',
        icon: <Plus size={ICON_SIZE.SM} />,
        onSelect: () => {
          void app.instantiateGltfAsset(entry.id);
        },
      },
      { type: 'divider', id: 'div-gltf' }
    );
  } else if (entry.kind === ASSET_KIND.HDR) {
    entries.push(
      {
        id: 'apply-hdr',
        label: 'Apply as Scene IBL',
        icon: <Sun size={ICON_SIZE.SM} />,
        onSelect: () => {
          app.applyEnvironmentAsset(entry.id);
        },
      },
      { type: 'divider', id: 'div-hdr' }
    );
  }

  const currentFolderId = app.getAssetFolderId(entry.id);
  const moveFolderItems: ContextMenuEntry[] = [
    {
      id: 'move-folder-root',
      label: 'Unfiled (Root)',
      checked: currentFolderId === null,
      onSelect: () => {
        app.setAssetFolder(entry.id, null);
      },
    },
    ...folders.map((folder) => ({
      id: `move-folder-${folder.id}`,
      label: folder.name,
      checked: currentFolderId === folder.id,
      onSelect: () => {
        app.setAssetFolder(entry.id, folder.id);
      },
    })),
  ];

  entries.push(
    {
      id: 'find-references',
      label:
        entry.refCount > 0
          ? `Find References in Scene (${entry.refCount})`
          : 'Find References in Scene',
      icon: <Search size={ICON_SIZE.SM} />,
      disabled: entry.refCount === 0,
      onSelect: () => {
        app.selectAssetReferences(entry.id);
      },
    },
    {
      id: 'move-to-folder',
      label: 'Move to Folder',
      icon: <FolderInput size={ICON_SIZE.SM} />,
      children: moveFolderItems,
    },
    { type: 'divider', id: 'div-org' },
    {
      id: 'rename-asset',
      label: 'Rename',
      icon: <Pencil size={ICON_SIZE.SM} />,
      onSelect: () => {
        onStartRename(entry);
      },
    },
    {
      id: 'delete-asset',
      label: entry.refCount > 0 ? `Delete (In Use: ${entry.refCount})` : 'Delete',
      icon: <Trash2 size={ICON_SIZE.SM} />,
      danger: true,
      onSelect: () => {
        if (onRequestDeleteAssets) {
          onRequestDeleteAssets([entry.id]);
        } else {
          void app.forceDeleteAsset(entry.id);
        }
      },
    }
  );
  return entries;
}
