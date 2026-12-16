import {
  DEFAULT_TINT_SNAPSHOT,
  TINT_BLEND_MODE_KEYS,
  type TintBlendModeKey,
  type TintSnapshot,
} from '../../../../editor/core/LookDevTypes';
import { ColorInput } from '../../../components/inputs/ColorInput';
import { PanelCard } from '../../../components/inputs/PanelCard';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { SliderInput } from '../../../components/inputs/SliderInput';

export interface TintMixedFields {
  useTint?: boolean;
  tintHex?: boolean;
  tintAlpha?: boolean;
  tintBlendMode?: boolean;
}

const TINT_BLEND_MODE_OPTIONS: SelectOption<TintBlendModeKey>[] = TINT_BLEND_MODE_KEYS.map(
  (key) => ({
    value: key,
    label: key
      .split('_')
      .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
      .join(' '),
  })
);

export interface InspectorTintCardProps {
  storageKey: string;
  state: TintSnapshot;
  isLocked: boolean;
  mergePrefix: string;
  toggleDisabled?: boolean;
  toggleAriaLabel?: string;
  blendModeAriaLabel?: string;
  meta?: string | null;
  mixedFields?: TintMixedFields;
  onChange: (patch: Partial<TintSnapshot>, mergeKey?: string) => void;
}

export function InspectorTintCard({
  storageKey,
  state,
  isLocked,
  mergePrefix,
  toggleDisabled,
  toggleAriaLabel = 'Toggle Material Tint',
  blendModeAriaLabel = 'Tint Blend Mode',
  meta,
  mixedFields,
  onChange,
}: InspectorTintCardProps) {
  return (
    <PanelCard
      title="Tint"
      storageKey={storageKey}
      toggleChecked={state.useTint}
      toggleMixed={Boolean(mixedFields?.useTint)}
      toggleDisabled={toggleDisabled ?? isLocked}
      toggleAriaLabel={toggleAriaLabel}
      onToggle={(checked) => onChange({ useTint: checked })}
      meta={meta}
    >
      <PropertyRow
        label="Tint Color"
        isModified={
          Boolean(mixedFields?.tintHex) ||
          isHexColorModified(state.tintHex, DEFAULT_TINT_SNAPSHOT.tintHex)
        }
        resetDisabled={isLocked}
        onReset={() => onChange({ tintHex: DEFAULT_TINT_SNAPSHOT.tintHex })}
      >
        <ColorInput
          value={state.tintHex}
          mixed={Boolean(mixedFields?.tintHex)}
          disabled={isLocked}
          mergeKeyPrefix={`${mergePrefix}-col`}
          ariaLabel="Tint Color"
          onChange={(tintHex, mk) => onChange({ tintHex }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Tint Alpha"
        isModified={
          Boolean(mixedFields?.tintAlpha) ||
          isNumberModified(state.tintAlpha, DEFAULT_TINT_SNAPSHOT.tintAlpha)
        }
        resetDisabled={isLocked}
        onReset={() => onChange({ tintAlpha: DEFAULT_TINT_SNAPSHOT.tintAlpha })}
      >
        <SliderInput
          value={state.tintAlpha}
          mixed={Boolean(mixedFields?.tintAlpha)}
          min={0}
          max={1}
          step={0.01}
          precision={2}
          disabled={isLocked}
          mergeKeyPrefix={`${mergePrefix}-alpha`}
          ariaLabel="Tint Alpha"
          onChange={(tintAlpha, mk) => onChange({ tintAlpha }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Blend Mode"
        isModified={
          Boolean(mixedFields?.tintBlendMode) ||
          state.tintBlendMode !== DEFAULT_TINT_SNAPSHOT.tintBlendMode
        }
        resetDisabled={isLocked}
        onReset={() => onChange({ tintBlendMode: DEFAULT_TINT_SNAPSHOT.tintBlendMode })}
      >
        <SelectInput
          value={state.tintBlendMode}
          mixed={Boolean(mixedFields?.tintBlendMode)}
          options={TINT_BLEND_MODE_OPTIONS}
          disabled={isLocked}
          ariaLabel={blendModeAriaLabel}
          onChange={(tintBlendMode) => onChange({ tintBlendMode })}
        />
      </PropertyRow>
    </PanelCard>
  );
}
