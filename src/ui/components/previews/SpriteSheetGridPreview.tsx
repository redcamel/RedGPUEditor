import { sanitizeSpriteSheetGrid } from '../../../editor/core/RuntimeSimulationTypes';
import styles from './SpriteSheetGridPreview.module.css';

export interface SpriteSheetGridPreviewProps {
  imageUrl: string;
  segmentW: number;
  segmentH: number;
  startIndex: number;
  endIndex: number;
  disabled?: boolean;
  onSelectStartIndex?: (index: number) => void;
  onSelectEndIndex?: (index: number) => void;
}

export function SpriteSheetGridPreview({
  imageUrl,
  segmentW,
  segmentH,
  startIndex,
  endIndex,
  disabled = false,
  onSelectStartIndex,
  onSelectEndIndex,
}: SpriteSheetGridPreviewProps) {
  const grid = sanitizeSpriteSheetGrid(segmentW, segmentH, startIndex, endIndex);
  const cols = grid.segmentW;
  const rows = grid.segmentH;
  const maxCells = cols * rows;
  const cellW = 100 / cols;
  const cellH = 100 / rows;

  const startCol = grid.startIndex % cols;
  const startRow = Math.floor(grid.startIndex / cols);
  const endCol = grid.endIndex % cols;
  const endRow = Math.floor(grid.endIndex / cols);
  const rangeMin = Math.min(grid.startIndex, grid.endIndex);
  const rangeMax = Math.max(grid.startIndex, grid.endIndex);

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
    outsideRange: boolean;
  }> = [];
  for (let idx = 0; idx < maxCells; idx += 1) {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    cells.push({
      index: idx,
      x: col * cellW,
      y: row * cellH,
      outsideRange: idx < rangeMin || idx > rangeMax,
    });
  }

  const canPickStart = !disabled && Boolean(onSelectStartIndex);
  const canPickEnd = !disabled && Boolean(onSelectEndIndex);
  const canPickCell = canPickStart || canPickEnd;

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
            aria-label={`Sprite sheet ${cols} by ${rows} grid, range ${grid.startIndex} to ${grid.endIndex}`}
          >
          {cells.map((cell) => (
            <rect
              key={`cell-${cell.index}`}
              x={cell.x}
              y={cell.y}
              width={cellW}
              height={cellH}
              className={
                cell.outsideRange
                  ? `${canPickCell ? styles.cellInteractive : styles.cellDisabled} ${styles.outsideRangeCell}`
                  : canPickCell
                    ? styles.cellInteractive
                    : styles.cellDisabled
              }
              data-outside-range={cell.outsideRange ? 'true' : undefined}
              onClick={
                canPickCell
                  ? (event) => {
                      if (event.shiftKey && onSelectEndIndex) {
                        onSelectEndIndex(cell.index);
                      } else if (onSelectStartIndex) {
                        onSelectStartIndex(cell.index);
                      }
                    }
                  : undefined
              }
              onContextMenu={
                canPickEnd && onSelectEndIndex
                  ? (event) => {
                      event.preventDefault();
                      onSelectEndIndex(cell.index);
                    }
                  : undefined
              }
            >
              <title>
                {canPickEnd
                  ? `Frame #${cell.index} (Click: Start, Shift+Click / Right-Click: End)`
                  : `Frame #${cell.index}`}
              </title>
            </rect>
          ))}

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

          {grid.endIndex !== grid.startIndex ? (
            <rect
              x={endCol * cellW}
              y={endRow * cellH}
              width={cellW}
              height={cellH}
              className={styles.endCell}
              data-testid="sprite-sheet-end-cell"
            />
          ) : null}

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
          {grid.endIndex !== grid.startIndex ? (
            <span
              className={styles.endDot}
              style={{
                left: `${(endCol + 1) * cellW}%`,
                top: `${(endRow + 1) * cellH}%`,
              }}
              data-testid="sprite-sheet-end-dot"
              aria-hidden="true"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
