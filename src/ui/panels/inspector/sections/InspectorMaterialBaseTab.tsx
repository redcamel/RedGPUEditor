import { memo } from 'react';
import {
  createDefaultPBRMaterialSnapshot,
  TINT_BLEND_MODE_KEYS,
  type PBRMaterialSnapshot,
  type TintBlendModeKey,
} from '../../../../editor/core/LookDevTypes';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../InspectorPanel.module.css';
import type { MixedFieldMap } from '../multiSelectUtils';
import type { PbrDependencyState } from './pbrDependencyRules';

const DEFAULT_PBR = Object.freeze(createDefaultPBRMaterialSnapshot('#ffffff'));

const ALPHA_BLEND_OPTIONS: SelectOption<string>[] = [
  { value: '0', label: 'Opaque' },
  { value: '1', label: 'Mask (CutOff)' },
  { value: '2', label: 'Blend' },
];

function formatTintBlendLabel(key: TintBlendModeKey): string {
  return key
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

const TINT_BLEND_OPTIONS: SelectOption<TintBlendModeKey>[] = TINT_BLEND_MODE_KEYS.map((key) => ({
  value: key,
  label: formatTintBlendLabel(key),
}));

interface InspectorMaterialBaseTabProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  mixedFields?: MixedFieldMap<PBRMaterialSnapshot>;
  deps: PbrDependencyState;
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}

export const InspectorMaterialBaseTab = memo(function InspectorMaterialBaseTab({
  targetId,
  pbrState,
  mixedFields,
  deps,
  isLocked,
  onUpdatePbr,
}: InspectorMaterialBaseTabProps) {
  const auto2PassReason = deps.auto2PassReason;

  return (
    <div className={styles.materialTabPanel} role="tabpanel">
      <PropertyRow
        label="Base Color"
        isModified={
          Boolean(mixedFields?.baseColorHex) ||
          isHexColorModified(pbrState.baseColorHex, DEFAULT_PBR.baseColorHex)
        }
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ baseColorHex: DEFAULT_PBR.baseColorHex })}
      >
        <ColorInput
          value={pbrState.baseColorHex}
          mixed={Boolean(mixedFields?.baseColorHex)}
          disabled={isLocked}
          mergeKeyPrefix={`mat-base-${targetId}`}
          ariaLabel="Base Color"
          onChange={(hex, mk) => onUpdatePbr({ baseColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Opacity"
        isModified={
          Boolean(mixedFields?.opacity) ||
          isNumberModified(pbrState.opacity, DEFAULT_PBR.opacity)
        }
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ opacity: DEFAULT_PBR.opacity })}
      >
        <SliderInput
          value={pbrState.opacity}
          mixed={Boolean(mixedFields?.opacity)}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`mat-opacity-${targetId}`}
          ariaLabel="Opacity"
          onChange={(val, mk) => onUpdatePbr({ opacity: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Metallic"
        isModified={
          Boolean(mixedFields?.metallicFactor) ||
          isNumberModified(pbrState.metallicFactor, DEFAULT_PBR.metallicFactor)
        }
        resetDisabled={isLocked || deps.unlitReason !== null}
        disabledReason={deps.unlitReason}
        onReset={() => onUpdatePbr({ metallicFactor: DEFAULT_PBR.metallicFactor })}
      >
        <SliderInput
          value={pbrState.metallicFactor}
          mixed={Boolean(mixedFields?.metallicFactor)}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked || deps.unlitReason !== null}
          mergeKeyPrefix={`mat-metallic-${targetId}`}
          ariaLabel="Metallic"
          onChange={(val, mk) => onUpdatePbr({ metallicFactor: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Roughness"
        isModified={
          Boolean(mixedFields?.roughnessFactor) ||
          isNumberModified(pbrState.roughnessFactor, DEFAULT_PBR.roughnessFactor)
        }
        resetDisabled={isLocked || deps.unlitReason !== null}
        disabledReason={deps.unlitReason}
        onReset={() => onUpdatePbr({ roughnessFactor: DEFAULT_PBR.roughnessFactor })}
      >
        <SliderInput
          value={pbrState.roughnessFactor}
          mixed={Boolean(mixedFields?.roughnessFactor)}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked || deps.unlitReason !== null}
          mergeKeyPrefix={`mat-roughness-${targetId}`}
          ariaLabel="Roughness"
          onChange={(val, mk) => onUpdatePbr({ roughnessFactor: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="IOR"
        isModified={
          Boolean(mixedFields?.ior) || isNumberModified(pbrState.ior, DEFAULT_PBR.ior)
        }
        resetDisabled={isLocked || deps.unlitReason !== null}
        disabledReason={deps.unlitReason}
        onReset={() => onUpdatePbr({ ior: DEFAULT_PBR.ior })}
      >
        <SliderInput
          value={pbrState.ior}
          mixed={Boolean(mixedFields?.ior)}
          min={1}
          max={2.5}
          step={0.01}
          disabled={isLocked || deps.unlitReason !== null}
          mergeKeyPrefix={`mat-ior-${targetId}`}
          ariaLabel="Index of Refraction"
          onChange={(val, mk) => onUpdatePbr({ ior: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Emissive"
        isModified={
          Boolean(mixedFields?.emissiveHex) ||
          isHexColorModified(pbrState.emissiveHex, DEFAULT_PBR.emissiveHex)
        }
        resetDisabled={isLocked || deps.unlitReason !== null}
        disabledReason={deps.unlitReason}
        onReset={() => onUpdatePbr({ emissiveHex: DEFAULT_PBR.emissiveHex })}
      >
        <ColorInput
          value={pbrState.emissiveHex}
          mixed={Boolean(mixedFields?.emissiveHex)}
          disabled={isLocked || deps.unlitReason !== null}
          mergeKeyPrefix={`mat-emissive-${targetId}`}
          ariaLabel="Emissive Color"
          onChange={(hex, mk) => onUpdatePbr({ emissiveHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Emissive Str"
        isModified={
          Boolean(mixedFields?.emissiveStrength) ||
          isNumberModified(pbrState.emissiveStrength, DEFAULT_PBR.emissiveStrength)
        }
        resetDisabled={isLocked || deps.emissiveStrengthReason !== null}
        disabledReason={deps.emissiveStrengthReason}
        onReset={() => onUpdatePbr({ emissiveStrength: DEFAULT_PBR.emissiveStrength })}
      >
        <SliderInput
          value={pbrState.emissiveStrength}
          mixed={Boolean(mixedFields?.emissiveStrength)}
          min={0}
          max={10}
          step={0.1}
          disabled={isLocked || deps.emissiveStrengthReason !== null}
          mergeKeyPrefix={`mat-emissive-str-${targetId}`}
          ariaLabel="Emissive Strength"
          onChange={(val, mk) => onUpdatePbr({ emissiveStrength: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Normal Scale"
        isModified={
          Boolean(mixedFields?.normalScale) ||
          isNumberModified(pbrState.normalScale, DEFAULT_PBR.normalScale)
        }
        resetDisabled={isLocked || deps.normalScaleReason !== null}
        disabledReason={deps.normalScaleReason}
        onReset={() => onUpdatePbr({ normalScale: DEFAULT_PBR.normalScale })}
      >
        <SliderInput
          value={pbrState.normalScale}
          mixed={Boolean(mixedFields?.normalScale)}
          min={0}
          max={2}
          step={0.05}
          disabled={isLocked || deps.normalScaleReason !== null}
          mergeKeyPrefix={`mat-normal-scale-${targetId}`}
          ariaLabel="Normal Scale"
          onChange={(val, mk) => onUpdatePbr({ normalScale: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="AO Strength"
        isModified={
          Boolean(mixedFields?.occlusionStrength) ||
          isNumberModified(pbrState.occlusionStrength, DEFAULT_PBR.occlusionStrength)
        }
        resetDisabled={isLocked || deps.aoStrengthReason !== null}
        disabledReason={deps.aoStrengthReason}
        onReset={() => onUpdatePbr({ occlusionStrength: DEFAULT_PBR.occlusionStrength })}
      >
        <SliderInput
          value={pbrState.occlusionStrength}
          mixed={Boolean(mixedFields?.occlusionStrength)}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked || deps.aoStrengthReason !== null}
          mergeKeyPrefix={`mat-ao-str-${targetId}`}
          ariaLabel="Occlusion Strength"
          onChange={(val, mk) => onUpdatePbr({ occlusionStrength: val }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Double Sided"
        isModified={
          Boolean(mixedFields?.doubleSided) ||
          pbrState.doubleSided !== DEFAULT_PBR.doubleSided
        }
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ doubleSided: DEFAULT_PBR.doubleSided })}
      >
        <ToggleInput
          checked={pbrState.doubleSided}
          mixed={Boolean(mixedFields?.doubleSided)}
          disabled={isLocked}
          label={pbrState.doubleSided ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ doubleSided: checked })}
        />
      </PropertyRow>
      <PropertyRow
        label="Unlit"
        isModified={Boolean(mixedFields?.unlit) || pbrState.unlit !== DEFAULT_PBR.unlit}
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ unlit: DEFAULT_PBR.unlit })}
      >
        <ToggleInput
          checked={pbrState.unlit}
          mixed={Boolean(mixedFields?.unlit)}
          disabled={isLocked}
          label={pbrState.unlit ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ unlit: checked })}
        />
      </PropertyRow>

      <div className={styles.extCard}>
        <div className={styles.extCardHeader}>
          <span className={styles.extCardTitle}>Alpha &amp; Shading</span>
        </div>
        <div className={styles.extCardBody}>
          <PropertyRow
            label="Alpha Mode"
            isModified={
              Boolean(mixedFields?.alphaBlend) ||
              pbrState.alphaBlend !== DEFAULT_PBR.alphaBlend
            }
            resetDisabled={isLocked}
            onReset={() =>
              onUpdatePbr({
                alphaBlend: DEFAULT_PBR.alphaBlend,
                useCutOff: DEFAULT_PBR.useCutOff,
              })
            }
          >
            <SelectInput
              value={String(pbrState.alphaBlend)}
              mixed={Boolean(mixedFields?.alphaBlend)}
              options={ALPHA_BLEND_OPTIONS}
              disabled={isLocked}
              ariaLabel="Alpha Blend Mode"
              onChange={(val) => {
                const nextBlend = Number(val);
                onUpdatePbr({
                  alphaBlend: nextBlend,
                  useCutOff:
                    nextBlend === 1 ? true : nextBlend === 0 ? false : pbrState.useCutOff,
                });
              }}
            />
          </PropertyRow>
          {pbrState.alphaBlend === 2 ? (
            <PropertyRow
              label="Use CutOff"
              isModified={
                Boolean(mixedFields?.useCutOff) ||
                pbrState.useCutOff !== DEFAULT_PBR.useCutOff
              }
              resetDisabled={isLocked}
              onReset={() => onUpdatePbr({ useCutOff: DEFAULT_PBR.useCutOff })}
            >
              <ToggleInput
                checked={pbrState.useCutOff}
                mixed={Boolean(mixedFields?.useCutOff)}
                disabled={isLocked}
                label={pbrState.useCutOff ? 'Enabled' : 'Disabled'}
                onChange={(checked) => onUpdatePbr({ useCutOff: checked })}
              />
            </PropertyRow>
          ) : null}
          {pbrState.alphaBlend === 1 || pbrState.useCutOff ? (
            <PropertyRow
              label="CutOff"
              isModified={
                Boolean(mixedFields?.cutOff) ||
                isNumberModified(pbrState.cutOff, DEFAULT_PBR.cutOff)
              }
              resetDisabled={isLocked}
              onReset={() => onUpdatePbr({ cutOff: DEFAULT_PBR.cutOff })}
            >
              <SliderInput
                value={pbrState.cutOff}
                mixed={Boolean(mixedFields?.cutOff)}
                min={0}
                max={1}
                step={0.01}
                disabled={isLocked}
                mergeKeyPrefix={`mat-cutoff-${targetId}`}
                ariaLabel="Alpha CutOff Threshold"
                onChange={(val, mk) => onUpdatePbr({ cutOff: val }, mk)}
              />
            </PropertyRow>
          ) : null}
          <PropertyRow
            label="2-Pass Render"
            isModified={
              Boolean(mixedFields?.use2PathRender) ||
              pbrState.use2PathRender !== DEFAULT_PBR.use2PathRender ||
              auto2PassReason !== null
            }
            resetDisabled={isLocked || auto2PassReason !== null}
            onReset={() => onUpdatePbr({ use2PathRender: DEFAULT_PBR.use2PathRender })}
          >
            <ToggleInput
              checked={pbrState.use2PathRender || auto2PassReason !== null}
              mixed={Boolean(mixedFields?.use2PathRender)}
              disabled={isLocked || auto2PassReason !== null}
              label={auto2PassReason ?? (pbrState.use2PathRender ? 'Enabled' : 'Disabled')}
              onChange={(checked) => onUpdatePbr({ use2PathRender: checked })}
            />
          </PropertyRow>
          <PropertyRow
            label="Vertex Color"
            isModified={
              Boolean(mixedFields?.useVertexColor) ||
              pbrState.useVertexColor !== DEFAULT_PBR.useVertexColor
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ useVertexColor: DEFAULT_PBR.useVertexColor })}
          >
            <ToggleInput
              checked={pbrState.useVertexColor}
              mixed={Boolean(mixedFields?.useVertexColor)}
              disabled={isLocked}
              label={pbrState.useVertexColor ? 'Enabled' : 'Disabled'}
              onChange={(checked) => onUpdatePbr({ useVertexColor: checked })}
            />
          </PropertyRow>
        </div>
      </div>

      <div
        className={
          pbrState.useTint ? `${styles.extCard} ${styles.extCardActive}` : styles.extCard
        }
      >
        <div className={styles.extCardHeader}>
          <span className={styles.extCardTitle}>Tint</span>
          <div className={styles.extCardHeaderRight}>
            {deps.unlitReason ? (
              <span className={styles.extCardReason}>{deps.unlitReason}</span>
            ) : null}
            <ToggleInput
              checked={pbrState.useTint}
              mixed={Boolean(mixedFields?.useTint)}
              disabled={isLocked || deps.unlitReason !== null}
              ariaLabel="Toggle Material Tint"
              onChange={(checked) => onUpdatePbr({ useTint: checked })}
            />
          </div>
        </div>
        {pbrState.useTint ? (
          <div className={styles.extCardBody}>
            <PropertyRow
              label="Tint Color"
              isModified={
                Boolean(mixedFields?.tintHex) ||
                isHexColorModified(pbrState.tintHex, DEFAULT_PBR.tintHex)
              }
              resetDisabled={isLocked}
              onReset={() => onUpdatePbr({ tintHex: DEFAULT_PBR.tintHex })}
            >
              <ColorInput
                value={pbrState.tintHex}
                mixed={Boolean(mixedFields?.tintHex)}
                disabled={isLocked}
                mergeKeyPrefix={`mat-tint-col-${targetId}`}
                ariaLabel="Tint Color"
                onChange={(hex, mk) => onUpdatePbr({ tintHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Tint Alpha"
              isModified={
                Boolean(mixedFields?.tintAlpha) ||
                isNumberModified(pbrState.tintAlpha, DEFAULT_PBR.tintAlpha)
              }
              resetDisabled={isLocked}
              onReset={() => onUpdatePbr({ tintAlpha: DEFAULT_PBR.tintAlpha })}
            >
              <SliderInput
                value={pbrState.tintAlpha}
                mixed={Boolean(mixedFields?.tintAlpha)}
                min={0}
                max={1}
                step={0.01}
                disabled={isLocked}
                mergeKeyPrefix={`mat-tint-alpha-${targetId}`}
                ariaLabel="Tint Alpha"
                onChange={(val, mk) => onUpdatePbr({ tintAlpha: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Blend Mode"
              isModified={
                Boolean(mixedFields?.tintBlendMode) ||
                pbrState.tintBlendMode !== DEFAULT_PBR.tintBlendMode
              }
              resetDisabled={isLocked}
              onReset={() => onUpdatePbr({ tintBlendMode: DEFAULT_PBR.tintBlendMode })}
            >
              <SelectInput
                value={pbrState.tintBlendMode}
                mixed={Boolean(mixedFields?.tintBlendMode)}
                options={TINT_BLEND_OPTIONS}
                disabled={isLocked}
                ariaLabel="Tint Blend Mode"
                onChange={(tintBlendMode) => onUpdatePbr({ tintBlendMode })}
              />
            </PropertyRow>
          </div>
        ) : null}
      </div>
    </div>
  );
});
