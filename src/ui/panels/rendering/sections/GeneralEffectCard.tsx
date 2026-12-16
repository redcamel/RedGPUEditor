import { ICON_SIZE } from '../../../iconSizes';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { DragEvent, ReactNode } from 'react';
import type {
  GeneralPostEffectDefinition,
  GeneralPostEffectDropPosition,
  GeneralPostEffectEntry,
  GeneralPostEffectParamSpec,
} from '../../../../editor/core/PostEffectCatalog';
import { EditorTooltip } from '../../../components/overlays/EditorTooltip';
import styles from '../RenderingPanel.module.css';

export interface GeneralEffectCardProps {
  entry: GeneralPostEffectEntry;
  index: number;
  totalCount: number;
  def: GeneralPostEffectDefinition | undefined;
  isCollapsed: boolean;
  isDragging: boolean;
  anyDragging: boolean;
  dropPos: GeneralPostEffectDropPosition | null;
  isEntryModified: boolean;
  renderParam: (entry: GeneralPostEffectEntry, spec: GeneralPostEffectParamSpec) => ReactNode;
  onDragStart: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onToggleEnabled: () => void;
  onToggleCollapsed: () => void;
  onReset: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

export function GeneralEffectCard({
  entry,
  index,
  totalCount,
  def,
  isCollapsed,
  isDragging,
  anyDragging,
  dropPos,
  isEntryModified,
  renderParam,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onToggleEnabled,
  onToggleCollapsed,
  onReset,
  onMoveUp,
  onMoveDown,
  onRemove,
}: GeneralEffectCardProps) {
  const label = def?.label ?? entry.kind;
  const cardClasses = [styles.effectCard];
  if (!entry.enabled) cardClasses.push(styles.effectCardDisabled);
  if (isDragging) cardClasses.push(styles.effectCardDragging);
  if (dropPos === 'before') cardClasses.push(styles.effectCardDropBefore);
  if (dropPos === 'after') cardClasses.push(styles.effectCardDropAfter);

  return (
    <div
      className={cardClasses.join(' ')}
      data-testid="general-effect-card"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div
        className={styles.effectCardHeader}
        data-testid="general-effect-header"
        draggable={true}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <EditorTooltip content="Drag to reorder" disabled={anyDragging}>
          <span className={styles.dragHandle} data-testid="general-effect-drag-handle">
            <GripVertical size={14} />
          </span>
        </EditorTooltip>
        <span className={styles.effectIndex}>#{index + 1}</span>
        <EditorTooltip content={entry.enabled ? `Disable ${label}` : `Enable ${label}`}>
          <button
            type="button"
            className={
              entry.enabled
                ? `${styles.effectIconBtn} ${styles.effectIconBtnActive}`
                : styles.effectIconBtn
            }
            aria-label={`Toggle ${label}`}
            onClick={onToggleEnabled}
          >
            {entry.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
          </button>
        </EditorTooltip>
        <button
          type="button"
          className={styles.effectNameButton}
          aria-expanded={!isCollapsed}
          onClick={onToggleCollapsed}
        >
          {isCollapsed ? <ChevronRight size={ICON_SIZE.SM} /> : <ChevronDown size={ICON_SIZE.SM} />}
          <span className={styles.effectNameLabel}>{label}</span>
        </button>
        {isEntryModified ? (
          <EditorTooltip content={`Reset ${label}`}>
            <button
              type="button"
              className={styles.effectIconBtn}
              aria-label={`Reset ${label}`}
              onClick={onReset}
            >
              <RotateCcw size={12} />
            </button>
          </EditorTooltip>
        ) : null}
        <EditorTooltip content="Move Up">
          <button
            type="button"
            className={styles.effectIconBtn}
            aria-label="Move Up"
            disabled={index === 0}
            onClick={onMoveUp}
          >
            <ChevronUp size={ICON_SIZE.SM} />
          </button>
        </EditorTooltip>
        <EditorTooltip content="Move Down">
          <button
            type="button"
            className={styles.effectIconBtn}
            aria-label="Move Down"
            disabled={index === totalCount - 1}
            onClick={onMoveDown}
          >
            <ChevronDown size={ICON_SIZE.SM} />
          </button>
        </EditorTooltip>
        <EditorTooltip content={`Remove ${label}`}>
          <button
            type="button"
            className={`${styles.effectIconBtn} ${styles.effectIconBtnDanger}`}
            aria-label={`Remove ${label}`}
            onClick={onRemove}
          >
            <Trash2 size={14} />
          </button>
        </EditorTooltip>
      </div>

      {!isCollapsed ? (
        <div className={styles.effectCardBody}>
          {!def || def.params.length === 0 ? (
            <div className={styles.noParamsNote}>No adjustable parameters.</div>
          ) : (
            def.params.map((spec) => renderParam(entry, spec))
          )}
        </div>
      ) : null}
    </div>
  );
}
