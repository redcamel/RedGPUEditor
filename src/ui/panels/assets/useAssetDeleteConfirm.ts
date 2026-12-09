import { useCallback, useState } from 'react';
import type { EditorApp } from '../../../editor/EditorApp';
import {
  buildAssetDeleteConfirmContent,
  type AssetDeleteCandidate,
  type AssetDeleteConfirmContent,
} from './assetBrowserUtils';

interface PendingDeleteConfirmState {
  allIds: string[];
  unusedIds: string[];
  candidates: AssetDeleteCandidate[];
}

export interface UseAssetDeleteConfirmParams {
  app: EditorApp;
  onAssetsRemoved: (removedIds: Set<string>) => void;
}

export interface UseAssetDeleteConfirmResult {
  confirmContent: AssetDeleteConfirmContent | null;
  requestDeleteAssets: (ids: string[]) => void;
  confirmDeleteAll: () => void;
  confirmDeleteUnusedOnly: () => void;
  cancelDeleteConfirm: () => void;
}

export function useAssetDeleteConfirm({
  app,
  onAssetsRemoved,
}: UseAssetDeleteConfirmParams): UseAssetDeleteConfirmResult {
  const [pending, setPending] = useState<PendingDeleteConfirmState | null>(null);

  const deleteBatch = useCallback(
    (ids: string[], force: boolean) => {
      if (ids.length === 0) return;
      void (async () => {
        const deleted = new Set<string>();
        for (let i = 0; i < ids.length; i += 1) {
          const ok = force
            ? await app.forceDeleteAsset(ids[i])
            : await app.deleteUnusedAsset(ids[i]);
          if (ok) {
            deleted.add(ids[i]);
          }
        }
        if (deleted.size > 0) {
          onAssetsRemoved(deleted);
        }
      })();
    },
    [app, onAssetsRemoved]
  );

  const requestDeleteAssets = useCallback(
    (ids: string[]) => {
      const allIds: string[] = [];
      const unusedIds: string[] = [];
      const candidates: AssetDeleteCandidate[] = [];
      for (let i = 0; i < ids.length; i += 1) {
        const item = app.assetRegistry.get(ids[i]);
        if (!item) continue;
        allIds.push(item.id);
        const inUse = item.refCount > 0;
        if (!inUse) {
          unusedIds.push(item.id);
        }
        candidates.push({ name: item.name, inUse });
      }
      if (allIds.length === 0) return;
      setPending({ allIds, unusedIds, candidates });
    },
    [app]
  );

  const confirmDeleteAll = useCallback(() => {
    const current = pending;
    setPending(null);
    if (!current) return;
    deleteBatch(current.allIds, true);
  }, [deleteBatch, pending]);

  const confirmDeleteUnusedOnly = useCallback(() => {
    const current = pending;
    setPending(null);
    if (!current) return;
    deleteBatch(current.unusedIds, false);
  }, [deleteBatch, pending]);

  const cancelDeleteConfirm = useCallback(() => {
    setPending(null);
  }, []);

  const confirmContent = pending
    ? buildAssetDeleteConfirmContent(pending.candidates, 'delete')
    : null;

  return {
    confirmContent,
    requestDeleteAssets,
    confirmDeleteAll,
    confirmDeleteUnusedOnly,
    cancelDeleteConfirm,
  };
}
