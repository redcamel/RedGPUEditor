import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from 'react';
import type { EditorApp } from '../../../editor/EditorApp';
import type { AssetEntry } from '../../../editor/core/AssetRegistry';

export interface UseAssetSelectionAndRenameParams {
  app: EditorApp;
  selectedAssetId: string | null;
  filteredAssets: AssetEntry[];
  panelRef: RefObject<HTMLDivElement | null>;
  onRequestDeleteAssets: (ids: string[]) => void;
}

export interface UseAssetSelectionAndRenameResult {
  selectedAssetIds: string[];
  selectedAssetIdSet: Set<string>;
  renamingAssetId: string | null;
  renameDraft: string;
  renameInputRef: RefObject<HTMLInputElement | null>;
  setRenameDraft: (value: string) => void;
  handleSelectAsset: (entry: AssetEntry, event: MouseEvent<HTMLElement>) => void;
  clearSelection: () => void;
  handleAssetsRemoved: (removedIds: Set<string>) => void;
  startRenameAsset: (entry: AssetEntry) => void;
  commitRenameAsset: (assetId: string) => void;
  cancelRenameAsset: () => void;
}

export function useAssetSelectionAndRename({
  app,
  selectedAssetId,
  filteredAssets,
  panelRef,
  onRequestDeleteAssets,
}: UseAssetSelectionAndRenameParams): UseAssetSelectionAndRenameResult {
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [anchorAssetId, setAnchorAssetId] = useState<string | null>(null);
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedAssetId) return;
    setSelectedAssetIds((prev) => (prev.includes(selectedAssetId) ? prev : [selectedAssetId]));
    setAnchorAssetId((prev) => prev ?? selectedAssetId);
  }, [selectedAssetId]);

  useEffect(() => {
    if (!renamingAssetId) return;
    const timer = setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 40);
    return () => clearTimeout(timer);
  }, [renamingAssetId]);

  const selectedAssetIdSet = useMemo(() => new Set(selectedAssetIds), [selectedAssetIds]);

  const handleSelectAsset = useCallback(
    (entry: AssetEntry, event: MouseEvent<HTMLElement>) => {
      panelRef.current?.focus();
      const isToggle = event.ctrlKey || event.metaKey;
      const isRange = event.shiftKey;

      if (isRange && anchorAssetId) {
        const startIdx = filteredAssets.findIndex((item) => item.id === anchorAssetId);
        const endIdx = filteredAssets.findIndex((item) => item.id === entry.id);
        if (startIdx >= 0 && endIdx >= 0) {
          const from = Math.min(startIdx, endIdx);
          const to = Math.max(startIdx, endIdx);
          const rangeIds = filteredAssets.slice(from, to + 1).map((item) => item.id);
          setSelectedAssetIds(rangeIds);
          app.state.setSelectedAsset(entry.id);
          return;
        }
      }

      if (isToggle) {
        setSelectedAssetIds((prev) => {
          const exists = prev.includes(entry.id);
          const next = exists ? prev.filter((id) => id !== entry.id) : [...prev, entry.id];
          app.state.setSelectedAsset(next.length > 0 ? next[next.length - 1] : null);
          return next;
        });
        setAnchorAssetId(entry.id);
        return;
      }

      setSelectedAssetIds([entry.id]);
      setAnchorAssetId(entry.id);
      app.state.setSelectedAsset(entry.id);
    },
    [anchorAssetId, app, filteredAssets, panelRef]
  );

  const clearSelection = useCallback(() => {
    if (selectedAssetIds.length > 0) {
      setSelectedAssetIds([]);
      setAnchorAssetId(null);
      app.state.setSelectedAsset(null);
    }
  }, [app, selectedAssetIds.length]);

  const handleAssetsRemoved = useCallback((removedIds: Set<string>) => {
    setSelectedAssetIds((prev) => prev.filter((id) => !removedIds.has(id)));
  }, []);

  const startRenameAsset = useCallback((entry: AssetEntry) => {
    setRenamingAssetId(entry.id);
    setRenameDraft(entry.name);
  }, []);

  const commitRenameAsset = useCallback(
    (assetId: string) => {
      const nextName = renameDraft.trim();
      setRenamingAssetId(null);
      if (nextName) {
        app.renameAsset(assetId, nextName);
      }
    },
    [app, renameDraft]
  );

  const cancelRenameAsset = useCallback(() => {
    setRenamingAssetId(null);
  }, []);

  useEffect(() => {
    const panelEl = panelRef.current;
    if (!panelEl) return;

    const handleNativeKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (selectedAssetIds.length === 0) return;

      if (event.key === 'F2') {
        if (selectedAssetIds.length === 1) {
          const entry = app.assetRegistry.get(selectedAssetIds[0]);
          if (entry) {
            event.preventDefault();
            event.stopPropagation();
            setRenamingAssetId(entry.id);
            setRenameDraft(entry.name);
          }
        }
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        event.stopPropagation();
        onRequestDeleteAssets(selectedAssetIds);
      }
    };

    panelEl.addEventListener('keydown', handleNativeKeyDown);
    return () => {
      panelEl.removeEventListener('keydown', handleNativeKeyDown);
    };
  }, [app, selectedAssetIds, panelRef, onRequestDeleteAssets]);

  return {
    selectedAssetIds,
    selectedAssetIdSet,
    renamingAssetId,
    renameDraft,
    renameInputRef,
    setRenameDraft,
    handleSelectAsset,
    clearSelection,
    handleAssetsRemoved,
    startRenameAsset,
    commitRenameAsset,
    cancelRenameAsset,
  };
}
