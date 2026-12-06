import { ChevronDown, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import {
  PBR_PRESETS,
  STANDARD_MATERIAL_PRESETS,
  buildPbrPresetPatch,
  type PbrPresetBackdrop,
  type PbrPresetDefinition,
} from '../../../editor/core/PbrPresets';
import {
  clonePBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../../editor/core/LookDevTypes';
import { usePresetRevision } from '../../hooks/usePresetRevision';
import { EditorTooltip } from '../../components/EditorTooltip';
import { usePresetThumbnails } from '../../hooks/usePresetThumbnails';
import styles from './AddMaterialPresetMenu.module.css';

type PresetGroupFilter = 'all' | 'Standard' | PbrPresetDefinition['group'];

interface MaterialMenuOption {
  id: string;
  label: string;
  group: 'Standard' | PbrPresetDefinition['group'];
  metaTag: string;
  presetId: string | null;
  standardValues?: Partial<PBRMaterialSnapshot>;
  previewBackdrop: PbrPresetBackdrop;
}

const CATEGORY_TABS: Array<{ id: PresetGroupFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'Standard', label: 'Basic' },
  { id: 'Dielectric', label: 'Matte' },
  { id: 'Metal', label: 'Metal' },
  { id: 'Glass', label: 'Glass' },
  { id: 'Coated & Fabric', label: 'Coated' },
];

const GROUP_ORDER: Array<MaterialMenuOption['group']> = [
  'Standard',
  'Dielectric',
  'Metal',
  'Glass',
  'Coated & Fabric',
];

const MENU_WIDTH_PX = 464;

function resolvePresetMetaTag(preset: PbrPresetDefinition): string {
  const v = preset.values;
  if (v.useTransmission) return 'Glass';
  if (v.useClearcoat) return 'Coat';
  if (v.useSheen) return 'Sheen';
  if (v.useAnisotropy) return 'Aniso';
  if ((v.metallicFactor ?? 0) >= 0.8) return 'Metal';
  return `R ${(v.roughnessFactor ?? 0.5).toFixed(2)}`;
}

export interface AddMaterialPresetMenuProps {
  onCreateMaterial: (
    name?: string,
    initialPbr?: PBRMaterialSnapshot,
    previewBackdrop?: PbrPresetBackdrop
  ) => void;
  onRenderPresetPreview: (
    pbr: PBRMaterialSnapshot,
    backdrop?: PbrPresetBackdrop
  ) => Promise<string | null>;
}

export function AddMaterialPresetMenu({
  onCreateMaterial,
  onRenderPresetPreview,
}: AddMaterialPresetMenuProps) {
  const presetRevision = usePresetRevision();
  const [isOpen, setIsOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<PresetGroupFilter>('all');
  const { thumbnails, ensureLoaded } = usePresetThumbnails(onRenderPresetPreview);

  const allOptions = useMemo<MaterialMenuOption[]>(
    () => [
      ...STANDARD_MATERIAL_PRESETS.map((std) => ({
        id: std.id,
        label: std.label,
        group: 'Standard' as const,
        metaTag: std.metaTag,
        presetId: null,
        standardValues: std.values,
        previewBackdrop: std.previewBackdrop,
      })),
      ...PBR_PRESETS.map((preset) => ({
        id: preset.id,
        label: preset.label,
        group: preset.group,
        metaTag: resolvePresetMetaTag(preset),
        presetId: preset.id,
        previewBackdrop: preset.previewBackdrop,
      })),
    ],
    [presetRevision]
  );

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        (triggerRef.current && target && triggerRef.current.contains(target)) ||
        (menuRef.current && target && menuRef.current.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const rafId = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(rafId);
  }, [isOpen]);

  const filteredGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return GROUP_ORDER.filter((group) => {
      if (categoryFilter === 'all') return true;
      return group === categoryFilter;
    })
      .map((group) => {
        const items = allOptions.filter((opt) => {
          if (opt.group !== group) return false;
          if (!query) return true;
          return (
            opt.label.toLowerCase().includes(query) ||
            opt.group.toLowerCase().includes(query) ||
            opt.metaTag.toLowerCase().includes(query)
          );
        });
        return { group, items };
      })
      .filter((entry) => entry.items.length > 0);
  }, [allOptions, searchQuery, categoryFilter]);

  const firstOption = filteredGroups[0]?.items[0] ?? null;

  const toggleMenu = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = Math.max(180, window.innerHeight - rect.bottom - 12);
      const spaceAbove = Math.max(180, rect.top - 12);
      const openUpward = spaceBelow < 360 && spaceAbove > spaceBelow;
      const leftPos = Math.max(8, Math.min(rect.left, window.innerWidth - MENU_WIDTH_PX - 8));

      setMenuStyle(
        openUpward
          ? {
              left: `${leftPos}px`,
              bottom: `${window.innerHeight - rect.top + 6}px`,
              maxHeight: `${Math.min(640, spaceAbove)}px`,
            }
          : {
              left: `${leftPos}px`,
              top: `${rect.bottom + 6}px`,
              maxHeight: `${Math.min(640, spaceBelow)}px`,
            }
      );
    }

    setSearchQuery('');
    setCategoryFilter('all');
    setIsOpen(true);
    ensureLoaded();
  };

  const handleSelectOption = (option: MaterialMenuOption) => {
    if (option.presetId) {
      const snapshot = buildPbrPresetPatch(option.presetId);
      if (snapshot) {
        onCreateMaterial(option.label, snapshot, option.previewBackdrop);
      } else {
        onCreateMaterial(undefined, undefined, option.previewBackdrop);
      }
    } else if (option.standardValues) {
      const snapshot = clonePBRMaterialSnapshot(option.standardValues);
      onCreateMaterial(option.label, snapshot, option.previewBackdrop);
    } else {
      onCreateMaterial(undefined, undefined, option.previewBackdrop);
    }
    setIsOpen(false);
  };

  return (
    <>
      <EditorTooltip content="Create new shared Material from preset" disabled={isOpen}>
        <button
          ref={triggerRef}
          type="button"
          className={isOpen ? `${styles.trigger} ${styles.triggerOpen}` : styles.trigger}
          data-testid="new-shared-material-btn"
          aria-label="Create new shared PBR Material asset"
          aria-expanded={isOpen}
          aria-haspopup="menu"
          onClick={toggleMenu}
        >
          <Plus size={14} />
          <span>Material</span>
          <ChevronDown
            size={12}
            className={isOpen ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}
          />
        </button>
      </EditorTooltip>

      {isOpen
        ? createPortal(
            <div
              ref={menuRef}
              className={styles.menu}
              style={menuStyle}
              role="menu"
              aria-label="New PBR Material Preset"
              data-testid="add-material-preset-menu"
            >
              <div className={styles.searchWrap}>
                <Search size={14} />
                <input
                  ref={searchInputRef}
                  type="text"
                  className={styles.searchInput}
                  placeholder={`Search ${allOptions.length} materials & presets...`}
                  aria-label="Search Material Presets"
                  data-testid="add-material-preset-search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && firstOption) {
                      event.preventDefault();
                      handleSelectOption(firstOption);
                    }
                  }}
                />
              </div>

              <div
                className={styles.categoryBar}
                role="tablist"
                aria-label="Material Preset Categories"
              >
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={categoryFilter === tab.id}
                    className={
                      categoryFilter === tab.id
                        ? `${styles.categoryChip} ${styles.categoryChipActive}`
                        : styles.categoryChip
                    }
                    onClick={() => setCategoryFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className={styles.list}>
                {filteredGroups.length === 0 ? (
                  <div className={styles.empty}>No matching presets.</div>
                ) : (
                  filteredGroups.map((entry) => (
                    <div key={entry.group} className={styles.groupSection}>
                      <div className={styles.groupLabel}>{entry.group}</div>
                      <div className={styles.groupGrid}>
                        {entry.items.map((option) => {
                          const thumbUrl = thumbnails[option.id];
                          return (
                            <button
                              key={option.id}
                              type="button"
                              role="menuitem"
                              className={styles.item}
                              data-testid={`add-material-preset-${option.id}`}
                              onClick={() => handleSelectOption(option)}
                            >
                              {thumbUrl ? (
                                <img
                                  src={thumbUrl}
                                  alt=""
                                  aria-hidden="true"
                                  className={styles.thumb}
                                  draggable={false}
                                />
                              ) : (
                                <span className={styles.thumbPlaceholder} aria-hidden="true" />
                              )}
                              <span className={styles.itemText}>
                                <span className={styles.itemLabel}>{option.label}</span>
                                <span className={styles.itemMeta}>{option.metaTag}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
