import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, ChevronRight, Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import type { DragEvent, MouseEvent, RefObject } from 'react';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/overlays/ContextMenu';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import {
  formatCompactTriangles,
  formatHierarchyTypeLabel,
  renderHierarchyNodeIcon,
  type HierarchyColumnsConfig,
  type HierarchyTreeEntry,
} from './HierarchyTypes';
import styles from './HierarchyPanel.module.css';

export interface HierarchyTreeRowProps {
  entry: HierarchyTreeEntry;
  depth: number;
  isLastChild: boolean;
  ancestorContinues: boolean[];
  selected: boolean;
  isExpanded: boolean;
  isEditing: boolean;
  editingText: string;
  renameInputRef: RefObject<HTMLInputElement | null>;
  effectiveHidden: boolean;
  effectiveLocked: boolean;
  activePlacement: DropPlacement | null;
  columns: HierarchyColumnsConfig;
  contextMenuEntries: ContextMenuEntry[];
  onContextSelect: () => void;
  onDragStart: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
  onDoubleClick: (event: MouseEvent<HTMLDivElement>) => void;
  onFocusNode: () => void;
  onToggleCollapse: () => void;
  onEditingTextChange: (text: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onToggleVisibility: () => void;
  onToggleLocked: () => void;
  onFlagPointerDown: (kind: 'visible' | 'locked') => void;
  onRowPointerEnter: () => void;
}

export function HierarchyTreeRow({
  entry,
  depth,
  isLastChild,
  ancestorContinues,
  selected,
  isExpanded,
  isEditing,
  editingText,
  renameInputRef,
  effectiveHidden,
  effectiveLocked,
  activePlacement,
  columns,
  contextMenuEntries,
  onContextSelect,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onClick,
  onDoubleClick,
  onFocusNode,
  onToggleCollapse,
  onEditingTextChange,
  onCommitRename,
  onCancelRename,
  onToggleVisibility,
  onToggleLocked,
  onFlagPointerDown,
  onRowPointerEnter,
}: HierarchyTreeRowProps) {
  const rowClasses = [styles.item];
  if (entry.isGltfSubnode) rowClasses.push(styles.itemGltfSubnode);
  if (selected) rowClasses.push(styles.itemSelected);
  if (activePlacement === DROP_PLACEMENT.BEFORE) rowClasses.push(styles.itemDropBefore);
  if (activePlacement === DROP_PLACEMENT.INSIDE) rowClasses.push(styles.itemDropInside);
  if (activePlacement === DROP_PLACEMENT.AFTER) rowClasses.push(styles.itemDropAfter);
  if (effectiveHidden) rowClasses.push(styles.itemHidden);
  if (effectiveLocked) rowClasses.push(styles.itemLocked);

  return (
    <EditorContextMenu entries={contextMenuEntries}>
      <div
        role="treeitem"
        aria-level={depth + 1}
        aria-selected={selected}
        aria-expanded={entry.children.length > 0 ? isExpanded : undefined}
        data-node-id={entry.id}
        data-gltf-subnode={entry.isGltfSubnode ? 'true' : undefined}
        data-inherited-hidden={entry.inheritedHidden ? 'true' : undefined}
        data-inherited-locked={entry.inheritedLocked ? 'true' : undefined}
        className={rowClasses.join(' ')}
        draggable={!isEditing && !effectiveLocked && !entry.isGltfSubnode}
        onContextMenu={(event) => {
          event.stopPropagation();
          onContextSelect();
        }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        onPointerEnter={onRowPointerEnter}
      >
        {depth > 0 ? (
          <span className={styles.treeGuides} aria-hidden="true">
            {ancestorContinues.map((continues, lvlIdx) => (
              <span
                key={lvlIdx}
                className={
                  continues
                    ? `${styles.treeGuideCol} ${styles.treeGuideLine}`
                    : styles.treeGuideCol
                }
              />
            ))}
            <span
              className={
                isLastChild
                  ? `${styles.treeGuideCol} ${styles.treeGuideBranch} ${styles.treeGuideBranchLast}`
                  : `${styles.treeGuideCol} ${styles.treeGuideBranch}`
              }
            />
          </span>
        ) : null}

        <span className={styles.chevronSpacer}>
          {entry.children.length > 0 ? (
            <button
              type="button"
              className={styles.chevronButton}
              onClick={(event) => {
                event.stopPropagation();
                onToggleCollapse();
              }}
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? <ChevronDown size={ICON_SIZE.SM} /> : <ChevronRight size={ICON_SIZE.SM} />}
            </button>
          ) : null}
        </span>

        <span
          className={styles.iconFocusWrap}
          title="Double-click icon to focus in Viewport"
          onDoubleClick={(event) => {
            event.stopPropagation();
            onFocusNode();
          }}
        >
          {renderHierarchyNodeIcon(entry)}
        </span>

        {isEditing ? (
          <input
            ref={renameInputRef}
            type="text"
            className={styles.renameInput}
            value={editingText}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => onEditingTextChange(event.target.value)}
            onBlur={onCommitRename}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              } else if (event.key === 'Escape') {
                onCancelRename();
              }
            }}
          />
        ) : (
          <span className={styles.nodeName}>
            <span className={styles.nodeNameText}>{entry.name}</span>
            {columns.showMaterial && entry.subLabel ? (
              <span className={styles.subLabelBadge}>{entry.subLabel}</span>
            ) : null}
          </span>
        )}

        {columns.showType ? (
          <span className={styles.colType}>{formatHierarchyTypeLabel(entry)}</span>
        ) : null}

        {columns.showTris ? (
          <span className={styles.colTris}>{formatCompactTriangles(entry.triangleCount)}</span>
        ) : null}

        <div className={styles.rowFlags}>
          <EditorTooltip
            content={
              entry.inheritedHidden
                ? 'Hidden by parent'
                : entry.visible
                  ? 'Hide Node'
                  : 'Show Node'
            }
            side="right"
            sideOffset={38}
          >
            <button
              type="button"
              className={[
                styles.flagButton,
                entry.visible ? styles.flagButtonVisible : styles.flagButtonHidden,
                entry.inheritedHidden ? styles.flagButtonInherited : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.stopPropagation();
                event.preventDefault();
                onFlagPointerDown('visible');
              }}
              onClick={(event) => {
                event.stopPropagation();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  event.stopPropagation();
                  onToggleVisibility();
                }
              }}
            >
              {entry.visible ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
          </EditorTooltip>
          {!entry.isGltfSubnode ? (
            <EditorTooltip
              content={
                entry.inheritedLocked && !entry.locked
                  ? 'Locked by parent'
                  : entry.locked
                    ? 'Unlock Node'
                    : 'Lock Node'
              }
              side="right"
              sideOffset={14}
            >
              <button
                type="button"
                className={[
                  styles.flagButton,
                  entry.locked || entry.inheritedLocked ? styles.flagButtonLocked : '',
                  entry.inheritedLocked && !entry.locked ? styles.flagButtonInherited : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.stopPropagation();
                  event.preventDefault();
                  onFlagPointerDown('locked');
                }}
                onClick={(event) => {
                  event.stopPropagation();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    onToggleLocked();
                  }
                }}
              >
                {entry.locked || entry.inheritedLocked ? <Lock size={14} /> : <Unlock size={14} />}
              </button>
            </EditorTooltip>
          ) : null}
        </div>
      </div>
    </EditorContextMenu>
  );
}
