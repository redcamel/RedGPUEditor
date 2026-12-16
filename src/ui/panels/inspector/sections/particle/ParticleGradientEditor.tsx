import { ICON_SIZE } from '../../../../iconSizes';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ParticleColorStopSnapshot } from '../../../../../editor/core/ParticleTypes';
import { particleGradientPresetsStore } from '../../../../../editor/core/PresetStore';
import type { ParticleGradientPresetDefinition } from '../../../../../editor/core/PresetTypes';
import { ColorInput } from '../../../../components/inputs/ColorInput';
import { EditorTooltip } from '../../../../components/overlays/EditorTooltip';
import { NumberScrubber } from '../../../../components/inputs/NumberScrubber';
import { PresetPickerPopover } from '../../../../components/overlays/PresetPickerPopover';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { usePresetRevision } from '../../../../hooks/usePresetRevision';
import styles from './InspectorParticleSection.module.css';

interface ParticleGradientEditorProps {
  targetId: string;
  stops: ParticleColorStopSnapshot[];
  disabled: boolean;
  onChange: (nextStops: ParticleColorStopSnapshot[], mergeKey?: string) => void;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return [1, 1, 1];
  const n = Number.parseInt(clean, 16);
  if (!Number.isFinite(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function toCssRgba(color: [number, number, number, number]): string {
  const r = Math.round(Math.max(0, Math.min(1, color[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, color[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, color[2])) * 255);
  const a = Math.max(0, Math.min(1, color[3]));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function buildGradientCss(stops: ParticleColorStopSnapshot[]): string {
  const sorted = stops
    .map((s) => ({ time: s.time, color: s.color }))
    .sort((a, b) => a.time - b.time);
  const parts = sorted.map((s) => `${toCssRgba(s.color)} ${(s.time * 100).toFixed(1)}%`);
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}

function renderGradientThumb(preset: ParticleGradientPresetDefinition) {
  return (
    <div className={styles.gradientPresetThumb}>
      <div
        className={styles.gradientPresetThumbBar}
        style={{ background: buildGradientCss(preset.stops) }}
      />
    </div>
  );
}

function matchesPresetStops(
  stops: ParticleColorStopSnapshot[],
  presetStops: ParticleColorStopSnapshot[]
): boolean {
  if (stops.length !== presetStops.length) return false;
  for (let i = 0; i < stops.length; i += 1) {
    const a = stops[i];
    const b = presetStops[i];
    if (
      Math.abs(a.time - b.time) > 0.015 ||
      Math.abs(a.color[0] - b.color[0]) > 0.02 ||
      Math.abs(a.color[1] - b.color[1]) > 0.02 ||
      Math.abs(a.color[2] - b.color[2]) > 0.02 ||
      Math.abs(a.color[3] - b.color[3]) > 0.02
    ) {
      return false;
    }
  }
  return true;
}

function sampleGradientAt(
  stops: ParticleColorStopSnapshot[],
  t: number
): [number, number, number, number] {
  if (stops.length === 0) return [1, 1, 1, 1];
  const sorted = [...stops].sort((a, b) => a.time - b.time);
  if (t <= sorted[0].time) {
    const c = sorted[0].color;
    return [c[0], c[1], c[2], c[3]];
  }
  const last = sorted[sorted.length - 1];
  if (t >= last.time) {
    return [last.color[0], last.color[1], last.color[2], last.color[3]];
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.time && t <= b.time) {
      const span = b.time - a.time;
      const f = span > 0.0001 ? (t - a.time) / span : 0;
      return [
        a.color[0] + (b.color[0] - a.color[0]) * f,
        a.color[1] + (b.color[1] - a.color[1]) * f,
        a.color[2] + (b.color[2] - a.color[2]) * f,
        a.color[3] + (b.color[3] - a.color[3]) * f,
      ];
    }
  }
  return [1, 1, 1, 1];
}

export function ParticleGradientEditor({
  targetId,
  stops,
  disabled,
  onChange,
}: ParticleGradientEditorProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const barRef = useRef<HTMLDivElement | null>(null);
  const safeIndex = Math.min(selectedIndex, Math.max(0, stops.length - 1));
  const activeStop = stops[safeIndex];
  const canAddStop = !disabled && stops.length < 8;
  const canRemoveStop = !disabled && stops.length > 2;

  const presetRevision = usePresetRevision();
  const gradientCss = useMemo(() => buildGradientCss(stops), [stops]);
  const matchedPreset = useMemo(() => {
    void presetRevision;
    return particleGradientPresetsStore.find((p) => matchesPresetStops(stops, p.stops)) ?? null;
  }, [stops, presetRevision]);

  const handleSelectPresetId = (presetId: string) => {
    if (disabled) return;
    const preset = particleGradientPresetsStore.find((p) => p.id === presetId);
    if (!preset) return;
    const cloned: ParticleColorStopSnapshot[] = preset.stops.map((s) => ({
      time: s.time,
      color: [s.color[0], s.color[1], s.color[2], s.color[3]],
    }));
    setSelectedIndex(0);
    onChange(cloned);
  };

  const updateStopAt = (
    idx: number,
    updater: (prev: ParticleColorStopSnapshot) => ParticleColorStopSnapshot,
    mergeKey?: string
  ) => {
    const next = stops.map((s, i) =>
      i === idx
        ? updater(s)
        : {
            time: s.time,
            color: [s.color[0], s.color[1], s.color[2], s.color[3]] as [
              number,
              number,
              number,
              number,
            ],
          }
    );
    onChange(next, mergeKey);
  };

  const addStopAtTime = (rawTime: number) => {
    if (!canAddStop) return;
    const clampedTime = Number(Math.max(0, Math.min(1, rawTime)).toFixed(2));
    const sampledColor = sampleGradientAt(stops, clampedTime);
    const next: ParticleColorStopSnapshot[] = [
      ...stops.map((s) => ({
        time: s.time,
        color: [s.color[0], s.color[1], s.color[2], s.color[3]] as [
          number,
          number,
          number,
          number,
        ],
      })),
      { time: clampedTime, color: sampledColor },
    ];
    setSelectedIndex(next.length - 1);
    onChange(next);
  };

  const handleAddStop = () => {
    const base = activeStop ?? { time: 0.5, color: [1, 1, 1, 1] as [number, number, number, number] };
    const nextTime = Math.min(
      0.95,
      Math.max(0.05, base.time < 0.8 ? base.time + 0.15 : base.time - 0.15)
    );
    addStopAtTime(nextTime);
  };

  const handleBarClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!canAddStop) return;
    const bar = barRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    addStopAtTime(ratio);
  };

  const handleRemoveStop = () => {
    if (!canRemoveStop) return;
    const next = stops
      .filter((_s, i) => i !== safeIndex)
      .map((s) => ({
        time: s.time,
        color: [s.color[0], s.color[1], s.color[2], s.color[3]] as [
          number,
          number,
          number,
          number,
        ],
      }));
    setSelectedIndex(Math.max(0, safeIndex - 1));
    onChange(next);
  };

  const startStopDrag = (idx: number, event: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedIndex(idx);
    const bar = barRef.current;
    if (!bar) return;
    const mergeKey = `particle:${targetId}:lut-stop-${idx}-${Date.now()}`;

    const applyClientX = (clientX: number) => {
      const rect = bar.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const rounded = Math.round(ratio * 100) / 100;
      updateStopAt(
        idx,
        (s) => ({ time: rounded, color: [...s.color] as [number, number, number, number] }),
        mergeKey
      );
    };

    const onMove = (moveEv: PointerEvent) => applyClientX(moveEv.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className={styles.gradientWrap} data-testid="particle-gradient-editor">
      <PropertyRow label="Preset">
        <PresetPickerPopover
          items={particleGradientPresetsStore}
          revision={presetRevision}
          disabled={disabled}
          columns={3}
          triggerLabel={matchedPreset ? matchedPreset.label : 'Gradient Preset...'}
          triggerAriaLabel="Select color gradient preset"
          triggerTestId="particle-gradient-preset-select"
          searchPlaceholder="Search gradients..."
          searchAriaLabel="Search color gradient presets"
          tabsAriaLabel="Color Gradient Preset Categories"
          listboxAriaLabel="Color Gradient Presets"
          getCardTestId={(preset) => `particle-gradient-preset-${preset.id}`}
          onSelectPreset={handleSelectPresetId}
          renderThumb={renderGradientThumb}
        />
      </PropertyRow>

      <div className={styles.gradientTrackWrap}>
        <div
          ref={barRef}
          className={
            canAddStop
              ? styles.gradientBarHost
              : `${styles.gradientBarHost} ${styles.gradientBarDisabled}`
          }
          title={canAddStop ? 'Click anywhere on bar to add a color stop' : undefined}
          onClick={handleBarClick}
        >
          <div className={styles.gradientBarFill} style={{ background: gradientCss }} />
        </div>

        <div className={styles.gradientPinTrack}>
          {stops.map((stop, idx) => (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              className={
                idx === safeIndex
                  ? `${styles.gradientPin} ${styles.gradientPinSelected}`
                  : styles.gradientPin
              }
              style={{ left: `${stop.time * 100}%` }}
              aria-label={`Gradient stop ${idx + 1} (${Math.round(stop.time * 100)}%)`}
              aria-pressed={idx === safeIndex}
              onClick={() => setSelectedIndex(idx)}
              onPointerDown={(e) => startStopDrag(idx, e)}
            >
              <span className={styles.gradientPinArrow} aria-hidden="true" />
              <span className={styles.gradientPinSwatch} aria-hidden="true">
                <span
                  className={styles.gradientPinSwatchFill}
                  style={{ background: toCssRgba(stop.color) }}
                />
              </span>
            </button>
          ))}
        </div>
      </div>

      {activeStop ? (
        <div className={styles.gradientStopCard}>
          <div className={styles.gradientStopHeader}>
            <span className={styles.gradientStopTitle}>
              <span
                className={styles.gradientStopDot}
                style={{ background: toCssRgba(activeStop.color) }}
                aria-hidden="true"
              />
              <span>{`Stop #${safeIndex + 1} · ${Math.round(activeStop.time * 100)}%`}</span>
            </span>
            <div className={styles.gradientStopActions}>
              <EditorTooltip content={stops.length >= 8 ? 'Max 8 stops' : 'Add Color Stop'}>
                <button
                  type="button"
                  className={styles.gradientIconBtn}
                  disabled={!canAddStop}
                  aria-label="Add color stop"
                  onClick={handleAddStop}
                >
                  <Plus size={12} />
                </button>
              </EditorTooltip>
              <EditorTooltip content={stops.length <= 2 ? 'Min 2 stops' : 'Remove Selected Stop'}>
                <button
                  type="button"
                  className={styles.gradientIconBtn}
                  disabled={!canRemoveStop}
                  aria-label="Remove color stop"
                  onClick={handleRemoveStop}
                >
                  <Trash2 size={ICON_SIZE.XS} />
                </button>
              </EditorTooltip>
            </div>
          </div>

          <ColorInput
            value={rgbToHex(activeStop.color[0], activeStop.color[1], activeStop.color[2])}
            disabled={disabled}
            mergeKeyPrefix={`particle:${targetId}:stop-color:${safeIndex}`}
            ariaLabel={`Gradient stop ${safeIndex + 1} color`}
            onChange={(hex, mergeKey) => {
              const [r, g, b] = hexToRgb(hex);
              updateStopAt(
                safeIndex,
                (s) => ({ time: s.time, color: [r, g, b, s.color[3]] }),
                mergeKey
              );
            }}
          />

          <div className={styles.dualRange}>
            <NumberScrubber
              label="Pos"
              unit="%"
              value={Math.round(activeStop.time * 100)}
              step={1}
              min={0}
              max={100}
              integer
              disabled={disabled}
              onChange={(pct, mergeKey) =>
                updateStopAt(
                  safeIndex,
                  (s) => ({
                    time: Math.max(0, Math.min(1, Math.round(pct) / 100)),
                    color: [...s.color] as [number, number, number, number],
                  }),
                  mergeKey
                )
              }
            />
            <NumberScrubber
              label="Alpha"
              unit="%"
              value={Math.round(activeStop.color[3] * 100)}
              step={1}
              min={0}
              max={100}
              integer
              disabled={disabled}
              onChange={(pct, mergeKey) =>
                updateStopAt(
                  safeIndex,
                  (s) => ({
                    time: s.time,
                    color: [
                      s.color[0],
                      s.color[1],
                      s.color[2],
                      Math.max(0, Math.min(1, Math.round(pct) / 100)),
                    ],
                  }),
                  mergeKey
                )
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
