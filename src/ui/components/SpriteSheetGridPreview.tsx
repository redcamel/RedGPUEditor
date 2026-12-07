import { sanitizeSpriteSheetGrid } from '../../editor/core/RuntimeSimulationTypes';
import styles from './SpriteSheetGridPreview.module.css';

export interface SpriteSheetGridPreviewProps {
  imageUrl: string;
  segmentW: number;
  segmentH: number;
  totalFrame: number;
  startIndex: number;
  playbackState?: 'play' | 'pause' | 'stop' | null;
  disabled?: boolean;
  onSelectStartIndex?: (index: number) => void;
}

export function SpriteSheetGridPreview({
  imageUrl,
  segmentW,
  segmentH,
  totalFrame,
  startIndex,
  playbackState = null,
  disabled = false,
  onSelectStartIndex,
}: SpriteSheetGridPreviewProps) {
  const grid = sanitizeSpriteSheetGrid(segmentW, segmentH, totalFrame, startIndex);
  const cols = grid.segmentW;
  const rows = grid.segmentH;
  const maxCells = cols * rows;
  const cellW = 100 / cols;
  const cellH = 100 / rows;

  const startCol = grid.startIndex % cols;
  const startRow = Math.floor(grid.startIndex / cols);

  const verticalLines: number[] = [];
  for (let c = 1; c < cols; c += 1) {
    verticalLines.push(c * cellW);
  }
  const horizontalLines: number[] = [];
  for (let r = 1; r < rows; r += 1) {
    horizontalLines.push(r * cellH);
  }

  const cells: Array<{
    index: number;
    x: number;
    y: number;
    inactive: boolean;
  }> = [];
  for (let idx = 0; idx < maxCells; idx += 1) {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    cells.push({
      index: idx,
      x: col * cellW,
      y: row * cellH,
      inactive: idx >= grid.totalFrame,
    });
  }

  const canPickCell = !disabled && Boolean(onSelectStartIndex);

  return (
    <div className={styles.container} data-testid="sprite-sheet-grid-preview">
      <div className={styles.stage}>
        <div className={styles.imageBox}>
          <img
            src={imageUrl}
            alt="Sprite sheet grid preview"
            className={styles.image}
            draggable={false}
          />
          <svg
            className={styles.overlay}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-label={`Sprite sheet ${cols} by ${rows} grid, ${grid.totalFrame} frames, start frame ${grid.startIndex}`}
          >
          {cells.map((cell) =>
            cell.inactive ? (
              <rect
                key={`inactive-${cell.index}`}
                x={cell.x}
                y={cell.y}
                width={cellW}
                height={cellH}
                className={styles.inactiveCell}
              />
            ) : (
              <rect
                key={`cell-${cell.index}`}
                x={cell.x}
                y={cell.y}
                width={cellW}
                height={cellH}
                fill="transparent"
                className={canPickCell ? styles.cellInteractive : styles.cellDisabled}
                onClick={
                  canPickCell && onSelectStartIndex
                    ? () => onSelectStartIndex(cell.index)
                    : undefined
                }
              >
                <title>{`Frame #${cell.index}`}</title>
              </rect>
            )
          )}

          {verticalLines.map((x, idx) => (
            <line
              key={`v-${idx}`}
              x1={x}
              y1={0}
              x2={x}
              y2={100}
              className={styles.gridLine}
            />
          ))}

          {horizontalLines.map((y, idx) => (
            <line
              key={`h-${idx}`}
              x1={0}
              y1={y}
              x2={100}
              y2={y}
              className={styles.gridLine}
            />
          ))}

          <rect
            x={startCol * cellW}
            y={startRow * cellH}
            width={cellW}
            height={cellH}
            className={styles.startCell}
            data-testid="sprite-sheet-start-cell"
          />
        </svg>
          <span
            className={styles.startDot}
            style={{
              left: `${startCol * cellW}%`,
              top: `${startRow * cellH}%`,
            }}
            data-testid="sprite-sheet-start-dot"
            aria-hidden="true"
          />
        </div>
      </div>

      <div className={styles.metaRow}>
        <span className={styles.metaStats}>
          <span>{`${cols}×${rows}`}</span>
          <span>{`${grid.totalFrame}/${maxCells} frames`}</span>
          <span className={styles.startLegend}>
            <span className={styles.startLegendDot} aria-hidden="true" />
            <span>{`Start #${grid.startIndex}`}</span>
          </span>
        </span>
        {playbackState ? (
          <span
            className={
              playbackState === 'play' ? `${styles.badge} ${styles.badgePlay}` : styles.badge
            }
            data-testid="sprite-sheet-playback-badge"
          >
            {playbackState}
          </span>
        ) : null}
      </div>
    </div>
  );
}
