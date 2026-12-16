import { ICON_SIZE } from '../../../iconSizes';
import { ArrowLeftRight, Gauge, Pause, Play, Repeat, Square } from 'lucide-react';
import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import { isExternalTextureAssetId } from '../../../../editor/core/LookDevTypes';
import {
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  sanitizeSpriteSheetGrid,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { DEFAULT_SPRITE_SHEET_TEXTURE_URL } from '../../../../editor/viewport/material/ViewportMaterialBridge';
import { AssetSlot } from '../../../components/inputs/AssetSlot';
import { CollapsibleSection } from '../../../components/inputs/CollapsibleSection';
import { EditorTooltip } from '../../../components/overlays/EditorTooltip';
import { NumberScrubber } from '../../../components/inputs/NumberScrubber';
import { PropertyDivider } from '../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/inputs/SegmentedControl';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { SpriteSheetGridPreview } from '../../../components/previews/SpriteSheetGridPreview';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import { InspectorTintCard } from './InspectorTintCard';
import styles from './InspectorSpriteSection.module.css';

const DEFAULT_SPRITE_3D = Object.freeze(createDefaultSprite3DSnapshot());
const DEFAULT_SPRITE_SHEET_3D = Object.freeze(createDefaultSpriteSheet3DSnapshot());

type SpriteSizeMode = 'world' | 'pixel';

const SIZE_MODE_OPTIONS: SegmentedOption<SpriteSizeMode>[] = [
  { value: 'world', label: 'World', title: 'World-space unit height (scales with distance)' },
  { value: 'pixel', label: 'Pixel', title: 'Screen-fixed pixel height' },
];

function resolvePreviewUrl(textureAssetId: string | null, textureAssets: AssetEntry[]): string {
  if (isExternalTextureAssetId(textureAssetId)) {
    const asset = textureAssets.find((entry) => entry.id === textureAssetId);
    if (asset && typeof asset.metadata?.thumbnailDataUrl === 'string') {
      return asset.metadata.thumbnailDataUrl;
    }
  }
  return DEFAULT_SPRITE_SHEET_TEXTURE_URL;
}

export interface InspectorSprite3DSectionProps {
  targetId: string;
  spriteState: Sprite3DSnapshot;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onUpdateSprite: (patch: Partial<Sprite3DSnapshot>, mergeKey?: string) => void;
}

export function InspectorSprite3DSection({
  targetId,
  spriteState,
  textureAssets,
  isLocked,
  onUpdateSprite,
}: InspectorSprite3DSectionProps) {
  const sizeMode: SpriteSizeMode = spriteState.usePixelSize ? 'pixel' : 'world';

  return (
    <CollapsibleSection title="Sprite 3D" defaultOpen={true}>
      <PropertyRow
        label="Texture"
        isModified={spriteState.textureAssetId !== DEFAULT_SPRITE_3D.textureAssetId}
        resetDisabled={isLocked}
        onReset={() => onUpdateSprite({ textureAssetId: DEFAULT_SPRITE_3D.textureAssetId })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={spriteState.textureAssetId}
          assets={textureAssets}
          placeholder="Default UV Texture"
          disabled={isLocked}
          onChange={(nextId) => onUpdateSprite({ textureAssetId: nextId })}
        />
      </PropertyRow>

      <PropertyDivider />

      <PropertyRow
        label="Billboard"
        isModified={spriteState.useBillboard !== DEFAULT_SPRITE_3D.useBillboard}
        resetDisabled={isLocked}
        onReset={() => onUpdateSprite({ useBillboard: DEFAULT_SPRITE_3D.useBillboard })}
      >
        <ToggleInput
          checked={spriteState.useBillboard}
          disabled={isLocked}
          ariaLabel="Sprite 3D Billboard"
          onChange={(checked) => onUpdateSprite({ useBillboard: checked })}
        />
      </PropertyRow>

      <PropertyRow
        label="Size Mode"
        isModified={spriteState.usePixelSize !== DEFAULT_SPRITE_3D.usePixelSize}
        resetDisabled={isLocked}
        onReset={() => onUpdateSprite({ usePixelSize: DEFAULT_SPRITE_3D.usePixelSize })}
      >
        <SegmentedControl
          value={sizeMode}
          options={SIZE_MODE_OPTIONS}
          ariaLabel="Sprite 3D Size Mode"
          disabled={isLocked}
          dataTestId="sprite3d-size-mode"
          onChange={(mode) => onUpdateSprite({ usePixelSize: mode === 'pixel' })}
        />
      </PropertyRow>

      {spriteState.usePixelSize ? (
        <PropertyRow
          label="Pixel Size"
          isModified={isNumberModified(spriteState.pixelSize, DEFAULT_SPRITE_3D.pixelSize)}
          resetDisabled={isLocked}
          onReset={() => onUpdateSprite({ pixelSize: DEFAULT_SPRITE_3D.pixelSize })}
        >
          <SliderInput
            value={spriteState.pixelSize}
            min={8}
            max={1024}
            hardMin={1}
            hardMax={4096}
            step={1}
            precision={0}
            unit="px"
            disabled={isLocked}
            mergeKeyPrefix={`sprite3d-px-${targetId}`}
            ariaLabel="Sprite 3D Pixel Size"
            onChange={(val, mk) => onUpdateSprite({ pixelSize: Math.max(1, val) }, mk)}
          />
        </PropertyRow>
      ) : (
        <PropertyRow
          label="World Size"
          isModified={isNumberModified(spriteState.worldSize, DEFAULT_SPRITE_3D.worldSize)}
          resetDisabled={isLocked}
          onReset={() => onUpdateSprite({ worldSize: DEFAULT_SPRITE_3D.worldSize })}
        >
          <SliderInput
            value={spriteState.worldSize}
            min={0.05}
            max={50}
            hardMin={0.01}
            hardMax={500}
            step={0.05}
            precision={2}
            unit="m"
            disabled={isLocked}
            mergeKeyPrefix={`sprite3d-world-${targetId}`}
            ariaLabel="Sprite 3D World Size"
            onChange={(val, mk) => onUpdateSprite({ worldSize: Math.max(0.01, val) }, mk)}
          />
        </PropertyRow>
      )}

      <InspectorTintCard
        storageKey="inspector-sprite3d:tint"
        state={spriteState}
        isLocked={isLocked}
        mergePrefix={`s3d-tint-${targetId}`}
        toggleAriaLabel="Toggle Sprite 3D Tint"
        blendModeAriaLabel="Sprite 3D Tint Blend Mode"
        onChange={onUpdateSprite}
      />
    </CollapsibleSection>
  );
}

export interface InspectorSpriteSheet3DSectionProps {
  targetId: string;
  sheetState: SpriteSheet3DSnapshot;
  playbackState: 'play' | 'pause' | 'stop' | null;
  textureAssets: AssetEntry[];
  previewImageUrl?: string | null;
  isLocked: boolean;
  onUpdateSheet: (patch: Partial<SpriteSheet3DSnapshot>, mergeKey?: string) => void;
  onControlPlayback: (action: 'play' | 'pause' | 'stop') => void;
}

export type SpriteSheetCommonSnapshot = Pick<
  SpriteSheet3DSnapshot,
  'textureAssetId' | 'segmentW' | 'segmentH' | 'startIndex' | 'endIndex' | 'loop' | 'frameRate'
>;

export interface InspectorSpriteSheetCommonBodyProps {
  sheetState: SpriteSheetCommonSnapshot;
  playbackState: 'play' | 'pause' | 'stop' | null;
  textureAssets: AssetEntry[];
  previewImageUrl?: string | null;
  isLocked: boolean;
  onUpdateSheet: (patch: Partial<SpriteSheetCommonSnapshot>, mergeKey?: string) => void;
  onControlPlayback: (action: 'play' | 'pause' | 'stop') => void;
}

export function InspectorSpriteSheetCommonBody({
  sheetState,
  playbackState,
  textureAssets,
  previewImageUrl = null,
  isLocked,
  onUpdateSheet,
  onControlPlayback,
}: InspectorSpriteSheetCommonBodyProps) {
  const maxFrameIndex = Math.max(0, sheetState.segmentW * sheetState.segmentH - 1);
  const previewUrl =
    previewImageUrl ?? resolvePreviewUrl(sheetState.textureAssetId, textureAssets);

  const updateGrid = (
    nextW: number,
    nextH: number,
    nextStart: number,
    nextEnd: number,
    mergeKey?: string
  ) => {
    const sanitized = sanitizeSpriteSheetGrid(nextW, nextH, nextStart, nextEnd);
    onUpdateSheet(sanitized, mergeKey);
  };

  const resolveNextEndForGrid = (nextW: number, nextH: number): number => {
    const wasFullEnd = sheetState.endIndex === maxFrameIndex;
    return wasFullEnd ? Math.max(0, nextW * nextH - 1) : sheetState.endIndex;
  };

  return (
    <>
      <PropertyRow
        label="Sheet Texture"
        isModified={sheetState.textureAssetId !== DEFAULT_SPRITE_SHEET_3D.textureAssetId}
        resetDisabled={isLocked}
        onReset={() => onUpdateSheet({ textureAssetId: DEFAULT_SPRITE_SHEET_3D.textureAssetId })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={sheetState.textureAssetId}
          assets={textureAssets}
          placeholder="Default Sprite Sheet"
          disabled={isLocked}
          onChange={(nextId) => onUpdateSheet({ textureAssetId: nextId })}
        />
      </PropertyRow>

      <SpriteSheetGridPreview
        imageUrl={previewUrl}
        segmentW={sheetState.segmentW}
        segmentH={sheetState.segmentH}
        startIndex={sheetState.startIndex}
        endIndex={sheetState.endIndex}
        disabled={isLocked}
        onSelectStartIndex={(idx) => onUpdateSheet({ startIndex: idx })}
        onSelectEndIndex={(idx) => onUpdateSheet({ endIndex: idx })}
      />

      <PropertyRow
        label="Playback"
        isModified={
          isNumberModified(sheetState.frameRate, DEFAULT_SPRITE_SHEET_3D.frameRate) ||
          sheetState.loop !== DEFAULT_SPRITE_SHEET_3D.loop
        }
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateSheet({
            frameRate: DEFAULT_SPRITE_SHEET_3D.frameRate,
            loop: DEFAULT_SPRITE_SHEET_3D.loop,
          })
        }
      >
        <div className={styles.playbackRow}>
          <div className={styles.transportRow} role="group" aria-label="Sprite Sheet Playback">
            <EditorTooltip content="Play">
              <button
                type="button"
                className={
                  playbackState === 'play'
                    ? `${styles.transportBtn} ${styles.transportBtnActive}`
                    : styles.transportBtn
                }
                data-testid="sprite-sheet-play"
                aria-label="Play Sprite Sheet"
                aria-pressed={playbackState === 'play'}
                onClick={() => onControlPlayback('play')}
              >
                <Play size={ICON_SIZE.XS} fill="currentColor" />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Pause">
              <button
                type="button"
                className={
                  playbackState === 'pause'
                    ? `${styles.transportBtn} ${styles.transportBtnActive}`
                    : styles.transportBtn
                }
                data-testid="sprite-sheet-pause"
                aria-label="Pause Sprite Sheet"
                aria-pressed={playbackState === 'pause'}
                onClick={() => onControlPlayback('pause')}
              >
                <Pause size={ICON_SIZE.XS} fill="currentColor" />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Stop">
              <button
                type="button"
                className={
                  playbackState === 'stop'
                    ? `${styles.transportBtn} ${styles.transportBtnActive}`
                    : styles.transportBtn
                }
                data-testid="sprite-sheet-stop"
                aria-label="Stop Sprite Sheet"
                aria-pressed={playbackState === 'stop'}
                onClick={() => onControlPlayback('stop')}
              >
                <Square size={ICON_SIZE.XS} fill="currentColor" />
              </button>
            </EditorTooltip>
          </div>
          <EditorTooltip content={sheetState.loop ? 'Loop: On' : 'Loop: Off'}>
            <button
              type="button"
              className={
                sheetState.loop
                  ? `${styles.loopToggleBtn} ${styles.loopToggleBtnActive}`
                  : styles.loopToggleBtn
              }
              aria-label="Sprite Sheet Loop"
              aria-pressed={sheetState.loop}
              disabled={isLocked}
              onClick={() => onUpdateSheet({ loop: !sheetState.loop })}
            >
              <Repeat size={12} />
            </button>
          </EditorTooltip>
          <div className={styles.fpsScrubberWrap}>
            <NumberScrubber
              label="FPS"
              icon={<Gauge size={12} />}
              unit="fps"
              value={sheetState.frameRate}
              step={1}
              min={0}
              max={240}
              integer
              disabled={isLocked}
              onChange={(val, mk) =>
                onUpdateSheet({ frameRate: Math.max(0, Math.min(240, Math.round(val))) }, mk)
              }
            />
          </div>
        </div>
      </PropertyRow>

      <PropertyRow
        label="Grid"
        isModified={
          isNumberModified(sheetState.segmentW, DEFAULT_SPRITE_SHEET_3D.segmentW) ||
          isNumberModified(sheetState.segmentH, DEFAULT_SPRITE_SHEET_3D.segmentH)
        }
        resetDisabled={isLocked}
        onReset={() =>
          updateGrid(
            DEFAULT_SPRITE_SHEET_3D.segmentW,
            DEFAULT_SPRITE_SHEET_3D.segmentH,
            sheetState.startIndex,
            resolveNextEndForGrid(
              DEFAULT_SPRITE_SHEET_3D.segmentW,
              DEFAULT_SPRITE_SHEET_3D.segmentH
            )
          )
        }
      >
        <div className={styles.gridPair}>
          <NumberScrubber
            label="W"
            value={sheetState.segmentW}
            step={1}
            min={1}
            max={32}
            integer
            disabled={isLocked}
            onChange={(val, mk) => {
              const nextW = Math.max(1, Math.min(32, Math.round(val)));
              updateGrid(
                nextW,
                sheetState.segmentH,
                sheetState.startIndex,
                resolveNextEndForGrid(nextW, sheetState.segmentH),
                mk
              );
            }}
          />
          <NumberScrubber
            label="H"
            value={sheetState.segmentH}
            step={1}
            min={1}
            max={32}
            integer
            disabled={isLocked}
            onChange={(val, mk) => {
              const nextH = Math.max(1, Math.min(32, Math.round(val)));
              updateGrid(
                sheetState.segmentW,
                nextH,
                sheetState.startIndex,
                resolveNextEndForGrid(sheetState.segmentW, nextH),
                mk
              );
            }}
          />
        </div>
      </PropertyRow>

      <PropertyRow
        label="Range"
        isModified={sheetState.startIndex !== 0 || sheetState.endIndex !== maxFrameIndex}
        resetDisabled={isLocked}
        onReset={() => onUpdateSheet({ startIndex: 0, endIndex: maxFrameIndex })}
      >
        <div className={styles.rangeRow}>
          <NumberScrubber
            label="Start"
            accentColor="var(--ed-accent-secondary)"
            value={sheetState.startIndex}
            step={1}
            min={0}
            max={maxFrameIndex}
            integer
            disabled={isLocked || maxFrameIndex === 0}
            onChange={(val, mk) =>
              updateGrid(
                sheetState.segmentW,
                sheetState.segmentH,
                val,
                sheetState.endIndex,
                mk
              )
            }
          />
          <EditorTooltip
            content={
              sheetState.startIndex > sheetState.endIndex
                ? 'Reverse Playback (Swap Start ↔ End)'
                : 'Swap Start ↔ End'
            }
          >
            <button
              type="button"
              className={
                sheetState.startIndex > sheetState.endIndex
                  ? `${styles.loopToggleBtn} ${styles.loopToggleBtnActive}`
                  : styles.loopToggleBtn
              }
              aria-label="Swap Start and End Frame"
              aria-pressed={sheetState.startIndex > sheetState.endIndex}
              disabled={isLocked || sheetState.startIndex === sheetState.endIndex}
              onClick={() =>
                onUpdateSheet({
                  startIndex: sheetState.endIndex,
                  endIndex: sheetState.startIndex,
                })
              }
            >
              <ArrowLeftRight size={12} />
            </button>
          </EditorTooltip>
          <NumberScrubber
            label="End"
            accentColor="var(--ed-status-warn)"
            value={sheetState.endIndex}
            step={1}
            min={0}
            max={maxFrameIndex}
            integer
            disabled={isLocked || maxFrameIndex === 0}
            onChange={(val, mk) =>
              updateGrid(
                sheetState.segmentW,
                sheetState.segmentH,
                sheetState.startIndex,
                val,
                mk
              )
            }
          />
        </div>
      </PropertyRow>
    </>
  );
}

export function InspectorSpriteSheet3DSection({
  targetId,
  sheetState,
  playbackState,
  textureAssets,
  previewImageUrl = null,
  isLocked,
  onUpdateSheet,
  onControlPlayback,
}: InspectorSpriteSheet3DSectionProps) {
  const sizeMode: SpriteSizeMode = sheetState.usePixelSize ? 'pixel' : 'world';

  return (
    <CollapsibleSection title="Sprite Sheet 3D" defaultOpen={true}>
      <InspectorSpriteSheetCommonBody
        sheetState={sheetState}
        playbackState={playbackState}
        textureAssets={textureAssets}
        previewImageUrl={previewImageUrl}
        isLocked={isLocked}
        onUpdateSheet={onUpdateSheet}
        onControlPlayback={onControlPlayback}
      />

      <PropertyDivider />

      <PropertyRow
        label="Billboard"
        isModified={sheetState.useBillboard !== DEFAULT_SPRITE_SHEET_3D.useBillboard}
        resetDisabled={isLocked}
        onReset={() => onUpdateSheet({ useBillboard: DEFAULT_SPRITE_SHEET_3D.useBillboard })}
      >
        <ToggleInput
          checked={sheetState.useBillboard}
          disabled={isLocked}
          ariaLabel="Sprite Sheet Billboard"
          onChange={(checked) => onUpdateSheet({ useBillboard: checked })}
        />
      </PropertyRow>

      <PropertyRow
        label="Size Mode"
        isModified={sheetState.usePixelSize !== DEFAULT_SPRITE_SHEET_3D.usePixelSize}
        resetDisabled={isLocked}
        onReset={() => onUpdateSheet({ usePixelSize: DEFAULT_SPRITE_SHEET_3D.usePixelSize })}
      >
        <SegmentedControl
          value={sizeMode}
          options={SIZE_MODE_OPTIONS}
          ariaLabel="Sprite Sheet Size Mode"
          disabled={isLocked}
          dataTestId="spritesheet3d-size-mode"
          onChange={(mode) => onUpdateSheet({ usePixelSize: mode === 'pixel' })}
        />
      </PropertyRow>

      {sheetState.usePixelSize ? (
        <PropertyRow
          label="Pixel Size"
          isModified={isNumberModified(sheetState.pixelSize, DEFAULT_SPRITE_SHEET_3D.pixelSize)}
          resetDisabled={isLocked}
          onReset={() => onUpdateSheet({ pixelSize: DEFAULT_SPRITE_SHEET_3D.pixelSize })}
        >
          <SliderInput
            value={sheetState.pixelSize}
            min={8}
            max={1024}
            hardMin={1}
            hardMax={4096}
            step={1}
            precision={0}
            unit="px"
            disabled={isLocked}
            mergeKeyPrefix={`sheet-px-${targetId}`}
            ariaLabel="Sprite Sheet Pixel Size"
            onChange={(val, mk) => onUpdateSheet({ pixelSize: Math.max(1, val) }, mk)}
          />
        </PropertyRow>
      ) : (
        <PropertyRow
          label="World Size"
          isModified={isNumberModified(sheetState.worldSize, DEFAULT_SPRITE_SHEET_3D.worldSize)}
          resetDisabled={isLocked}
          onReset={() => onUpdateSheet({ worldSize: DEFAULT_SPRITE_SHEET_3D.worldSize })}
        >
          <SliderInput
            value={sheetState.worldSize}
            min={0.05}
            max={50}
            hardMin={0.01}
            hardMax={500}
            step={0.05}
            precision={2}
            unit="m"
            disabled={isLocked}
            mergeKeyPrefix={`sheet-world-${targetId}`}
            ariaLabel="Sprite Sheet World Size"
            onChange={(val, mk) => onUpdateSheet({ worldSize: Math.max(0.01, val) }, mk)}
          />
        </PropertyRow>
      )}

      <InspectorTintCard
        storageKey="inspector-spritesheet3d:tint"
        state={sheetState}
        isLocked={isLocked}
        mergePrefix={`ss3d-tint-${targetId}`}
        toggleAriaLabel="Toggle Sprite Sheet 3D Tint"
        blendModeAriaLabel="Sprite Sheet 3D Tint Blend Mode"
        onChange={onUpdateSheet}
      />
    </CollapsibleSection>
  );
}
