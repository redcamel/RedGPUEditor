import { ICON_SIZE } from '../../iconSizes';
import { ChevronsDownUp, ChevronsUpDown, RotateCcw } from 'lucide-react';
import { memo } from 'react';
import { EditorTooltip } from '../overlays/EditorTooltip';
import { setPanelCardsOpenByPrefix, usePanelCardsAnyOpen } from './panelCardStateStore';
import styles from './PanelPresetBar.module.css';
import { SelectInput, type SelectOption } from './SelectInput';

export interface PanelPresetBarProps {
  label?: string;
  placeholder: string;
  ariaLabel: string;
  menuMinWidth?: number;
  options: SelectOption<string>[];
  selectTestId?: string;
  cardStoragePrefix: string;
  toggleAllTestId?: string;
  resetTitle: string;
  onApplyPreset: (presetId: string) => void;
  onResetAll: () => void;
}

export const PanelPresetBar = memo(function PanelPresetBar({
  label = 'Preset',
  placeholder,
  ariaLabel,
  menuMinWidth = 220,
  options,
  selectTestId,
  cardStoragePrefix,
  toggleAllTestId,
  resetTitle,
  onApplyPreset,
  onResetAll,
}: PanelPresetBarProps) {
  const anyCardOpen = usePanelCardsAnyOpen(cardStoragePrefix, true);

  return (
    <div className={styles.presetBar}>
      <span className={styles.presetLabel}>{label}</span>
      <div className={styles.presetSelectWrap}>
        <SelectInput
          value=""
          placeholder={placeholder}
          ariaLabel={ariaLabel}
          menuMinWidth={menuMinWidth}
          options={options}
          dataTestId={selectTestId}
          onChange={onApplyPreset}
        />
      </div>
      <EditorTooltip content={anyCardOpen ? 'Collapse All Cards' : 'Expand All Cards'}>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label={anyCardOpen ? 'Collapse All Cards' : 'Expand All Cards'}
          data-testid={toggleAllTestId}
          onClick={() => setPanelCardsOpenByPrefix(cardStoragePrefix, !anyCardOpen)}
        >
          {anyCardOpen ? <ChevronsDownUp size={ICON_SIZE.SM} /> : <ChevronsUpDown size={ICON_SIZE.SM} />}
        </button>
      </EditorTooltip>
      <EditorTooltip content={resetTitle}>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label={resetTitle}
          onClick={onResetAll}
        >
          <RotateCcw size={ICON_SIZE.SM} />
        </button>
      </EditorTooltip>
    </div>
  );
});
