import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, Copy, Plus, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { NodeKind } from '../../../editor/core/PrimitiveTypes';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { PanelSearchInput } from '../../components/inputs/PanelSearchInput';
import { CREATE_NODE_GROUPS } from '../../createNodeCatalog';
import styles from './HierarchyPanel.module.css';

export interface HierarchyHeaderProps {
  searchQuery: string;
  hasMutableUserSelection: boolean;
  hasDeletableSelection: boolean;
  onSearchChange: (query: string) => void;
  onAddNode: (kind: NodeKind) => void;
  onDuplicateSelected: () => void;
  onRemoveSelected: () => void;
}

export function HierarchyHeader({
  searchQuery,
  hasMutableUserSelection,
  hasDeletableSelection,
  onSearchChange,
  onAddNode,
  onDuplicateSelected,
  onRemoveSelected,
}: HierarchyHeaderProps) {
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const createMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isCreateMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (createMenuRef.current && target && createMenuRef.current.contains(target)) {
        return;
      }
      setIsCreateMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCreateMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCreateMenuOpen]);

  const handleAdd = (kind: NodeKind) => {
    onAddNode(kind);
    setIsCreateMenuOpen(false);
  };

  return (
    <div className={styles.header} data-testid="hierarchy-header">
      <div ref={createMenuRef} className={styles.createDropdown}>
        <button
          type="button"
          className={
            isCreateMenuOpen
              ? `${styles.addTrigger} ${styles.addTriggerOpen}`
              : styles.addTrigger
          }
          data-testid="hierarchy-add-menu"
          aria-label="Add Scene Object"
          aria-expanded={isCreateMenuOpen}
          aria-haspopup="menu"
          onClick={() => setIsCreateMenuOpen((prev) => !prev)}
        >
          <Plus size={14} />
          <ChevronDown size={ICON_SIZE.SM} />
        </button>

        {isCreateMenuOpen ? (
          <div className={styles.createMenu} role="menu" aria-label="Create Scene Object">
            {CREATE_NODE_GROUPS.map((group, groupIndex) => (
              <Fragment key={group.id}>
                {groupIndex > 0 ? <div className={styles.createMenuDivider} /> : null}
                <div className={styles.createMenuGroupLabel}>{group.label}</div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className={styles.createMenuItem}
                      onClick={() => handleAdd(item.kind)}
                    >
                      <Icon size={14} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </Fragment>
            ))}
          </div>
        ) : null}
      </div>

      <PanelSearchInput
        value={searchQuery}
        onChange={onSearchChange}
        placeholder="Search..."
        ariaLabel="Search hierarchy"
        clearAriaLabel="Clear search"
        minWidth={0}
      />

      <div className={styles.iconTools}>
        <EditorTooltip content="Duplicate Selected (Ctrl+D)">
          <button
            type="button"
            className={styles.iconButton}
            disabled={!hasMutableUserSelection}
            onClick={onDuplicateSelected}
            aria-label="Duplicate Selected"
          >
            <Copy size={14} />
          </button>
        </EditorTooltip>
        <EditorTooltip content="Delete Selected (Del)">
          <button
            type="button"
            className={`${styles.iconButton} ${styles.iconButtonDanger}`}
            disabled={!hasDeletableSelection}
            onClick={onRemoveSelected}
            aria-label="Delete Selected"
          >
            <Trash2 size={14} />
          </button>
        </EditorTooltip>
      </div>
    </div>
  );
}
