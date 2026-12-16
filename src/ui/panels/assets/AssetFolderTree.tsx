import { ICON_SIZE } from '../../iconSizes';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Inbox,
  Layers,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetFolder } from '../../../editor/assets/AssetFolderStore';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/overlays/ContextMenu';
import {
  ASSET_DRAG_MIME,
  hasDraggedAssetFolder,
  readDraggedAssetFolder,
  readDraggedAssetIds,
  writeDraggedAssetFolder,
} from '../../utils/assetDragPayload';
import styles from './AssetFolderTree.module.css';

export const VIRTUAL_FOLDER_ALL = '__ALL__';
export const VIRTUAL_FOLDER_ROOT = '__ROOT__';

export interface AssetFolderTreeProps {
  folders: AssetFolder[];
  activeFolderKey: string;
  totalAssetCount: number;
  rootAssetCount: number;
  folderAssetCounts: Map<string, number>;
  onSelectFolder: (folderKey: string) => void;
  onCreateFolder: (name: string, parentId: string | null) => AssetFolder;
  onRenameFolder: (folderId: string, nextName: string) => void;
  onMoveFolder: (folderId: string, nextParentId: string | null) => void;
  onDeleteFolder: (folderId: string) => void;
  onDropAssetsToFolder: (assetIds: string[], targetFolderId: string | null) => void;
}

interface FolderTreeNode {
  folder: AssetFolder;
  depth: number;
  hasChildren: boolean;
}

export function AssetFolderTree({
  folders,
  activeFolderKey,
  totalAssetCount,
  rootAssetCount,
  folderAssetCounts,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onDropAssetsToFolder,
}: AssetFolderTreeProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!renamingFolderId) return;
    const timer = setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 30);
    return () => clearTimeout(timer);
  }, [renamingFolderId]);

  const flattenedNodes = useMemo(() => {
    const childrenByParent = new Map<string | null, AssetFolder[]>();
    for (let i = 0; i < folders.length; i += 1) {
      const folder = folders[i];
      const key = folder.parentId;
      const list = childrenByParent.get(key);
      if (list) {
        list.push(folder);
      } else {
        childrenByParent.set(key, [folder]);
      }
    }

    const rows: FolderTreeNode[] = [];
    const visit = (parentId: string | null, depth: number) => {
      const list = childrenByParent.get(parentId);
      if (!list) return;
      for (let i = 0; i < list.length; i += 1) {
        const folder = list[i];
        const children = childrenByParent.get(folder.id);
        const hasChildren = Boolean(children && children.length > 0);
        rows.push({ folder, depth, hasChildren });
        if (hasChildren && expandedIds.has(folder.id)) {
          visit(folder.id, depth + 1);
        }
      }
    };
    visit(null, 0);
    return rows;
  }, [folders, expandedIds]);

  const handleToggleExpand = (folderId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const handleCreateFolder = (parentId: string | null) => {
    const created = onCreateFolder('New Folder', parentId);
    if (parentId) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(parentId);
        return next;
      });
    }
    onSelectFolder(created.id);
    setRenamingFolderId(created.id);
    setRenameDraft(created.name);
  };

  const commitRename = (folderId: string) => {
    const trimmed = renameDraft.trim();
    setRenamingFolderId(null);
    if (trimmed) {
      onRenameFolder(folderId, trimmed);
    }
  };

  const handleRowDragOver = (
    event: React.DragEvent,
    targetKey: string,
    allowAssets: boolean = true
  ) => {
    const isFolderDrag = hasDraggedAssetFolder(event.dataTransfer);
    const isAssetDrag =
      allowAssets && Array.from(event.dataTransfer.types).includes(ASSET_DRAG_MIME);
    if (!isFolderDrag && !isAssetDrag) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = isFolderDrag ? 'move' : 'copy';
    if (dragOverKey !== targetKey) {
      setDragOverKey(targetKey);
    }
  };

  const handleRowDragLeave = (targetKey: string) => {
    if (dragOverKey === targetKey) {
      setDragOverKey(null);
    }
  };

  const handleRowDrop = (
    event: React.DragEvent,
    targetFolderId: string | null,
    allowAssets: boolean = true
  ) => {
    setDragOverKey(null);
    const draggedFolderId = readDraggedAssetFolder(event.dataTransfer);
    if (draggedFolderId) {
      event.preventDefault();
      event.stopPropagation();
      if (draggedFolderId !== targetFolderId) {
        onMoveFolder(draggedFolderId, targetFolderId);
        if (targetFolderId) {
          setExpandedIds((prev) => {
            const next = new Set(prev);
            next.add(targetFolderId);
            return next;
          });
        }
      }
      return;
    }
    if (!allowAssets) return;
    const assetIds = readDraggedAssetIds(event.dataTransfer);
    if (assetIds.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    onDropAssetsToFolder(assetIds, targetFolderId);
  };

  const buildFolderMenu = (folder: AssetFolder): ContextMenuEntry[] => [
    {
      id: 'new-subfolder',
      label: 'New Subfolder',
      icon: <FolderPlus size={ICON_SIZE.SM} />,
      onSelect: () => {
        handleCreateFolder(folder.id);
      },
    },
    {
      id: 'rename-folder',
      label: 'Rename',
      icon: <Pencil size={ICON_SIZE.SM} />,
      onSelect: () => {
        setRenamingFolderId(folder.id);
        setRenameDraft(folder.name);
      },
    },
    { type: 'divider', id: 'div-folder' },
    {
      id: 'delete-folder',
      label: 'Delete Folder',
      icon: <Trash2 size={ICON_SIZE.SM} />,
      danger: true,
      onSelect: () => {
        if (activeFolderKey === folder.id) {
          onSelectFolder(folder.parentId ?? VIRTUAL_FOLDER_ALL);
        }
        onDeleteFolder(folder.id);
      },
    },
  ];

  return (
    <aside className={styles.sidebar} aria-label="Asset Folders" data-testid="asset-folder-tree">
      <div className={styles.header}>
        <span>Folders</span>
        <button
          type="button"
          className={styles.headerAddBtn}
          title="New Folder"
          aria-label="New Folder"
          data-testid="asset-folder-add-btn"
          onClick={() => {
            const parentId =
              activeFolderKey !== VIRTUAL_FOLDER_ALL && activeFolderKey !== VIRTUAL_FOLDER_ROOT
                ? activeFolderKey
                : null;
            handleCreateFolder(parentId);
          }}
        >
          <FolderPlus size={ICON_SIZE.SM} />
        </button>
      </div>

      <div className={styles.treeList} role="tree">
        <div
          role="treeitem"
          aria-selected={activeFolderKey === VIRTUAL_FOLDER_ALL}
          className={`${styles.row} ${activeFolderKey === VIRTUAL_FOLDER_ALL ? styles.rowActive : ''} ${dragOverKey === VIRTUAL_FOLDER_ALL ? styles.rowDragOver : ''}`}
          data-testid="asset-folder-all"
          onClick={() => onSelectFolder(VIRTUAL_FOLDER_ALL)}
          onDragOver={(e) => handleRowDragOver(e, VIRTUAL_FOLDER_ALL, false)}
          onDragLeave={() => handleRowDragLeave(VIRTUAL_FOLDER_ALL)}
          onDrop={(e) => handleRowDrop(e, null, false)}
        >
          <span className={styles.chevronSpacer} />
          <Layers size={ICON_SIZE.SM} className={styles.specialIcon} />
          <span className={styles.label}>All Assets</span>
          <span className={styles.countBadge}>{totalAssetCount}</span>
        </div>

        <div
          role="treeitem"
          aria-selected={activeFolderKey === VIRTUAL_FOLDER_ROOT}
          className={`${styles.row} ${activeFolderKey === VIRTUAL_FOLDER_ROOT ? styles.rowActive : ''} ${dragOverKey === VIRTUAL_FOLDER_ROOT ? styles.rowDragOver : ''}`}
          data-testid="asset-folder-root"
          onClick={() => onSelectFolder(VIRTUAL_FOLDER_ROOT)}
          onDragOver={(e) => handleRowDragOver(e, VIRTUAL_FOLDER_ROOT)}
          onDragLeave={() => handleRowDragLeave(VIRTUAL_FOLDER_ROOT)}
          onDrop={(e) => handleRowDrop(e, null)}
        >
          <span className={styles.chevronSpacer} />
          <Inbox size={ICON_SIZE.SM} className={styles.specialIcon} />
          <span className={styles.label}>Unfiled</span>
          <span className={styles.countBadge}>{rootAssetCount}</span>
        </div>

        {flattenedNodes.length > 0 ? <div className={styles.divider} /> : null}

        {flattenedNodes.map(({ folder, depth, hasChildren }) => {
          const isActive = activeFolderKey === folder.id;
          const isExpanded = expandedIds.has(folder.id);
          const isRenaming = renamingFolderId === folder.id;
          const isDragOver = dragOverKey === folder.id;
          const count = folderAssetCounts.get(folder.id) ?? 0;

          return (
            <EditorContextMenu key={folder.id} entries={buildFolderMenu(folder)}>
              <div
                role="treeitem"
                aria-selected={isActive}
                aria-expanded={hasChildren ? isExpanded : undefined}
                className={`${styles.row} ${isActive ? styles.rowActive : ''} ${isDragOver ? styles.rowDragOver : ''}`}
                style={{ paddingLeft: `${6 + depth * 12}px` }}
                data-testid={`asset-folder-${folder.id}`}
                draggable={!isRenaming}
                onDragStart={(e) => {
                  if (isRenaming) {
                    e.preventDefault();
                    return;
                  }
                  e.stopPropagation();
                  writeDraggedAssetFolder(e.dataTransfer, folder.id);
                }}
                onClick={() => onSelectFolder(folder.id)}
                onDoubleClick={() => {
                  setRenamingFolderId(folder.id);
                  setRenameDraft(folder.name);
                }}
                onDragOver={(e) => handleRowDragOver(e, folder.id)}
                onDragLeave={() => handleRowDragLeave(folder.id)}
                onDrop={(e) => handleRowDrop(e, folder.id)}
              >
                {hasChildren ? (
                  <button
                    type="button"
                    className={styles.chevronBtn}
                    aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
                    onClick={(event) => {
                      event.stopPropagation();
                      handleToggleExpand(folder.id);
                    }}
                  >
                    {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </button>
                ) : (
                  <span className={styles.chevronSpacer} />
                )}

                {isActive || isExpanded ? (
                  <FolderOpen size={ICON_SIZE.SM} className={styles.folderIcon} />
                ) : (
                  <Folder size={ICON_SIZE.SM} className={styles.folderIcon} />
                )}

                {isRenaming ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    className={styles.renameInput}
                    value={renameDraft}
                    aria-label={`Rename folder ${folder.name}`}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => commitRename(folder.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitRename(folder.id);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setRenamingFolderId(null);
                      }
                    }}
                  />
                ) : (
                  <span className={styles.label}>{folder.name}</span>
                )}

                {!isRenaming ? <span className={styles.countBadge}>{count}</span> : null}
              </div>
            </EditorContextMenu>
          );
        })}
      </div>
    </aside>
  );
}
