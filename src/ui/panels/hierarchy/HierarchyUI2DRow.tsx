import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, ChevronRight, Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import type { DragEvent, MouseEvent, RefObject } from 'react';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import type { NodeKind } from '../../../editor/core/PrimitiveTypes';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/overlays/ContextMenu';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { NODE_KIND_ICON_TONE, getNodeKindUiMeta } from '../../nodeKindMeta';
import styles from './HierarchyUI2DSection.module.css';

export interface Flat2DRow {
  id: string;
  parentId: string | null;
  firstChildId: string | null;
  name: string;
  kind: NodeKind;
  depth: number;
  visible: boolean;
  locked: boolean;
  inheritedHidden: boolean;
  inheritedLocked: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  isLastChild: boolean;
  ancestorContinues: boolean[];
  isFrontMost: boolean;
  isBackMost: boolean;
}

export interface HierarchyUI2DRowProps {
  row: Flat2DRow;
  selected: boolean;
  isEditing: boolean;
  editingText: string;
  renameInputRef: RefObject<HTMLInputElement | null>;
  activePlacement: DropPlacement | null;
  contextMenuEntries: ContextMenuEntry[];
  onContextSelect: () => void;
  onDragStart: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onPointerEnter: () => void;
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
  onDoubleClick: (event: MouseEvent<HTMLDivElement>) => void;
  onToggleExpand: () => void;
  onEditingTextChange: (text: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onToggleVisibility: () => void;
  onToggleLocked: () => void;
  onFlagPointerDown: (kind: 'visible' | 'locked') => void;
}

export function HierarchyUI2DRow({
  row,
  selected,
  isEditing,
  editingText,
  renameInputRef,
  activePlacement,
  contextMenuEntries,
  onContextSelect,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onPointerEnter,
  onClick,
  onDoubleClick,
  onToggleExpand,
  onEditingTextChange,
  onCommitRename,
  onCancelRename,
  onToggleVisibility,
  onToggleLocked,
  onFlagPointerDown,
}: HierarchyUI2DRowProps) {
  const meta = getNodeKindUiMeta(row.kind);
  const Icon = meta.icon;
  const effectiveHidden = !row.visible || row.inheritedHidden;
  const effectiveLocked = row.locked || row.inheritedLocked;
  const dropClass =
    activePlacement === DROP_PLACEMENT.BEFORE
      ? styles.rowDropBefore
      : activePlacement === DROP_PLACEMENT.AFTER
        ? styles.rowDropAfter
        : activePlacement === DROP_PLACEMENT.INSIDE
          ? styles.rowDropInside
          : '';

  return (
    <EditorContextMenu entries={contextMenuEntries}>
      <div
        role="treeitem"
        aria-level={row.depth + 1}
        aria-selected={selected}
        aria-expanded={row.hasChildren ? row.isExpanded : undefined}
        draggable={!isEditing && !effectiveLocked}
        className={[
          styles.row,
          selected ? styles.rowSelected : '',
          effectiveHidden ? styles.rowDimmed : '',
          effectiveLocked ? styles.rowLocked : '',
          dropClass,
        ]
          .filter(Boolean)
          .join(' ')}
        onContextMenu={(event) => {
          event.stopPropagation();
          onContextSelect();
        }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onPointerEnter={onPointerEnter}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
      >
        {row.depth > 0 ? (
          <span className={styles.treeGuides} aria-hidden="true">
            {row.ancestorContinues.map((continues, lvlIdx) => (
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
              className={[
                styles.treeGuideCol,
                styles.treeGuideBranch,
                row.isLastChild ? styles.treeGuideBranchLast : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          </span>
        ) : null}

        {row.hasChildren ? (
          <button
            type="button"
            className={styles.expandBtn}
            aria-label={row.isExpanded ? 'Collapse 2D Node' : 'Expand 2D Node'}
            aria-expanded={row.isExpanded}
            onClick={(event) => {
              event.stopPropagation();
              onToggleExpand();
            }}
          >
            {row.isExpanded ? <ChevronDown size={ICON_SIZE.SM} /> : <ChevronRight size={ICON_SIZE.SM} />}
          </button>
        ) : (
          <span className={styles.expandSpacer} aria-hidden="true" />
        )}

        <span
          className={
            meta.iconTone === NODE_KIND_ICON_TONE.TEXT
              ? styles.rowIconText
              : meta.iconTone === NODE_KIND_ICON_TONE.DISPLAY
                ? styles.rowIconDisplay
                : styles.rowIcon
          }
        >
          <Icon size={14} />
        </span>

        {isEditing ? (
          <input
            ref={renameInputRef}
            type="text"
            className={styles.renameInput}
            value={editingText}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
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
          <span className={styles.rowName}>{row.name}</span>
        )}

        <span className={styles.rowActions}>
          <EditorTooltip
            content={
              row.inheritedHidden
                ? 'Hidden by parent'
                : row.visible
                  ? 'Hide Node'
                  : 'Show Node'
            }
            side="right"
            sideOffset={38}
          >
            <button
              type="button"
              className={[
                styles.flagBtn,
                row.visible ? styles.flagBtnVisible : styles.flagBtnHidden,
                row.inheritedHidden ? styles.flagBtnInherited : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={row.visible ? 'Hide 2D Node' : 'Show 2D Node'}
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
              {row.visible ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
          </EditorTooltip>
          <EditorTooltip
            content={
              row.inheritedLocked && !row.locked
                ? 'Locked by parent'
                : row.locked
                  ? 'Unlock Node'
                  : 'Lock Node'
            }
            side="right"
            sideOffset={14}
          >
            <button
              type="button"
              className={[
                styles.flagBtn,
                row.locked || row.inheritedLocked ? styles.flagBtnLocked : '',
                row.inheritedLocked && !row.locked ? styles.flagBtnInherited : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={row.locked ? 'Unlock 2D Node' : 'Lock 2D Node'}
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
              {row.locked || row.inheritedLocked ? <Lock size={14} /> : <Unlock size={14} />}
            </button>
          </EditorTooltip>
        </span>
      </div>
    </EditorContextMenu>
  );
}
