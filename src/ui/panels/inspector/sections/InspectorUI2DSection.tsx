import { Pause, Play, Square } from 'lucide-react';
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
import { AssetSlot } from '../../../components/AssetSlot';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PropertyDivider } from '../../../components/PropertyDivider';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { SpriteSheetGridPreview } from '../../../components/SpriteSheetGridPreview';
import { ToggleInput } from '../../../components/ToggleInput';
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

const ALIGN_OPTIONS: SelectOption<'left' | 'center' | 'right'>[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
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
        label="Size"
        isModified={
          isNumberModified(state.width, DEFAULT_SPRITE_2D.width) ||
          isNumberModified(state.height, DEFAULT_SPRITE_2D.height)
        }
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
        label="Texture"
        isModified={state.textureAssetId !== null}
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
  const maxIdx = Math.max(0, state.segmentW * state.segmentH - 1);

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
      <PropertyRow
        label="Texture"
        isModified={state.textureAssetId !== null}
        onReset={() => onChange({ textureAssetId: null })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={state.textureAssetId}
          assets={textureAssets}
          placeholder="Default 4×2 Sheet"
          disabled={isLocked}
          onChange={(textureAssetId) => onChange({ textureAssetId })}
        />
      </PropertyRow>

      <SpriteSheetGridPreview
        imageUrl={previewImageUrl ?? `${import.meta.env.BASE_URL}textures/default_spritesheet_4x2.png`}
        segmentW={state.segmentW}
        segmentH={state.segmentH}
        startIndex={state.startIndex}
        endIndex={state.endIndex}
      />

      <PropertyRow
        label="Grid"
        isModified={
          state.segmentW !== DEFAULT_SHEET_2D.segmentW ||
          state.segmentH !== DEFAULT_SHEET_2D.segmentH
        }
        onReset={() =>
          onChange({
            segmentW: DEFAULT_SHEET_2D.segmentW,
            segmentH: DEFAULT_SHEET_2D.segmentH,
            startIndex: 0,
            endIndex: DEFAULT_SHEET_2D.segmentW * DEFAULT_SHEET_2D.segmentH - 1,
          })
        }
      >
        <div className={styles.dualRow}>
          <NumberScrubber
            label="Cols"
            value={state.segmentW}
            step={1}
            min={1}
            max={32}
            integer
            disabled={isLocked}
            onChange={(segmentW, mergeKey) => onChange({ segmentW }, mergeKey)}
          />
          <NumberScrubber
            label="Rows"
            value={state.segmentH}
            step={1}
            min={1}
            max={32}
            integer
            disabled={isLocked}
            onChange={(segmentH, mergeKey) => onChange({ segmentH }, mergeKey)}
          />
        </div>
      </PropertyRow>

      <PropertyRow
        label="Range"
        isModified={state.startIndex !== 0 || state.endIndex !== maxIdx}
        onReset={() => onChange({ startIndex: 0, endIndex: maxIdx })}
      >
        <div className={styles.dualRow}>
          <NumberScrubber
            label="Start"
            accentColor="var(--ed-accent-secondary)"
            value={state.startIndex}
            step={1}
            min={0}
            max={maxIdx}
            integer
            disabled={isLocked}
            onChange={(startIndex, mergeKey) => onChange({ startIndex }, mergeKey)}
          />
          <NumberScrubber
            label="End"
            accentColor="var(--ed-status-warn)"
            value={state.endIndex}
            step={1}
            min={0}
            max={maxIdx}
            integer
            disabled={isLocked}
            onChange={(endIndex, mergeKey) => onChange({ endIndex }, mergeKey)}
          />
        </div>
      </PropertyRow>

      <PropertyRow
        label="Frame Rate"
        isModified={state.frameRate !== DEFAULT_SHEET_2D.frameRate}
        onReset={() => onChange({ frameRate: DEFAULT_SHEET_2D.frameRate })}
      >
        <SliderInput
          value={state.frameRate}
          min={0}
          max={60}
          hardMax={240}
          step={1}
          precision={0}
          unit="fps"
          disabled={isLocked}
          mergeKeyPrefix={`ss2d:${targetId}:fps`}
          onChange={(frameRate, mergeKey) => onChange({ frameRate }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="Loop"
        isModified={state.loop !== DEFAULT_SHEET_2D.loop}
        onReset={() => onChange({ loop: DEFAULT_SHEET_2D.loop })}
      >
        <ToggleInput
          checked={state.loop}
          disabled={isLocked}
          onChange={(loop) => onChange({ loop })}
        />
      </PropertyRow>

      <PropertyRow label="Playback">
        <div className={styles.transportRow}>
          <button
            type="button"
            className={
              playbackState === 'play'
                ? `${styles.transportBtn} ${styles.transportBtnActive}`
                : styles.transportBtn
            }
            onClick={() => onControlPlayback('play')}
          >
            <Play size={12} />
            <span>Play</span>
          </button>
          <button
            type="button"
            className={
              playbackState === 'pause'
                ? `${styles.transportBtn} ${styles.transportBtnActive}`
                : styles.transportBtn
            }
            onClick={() => onControlPlayback('pause')}
          >
            <Pause size={12} />
          </button>
          <button
            type="button"
            className={
              playbackState === 'stop'
                ? `${styles.transportBtn} ${styles.transportBtnActive}`
                : styles.transportBtn
            }
            onClick={() => onControlPlayback('stop')}
          >
            <Square size={12} />
          </button>
        </div>
      </PropertyRow>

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
      <PropertyRow
        label="Text"
        isModified={state.text !== DEFAULT_TEXT_2D.text}
        onReset={() => onChange({ text: DEFAULT_TEXT_2D.text })}
      >
        <textarea
          className={styles.textarea}
          value={state.text}
          disabled={isLocked}
          aria-label="2D Text Content"
          onChange={(event) => onChange({ text: event.target.value }, `tf2d:${targetId}:text`)}
        />
      </PropertyRow>

      <PropertyRow
        label="Font Size"
        isModified={state.fontSize !== DEFAULT_TEXT_2D.fontSize}
        onReset={() => onChange({ fontSize: DEFAULT_TEXT_2D.fontSize })}
      >
        <SliderInput
          value={state.fontSize}
          min={8}
          max={96}
          hardMin={6}
          hardMax={256}
          step={1}
          precision={0}
          unit="px"
          disabled={isLocked}
          mergeKeyPrefix={`tf2d:${targetId}:size`}
          onChange={(fontSize, mergeKey) => onChange({ fontSize }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="Color"
        isModified={state.color !== DEFAULT_TEXT_2D.color}
        onReset={() => onChange({ color: DEFAULT_TEXT_2D.color })}
      >
        <ColorInput
          value={state.color}
          disabled={isLocked}
          mergeKeyPrefix={`tf2d:${targetId}:color`}
          onChange={(color, mergeKey) => onChange({ color }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="Align"
        isModified={state.textAlign !== DEFAULT_TEXT_2D.textAlign}
        onReset={() => onChange({ textAlign: DEFAULT_TEXT_2D.textAlign })}
      >
        <SelectInput
          value={state.textAlign}
          options={ALIGN_OPTIONS}
          ariaLabel="Text 2D Align"
          disabled={isLocked}
          onChange={(textAlign) => onChange({ textAlign })}
        />
      </PropertyRow>

      <PropertyRow
        label="Bold"
        isModified={state.fontWeight !== DEFAULT_TEXT_2D.fontWeight}
        onReset={() => onChange({ fontWeight: DEFAULT_TEXT_2D.fontWeight })}
      >
        <ToggleInput
          checked={state.fontWeight === 'bold'}
          disabled={isLocked}
          onChange={(bold) => onChange({ fontWeight: bold ? 'bold' : 'normal' })}
        />
      </PropertyRow>

      <PropertyDivider />

      <PropertyRow
        label="Background"
        isModified={state.background !== DEFAULT_TEXT_2D.background}
        onReset={() => onChange({ background: DEFAULT_TEXT_2D.background })}
      >
        <ColorInput
          value={state.background === 'transparent' ? '#0f172a' : state.background}
          disabled={isLocked}
          mergeKeyPrefix={`tf2d:${targetId}:bg`}
          onChange={(background, mergeKey) => onChange({ background }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="BG Opacity"
        isModified={isNumberModified(state.backgroundOpacity, DEFAULT_TEXT_2D.backgroundOpacity)}
        onReset={() => onChange({ backgroundOpacity: DEFAULT_TEXT_2D.backgroundOpacity })}
      >
        <SliderInput
          value={state.backgroundOpacity}
          min={0}
          max={1}
          step={0.02}
          precision={2}
          disabled={isLocked}
          mergeKeyPrefix={`tf2d:${targetId}:bgOp`}
          onChange={(backgroundOpacity, mergeKey) => onChange({ backgroundOpacity }, mergeKey)}
        />
      </PropertyRow>

      <PropertyRow
        label="Padding"
        isModified={state.padding !== DEFAULT_TEXT_2D.padding}
        onReset={() => onChange({ padding: DEFAULT_TEXT_2D.padding })}
      >
        <SliderInput
          value={state.padding}
          min={0}
          max={48}
          step={1}
          precision={0}
          unit="px"
          disabled={isLocked}
          mergeKeyPrefix={`tf2d:${targetId}:pad`}
          onChange={(padding, mergeKey) => onChange({ padding }, mergeKey)}
        />
      </PropertyRow>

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
    </CollapsibleSection>
  );
}
