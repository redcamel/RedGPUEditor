import { useEffect, useRef } from 'react';
import { formatBytesToMB } from '../../../editor/core/RenderDiagnosticsTypes';
import { usePerformanceMetrics } from '../../hooks/useEditorState';
import styles from './ProfilerPanel.module.css';

export function ProfilerPanel() {
  const metrics = usePerformanceMetrics();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx2d.clearRect(0, 0, width, height);

    const computed = getComputedStyle(canvas);
    const barColor =
      computed.getPropertyValue('--ed-accent-secondary').trim() || '#38bdf8';
    const warnColor =
      computed.getPropertyValue('--ed-status-warn').trim() || '#f59e0b';
    const guideColor =
      computed.getPropertyValue('--ed-border-strong').trim() || '#64748b';

    const maxMs = 33.33;
    const ref16Y = height - (16.67 / maxMs) * height;
    ctx2d.strokeStyle = guideColor;
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    ctx2d.moveTo(0, ref16Y);
    ctx2d.lineTo(width, ref16Y);
    ctx2d.stroke();

    const samples = metrics.frameTimeHistory;
    if (samples.length === 0) return;

    const slotWidth = width / 60;
    const startOffset = 60 - samples.length;
    for (let i = 0; i < samples.length; i += 1) {
      const ms = Math.min(maxMs, Math.max(0, samples[i]));
      const barHeight = Math.max(1, (ms / maxMs) * height);
      ctx2d.fillStyle = ms > 16.67 ? warnColor : barColor;
      ctx2d.fillRect(
        (startOffset + i) * slotWidth,
        height - barHeight,
        Math.max(1, slotWidth - 1),
        barHeight
      );
    }
  }, [metrics]);

  const vramTotal = Math.max(1, metrics.vramTotalBytes);
  const vramRows: Array<{ label: string; bytes: number }> = [
    { label: 'Textures', bytes: metrics.vramBreakdown.texturesBytes },
    { label: 'Cube / HDR', bytes: metrics.vramBreakdown.cubeHdrBytes },
    { label: 'Geometry', bytes: metrics.vramBreakdown.geometryBytes },
    { label: 'Buffers', bytes: metrics.vramBreakdown.buffersBytes },
    { label: 'PostEffect', bytes: metrics.vramBreakdown.postEffectBytes },
  ];

  return (
    <div className={styles.root} data-testid="profiler-panel">
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>FPS</span>
          <span className={styles.kpiValue}>{metrics.fps}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Frame Time</span>
          <span className={styles.kpiValue}>{metrics.frameTimeMs.toFixed(1)} ms</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>CPU Record</span>
          <span className={styles.kpiValue}>{metrics.cpuRecordingMs.toFixed(2)} ms</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Draw Calls</span>
          <span className={styles.kpiValue}>{metrics.drawCalls}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Triangles</span>
          <span className={styles.kpiValue}>{metrics.triangles.toLocaleString()}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Objects</span>
          <span className={styles.kpiValue}>{metrics.objects}</span>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span>Frame Time History (60 frames)</span>
          <span>16.6 ms ref</span>
        </div>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          width={300}
          height={64}
          aria-label="Frame Time Graph"
        />
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span>GPU VRAM Breakdown</span>
          <span>{formatBytesToMB(metrics.vramTotalBytes)}</span>
        </div>
        {vramRows.map((row) => {
          const pct = Math.min(100, Math.round((row.bytes / vramTotal) * 100));
          return (
            <div key={row.label} className={styles.vramRow}>
              <span className={styles.vramLabel}>{row.label}</span>
              <div className={styles.vramTrack}>
                <div className={styles.vramFill} style={{ width: `${pct}%` }} />
              </div>
              <span className={styles.vramValue}>{formatBytesToMB(row.bytes)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
