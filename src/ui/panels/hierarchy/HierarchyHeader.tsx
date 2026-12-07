import {
  Box,
  ChevronDown,
  Circle,
  Copy,
  Film,
  Flashlight,
  Folder,
  Image,
  Lightbulb,
  Plus,
  Square,
  Sun,
  Trash2,
  Type,
  Video,
  Waves,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NODE_KIND, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import { PanelSearchInput } from '../../components/PanelSearchInput';
import styles from './HierarchyPanel.module.css';
import { ParticleIcon } from '../../components/ParticleIcon';
import { EditorTooltip } from '../../components/EditorTooltip';

export interface HierarchyHeaderProps {
  searchQuery: string;
  hasMutableUserSelection: boolean;
  onSearchChange: (query: string) => void;
  onAddNode: (kind: NodeKind) => void;
  onDuplicateSelected: () => void;
  onRemoveSelected: () => void;
}

export function HierarchyHeader({
  searchQuery,
  hasMutableUserSelection,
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
          <ChevronDown size={13} />
        </button>

        {isCreateMenuOpen ? (
          <div className={styles.createMenu} role="menu" aria-label="Create Scene Object">
            <div className={styles.createMenuGroupLabel}>Primitives</div>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.BOX)}
            >
              <Box size={14} />
              <span>Box</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.SPHERE)}
            >
              <Circle size={14} />
              <span>Sphere</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.PLANE)}
            >
              <Square size={14} />
              <span>Plane</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.GROUP)}
            >
              <Folder size={14} />
              <span>Empty Group</span>
            </button>

            <div className={styles.createMenuDivider} />
            <div className={styles.createMenuGroupLabel}>Lights</div>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.POINT_LIGHT)}
            >
              <Lightbulb size={14} />
              <span>Point Light</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.SPOT_LIGHT)}
            >
              <Flashlight size={14} />
              <span>Spot Light</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.DIRECTIONAL_LIGHT)}
            >
              <Sun size={14} />
              <span>Directional Light</span>
            </button>

            <div className={styles.createMenuDivider} />
            <div className={styles.createMenuGroupLabel}>Scene Objects</div>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.CAMERA)}
            >
              <Video size={14} />
              <span>Camera</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.WATER_LAKE)}
            >
              <Waves size={14} />
              <span>Water (Lake)</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.SPRITE_3D)}
            >
              <Image size={14} />
              <span>Sprite 3D</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.SPRITE_SHEET_3D)}
            >
              <Film size={14} />
              <span>Sprite Sheet 3D</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.TEXT_FIELD_3D)}
            >
              <Type size={14} />
              <span>Text 3D</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.createMenuItem}
              onClick={() => handleAdd(NODE_KIND.PARTICLE_EMITTER)}
            >
              <ParticleIcon size={14} />
              <span>Particle Emitter</span>
            </button>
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
            disabled={!hasMutableUserSelection}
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
