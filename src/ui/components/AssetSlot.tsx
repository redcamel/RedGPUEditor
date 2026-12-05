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

function renderKindIcon(kind: AssetKind, size = 13) {
  if (kind === ASSET_KIND.HDR) return <Sun size={size} />;
  if (kind === ASSET_KIND.GLTF) return <Package size={size} />;
  if (kind === ASSET_KIND.MATERIAL) return <Palette size={size} />;
  return <Image size={size} />;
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
  const acceptedType = getAssetKindDragMime(acceptKind);
  const selectOptions = useMemo<SelectOption<string>[]>(
    () => [
      {
        value: '',
        label: placeholder,
        icon: <span className={styles.optionThumb}>{renderKindIcon(acceptKind, 15)}</span>,
      },
      ...assets.map((entry) => {
        const entryThumbUrl =
          typeof entry.metadata?.thumbnailDataUrl === 'string'
            ? entry.metadata.thumbnailDataUrl
            : null;
        return {
          value: entry.id,
          label: entry.name,
          icon: (
            <span className={styles.optionThumb}>
              {entryThumbUrl ? (
                <img
                  src={entryThumbUrl}
                  alt=""
                  width={36}
                  height={36}
                  className={styles.optionThumbImg}
                />
              ) : (
                renderKindIcon(entry.kind, 15)
              )}
            </span>
          ),
        };
      }),
    ],
    [acceptKind, assets, placeholder]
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
