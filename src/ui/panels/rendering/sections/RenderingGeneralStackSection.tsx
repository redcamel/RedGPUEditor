import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  GENERAL_POST_EFFECT_CATEGORY,
  GENERAL_POST_EFFECT_DEFINITIONS,
  getGeneralPostEffectDefinition,
  type GeneralPostEffectCategory,
  type GeneralPostEffectDropPosition,
  type GeneralPostEffectEntry,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamSpec,
} from '../../../../editor/core/PostEffectCatalog';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import { useEditorApp } from '../../../EditorAppContext';
import styles from '../RenderingPanel.module.css';

const CATEGORY_GROUPS: Array<{ category: GeneralPostEffectCategory; label: string }> = [
  { category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS, label: 'Adjustments' },
  { category: GENERAL_POST_EFFECT_CATEGORY.BLUR, label: 'Blur' },
  { category: GENERAL_POST_EFFECT_CATEGORY.FILTER, label: 'Filter' },
];

const GENERAL_EFFECT_DRAG_MIME = 'application/x-redgpu-post-effect';

interface RenderingGeneralStackSectionProps {
  generalEffects: GeneralPostEffectEntry[];
}

export function RenderingGeneralStackSection({
  generalEffects,
}: RenderingGeneralStackSectionProps) {
  const app = useEditorApp();
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [addMenuStyle, setAddMenuStyle] = useState<CSSProperties>({});
  const [collapsedEffectIds, setCollapsedEffectIds] = useState<Record<string, boolean>>({});
  const [draggedEffectId, setDraggedEffectId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetId: string;
    position: GeneralPostEffectDropPosition;
  } | null>(null);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);
  const draggedEffectIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAddMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        (addButtonRef.current && target && addButtonRef.current.contains(target)) ||
        (addMenuRef.current && target && addMenuRef.current.contains(target))
      ) {
        return;
      }
      setIsAddMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAddMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAddMenuOpen]);

  const toggleAddMenu = () => {
    if (isAddMenuOpen) {
      setIsAddMenuOpen(false);
      return;
    }

    const rect = addButtonRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = Math.max(80, window.innerHeight - rect.bottom - 12);
      const spaceAbove = Math.max(80, rect.top - 12);
      const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
      const rightOffset = Math.max(8, window.innerWidth - rect.right);

      setAddMenuStyle(
        openUpward
          ? {
              right: `${rightOffset}px`,
              bottom: `${window.innerHeight - rect.top + 4}px`,
              maxHeight: `${Math.min(300, spaceAbove)}px`,
            }
          : {
              right: `${rightOffset}px`,
              top: `${rect.bottom + 4}px`,
              maxHeight: `${Math.min(300, spaceBelow)}px`,
            }
      );
    }

    setIsAddMenuOpen(true);
  };

  const handleAddEffect = (kind: GeneralPostEffectKind) => {
    const newId = app.addGeneralPostEffect(kind);
    if (newId) {
      setCollapsedEffectIds((prev) => {
        if (!prev[newId]) return prev;
        const next = { ...prev };
        delete next[newId];
        return next;
      });
    }
    setIsAddMenuOpen(false);
  };

  const toggleCardCollapsed = (id: string) => {
    setCollapsedEffectIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const renderGeneralParam = (
    entry: GeneralPostEffectEntry,
    spec: GeneralPostEffectParamSpec
  ) => {
    const rawValue = entry.params[spec.key] ?? spec.defaultValue;

    if (spec.control === 'boolean') {
      const boolValue = Boolean(rawValue);
      return (
        <PropertyRow key={spec.key} label={spec.label}>
          <ToggleInput
            checked={boolValue}
            label={boolValue ? 'On' : 'Off'}
            ariaLabel={`${entry.kind} ${spec.label}`}
            onChange={(checked) =>
              app.updateGeneralPostEffectParam(entry.id, spec.key, checked)
            }
          />
        </PropertyRow>
      );
    }

    if (spec.control === 'select') {
      const strValue = typeof rawValue === 'string' ? rawValue : String(spec.defaultValue);
      return (
        <PropertyRow key={spec.key} label={spec.label}>
          <SelectInput
            variant="field"
            value={strValue}
            options={spec.options ?? []}
            ariaLabel={`${entry.kind} ${spec.label}`}
            onChange={(nextValue) =>
              app.updateGeneralPostEffectParam(entry.id, spec.key, nextValue)
            }
          />
        </PropertyRow>
      );
    }

    const numValue =
      typeof rawValue === 'number' && Number.isFinite(rawValue)
        ? rawValue
        : Number(spec.defaultValue);

    return (
      <PropertyRow key={spec.key} label={spec.label}>
        <SliderInput
          value={numValue}
          min={spec.min ?? 0}
          max={spec.max ?? 1}
          step={spec.step ?? 0.05}
          mergeKeyPrefix={`gefx-${entry.id}-${spec.key}`}
          ariaLabel={`${entry.kind} ${spec.label}`}
          onChange={(val, mk) =>
            app.updateGeneralPostEffectParam(entry.id, spec.key, val, mk)
          }
        />
      </PropertyRow>
    );
  };

  return (
    <CollapsibleSection
      title="General Post Effects"
      defaultOpen={true}
      badge={<span className={styles.countBadge}>{generalEffects.length}</span>}
      headerActions={
        <button
          ref={addButtonRef}
          type="button"
          className={
            isAddMenuOpen ? `${styles.addTrigger} ${styles.addTriggerOpen}` : styles.addTrigger
          }
          data-testid="add-post-effect-btn"
          aria-label="Add Post Effect"
          aria-expanded={isAddMenuOpen}
          aria-haspopup="menu"
          onClick={toggleAddMenu}
        >
          <Plus size={13} />
          <span>Add</span>
        </button>
      }
    >
      {isAddMenuOpen ? (
        <div
          ref={addMenuRef}
          className={styles.addMenu}
          style={addMenuStyle}
          role="menu"
          aria-label="Add General Post Effect"
        >
          {CATEGORY_GROUPS.map((group, groupIndex) => {
            const items = GENERAL_POST_EFFECT_DEFINITIONS.filter(
              (def) => def.category === group.category
            );
            return (
              <div key={group.category}>
                {groupIndex > 0 ? <div className={styles.addMenuDivider} /> : null}
                <div className={styles.addMenuGroupLabel}>{group.label}</div>
                {items.map((def) => (
                  <button
                    key={def.kind}
                    type="button"
                    role="menuitem"
                    className={styles.addMenuItem}
                    onClick={() => handleAddEffect(def.kind)}
                  >
                    <span>{def.label}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      ) : null}

      {generalEffects.length === 0 ? (
        <div className={styles.emptyGeneral}>
          No general effects. Click "+ Add" to append effects.
        </div>
      ) : (
        <div className={styles.effectList}>
          {generalEffects.map((entry, index) => {
            const def = getGeneralPostEffectDefinition(entry.kind);
            const label = def?.label ?? entry.kind;
            const isCollapsed = Boolean(collapsedEffectIds[entry.id]);
            const isDragging = draggedEffectId === entry.id;
            const dropPos =
              dropIndicator?.targetId === entry.id ? dropIndicator.position : null;

            const cardClasses = [styles.effectCard];
            if (!entry.enabled) cardClasses.push(styles.effectCardDisabled);
            if (isDragging) cardClasses.push(styles.effectCardDragging);
            if (dropPos === 'before') cardClasses.push(styles.effectCardDropBefore);
            if (dropPos === 'after') cardClasses.push(styles.effectCardDropAfter);

            const clearDragState = () => {
              draggedEffectIdRef.current = null;
              setDraggedEffectId(null);
              setDropIndicator(null);
            };

            return (
              <div
                key={entry.id}
                className={cardClasses.join(' ')}
                data-testid="general-effect-card"
                onDragOver={(event) => {
                  const sourceId =
                    draggedEffectIdRef.current ??
                    draggedEffectId ??
                    event.dataTransfer.getData(GENERAL_EFFECT_DRAG_MIME);
                  const hasMime = event.dataTransfer.types.includes(GENERAL_EFFECT_DRAG_MIME);
                  if (!hasMime && !sourceId) return;
                  if (sourceId === entry.id) return;

                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                  const rect = event.currentTarget.getBoundingClientRect();
                  const position: GeneralPostEffectDropPosition =
                    event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  setDropIndicator((prev) =>
                    prev?.targetId === entry.id && prev.position === position
                      ? prev
                      : { targetId: entry.id, position }
                  );
                }}
                onDragLeave={(event) => {
                  if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                  setDropIndicator((prev) => (prev?.targetId === entry.id ? null : prev));
                }}
                onDrop={(event) => {
                  const sourceId =
                    draggedEffectIdRef.current ??
                    draggedEffectId ??
                    event.dataTransfer.getData(GENERAL_EFFECT_DRAG_MIME) ??
                    event.dataTransfer.getData('text/plain');
                  if (!sourceId || sourceId === entry.id) {
                    clearDragState();
                    return;
                  }
                  event.preventDefault();
                  event.stopPropagation();
                  const rect = event.currentTarget.getBoundingClientRect();
                  const position: GeneralPostEffectDropPosition =
                    event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  app.reorderGeneralPostEffect(sourceId, entry.id, position);
                  clearDragState();
                }}
              >
                <div
                  className={styles.effectCardHeader}
                  data-testid="general-effect-header"
                  draggable={true}
                  onDragStart={(event) => {
                    draggedEffectIdRef.current = entry.id;
                    setDraggedEffectId(entry.id);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData(GENERAL_EFFECT_DRAG_MIME, entry.id);
                    event.dataTransfer.setData('text/plain', entry.id);
                  }}
                  onDragEnd={clearDragState}
                >
                  <span
                    className={styles.dragHandle}
                    data-testid="general-effect-drag-handle"
                    title="Drag to reorder"
                  >
                    <GripVertical size={14} />
                  </span>
                  <span className={styles.effectIndex}>#{index + 1}</span>
                  <button
                    type="button"
                    className={
                      entry.enabled
                        ? `${styles.effectIconBtn} ${styles.effectIconBtnActive}`
                        : styles.effectIconBtn
                    }
                    aria-label={`Toggle ${label}`}
                    title={entry.enabled ? `Disable ${label}` : `Enable ${label}`}
                    onClick={() => app.toggleGeneralPostEffect(entry.id, !entry.enabled)}
                  >
                    {entry.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <button
                    type="button"
                    className={styles.effectNameButton}
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleCardCollapsed(entry.id)}
                  >
                    {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                    <span className={styles.effectNameLabel}>{label}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.effectIconBtn}
                    aria-label="Move Up"
                    title="Move Up"
                    disabled={index === 0}
                    onClick={() => app.moveGeneralPostEffect(entry.id, -1)}
                  >
                    <ChevronUp size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.effectIconBtn}
                    aria-label="Move Down"
                    title="Move Down"
                    disabled={index === generalEffects.length - 1}
                    onClick={() => app.moveGeneralPostEffect(entry.id, 1)}
                  >
                    <ChevronDown size={13} />
                  </button>
                  <button
                    type="button"
                    className={`${styles.effectIconBtn} ${styles.effectIconBtnDanger}`}
                    aria-label={`Remove ${label}`}
                    title={`Remove ${label}`}
                    onClick={() => app.removeGeneralPostEffect(entry.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {!isCollapsed ? (
                  <div className={styles.effectCardBody}>
                    {!def || def.params.length === 0 ? (
                      <div className={styles.noParamsNote}>No adjustable parameters.</div>
                    ) : (
                      def.params.map((spec) => renderGeneralParam(entry, spec))
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </CollapsibleSection>
  );
}
