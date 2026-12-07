import { useMemo, useRef, useState } from 'react';
import type { ParticleColorStopSnapshot } from '../../../../editor/core/ParticleTypes';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { SliderInput } from '../../../components/SliderInput';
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

  const gradientCss = useMemo(() => {
    const sorted = stops
      .map((s) => ({ time: s.time, color: s.color }))
      .sort((a, b) => a.time - b.time);
    const parts = sorted.map((s) => `${toCssRgba(s.color)} ${(s.time * 100).toFixed(1)}%`);
    return `linear-gradient(90deg, ${parts.join(', ')})`;
  }, [stops]);

  const updateStopAt = (
    idx: number,
    updater: (prev: ParticleColorStopSnapshot) => ParticleColorStopSnapshot,
    mergeKey?: string
  ) => {
    const next = stops.map((s, i) =>
      i === idx
        ? updater(s)
        : { time: s.time, color: [s.color[0], s.color[1], s.color[2], s.color[3]] as [number, number, number, number] }
    );
    onChange(next, mergeKey);
  };

  const handleAddStop = () => {
    if (disabled || stops.length >= 8) return;
    const base = activeStop ?? { time: 0.5, color: [1, 1, 1, 1] as [number, number, number, number] };
    const nextTime = Math.min(0.95, Math.max(0.05, base.time < 0.8 ? base.time + 0.15 : base.time - 0.15));
    const next: ParticleColorStopSnapshot[] = [
      ...stops.map((s) => ({
        time: s.time,
        color: [s.color[0], s.color[1], s.color[2], s.color[3]] as [number, number, number, number],
      })),
      { time: Number(nextTime.toFixed(2)), color: [...base.color] as [number, number, number, number] },
    ];
    setSelectedIndex(next.length - 1);
    onChange(next);
  };

  const handleRemoveStop = () => {
    if (disabled || stops.length <= 2) return;
    const next = stops
      .filter((_s, i) => i !== safeIndex)
      .map((s) => ({
        time: s.time,
        color: [s.color[0], s.color[1], s.color[2], s.color[3]] as [number, number, number, number],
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
      updateStopAt(idx, (s) => ({ time: rounded, color: [...s.color] as [number, number, number, number] }), mergeKey);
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
      <div ref={barRef} className={styles.gradientBarHost}>
        <div className={styles.gradientBarFill} style={{ background: gradientCss }} />
        {stops.map((stop, idx) => (
          <button
            key={idx}
            type="button"
            disabled={disabled}
            className={
              idx === safeIndex
                ? `${styles.gradientStop} ${styles.gradientStopSelected}`
                : styles.gradientStop
            }
            style={{ left: `${stop.time * 100}%` }}
            aria-label={`Gradient stop ${idx + 1}`}
            onClick={() => setSelectedIndex(idx)}
            onPointerDown={(e) => startStopDrag(idx, e)}
          >
            <span
              className={styles.gradientStopSwatch}
              style={{ background: toCssRgba(stop.color) }}
            />
          </button>
        ))}
      </div>

      <div className={styles.gradientToolbar}>
        <span className={styles.gradientHint}>
          Stop {safeIndex + 1}/{stops.length} · 64×1 1D LUT
        </span>
        <div className={styles.gradientActions}>
          <button
            type="button"
            className={styles.smallBtn}
            disabled={disabled || stops.length >= 8}
            onClick={handleAddStop}
          >
            + Stop
          </button>
          <button
            type="button"
            className={styles.smallBtn}
            disabled={disabled || stops.length <= 2}
            onClick={handleRemoveStop}
          >
            Remove
          </button>
        </div>
      </div>

      {activeStop && (
        <>
          <PropertyRow label="Stop Time">
            <SliderInput
              value={activeStop.time}
              min={0}
              max={1}
              step={0.01}
              precision={2}
              disabled={disabled}
              mergeKeyPrefix={`particle:${targetId}:stop-time:${safeIndex}`}
              ariaLabel="Gradient stop time"
              onChange={(nextTime, mergeKey) =>
                updateStopAt(
                  safeIndex,
                  (s) => ({ time: nextTime, color: [...s.color] as [number, number, number, number] }),
                  mergeKey
                )
              }
            />
          </PropertyRow>
          <PropertyRow label="Stop Color">
            <ColorInput
              value={rgbToHex(activeStop.color[0], activeStop.color[1], activeStop.color[2])}
              disabled={disabled}
              mergeKeyPrefix={`particle:${targetId}:stop-color:${safeIndex}`}
              onChange={(hex, mergeKey) => {
                const [r, g, b] = hexToRgb(hex);
                updateStopAt(
                  safeIndex,
                  (s) => ({ time: s.time, color: [r, g, b, s.color[3]] }),
                  mergeKey
                );
              }}
            />
          </PropertyRow>
          <PropertyRow label="Stop Alpha">
            <SliderInput
              value={activeStop.color[3]}
              min={0}
              max={1}
              step={0.01}
              precision={2}
              disabled={disabled}
              mergeKeyPrefix={`particle:${targetId}:stop-alpha:${safeIndex}`}
              ariaLabel="Gradient stop alpha"
              onChange={(nextAlpha, mergeKey) =>
                updateStopAt(
                  safeIndex,
                  (s) => ({ time: s.time, color: [s.color[0], s.color[1], s.color[2], nextAlpha] }),
                  mergeKey
                )
              }
            />
          </PropertyRow>
        </>
      )}
    </div>
  );
}
