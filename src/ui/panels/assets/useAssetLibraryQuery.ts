import { useCallback, useEffect, useMemo } from 'react';
import type { EditorApp } from '../../../editor/EditorApp';
import type { AssetFolder } from '../../../editor/assets/AssetFolderStore';
import { ASSET_KIND, type AssetEntry } from '../../../editor/core/AssetRegistry';
import { ASSET_FILTER_MODE, type AssetFilterMode } from './AssetBrowserToolbar';
import { VIRTUAL_FOLDER_ALL, VIRTUAL_FOLDER_ROOT } from './AssetFolderTree';
import {
  MATERIAL_SUB_FILTER_ALL,
  MODEL_SUB_FILTER_ALL,
  collectMaterialSubFilterGroups,
  collectModelSubFilterGroups,
  matchesMaterialSubFilter,
  matchesModelSubFilter,
  sortAssets,
  type AssetSortBy,
  type AssetSortDir,
  type MaterialSubFilterGroups,
  type MaterialSubFilterKey,
  type ModelSubFilterGroups,
  type ModelSubFilterKey,
} from './assetBrowserUtils';

function isLibraryAsset(entry: AssetEntry): boolean {
  if (entry.metadata?.source === 'imported') return true;
  if (entry.kind === ASSET_KIND.MATERIAL && entry.metadata?.shared === true) return true;
  return (
    entry.kind === ASSET_KIND.GLTF ||
    entry.kind === ASSET_KIND.TEXTURE ||
    entry.kind === ASSET_KIND.HDR
  );
}

export interface UseAssetLibraryQueryParams {
  app: EditorApp;
  assetsRevision: number;
  activeFolderKey: string;
  filterMode: AssetFilterMode;
  modelSubFilter: ModelSubFilterKey;
  materialSubFilter: MaterialSubFilterKey;
  searchQuery: string;
  sortBy: AssetSortBy;
  sortDir: AssetSortDir;
  onResetModelSubFilter: () => void;
  onResetMaterialSubFilter: () => void;
}

export interface UseAssetLibraryQueryResult {
  libraryAssets: AssetEntry[];
  folders: AssetFolder[];
  activeFolderId: string | null;
  breadcrumbFolders: AssetFolder[];
  rootAssetCount: number;
  folderAssetCounts: Map<string, number>;
  getFolderName: (assetId: string) => string;
  modelSubFilterGroups: ModelSubFilterGroups;
  materialSubFilterGroups: MaterialSubFilterGroups;
  filteredAssets: AssetEntry[];
  unusedCount: number;
}

export function useAssetLibraryQuery({
  app,
  assetsRevision,
  activeFolderKey,
  filterMode,
  modelSubFilter,
  materialSubFilter,
  searchQuery,
  sortBy,
  sortDir,
  onResetModelSubFilter,
  onResetMaterialSubFilter,
}: UseAssetLibraryQueryParams): UseAssetLibraryQueryResult {
  const libraryAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind().filter(isLibraryAsset);
  }, [app, assetsRevision]);

  const folders = useMemo(() => {
    void assetsRevision;
    return app.listAssetFolders();
  }, [app, assetsRevision]);

  const activeFolderId =
    activeFolderKey !== VIRTUAL_FOLDER_ALL && activeFolderKey !== VIRTUAL_FOLDER_ROOT
      ? activeFolderKey
      : null;

  const breadcrumbFolders = useMemo(() => {
    void assetsRevision;
    return activeFolderId ? app.getAssetFolderPath(activeFolderId) : [];
  }, [app, activeFolderId, assetsRevision]);

  const { rootAssetCount, folderAssetCounts } = useMemo(() => {
    void assetsRevision;
    let unfiled = 0;
    const directCounts = new Map<string, number>();
    for (let i = 0; i < libraryAssets.length; i += 1) {
      const fId = app.getAssetFolderId(libraryAssets[i].id);
      if (!fId) {
        unfiled += 1;
      } else {
        directCounts.set(fId, (directCounts.get(fId) ?? 0) + 1);
      }
    }
    const recursiveCounts = new Map<string, number>();
    for (let i = 0; i < folders.length; i += 1) {
      const descendants = app.getAssetDescendantFolderIds(folders[i].id);
      let sum = 0;
      for (const descId of descendants) {
        sum += directCounts.get(descId) ?? 0;
      }
      recursiveCounts.set(folders[i].id, sum);
    }
    return { rootAssetCount: unfiled, folderAssetCounts: recursiveCounts };
  }, [app, libraryAssets, folders, assetsRevision]);

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (let i = 0; i < folders.length; i += 1) {
      map.set(folders[i].id, folders[i].name);
    }
    return map;
  }, [folders]);

  const getFolderName = useCallback(
    (assetId: string): string => {
      const folderId = app.getAssetFolderId(assetId);
      if (!folderId) return 'Unfiled';
      return folderNameById.get(folderId) ?? 'Unfiled';
    },
    [app, folderNameById]
  );

  const folderScopedAssets = useMemo(() => {
    void assetsRevision;
    const allowedFolderIds = activeFolderId ? app.getAssetDescendantFolderIds(activeFolderId) : null;
    if (activeFolderKey === VIRTUAL_FOLDER_ALL) {
      return libraryAssets;
    }
    return libraryAssets.filter((entry) => {
      if (activeFolderKey === VIRTUAL_FOLDER_ROOT) {
        return app.getAssetFolderId(entry.id) === null;
      }
      if (allowedFolderIds) {
        const entryFolderId = app.getAssetFolderId(entry.id);
        return Boolean(entryFolderId && allowedFolderIds.has(entryFolderId));
      }
      return true;
    });
  }, [app, libraryAssets, activeFolderKey, activeFolderId, assetsRevision]);

  const modelSubFilterGroups = useMemo(
    () => collectModelSubFilterGroups(folderScopedAssets),
    [folderScopedAssets]
  );

  useEffect(() => {
    if (modelSubFilter === MODEL_SUB_FILTER_ALL) return;
    const exists =
      modelSubFilterGroups.formatOptions.some((o) => o.key === modelSubFilter) ||
      modelSubFilterGroups.badgeOptions.some((o) => o.key === modelSubFilter);
    if (!exists) {
      onResetModelSubFilter();
    }
  }, [modelSubFilter, modelSubFilterGroups, onResetModelSubFilter]);

  const materialSubFilterGroups = useMemo(
    () => collectMaterialSubFilterGroups(folderScopedAssets),
    [folderScopedAssets]
  );

  useEffect(() => {
    if (materialSubFilter === MATERIAL_SUB_FILTER_ALL) return;
    const exists = materialSubFilterGroups.typeOptions.some((o) => o.key === materialSubFilter);
    if (!exists) {
      onResetMaterialSubFilter();
    }
  }, [materialSubFilter, materialSubFilterGroups, onResetMaterialSubFilter]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAssets = useMemo(() => {
    const filtered = folderScopedAssets.filter((entry) => {
      if (filterMode === ASSET_FILTER_MODE.MODELS && !matchesModelSubFilter(entry, modelSubFilter)) {
        return false;
      }
      if (filterMode === ASSET_FILTER_MODE.TEXTURES && entry.kind !== ASSET_KIND.TEXTURE) {
        return false;
      }
      if (filterMode === ASSET_FILTER_MODE.HDR && entry.kind !== ASSET_KIND.HDR) {
        return false;
      }
      if (
        filterMode === ASSET_FILTER_MODE.MATERIALS &&
        !matchesMaterialSubFilter(entry, materialSubFilter)
      ) {
        return false;
      }
      if (filterMode === ASSET_FILTER_MODE.UNUSED && entry.refCount > 0) {
        return false;
      }
      if (normalizedQuery && !entry.name.toLowerCase().includes(normalizedQuery)) {
        return false;
      }
      return true;
    });
    return sortAssets(filtered, sortBy, sortDir);
  }, [
    folderScopedAssets,
    filterMode,
    modelSubFilter,
    materialSubFilter,
    normalizedQuery,
    sortBy,
    sortDir,
  ]);

  const unusedCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < libraryAssets.length; i += 1) {
      if (libraryAssets[i].refCount === 0) {
        count += 1;
      }
    }
    return count;
  }, [libraryAssets]);

  return {
    libraryAssets,
    folders,
    activeFolderId,
    breadcrumbFolders,
    rootAssetCount,
    folderAssetCounts,
    getFolderName,
    modelSubFilterGroups,
    materialSubFilterGroups,
    filteredAssets,
    unusedCount,
  };
}
