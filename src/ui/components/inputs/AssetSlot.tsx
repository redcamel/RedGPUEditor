import { ICON_SIZE } from '../../iconSizes';
import { Check, ChevronDown, Image, Package, Palette, Search, Sun, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useState } from 'react';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import {
  PBR_TEXTURE_NONE,
  isClearedTextureId,
  isExternalTextureAssetId,
} from '../../../editor/core/LookDevTypes';
import {
  hasDraggedAssetKind,
  readDraggedAsset,
} from '../../utils/assetDragPayload';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './AssetSlot.module.css';

export interface AssetSlotBuiltinOption {
  id: string;
  label: string;
  thumbnailUrl?: string;
}

export interface AssetSlotProps {
  acceptKind: AssetKind;
  assetId: string | null;
  embeddedLabel?: string;
  builtinOptions?: AssetSlotBuiltinOption[];
  activeBuiltinId?: string | null;
  onSelectBuiltin?: (builtinId: string) => void;
  mixed?: boolean;
  canClear?: boolean;
  assets: AssetEntry[];
  placeholder: string;
  disabled?: boolean;
  onChange: (assetId: string | null) => void;
}

function renderKindIcon(kind: AssetKind, size = 13) {
  if (kind === ASSET_KIND.HDR) return <Sun size={size} />;
  if (kind === ASSET_KIND.GLTF) return <Package size={size} />;
  if (kind === ASSET_KIND.MATERIAL) return <Palette size={size} />;
  return <Image size={size} />;
}

function splitAssetFileName(name: string): { baseName: string; ext: string | null } {
  const trimmed = name.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx >= trimmed.length - 1) {
    return { baseName: trimmed, ext: null };
  }
  const ext = trimmed.slice(dotIdx + 1).toUpperCase();
  if (ext.length > 5 || !/^[A-Z0-9]+$/.test(ext)) {
    return { baseName: trimmed, ext: null };
  }
  return {
    baseName: trimmed.slice(0, dotIdx),
    ext,
  };
}

export function AssetSlot({
  acceptKind,
  assetId,
  embeddedLabel,
  builtinOptions,
  activeBuiltinId,
  onSelectBuiltin,
  mixed = false,
  canClear,
  assets,
  placeholder,
  disabled = false,
  onChange,
}: AssetSlotProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const isCleared = isClearedTextureId(assetId);
  const hasExternalAsset = isExternalTextureAssetId(assetId);
  const activeAsset = hasExternalAsset
    ? assets.find((entry) => entry.id === assetId) ?? null
    : null;
  const hasBuiltins = Boolean(builtinOptions && builtinOptions.length > 0);
  const activeBuiltin =
    !hasExternalAsset && !isCleared && !mixed && hasBuiltins && activeBuiltinId
      ? builtinOptions?.find((opt) => opt.id === activeBuiltinId) ?? null
      : null;
  const isShowingEmbedded = !hasExternalAsset && !isCleared && !mixed && Boolean(embeddedLabel);
  const thumbUrl =
    activeAsset && typeof activeAsset.metadata?.thumbnailDataUrl === 'string'
      ? activeAsset.metadata.thumbnailDataUrl
      : activeBuiltin?.thumbnailUrl ?? null;

  const currentValue = embeddedLabel ? (assetId ?? '') : isCleared ? '' : (assetId ?? '');
  const displayLabel = mixed
    ? '—'
    : activeAsset
      ? activeAsset.name
      : activeBuiltin
        ? activeBuiltin.label
        : isShowingEmbedded && embeddedLabel
          ? embeddedLabel
          : placeholder;
  const isPlaceholderText = !mixed && !activeAsset && !activeBuiltin && !isShowingEmbedded;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredBuiltins = useMemo(() => {
    if (!builtinOptions || builtinOptions.length === 0) return [];
    if (!normalizedQuery) return builtinOptions;
    return builtinOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(normalizedQuery) ||
        'built-in'.includes(normalizedQuery) ||
        'builtin'.includes(normalizedQuery)
    );
  }, [builtinOptions, normalizedQuery]);
  const filteredAssets = useMemo(() => {
    if (!normalizedQuery) return assets;
    return assets.filter((entry) => entry.name.toLowerCase().includes(normalizedQuery));
  }, [assets, normalizedQuery]);

  const showEmbeddedCard =
    Boolean(embeddedLabel) &&
    (!normalizedQuery || (embeddedLabel ?? '').toLowerCase().includes(normalizedQuery));
  const showNoneCard =
    !hasBuiltins &&
    (!normalizedQuery ||
      placeholder.toLowerCase().includes(normalizedQuery) ||
      'none'.includes(normalizedQuery));

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled && nextOpen) return;
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchQuery('');
    }
  };

  const handleSelect = (nextValue: string) => {
    onChange(nextValue ? nextValue : null);
    setOpen(false);
    setSearchQuery('');
  };

  const handleSelectBuiltin = (builtinId: string) => {
    onSelectBuiltin?.(builtinId);
    setOpen(false);
    setSearchQuery('');
  };

  const slotClasses = [styles.slot];
  if (open) slotClasses.push(styles.slotOpen);
  if (isDragOver) slotClasses.push(styles.slotDragActive);
  if (disabled) slotClasses.push(styles.slotDisabled);

  const isNoneActive = embeddedLabel ? currentValue === PBR_TEXTURE_NONE : currentValue === '';
  const isEmbeddedActive = Boolean(embeddedLabel) && currentValue === '';

  return (
    <div
      className={slotClasses.join(' ')}
      onDragOver={(event) => {
        if (disabled) return;
        if (hasDraggedAssetKind(event.dataTransfer, acceptKind)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          if (!isDragOver) {
            setIsDragOver(true);
          }
        }
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        if (isDragOver) {
          setIsDragOver(false);
        }
      }}
      onDrop={(event) => {
        if (disabled) return;
        const payload = readDraggedAsset(event.dataTransfer);
        if (!payload) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDragOver(false);
        if (payload.kind === acceptKind) {
          onChange(payload.id);
        }
      }}
    >
      <span className={`${styles.thumb}${isShowingEmbedded ? ` ${styles.thumbEmbedded}` : ''}`}>
        {thumbUrl ? (
          <img src={thumbUrl} alt={activeAsset?.name ?? ''} className={styles.thumbImg} />
        ) : isShowingEmbedded ? (
          <Package size={ICON_SIZE.SM} />
        ) : (
          renderKindIcon(acceptKind)
        )}
      </span>

      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger asChild>
          <button
            type="button"
            className={styles.trigger}
            disabled={disabled}
            aria-label={placeholder}
            aria-expanded={open}
            aria-haspopup="dialog"
          >
            <span
              className={
                isPlaceholderText
                  ? `${styles.triggerLabel} ${styles.triggerPlaceholder}`
                  : styles.triggerLabel
              }
            >
              {displayLabel}
            </span>
            <ChevronDown
              size={12}
              className={open ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}
            />
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            className={styles.popover}
            side="bottom"
            align="end"
            sideOffset={6}
            collisionPadding={10}
          >
            <div className={styles.searchBar}>
              <Search size={ICON_SIZE.SM} className={styles.searchIcon} />
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Search assets..."
                aria-label={`Search ${placeholder}`}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setOpen(false);
                    setSearchQuery('');
                  }
                }}
              />
              {searchQuery ? (
                <button
                  type="button"
                  className={styles.searchClearBtn}
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={12} />
                </button>
              ) : null}
              <span className={styles.countBadge}>
                {filteredBuiltins.length + filteredAssets.length}
              </span>
            </div>

            {!showEmbeddedCard &&
            !showNoneCard &&
            filteredBuiltins.length === 0 &&
            filteredAssets.length === 0 ? (
              <div className={styles.emptyState}>No matching assets</div>
            ) : (
              <div className={styles.grid} role="listbox" aria-label={placeholder}>
                {filteredBuiltins.map((opt) => {
                  const isActive = !mixed && !hasExternalAsset && activeBuiltinId === opt.id;
                  return (
                    <button
                      key={`builtin:${opt.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={isActive ? `${styles.card} ${styles.cardActive}` : styles.card}
                      onClick={() => handleSelectBuiltin(opt.id)}
                    >
                      <span className={styles.cardThumb}>
                        {opt.thumbnailUrl ? (
                          <img
                            src={opt.thumbnailUrl}
                            alt=""
                            className={styles.cardThumbImg}
                          />
                        ) : (
                          renderKindIcon(acceptKind, 22)
                        )}
                        <span className={styles.extBadge}>BUILT-IN</span>
                        {isActive ? (
                          <span className={styles.activeCheck}>
                            <Check size={ICON_SIZE.XS} />
                          </span>
                        ) : null}
                      </span>
                      <span className={styles.cardLabel}>{opt.label}</span>
                    </button>
                  );
                })}
                {showEmbeddedCard && embeddedLabel ? (
                  <button
                    type="button"
                    role="option"
                    aria-selected={isEmbeddedActive}
                    className={
                      isEmbeddedActive ? `${styles.card} ${styles.cardActive}` : styles.card
                    }
                    onClick={() => handleSelect('')}
                  >
                    <span className={`${styles.cardThumb} ${styles.cardThumbEmbedded}`}>
                      <Package size={24} />
                      {isEmbeddedActive ? (
                        <span className={styles.activeCheck}>
                          <Check size={ICON_SIZE.XS} />
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.cardLabel}>{embeddedLabel}</span>
                  </button>
                ) : null}

                {showNoneCard ? (
                  <button
                    type="button"
                    role="option"
                    aria-selected={isNoneActive}
                    className={isNoneActive ? `${styles.card} ${styles.cardActive}` : styles.card}
                    onClick={() => handleSelect(embeddedLabel ? PBR_TEXTURE_NONE : '')}
                  >
                    <span className={styles.cardThumb}>
                      {renderKindIcon(acceptKind, 22)}
                      {isNoneActive ? (
                        <span className={styles.activeCheck}>
                          <Check size={ICON_SIZE.XS} />
                        </span>
                      ) : null}
                    </span>
                    <span className={`${styles.cardLabel} ${styles.cardLabelMuted}`}>
                      {placeholder}
                    </span>
                  </button>
                ) : null}

                {filteredAssets.map((entry) => {
                  const isActive = !mixed && currentValue === entry.id;
                  const entryThumbUrl =
                    typeof entry.metadata?.thumbnailDataUrl === 'string'
                      ? entry.metadata.thumbnailDataUrl
                      : null;
                  const { baseName, ext } = splitAssetFileName(entry.name);
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={isActive ? `${styles.card} ${styles.cardActive}` : styles.card}
                      onClick={() => handleSelect(entry.id)}
                    >
                      <span className={styles.cardThumb}>
                        {entryThumbUrl ? (
                          <img
                            src={entryThumbUrl}
                            alt=""
                            className={styles.cardThumbImg}
                          />
                        ) : (
                          renderKindIcon(entry.kind, 22)
                        )}
                        {ext ? <span className={styles.extBadge}>{ext}</span> : null}
                        {isActive ? (
                          <span className={styles.activeCheck}>
                            <Check size={ICON_SIZE.XS} />
                          </span>
                        ) : null}
                      </span>
                      <span className={styles.cardLabel}>{baseName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {(canClear ?? Boolean(hasExternalAsset || isShowingEmbedded || mixed)) ? (
        <EditorTooltip content={embeddedLabel ? 'Clear texture (None)' : 'Clear asset'}>
          <button
            type="button"
            className={styles.clearButton}
            disabled={disabled}
            aria-label={`Clear ${placeholder}`}
            onClick={() => onChange(embeddedLabel ? PBR_TEXTURE_NONE : null)}
          >
            <X size={ICON_SIZE.SM} />
          </button>
        </EditorTooltip>
      ) : null}
    </div>
  );
}
