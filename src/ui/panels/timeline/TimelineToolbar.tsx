import { ICON_SIZE } from '../../iconSizes';
import {
  Activity,
  Circle,
  Maximize2,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Slider } from 'radix-ui';
import { useEffect, useState, type RefObject } from 'react';
import type { AnimationClip } from '../../../editor/core/AnimationTypes';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { SelectInput, type SelectOption } from '../../components/inputs/SelectInput';
import {
  FPS_OPTIONS,
  TIMELINE_VIEW_MODE,
  type TimelineViewMode,
} from './timelineTrackMeta';
import styles from './TimelinePanel.module.css';

export interface TimelineToolbarProps {
  clip: AnimationClip;
  clipOptions: SelectOption[];
  isPlaying: boolean;
  autoKeyEnabled: boolean;
  pixelsPerSecond: number;
  viewMode: TimelineViewMode;
  timeReadoutRef: RefObject<HTMLSpanElement | null>;
  onSelectClip: (clipId: string) => void;
  onCreateClip: () => void;
  onJumpAdjacentKey: (direction: -1 | 1) => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onToggleAutoKey: () => void;
  onChangeDuration: (duration: number) => void;
  onChangeFps: (fps: number) => void;
  onChangeZoom: (nextPps: number) => void;
  onFrameAll: () => void;
  onToggleViewMode: () => void;
}

export function TimelineToolbar({
  clip,
  clipOptions,
  isPlaying,
  autoKeyEnabled,
  pixelsPerSecond,
  viewMode,
  timeReadoutRef,
  onSelectClip,
  onCreateClip,
  onJumpAdjacentKey,
  onTogglePlayPause,
  onStop,
  onToggleLoop,
  onToggleAutoKey,
  onChangeDuration,
  onChangeFps,
  onChangeZoom,
  onFrameAll,
  onToggleViewMode,
}: TimelineToolbarProps) {
  const [durDraft, setDurDraft] = useState(() => String(Number(clip.duration.toFixed(3))));

  useEffect(() => {
    setDurDraft(String(Number(clip.duration.toFixed(3))));
  }, [clip.id, clip.duration]);

  return (
    <div className={styles.toolbar}>
      {/* Left Zone: Clip selector + Clip duration & FPS */}
      <div className={styles.toolbarLeft}>
        <SelectInput
          value={clip.id}
          options={clipOptions}
          onChange={onSelectClip}
          ariaLabel="Animation Clip"
          variant="compact"
          menuMinWidth={150}
        />
        <EditorTooltip content="New Animation Clip">
          <button
            type="button"
            className={styles.iconBtn}
            aria-label="New Animation Clip"
            onClick={onCreateClip}
          >
            <Plus size={ICON_SIZE.SM} />
          </button>
        </EditorTooltip>

        <span className={styles.divider} />

        <EditorTooltip content="Clip Duration (seconds)">
          <label className={styles.durationPill}>
            <input
              type="text"
              inputMode="decimal"
              className={styles.durationInput}
              aria-label="Clip Duration"
              value={durDraft}
              onChange={(event) => setDurDraft(event.target.value)}
              onBlur={() => {
                const v = Number(durDraft.trim());
                if (Number.isFinite(v) && v >= 0.1) {
                  onChangeDuration(v);
                } else {
                  setDurDraft(String(Number(clip.duration.toFixed(3))));
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  setDurDraft(String(Number(clip.duration.toFixed(3))));
                  event.currentTarget.blur();
                }
              }}
            />
            <span className={styles.durationUnit}>s</span>
          </label>
        </EditorTooltip>
        <SelectInput
          value={String(clip.fps)}
          options={FPS_OPTIONS}
          onChange={(next) => onChangeFps(Number(next))}
          ariaLabel="FPS"
          variant="compact"
          menuMinWidth={88}
        />
      </div>

      {/* Center Zone: Recessed Transport capsule + Timecode + Auto-Key */}
      <div className={styles.toolbarCenter}>
        <div className={styles.transportCluster}>
          <EditorTooltip content="Previous Keyframe (,)">
            <button
              type="button"
              className={styles.transportBtn}
              aria-label="Previous Keyframe"
              onClick={() => onJumpAdjacentKey(-1)}
            >
              <SkipBack size={12} />
            </button>
          </EditorTooltip>
          <EditorTooltip content={isPlaying ? 'Pause (Space)' : 'Play (Space)'}>
            <button
              type="button"
              className={
                isPlaying
                  ? `${styles.transportBtn} ${styles.transportBtnPlay} ${styles.transportBtnActive}`
                  : `${styles.transportBtn} ${styles.transportBtnPlay}`
              }
              data-testid="timeline-play-btn"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onClick={onTogglePlayPause}
            >
              {isPlaying ? <Pause size={ICON_SIZE.SM} /> : <Play size={ICON_SIZE.SM} />}
            </button>
          </EditorTooltip>
          <EditorTooltip content="Stop & Restore Pose">
            <button
              type="button"
              className={styles.transportBtn}
              data-testid="timeline-stop-btn"
              aria-label="Stop"
              onClick={onStop}
            >
              <Square size={ICON_SIZE.XS} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Next Keyframe (.)">
            <button
              type="button"
              className={styles.transportBtn}
              aria-label="Next Keyframe"
              onClick={() => onJumpAdjacentKey(1)}
            >
              <SkipForward size={12} />
            </button>
          </EditorTooltip>
          <EditorTooltip content={clip.loop ? 'Loop: ON' : 'Loop: OFF'}>
            <button
              type="button"
              className={
                clip.loop
                  ? `${styles.transportBtn} ${styles.transportBtnActive}`
                  : styles.transportBtn
              }
              aria-label="Toggle Loop"
              aria-pressed={clip.loop}
              onClick={onToggleLoop}
            >
              <Repeat size={12} />
            </button>
          </EditorTooltip>
        </div>

        <span ref={timeReadoutRef} className={styles.timeReadout} data-testid="timeline-readout">
          0.00s · F0
        </span>

        <EditorTooltip content="Auto-Key (Record changes at current time)">
          <button
            type="button"
            className={
              autoKeyEnabled
                ? `${styles.iconBtn} ${styles.pillBtn} ${styles.autoKeyActive}`
                : `${styles.iconBtn} ${styles.pillBtn}`
            }
            data-testid="timeline-autokey-btn"
            aria-pressed={autoKeyEnabled}
            onClick={onToggleAutoKey}
          >
            <Circle size={9} fill="currentColor" />
            <span>Auto</span>
          </button>
        </EditorTooltip>
      </div>

      {/* Right Zone: Zoom controls + Curves mode switch */}
      <div className={styles.toolbarRight}>
        <div className={styles.zoomGroup}>
          <EditorTooltip content="Zoom Out">
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Zoom Out"
              onClick={() => onChangeZoom(Math.max(24, Math.round(pixelsPerSecond / 1.25)))}
            >
              <ZoomOut size={14} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Timeline Zoom (Double-click to Frame All)">
            <Slider.Root
              className={styles.zoomSliderRoot}
              min={24}
              max={600}
              step={4}
              value={[Math.min(600, Math.round(pixelsPerSecond))]}
              aria-label="Timeline Zoom"
              onValueChange={(vals) => {
                const next = vals[0];
                if (typeof next === 'number' && Number.isFinite(next)) {
                  onChangeZoom(next);
                }
              }}
              onDoubleClick={onFrameAll}
            >
              <Slider.Track className={styles.zoomSliderTrack}>
                <Slider.Range className={styles.zoomSliderRange} />
              </Slider.Track>
              <Slider.Thumb className={styles.zoomSliderThumb} aria-label="Timeline Zoom" />
            </Slider.Root>
          </EditorTooltip>
          <EditorTooltip content="Zoom In">
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Zoom In"
              onClick={() => onChangeZoom(Math.min(600, Math.round(pixelsPerSecond * 1.25)))}
            >
              <ZoomIn size={14} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Frame All">
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Frame All"
              onClick={onFrameAll}
            >
              <Maximize2 size={ICON_SIZE.SM} />
            </button>
          </EditorTooltip>
        </div>

        <span className={styles.divider} />

        <EditorTooltip
          content={
            viewMode === TIMELINE_VIEW_MODE.CURVES
              ? 'Switch to Dope Sheet'
              : 'Switch to Curve Editor'
          }
        >
          <button
            type="button"
            className={
              viewMode === TIMELINE_VIEW_MODE.CURVES
                ? `${styles.iconBtn} ${styles.pillBtn} ${styles.iconBtnActive}`
                : `${styles.iconBtn} ${styles.pillBtn}`
            }
            data-testid="timeline-mode-curves"
            aria-label="Toggle Curve Editor"
            aria-pressed={viewMode === TIMELINE_VIEW_MODE.CURVES}
            onClick={onToggleViewMode}
          >
            <Activity size={12} />
            <span>Curves</span>
          </button>
        </EditorTooltip>
      </div>
    </div>
  );
}
