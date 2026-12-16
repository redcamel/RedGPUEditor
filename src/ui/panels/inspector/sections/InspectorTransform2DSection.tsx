import {
  UI_ANCHOR_2D,
  convertAnchorPreservingPosition2D,
  createDefaultTransform2DSnapshot,
  type Transform2DSnapshot,
  type UIAnchor2D,
} from '../../../../editor/core/UI2DTypes';
import { useEditorApp } from '../../../EditorAppContext';
import { CollapsibleSection } from '../../../components/inputs/CollapsibleSection';
import { NumberScrubber } from '../../../components/inputs/NumberScrubber';
import { PropertyDivider } from '../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../components/inputs/propertyResetUtils';
import styles from './InspectorUI2DSection.module.css';

const DEFAULT_TR2D = Object.freeze(createDefaultTransform2DSnapshot());

const ANCHOR_CELLS: Array<{ value: UIAnchor2D; label: string }> = [
  { value: UI_ANCHOR_2D.TOP_LEFT, label: 'Top Left' },
  { value: UI_ANCHOR_2D.TOP_CENTER, label: 'Top Center' },
  { value: UI_ANCHOR_2D.TOP_RIGHT, label: 'Top Right' },
  { value: UI_ANCHOR_2D.MIDDLE_LEFT, label: 'Middle Left' },
  { value: UI_ANCHOR_2D.CENTER, label: 'Center' },
  { value: UI_ANCHOR_2D.MIDDLE_RIGHT, label: 'Middle Right' },
  { value: UI_ANCHOR_2D.BOTTOM_LEFT, label: 'Bottom Left' },
  { value: UI_ANCHOR_2D.BOTTOM_CENTER, label: 'Bottom Center' },
  { value: UI_ANCHOR_2D.BOTTOM_RIGHT, label: 'Bottom Right' },
];

export interface InspectorTransform2DSectionProps {
  targetId: string;
  transform2D: Transform2DSnapshot;
  isRoot: boolean;
  isLocked: boolean;
  onUpdateTransform2D: (patch: Partial<Transform2DSnapshot>, mergeKey?: string) => void;
}

export function InspectorTransform2DSection({
  targetId,
  transform2D,
  isRoot,
  isLocked,
  onUpdateTransform2D,
}: InspectorTransform2DSectionProps) {
  const app = useEditorApp();
  const activeAnchorLabel =
    ANCHOR_CELLS.find((c) => c.value === transform2D.anchor)?.label ?? 'Center';

  const handleSelectAnchor = (nextAnchor: UIAnchor2D) => {
    if (isLocked || nextAnchor === transform2D.anchor) return;
    const vw = app.viewport.ui2d.viewportWidth;
    const vh = app.viewport.ui2d.viewportHeight;
    const converted = convertAnchorPreservingPosition2D(transform2D, nextAnchor, vw, vh);
    onUpdateTransform2D({
      anchor: converted.anchor,
      offsetX: converted.offsetX,
      offsetY: converted.offsetY,
    });
  };

  return (
    <>
      {isRoot ? (
        <CollapsibleSection
          storageKey="inspector.ui2d.screenPin"
          title="Screen Pin"
          defaultOpen
          badge={<span className={styles.sectionBadge}>{activeAnchorLabel}</span>}
        >
          <div className={styles.anchorRow}>
            <div className={styles.anchorGrid} role="radiogroup" aria-label="2D UI Screen Pin">
              {ANCHOR_CELLS.map((cell) => {
                const active = transform2D.anchor === cell.value;
                return (
                  <button
                    key={cell.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`Pin to ${cell.label}`}
                    title={`Pin to ${cell.label}`}
                    disabled={isLocked}
                    className={
                      active
                        ? `${styles.anchorCell} ${styles.anchorCellActive}`
                        : styles.anchorCell
                    }
                    onClick={() => handleSelectAnchor(cell.value)}
                  >
                    <span className={styles.anchorDot} />
                  </button>
                );
              })}
            </div>
          </div>

          <PropertyRow
            label="Offset"
            isModified={
              isNumberModified(transform2D.offsetX, DEFAULT_TR2D.offsetX) ||
              isNumberModified(transform2D.offsetY, DEFAULT_TR2D.offsetY)
            }
            onReset={() => onUpdateTransform2D({ offsetX: 0, offsetY: 0 })}
          >
            <div className={styles.dualRow}>
              <NumberScrubber
                label="X"
                unit="px"
                value={transform2D.offsetX}
                step={1}
                disabled={isLocked}
                onChange={(offsetX, mergeKey) =>
                  onUpdateTransform2D(
                    { offsetX },
                    mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined
                  )
                }
              />
              <NumberScrubber
                label="Y"
                unit="px"
                value={transform2D.offsetY}
                step={1}
                disabled={isLocked}
                onChange={(offsetY, mergeKey) =>
                  onUpdateTransform2D(
                    { offsetY },
                    mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined
                  )
                }
              />
            </div>
          </PropertyRow>
        </CollapsibleSection>
      ) : null}

      <CollapsibleSection
        storageKey="inspector.ui2d.transform"
        title="2D Transform"
        defaultOpen
        badge={isRoot ? undefined : <span className={styles.sectionBadge}>Local</span>}
      >
        {!isRoot ? (
          <PropertyRow
            label="Position"
            isModified={
              isNumberModified(transform2D.offsetX, DEFAULT_TR2D.offsetX) ||
              isNumberModified(transform2D.offsetY, DEFAULT_TR2D.offsetY)
            }
            onReset={() => onUpdateTransform2D({ offsetX: 0, offsetY: 0 })}
          >
            <div className={styles.dualRow}>
              <NumberScrubber
                label="X"
                unit="px"
                value={transform2D.offsetX}
                step={1}
                disabled={isLocked}
                onChange={(offsetX, mergeKey) =>
                  onUpdateTransform2D(
                    { offsetX },
                    mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined
                  )
                }
              />
              <NumberScrubber
                label="Y"
                unit="px"
                value={transform2D.offsetY}
                step={1}
                disabled={isLocked}
                onChange={(offsetY, mergeKey) =>
                  onUpdateTransform2D(
                    { offsetY },
                    mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined
                  )
                }
              />
            </div>
          </PropertyRow>
        ) : null}

        <PropertyRow
          label="Rotation"
          isModified={isNumberModified(transform2D.rotation, DEFAULT_TR2D.rotation)}
          onReset={() => onUpdateTransform2D({ rotation: 0 })}
        >
          <NumberScrubber
            label="Z"
            unit="°"
            value={transform2D.rotation}
            step={1}
            disabled={isLocked}
            onChange={(rotation, mergeKey) =>
              onUpdateTransform2D({ rotation }, mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined)
            }
          />
        </PropertyRow>

        <PropertyRow
          label="Scale"
          isModified={
            isNumberModified(transform2D.scaleX, DEFAULT_TR2D.scaleX) ||
            isNumberModified(transform2D.scaleY, DEFAULT_TR2D.scaleY)
          }
          onReset={() => onUpdateTransform2D({ scaleX: 1, scaleY: 1 })}
        >
          <div className={styles.dualRow}>
            <NumberScrubber
              label="X"
              value={transform2D.scaleX}
              step={0.05}
              min={0.01}
              disabled={isLocked}
              onChange={(scaleX, mergeKey) =>
                onUpdateTransform2D({ scaleX }, mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined)
              }
            />
            <NumberScrubber
              label="Y"
              value={transform2D.scaleY}
              step={0.05}
              min={0.01}
              disabled={isLocked}
              onChange={(scaleY, mergeKey) =>
                onUpdateTransform2D({ scaleY }, mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined)
              }
            />
          </div>
        </PropertyRow>

        <PropertyDivider />

        <PropertyRow
          label="Pivot"
          isModified={
            isNumberModified(transform2D.pivotX, DEFAULT_TR2D.pivotX) ||
            isNumberModified(transform2D.pivotY, DEFAULT_TR2D.pivotY)
          }
          onReset={() => onUpdateTransform2D({ pivotX: 0, pivotY: 0 })}
        >
          <div className={styles.dualRow}>
            <NumberScrubber
              label="X"
              unit="px"
              value={transform2D.pivotX}
              step={1}
              disabled={isLocked}
              onChange={(pivotX, mergeKey) =>
                onUpdateTransform2D({ pivotX }, mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined)
              }
            />
            <NumberScrubber
              label="Y"
              unit="px"
              value={transform2D.pivotY}
              step={1}
              disabled={isLocked}
              onChange={(pivotY, mergeKey) =>
                onUpdateTransform2D({ pivotY }, mergeKey ? `ui2d:${targetId}:${mergeKey}` : undefined)
              }
            />
          </div>
        </PropertyRow>
      </CollapsibleSection>
    </>
  );
}
