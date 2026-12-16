import { ICON_SIZE } from '../../iconSizes';
import {
  ArrowDownWideNarrow,
  ArrowUpDown,
  ArrowUpNarrowWide,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns3,
} from 'lucide-react';
import { Popover } from 'radix-ui';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { HIERARCHY_FILTER, type HierarchyFilter } from './hierarchyFilterUtils';
import type { HierarchyColumnsConfig } from './HierarchyTypes';
import styles from './HierarchyPanel.module.css';

const HIERARCHY_FILTER_CHIPS: Array<{ id: HierarchyFilter; label: string }> = [
  { id: HIERARCHY_FILTER.ALL, label: 'All' },
  { id: HIERARCHY_FILTER.MESH, label: 'Mesh' },
  { id: HIERARCHY_FILTER.LIGHT, label: 'Light' },
  { id: HIERARCHY_FILTER.CAMERA, label: 'Camera' },
  { id: HIERARCHY_FILTER.SPRITE, label: 'Sprite' },
  { id: HIERARCHY_FILTER.PARTICLE, label: 'FX' },
];

export interface HierarchyFilterBarProps {
  typeFilter: HierarchyFilter;
  columns: HierarchyColumnsConfig;
  columnsOpen: boolean;
  onTypeFilterChange: (filter: HierarchyFilter) => void;
  onColumnsOpenChange: (open: boolean) => void;
  onToggleColumn: (key: 'showType' | 'showTris' | 'showMaterial') => void;
  onCycleTrisSort: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

export function HierarchyFilterBar({
  typeFilter,
  columns,
  columnsOpen,
  onTypeFilterChange,
  onColumnsOpenChange,
  onToggleColumn,
  onCycleTrisSort,
  onExpandAll,
  onCollapseAll,
}: HierarchyFilterBarProps) {
  return (
    <>
      <div className={styles.filterBar} data-testid="hierarchy-filter-bar">
        <div className={styles.filterChips} role="tablist" aria-label="Filter hierarchy by type">
          {HIERARCHY_FILTER_CHIPS.map((chip) => {
            const active = typeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`hierarchy-filter-${chip.id}`}
                className={
                  active ? `${styles.filterChip} ${styles.filterChipActive}` : styles.filterChip
                }
                onClick={() => onTypeFilterChange(chip.id)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        <div className={styles.filterActions}>
          <Popover.Root open={columnsOpen} onOpenChange={onColumnsOpenChange}>
            <EditorTooltip content="Outliner Columns" disabled={columnsOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={
                    columns.showType || columns.showTris || columns.trisSort !== 'none' || columnsOpen
                      ? `${styles.filterActionButton} ${styles.filterActionButtonActive}`
                      : styles.filterActionButton
                  }
                  data-testid="hierarchy-columns-btn"
                  aria-label="Outliner Columns"
                >
                  <Columns3 size={ICON_SIZE.SM} />
                </button>
              </Popover.Trigger>
            </EditorTooltip>
            <Popover.Portal>
              <Popover.Content
                className={styles.columnsPopover}
                side="bottom"
                align="end"
                sideOffset={6}
                collisionPadding={8}
              >
                <div className={styles.columnsPopoverTitle}>Outliner Columns</div>
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-toggle-type"
                  onClick={() => onToggleColumn('showType')}
                >
                  <span className={styles.columnsCheck}>
                    {columns.showType ? <Check size={12} /> : null}
                  </span>
                  <span>Type</span>
                </button>
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-toggle-tris"
                  onClick={() => onToggleColumn('showTris')}
                >
                  <span className={styles.columnsCheck}>
                    {columns.showTris ? <Check size={12} /> : null}
                  </span>
                  <span>Triangles</span>
                </button>
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-toggle-material"
                  onClick={() => onToggleColumn('showMaterial')}
                >
                  <span className={styles.columnsCheck}>
                    {columns.showMaterial ? <Check size={12} /> : null}
                  </span>
                  <span>Material Badge</span>
                </button>
                <div className={styles.columnsDivider} />
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-sort-tris"
                  onClick={onCycleTrisSort}
                >
                  <span className={styles.columnsCheck}>
                    {columns.trisSort !== 'none' ? <Check size={12} /> : null}
                  </span>
                  {columns.trisSort === 'desc' ? (
                    <ArrowDownWideNarrow size={12} />
                  ) : columns.trisSort === 'asc' ? (
                    <ArrowUpNarrowWide size={12} />
                  ) : (
                    <ArrowUpDown size={12} />
                  )}
                  <span>
                    {columns.trisSort === 'desc'
                      ? 'Sort by Tris (High → Low)'
                      : columns.trisSort === 'asc'
                        ? 'Sort by Tris (Low → High)'
                        : 'Sort by Tris'}
                  </span>
                </button>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <EditorTooltip content="Expand All">
            <button
              type="button"
              className={styles.filterActionButton}
              data-testid="hierarchy-expand-all"
              aria-label="Expand All"
              onClick={onExpandAll}
            >
              <ChevronsUpDown size={ICON_SIZE.SM} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Collapse All">
            <button
              type="button"
              className={styles.filterActionButton}
              data-testid="hierarchy-collapse-all"
              aria-label="Collapse All"
              onClick={onCollapseAll}
            >
              <ChevronsDownUp size={ICON_SIZE.SM} />
            </button>
          </EditorTooltip>
        </div>
      </div>

      {columns.showType || columns.showTris ? (
        <div className={styles.columnHeader} data-testid="hierarchy-column-header">
          <span className={styles.columnHeaderName}>Name</span>
          {columns.showType ? <span className={styles.columnHeaderType}>Type</span> : null}
          {columns.showTris ? (
            <button
              type="button"
              className={
                columns.trisSort !== 'none'
                  ? `${styles.columnHeaderTrisBtn} ${styles.columnHeaderTrisBtnActive}`
                  : styles.columnHeaderTrisBtn
              }
              onClick={onCycleTrisSort}
            >
              <span>Tris</span>
              {columns.trisSort === 'desc' ? (
                <ArrowDownWideNarrow size={12} className={styles.columnHeaderSortIconActive} />
              ) : columns.trisSort === 'asc' ? (
                <ArrowUpNarrowWide size={12} className={styles.columnHeaderSortIconActive} />
              ) : (
                <ArrowUpDown size={ICON_SIZE.XS} className={styles.columnHeaderSortIcon} />
              )}
            </button>
          ) : null}
          <span className={styles.columnHeaderFlags} aria-hidden="true" />
        </div>
      ) : null}
    </>
  );
}
