import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY_META,
  TANGENT_MODE,
  type AnimationInterpolation,
  type AnimationKeyframe,
  type AnimationTrack,
  type TangentMode,
} from '../../../editor/core/AnimationTypes';
import { SelectInput } from '../../components/inputs/SelectInput';
import { INTERPOLATION_OPTIONS, TANGENT_MODE_OPTIONS } from './timelineTrackMeta';
import styles from './TimelinePanel.module.css';

export interface TimelineKeyInspectorBarProps {
  track: AnimationTrack | null;
  keyframe: AnimationKeyframe | null;
  selectedCount: number;
  onUpdateProps: (
    trackId: string,
    keyframeId: string,
    patch: {
      time?: number;
      value?: number;
      interpolation?: AnimationInterpolation;
      tangentMode?: TangentMode;
    }
  ) => void;
  onDelete: () => void;
}

export function TimelineKeyInspectorBar({
  track,
  keyframe,
  selectedCount,
  onUpdateProps,
  onDelete,
}: TimelineKeyInspectorBarProps) {
  const hasSingle = selectedCount === 1 && track !== null && keyframe !== null;
  const hasAny = selectedCount > 0;
  const isBezier = hasSingle && keyframe.interpolation === ANIMATION_INTERPOLATION.BEZIER;

  const [timeDraft, setTimeDraft] = useState(() =>
    keyframe ? String(Number(keyframe.time.toFixed(3))) : ''
  );
  const [valDraft, setValDraft] = useState(() =>
    keyframe ? String(Number(keyframe.value.toFixed(3))) : ''
  );

  useEffect(() => {
    if (hasSingle && keyframe) {
      setTimeDraft(String(Number(keyframe.time.toFixed(3))));
      setValDraft(String(Number(keyframe.value.toFixed(3))));
    } else {
      setTimeDraft('');
      setValDraft('');
    }
  }, [hasSingle, track?.id, keyframe?.id, keyframe?.time, keyframe?.value]);

  const propMeta = hasSingle && track ? ANIMATION_PROPERTY_META[track.property] : null;

  return (
    <div className={styles.keyInspectorBar} data-testid="timeline-key-inspector">
      <span
        className={
          hasSingle
            ? styles.keyInspectorTarget
            : `${styles.keyInspectorTarget} ${styles.keyInspectorMuted}`
        }
      >
        {propMeta ? (
          <>
            <span
              className={styles.channelDot}
              style={{ backgroundColor: propMeta.channelColor }}
            />
            <span>{propMeta.label}</span>
          </>
        ) : selectedCount > 1 ? (
          <span>{selectedCount} keyframes</span>
        ) : (
          <span>No key selected</span>
        )}
      </span>

      <div className={styles.keyInspectorControls}>
        <div className={styles.keyFieldGroup}>
          <label className={styles.keyFieldPair}>
            <span className={styles.smallLabel}>Time</span>
            <input
              type="text"
              inputMode="decimal"
              className={styles.numInput}
              aria-label="Keyframe Time"
              placeholder="--"
              disabled={!hasSingle}
              value={timeDraft}
              onChange={(event) => setTimeDraft(event.target.value)}
              onBlur={() => {
                if (!hasSingle || !track || !keyframe) return;
                const v = Number(timeDraft.trim());
                if (Number.isFinite(v)) {
                  onUpdateProps(track.id, keyframe.id, { time: v });
                } else {
                  setTimeDraft(String(Number(keyframe.time.toFixed(3))));
                }
              }}
              onKeyDown={(event) => {
                if (!hasSingle || !keyframe) return;
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  setTimeDraft(String(Number(keyframe.time.toFixed(3))));
                  event.currentTarget.blur();
                }
              }}
            />
          </label>

          <label className={styles.keyFieldPair}>
            <span className={styles.smallLabel}>Val</span>
            <input
              type="text"
              inputMode="decimal"
              className={styles.numInput}
              aria-label="Keyframe Value"
              placeholder="--"
              disabled={!hasSingle}
              value={valDraft}
              onChange={(event) => setValDraft(event.target.value)}
              onBlur={() => {
                if (!hasSingle || !track || !keyframe) return;
                const v = Number(valDraft.trim());
                if (Number.isFinite(v)) {
                  onUpdateProps(track.id, keyframe.id, { value: v });
                } else {
                  setValDraft(String(Number(keyframe.value.toFixed(3))));
                }
              }}
              onKeyDown={(event) => {
                if (!hasSingle || !keyframe) return;
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  setValDraft(String(Number(keyframe.value.toFixed(3))));
                  event.currentTarget.blur();
                }
              }}
            />
          </label>
        </div>

        <span className={styles.divider} />

        <div className={styles.keyFieldGroup}>
          <SelectInput
            value={hasSingle && keyframe ? keyframe.interpolation : ANIMATION_INTERPOLATION.BEZIER}
            options={INTERPOLATION_OPTIONS}
            onChange={(next) => {
              if (!hasSingle || !track || !keyframe) return;
              onUpdateProps(track.id, keyframe.id, { interpolation: next });
            }}
            ariaLabel="Interpolation"
            disabled={!hasSingle}
            variant="compact"
            menuMinWidth={96}
          />

          <SelectInput
            value={hasSingle && keyframe ? keyframe.tangentMode : TANGENT_MODE.AUTO}
            options={TANGENT_MODE_OPTIONS}
            onChange={(next) => {
              if (!hasSingle || !track || !keyframe) return;
              onUpdateProps(track.id, keyframe.id, { tangentMode: next });
            }}
            ariaLabel="Tangent Mode"
            disabled={!isBezier}
            variant="compact"
            menuMinWidth={96}
          />
        </div>

        <span className={styles.divider} />

        <button
          type="button"
          className={styles.iconBtn}
          title={hasAny ? 'Delete Selected Keyframe(s)' : 'No keyframe selected'}
          disabled={!hasAny}
          onClick={onDelete}
        >
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
}
