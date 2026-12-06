import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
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
import { EditorTooltip } from '../../../components/EditorTooltip';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import { useEditorApp } from '../../../EditorAppContext';
import styles from '../RenderingPanel.module.css';

type AddMenuCategoryFilter = 'all' | GeneralPostEffectCategory;

const CATEGORY_GROUPS: Array<{ category: GeneralPostEffectCategory; label: string }> = [
  { category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS, label: 'Adjustments' },
  { category: GENERAL_POST_EFFECT_CATEGORY.BLUR, label: 'Blur' },
  { category: GENERAL_POST_EFFECT_CATEGORY.FILTER, label: 'Filter' },
];

const CATEGORY_FILTER_TABS: Array<{ id: AddMenuCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS, label: 'Adjust' },
  { id: GENERAL_POST_EFFECT_CATEGORY.BLUR, label: 'Blur' },
  { id: GENERAL_POST_EFFECT_CATEGORY.FILTER, label: 'Filter' },
];

const GENERAL_EFFECT_DRAG_MIME = 'application/x-redgpu-post-effect';

function isParamModified(
  entry: GeneralPostEffectEntry,
  spec: GeneralPostEffectParamSpec
): boolean {
  const raw = entry.params[spec.key] ?? spec.defaultValue;
  if (spec.control === 'number') {
    const num = typeof raw === 'number' && Number.isFinite(raw) ? raw : Number(spec.defaultValue);
    return isNumberModified(num, Number(spec.defaultValue));
  }
  return raw !== spec.defaultValue;
}

interface RenderingGeneralStackSectionProps {
  generalEffects: GeneralPostEffectEntry[];
}

export function RenderingGeneralStackSection({
  generalEffects,
}: RenderingGeneralStackSectionProps) {
  const app = useEditorApp();
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [addMenuStyle, setAddMenuStyle] = useState<CSSProperties>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AddMenuCategoryFilter>('all');
  const [collapsedEffectIds, setCollapsedEffectIds] = useState<Record<string, boolean>>({});
  const [draggedEffectId, setDraggedEffectId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetId: string;
    position: GeneralPostEffectDropPosition;
  } | null>(null);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const draggedEffectIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAddMenuOpen) return;

    searchInputRef.current?.focus();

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

  const filteredGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return CATEGORY_GROUPS.filter(
      (group) => categoryFilter === 'all' || group.category === categoryFilter
    )
      .map((group) => {
        const items = GENERAL_POST_EFFECT_DEFINITIONS.filter((def) => {
          if (def.category !== group.category) return false;
          if (!query) return true;
          return (
            def.label.toLowerCase().includes(query) ||
            def.kind.toLowerCase().includes(query)
          );
        });
        return { ...group, items };
      })
      .filter((group) => group.items.length > 0);
  }, [searchQuery, categoryFilter]);

  const firstFilteredDef = filteredGroups[0]?.items[0] ?? null;

  const toggleAddMenu = () => {
    if (isAddMenuOpen) {
      setIsAddMenuOpen(false);
      return;
    }

    const rect = addButtonRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = Math.max(120, window.innerHeight - rect.bottom - 12);
      const spaceAbove = Math.max(120, rect.top - 12);
      const openUpward = spaceBelow < 280 && spaceAbove > spaceBelow;
      const rightOffset = Math.max(8, window.innerWidth - rect.right);

      setAddMenuStyle(
        openUpward
          ? {
              right: `${rightOffset}px`,
              bottom: `${window.innerHeight - rect.top + 4}px`,
              maxHeight: `${Math.min(340, spaceAbove)}px`,
            }
          : {
              right: `${rightOffset}px`,
              top: `${rect.bottom + 4}px`,
              maxHeight: `${Math.min(340, spaceBelow)}px`,
            }
      );
    }

    setSearchQuery('');
    setCategoryFilter('all');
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
    const modified = isParamModified(entry, spec);
    const resetParam = () =>
      app.updateGeneralPostEffectParam(entry.id, spec.key, spec.defaultValue);

    if (spec.control === 'boolean') {
      const boolValue = Boolean(rawValue);
      return (
        <PropertyRow
          key={spec.key}
          label={spec.label}
          isModified={modified}
          onReset={resetParam}
        >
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
        <PropertyRow
          key={spec.key}
          label={spec.label}
          isModified={modified}
          onReset={resetParam}
        >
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
      <PropertyRow key={spec.key} label={spec.label} isModified={modified} onReset={resetParam}>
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
    <>
      <div className={styles.groupHeader}>
        <span className={styles.groupTitle}>General Post Effects</span>
        <div className={styles.groupHeaderTrail}>
          <span className={styles.countBadge}>{generalEffects.length}</span>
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
        </div>
      </div>

      {isAddMenuOpen ? (
        <div
          ref={addMenuRef}
          className={styles.addMenu}
          style={addMenuStyle}
          role="menu"
          aria-label="Add General Post Effect"
        >
          <div className={styles.addSearchWrap}>
            <Search size={12} />
            <input
              ref={searchInputRef}
              type="text"
              className={styles.addSearchInput}
              placeholder="Search 17 effects..."
              aria-label="Search General Post Effects"
              data-testid="add-post-effect-search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && firstFilteredDef) {
                  event.preventDefault();
                  handleAddEffect(firstFilteredDef.kind);
                }
              }}
            />
          </div>

          <div className={styles.addCategoryBar} role="tablist" aria-label="Effect Categories">
            {CATEGORY_FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={categoryFilter === tab.id}
                className={
                  categoryFilter === tab.id
                    ? `${styles.addCategoryChip} ${styles.addCategoryChipActive}`
                    : styles.addCategoryChip
                }
                onClick={() => setCategoryFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={styles.addMenuList}>
            {filteredGroups.length === 0 ? (
              <div className={styles.addMenuEmpty}>No matching effects.</div>
            ) : (
              filteredGroups.map((group, groupIndex) => (
                <div key={group.category}>
                  {groupIndex > 0 ? <div className={styles.addMenuDivider} /> : null}
                  <div className={styles.addMenuGroupLabel}>{group.label}</div>
                  {group.items.map((def) => (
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
              ))
            )}
          </div>
        </div>
      ) : null}

      {generalEffects.length === 0 ? (
        <div className={styles.card}>
          <div className={styles.emptyGeneral}>
            No general effects. Click "+ Add" to append effects.
          </div>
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
            const isEntryModified = def
              ? def.params.some((spec) => isParamModified(entry, spec))
              : false;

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
                  <EditorTooltip content="Drag to reorder" disabled={draggedEffectId !== null}>
                    <span className={styles.dragHandle} data-testid="general-effect-drag-handle">
                      <GripVertical size={14} />
                    </span>
                  </EditorTooltip>
                  <span className={styles.effectIndex}>#{index + 1}</span>
                  <EditorTooltip
                    content={entry.enabled ? `Disable ${label}` : `Enable ${label}`}
                  >
                    <button
                      type="button"
                      className={
                        entry.enabled
                          ? `${styles.effectIconBtn} ${styles.effectIconBtnActive}`
                          : styles.effectIconBtn
                      }
                      aria-label={`Toggle ${label}`}
                      onClick={() => app.toggleGeneralPostEffect(entry.id, !entry.enabled)}
                    >
                      {entry.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                  </EditorTooltip>
                  <button
                    type="button"
                    className={styles.effectNameButton}
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleCardCollapsed(entry.id)}
                  >
                    {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                    <span className={styles.effectNameLabel}>{label}</span>
                  </button>
                  {isEntryModified ? (
                    <EditorTooltip content={`Reset ${label}`}>
                      <button
                        type="button"
                        className={styles.effectIconBtn}
                        aria-label={`Reset ${label}`}
                        onClick={() => app.resetGeneralPostEffect(entry.id)}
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
                      onClick={() => app.moveGeneralPostEffect(entry.id, -1)}
                    >
                      <ChevronUp size={13} />
                    </button>
                  </EditorTooltip>
                  <EditorTooltip content="Move Down">
                    <button
                      type="button"
                      className={styles.effectIconBtn}
                      aria-label="Move Down"
                      disabled={index === generalEffects.length - 1}
                      onClick={() => app.moveGeneralPostEffect(entry.id, 1)}
                    >
                      <ChevronDown size={13} />
                    </button>
                  </EditorTooltip>
                  <EditorTooltip content={`Remove ${label}`}>
                    <button
                      type="button"
                      className={`${styles.effectIconBtn} ${styles.effectIconBtnDanger}`}
                      aria-label={`Remove ${label}`}
                      onClick={() => app.removeGeneralPostEffect(entry.id)}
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
                      def.params.map((spec) => renderGeneralParam(entry, spec))
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
