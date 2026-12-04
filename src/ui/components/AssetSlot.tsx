import { Image, Package, Palette, Sun, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../editor/core/AssetRegistry';
import { SelectInput, type SelectOption } from './SelectInput';
import styles from './AssetSlot.module.css';

export const ASSET_DRAG_MIME = 'application/x-redgpu-asset';

export function getAssetKindDragMime(kind: AssetKind): string {
  return `${ASSET_DRAG_MIME}-${kind}`;
}

export interface AssetSlotProps {
  acceptKind: AssetKind;
  assetId: string | null;
  mixed?: boolean;
  canClear?: boolean;
  assets: AssetEntry[];
  placeholder: string;
  disabled?: boolean;
  onChange: (assetId: string | null) => void;
}

function renderKindIcon(kind: AssetKind) {
  if (kind === ASSET_KIND.HDR) return <Sun size={13} />;
  if (kind === ASSET_KIND.GLTF) return <Package size={13} />;
  if (kind === ASSET_KIND.MATERIAL) return <Palette size={13} />;
  return <Image size={13} />;
}

export function AssetSlot({
  acceptKind,
  assetId,
  mixed = false,
  canClear,
  assets,
  placeholder,
  disabled = false,
  onChange,
}: AssetSlotProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const activeAsset = assetId ? assets.find((entry) => entry.id === assetId) ?? null : null;
  const thumbUrl =
    activeAsset && typeof activeAsset.metadata?.thumbnailDataUrl === 'string'
      ? activeAsset.metadata.thumbnailDataUrl
      : null;
  const materialSwatchHex =
    activeAsset &&
    activeAsset.kind === ASSET_KIND.MATERIAL &&
    typeof activeAsset.metadata?.baseColorHex === 'string'
      ? activeAsset.metadata.baseColorHex
      : null;
  const acceptedType = getAssetKindDragMime(acceptKind);
  const selectOptions = useMemo<SelectOption<string>[]>(
    () => [
      { value: '', label: placeholder },
      ...assets.map((entry) => ({ value: entry.id, label: entry.name })),
    ],
    [assets, placeholder]
  );

  const slotClasses = [styles.slot];
  if (isDragOver) slotClasses.push(styles.slotDragActive);
  if (disabled) slotClasses.push(styles.slotDisabled);

  return (
    <div
      className={slotClasses.join(' ')}
      onDragOver={(event) => {
        if (disabled) return;
        if (event.dataTransfer.types.includes(acceptedType)) {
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
        const raw = event.dataTransfer.getData(ASSET_DRAG_MIME);
        if (!raw) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDragOver(false);
        try {
          const parsed = JSON.parse(raw) as { id?: string; kind?: AssetKind };
          if (parsed.id && parsed.kind === acceptKind) {
            onChange(parsed.id);
          }
        } catch {
          // Ignore malformed drag payload.
        }
      }}
    >
      <span className={styles.thumb}>
        {thumbUrl ? (
          <img src={thumbUrl} alt={activeAsset?.name ?? ''} className={styles.thumbImg} />
        ) : materialSwatchHex ? (
          <span
            style={{
              width: 14,
              height: 14,
              borderRadius: '50%',
              backgroundColor: materialSwatchHex,
              border: '1px solid var(--ed-border-strong)',
            }}
          />
        ) : (
          renderKindIcon(acceptKind)
        )}
      </span>

      <SelectInput
        variant="inline"
        disabled={disabled}
        mixed={mixed}
        value={assetId ?? ''}
        options={selectOptions}
        ariaLabel={placeholder}
        onChange={(next) => onChange(next ? next : null)}
      />

      {(canClear ?? Boolean(assetId || mixed)) ? (
        <button
          type="button"
          className={styles.clearButton}
          disabled={disabled}
          title="Clear asset"
          aria-label={`Clear ${placeholder}`}
          onClick={() => onChange(null)}
        >
          <X size={13} />
        </button>
      ) : null}
    </div>
  );
}
