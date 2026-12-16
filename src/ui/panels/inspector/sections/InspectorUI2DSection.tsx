import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  BLEND_MODE_2D,
  createDefaultSprite2DSnapshot,
  createDefaultSpriteSheet2DSnapshot,
  createDefaultTextField2DSnapshot,
  type BlendMode2D,
  type Sprite2DSnapshot,
  type SpriteSheet2DSnapshot,
  type TextField2DSnapshot,
} from '../../../../editor/core/UI2DTypes';
import { AssetSlot } from '../../../components/inputs/AssetSlot';
import { CollapsibleSection } from '../../../components/inputs/CollapsibleSection';
import { ColorInput } from '../../../components/inputs/ColorInput';
import { NumberScrubber } from '../../../components/inputs/NumberScrubber';
import { PropertyDivider } from '../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import { InspectorSpriteSheetCommonBody } from './InspectorSpriteSection';
import { InspectorTextFieldCommonBody } from './InspectorTextFieldSection';
import { InspectorTintCard } from './InspectorTintCard';
import styles from './InspectorUI2DSection.module.css';

const DEFAULT_SPRITE_2D = Object.freeze(createDefaultSprite2DSnapshot());
const DEFAULT_SHEET_2D = Object.freeze(createDefaultSpriteSheet2DSnapshot());
const DEFAULT_TEXT_2D = Object.freeze(createDefaultTextField2DSnapshot());

const BLEND_MODE_2D_OPTIONS: SelectOption<BlendMode2D>[] = [
  { value: BLEND_MODE_2D.NORMAL, label: 'Normal' },
  { value: BLEND_MODE_2D.MULTIPLY, label: 'Multiply' },
  { value: BLEND_MODE_2D.LIGHTEN, label: 'Lighten' },
  { value: BLEND_MODE_2D.SCREEN, label: 'Screen' },
  { value: BLEND_MODE_2D.LINEAR_DODGE, label: 'Linear Dodge' },
  { value: BLEND_MODE_2D.SUBTRACT, label: 'Subtract' },
  { value: BLEND_MODE_2D.DIFFERENCE, label: 'Difference' },
  { value: BLEND_MODE_2D.EXCLUSION, label: 'Exclusion' },
];

export interface InspectorSprite2DSectionProps {
  targetId: string;
  state: Sprite2DSnapshot;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onChange: (patch: Partial<Sprite2DSnapshot>, mergeKey?: string) => void;
}

export function InspectorSprite2DSection({
  targetId,
  state,
  textureAssets,
  isLocked,
  onChange,
}: InspectorSprite2DSectionProps) {
  return (
    <CollapsibleSection
      storageKey="inspector.ui2d.sprite"
      title="Sprite 2D"
      defaultOpen
      badge={
        <span className={styles.sectionBadge}>
          {Math.round(state.width)}×{Math.round(state.height)}px
        </span>
      }
    >
      <PropertyRow
        label="Texture"
        isModified={state.textureAssetId !== null}
        resetDisabled={isLocked}
        onReset={() => onChange({ textureAssetId: null })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={state.textureAssetId}
          assets={textureAssets}
          placeholder="Solid Color"
          disabled={isLocked}
          onChange={(textureAssetId) => onChange({ textureAssetId })}
        />
      </PropertyRow>

      <PropertyDivider />

      <PropertyRow
        label="Size"
        isModified={
          isNumberModified(state.width, DEFAULT_SPRITE_2D.width) ||
          isNumberModified(state.height, DEFAULT_SPRITE_2D.height)
        }
        resetDisabled={isLocked}
        onReset={() => onChange({ width: DEFAULT_SPRITE_2D.width, height: DEFAULT_SPRITE_2D.height })}
      >
        <div className={styles.dualRow}>
          <NumberScrubber
            label="W"
            unit="px"
            value={state.width}
            step={1}
            min={1}
            max={8192}
            integer
            disabled={isLocked}
            onChange={(width, mergeKey) =>
              onChange({ width }, mergeKey ? `s2d:${targetId}:${mergeKey}` : undefined)
            }
          />
          <NumberScrubber
            label="H"
            unit="px"
            value={state.height}
            step={1}
            min={1}
            max={8192}
            integer
            disabled={isLocked}
            onChange={(height, mergeKey) =>
              onChange({ height }, mergeKey ? `s2d:${targetId}:${mergeKey}` : undefined)
            }
          />
        </div>
      </PropertyRow>

      <PropertyRow
        label="Color"
        isModified={state.colorHex !== DEFAULT_SPRITE_2D.colorHex}
        onReset={() => onChange({ colorHex: DEFAULT_SPRITE_2D.colorHex })}
        disabledReason={state.textureAssetId !== null ? 'Overridden by Texture' : undefined}
      >
        <ColorInput
          value={state.colorHex}
          disabled={isLocked || state.textureAssetId !== null}
          mergeKeyPrefix={`s2d:${targetId}:color`}
          onChange={(colorHex, mergeKey) => onChange({ colorHex }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="Opacity"
        isModified={isNumberModified(state.opacity, DEFAULT_SPRITE_2D.opacity)}
        onReset={() => onChange({ opacity: DEFAULT_SPRITE_2D.opacity })}
      >
        <SliderInput
          value={state.opacity}
          min={0}
          max={1}
          step={0.01}
          precision={2}
          disabled={isLocked}
          mergeKeyPrefix={`s2d:${targetId}:op`}
          onChange={(opacity, mergeKey) => onChange({ opacity }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="Blend Mode"
        isModified={state.blendMode !== DEFAULT_SPRITE_2D.blendMode}
        onReset={() => onChange({ blendMode: DEFAULT_SPRITE_2D.blendMode })}
      >
        <SelectInput
          value={state.blendMode}
          options={BLEND_MODE_2D_OPTIONS}
          ariaLabel="Sprite 2D Blend Mode"
          disabled={isLocked}
          onChange={(blendMode) => onChange({ blendMode })}
        />
      </PropertyRow>

      <InspectorTintCard
        storageKey="inspector-ui2d:tint"
        state={state}
        isLocked={isLocked}
        mergePrefix={`s2d-tint-${targetId}`}
        toggleAriaLabel="Toggle Sprite 2D Tint"
        blendModeAriaLabel="Sprite 2D Tint Blend Mode"
        onChange={onChange}
      />
    </CollapsibleSection>
  );
}

export interface InspectorSpriteSheet2DSectionProps {
  targetId: string;
  state: SpriteSheet2DSnapshot;
  playbackState: 'play' | 'pause' | 'stop' | null;
  textureAssets: AssetEntry[];
  previewImageUrl: string | null;
  isLocked: boolean;
  onChange: (patch: Partial<SpriteSheet2DSnapshot>, mergeKey?: string) => void;
  onControlPlayback: (action: 'play' | 'pause' | 'stop') => void;
}

export function InspectorSpriteSheet2DSection({
  targetId,
  state,
  playbackState,
  textureAssets,
  previewImageUrl,
  isLocked,
  onChange,
  onControlPlayback,
}: InspectorSpriteSheet2DSectionProps) {
  return (
    <CollapsibleSection
      storageKey="inspector.ui2d.spritesheet"
      title="Sprite Sheet 2D"
      defaultOpen
      badge={
        <span className={styles.sectionBadge}>
          {state.segmentW}×{state.segmentH} · {state.frameRate}fps
        </span>
      }
    >
      <InspectorSpriteSheetCommonBody
        sheetState={state}
        playbackState={playbackState}
        textureAssets={textureAssets}
        previewImageUrl={previewImageUrl}
        isLocked={isLocked}
        onUpdateSheet={(patch, mergeKey) => onChange(patch, mergeKey)}
        onControlPlayback={onControlPlayback}
      />

      <PropertyDivider />

      <PropertyRow
        label="Opacity"
        isModified={isNumberModified(state.opacity, DEFAULT_SHEET_2D.opacity)}
        onReset={() => onChange({ opacity: DEFAULT_SHEET_2D.opacity })}
      >
        <SliderInput
          value={state.opacity}
          min={0}
          max={1}
          step={0.01}
          precision={2}
          disabled={isLocked}
          mergeKeyPrefix={`ss2d:${targetId}:op`}
          onChange={(opacity, mergeKey) => onChange({ opacity }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="Blend Mode"
        isModified={state.blendMode !== DEFAULT_SHEET_2D.blendMode}
        onReset={() => onChange({ blendMode: DEFAULT_SHEET_2D.blendMode })}
      >
        <SelectInput
          value={state.blendMode}
          options={BLEND_MODE_2D_OPTIONS}
          ariaLabel="Sprite Sheet 2D Blend Mode"
          disabled={isLocked}
          onChange={(blendMode) => onChange({ blendMode })}
        />
      </PropertyRow>

      <InspectorTintCard
        storageKey="inspector-ui2d:tint"
        state={state}
        isLocked={isLocked}
        mergePrefix={`ss2d-tint-${targetId}`}
        toggleAriaLabel="Toggle Sprite Sheet 2D Tint"
        blendModeAriaLabel="Sprite Sheet 2D Tint Blend Mode"
        onChange={onChange}
      />
    </CollapsibleSection>
  );
}

export interface InspectorTextField2DSectionProps {
  targetId: string;
  state: TextField2DSnapshot;
  isLocked: boolean;
  onChange: (patch: Partial<TextField2DSnapshot>, mergeKey?: string) => void;
}

export function InspectorTextField2DSection({
  targetId,
  state,
  isLocked,
  onChange,
}: InspectorTextField2DSectionProps) {
  return (
    <CollapsibleSection
      storageKey="inspector.ui2d.textfield"
      title="Text Field 2D"
      defaultOpen
      badge={<span className={styles.sectionBadge}>{state.fontSize}px</span>}
    >
      <InspectorTextFieldCommonBody
        targetId={targetId}
        labelPrefix="Text Field 2D"
        placeholder="Enter 2D UI text (Enter for new line)..."
        textareaTestId="textfield2d-textarea"
        textFieldState={state}
        isLocked={isLocked}
        onUpdateTextField={(patch, mergeKey) => onChange(patch, mergeKey)}
      />

      <PropertyDivider />

      <PropertyRow
        label="Smoothing"
        isModified={state.useSmoothing !== DEFAULT_TEXT_2D.useSmoothing}
        onReset={() => onChange({ useSmoothing: DEFAULT_TEXT_2D.useSmoothing })}
      >
        <ToggleInput
          checked={state.useSmoothing}
          label="Linear Filtering"
          disabled={isLocked}
          onChange={(useSmoothing) => onChange({ useSmoothing })}
        />
      </PropertyRow>

      <PropertyRow
        label="Blend Mode"
        isModified={state.blendMode !== DEFAULT_TEXT_2D.blendMode}
        onReset={() => onChange({ blendMode: DEFAULT_TEXT_2D.blendMode })}
      >
        <SelectInput
          value={state.blendMode}
          options={BLEND_MODE_2D_OPTIONS}
          ariaLabel="Text 2D Blend Mode"
          disabled={isLocked}
          onChange={(blendMode) => onChange({ blendMode })}
        />
      </PropertyRow>

      <InspectorTintCard
        storageKey="inspector-ui2d:tint"
        state={state}
        isLocked={isLocked}
        mergePrefix={`tf2d-tint-${targetId}`}
        toggleAriaLabel="Toggle Text Field 2D Tint"
        blendModeAriaLabel="Text Field 2D Tint Blend Mode"
        onChange={onChange}
      />
    </CollapsibleSection>
  );
}
