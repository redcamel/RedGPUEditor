import { useCallback, useState } from 'react';
import type { EditorApp } from '../../../editor/EditorApp';
import type { AssetEntry } from '../../../editor/core/AssetRegistry';
import {
  buildAssetDeleteConfirmContent,
  type AssetDeleteCandidate,
  type AssetDeleteConfirmContent,
} from './assetBrowserUtils';

type PendingDeleteConfirmState =
  | {
      mode: 'delete';
      allIds: string[];
      unusedIds: string[];
      candidates: AssetDeleteCandidate[];
    }
  | {
      mode: 'purge';
      candidates: AssetDeleteCandidate[];
    };

export interface UseAssetDeleteConfirmParams {
  app: EditorApp;
  libraryAssets: AssetEntry[];
  onAssetsRemoved: (removedIds: Set<string>) => void;
}

export interface UseAssetDeleteConfirmResult {
  confirmContent: AssetDeleteConfirmContent | null;
  requestDeleteAssets: (ids: string[]) => void;
  requestPurgeUnused: () => void;
  confirmDeleteAll: () => void;
  confirmDeleteUnusedOnly: () => void;
  cancelDeleteConfirm: () => void;
}

export function useAssetDeleteConfirm({
  app,
  libraryAssets,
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
      setPending({ mode: 'delete', allIds, unusedIds, candidates });
    },
    [app]
  );

  const requestPurgeUnused = useCallback(() => {
    const candidates: AssetDeleteCandidate[] = [];
    for (let i = 0; i < libraryAssets.length; i += 1) {
      if (libraryAssets[i].refCount === 0) {
        candidates.push({ name: libraryAssets[i].name, inUse: false });
      }
    }
    if (candidates.length === 0) return;
    setPending({ mode: 'purge', candidates });
  }, [libraryAssets]);

  const confirmDeleteAll = useCallback(() => {
    const current = pending;
    setPending(null);
    if (!current) return;
    if (current.mode === 'purge') {
      void app.purgeUnusedAssets().then((purgedIds) => {
        if (purgedIds.length > 0) {
          onAssetsRemoved(new Set(purgedIds));
        }
      });
      return;
    }
    deleteBatch(current.allIds, true);
  }, [app, deleteBatch, onAssetsRemoved, pending]);

  const confirmDeleteUnusedOnly = useCallback(() => {
    const current = pending;
    setPending(null);
    if (!current || current.mode !== 'delete') return;
    deleteBatch(current.unusedIds, false);
  }, [deleteBatch, pending]);

  const cancelDeleteConfirm = useCallback(() => {
    setPending(null);
  }, []);

  const confirmContent = pending
    ? buildAssetDeleteConfirmContent(pending.candidates, pending.mode)
    : null;

  return {
    confirmContent,
    requestDeleteAssets,
    requestPurgeUnused,
    confirmDeleteAll,
    confirmDeleteUnusedOnly,
    cancelDeleteConfirm,
  };
}
