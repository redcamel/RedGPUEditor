import { ClipboardPaste, Copy, Diamond, Link2, RotateCcw, Unlink2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { ANIMATION_PROPERTY } from '../../../../editor/core/AnimationTypes';
import type { TransformSnapshot } from '../../../../editor/core/commands/SetTransformCommand';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { EditorTooltip } from '../../../components/EditorTooltip';
import { PropertyRow } from '../../../components/PropertyRow';
import { isVec3Modified } from '../../../components/propertyResetUtils';
import { VectorInput } from '../../../components/VectorInput';
import { useEditorApp } from '../../../EditorAppContext';
import type { MixedFieldMap } from '../multiSelectUtils';
import styles from '../InspectorPanel.module.css';
import {
  IDENTITY_TRANSFORM,
  buildGroupResetTransform,
  computeUniformScaleSnapshot,
  matchesTransform,
  roundTransformVal,
  type TransformGroupKey,
} from './transformSectionUtils';

let copiedTransformClipboard: TransformSnapshot | null = null;

interface InspectorTransformSectionProps {
  targetId: string;
  selectedIds: string[];
  transform: TransformSnapshot;
  mixedFields?: MixedFieldMap<TransformSnapshot>;
  isLocked: boolean;
  isGltfSubnode: boolean;
  rotationDisabledReason?: string | null;
  scaleDisabledReason?: string | null;
  hideHeaderActions?: boolean;
  hideRotation?: boolean;
  hideScale?: boolean;
  derivedDirection?: { x: number; y: number; z: number } | null;
}

export function InspectorTransformSection({
  targetId,
  selectedIds,
  transform,
  mixedFields,
  isLocked,
  isGltfSubnode,
  rotationDisabledReason = null,
  scaleDisabledReason = null,
  hideHeaderActions = false,
  hideRotation = false,
  hideScale = false,
  derivedDirection = null,
}: InspectorTransformSectionProps) {
  const app = useEditorApp();
  const isMultiSelect = selectedIds.length > 1;
  const [, setScaleLockTick] = useState(0);
  const [hasCopiedTransform, setHasCopiedTransform] = useState<boolean>(
    () => copiedTransformClipboard !== null
  );
  const scaleDragStartRef = useRef<{
    mergeKey: string;
    snapshots: Map<string, TransformSnapshot>;
  } | null>(null);

  let scaleLocked = false;
  if (selectedIds.length > 0) {
    let lockedCount = 0;
    let validCount = 0;
    for (let i = 0; i < selectedIds.length; i += 1) {
      const m = app.idMap.getObject<RedGPU.Display.Mesh>(selectedIds[i]);
      if (!m) continue;
      validCount += 1;
      if (app.nodeMeta.isScaleLocked(m)) {
        lockedCount += 1;
      }
    }
    scaleLocked = validCount > 0 && lockedCount === validCount;
  }

  const updateTransformField = (
    key: keyof TransformSnapshot,
    nextValue: number,
    mergeKey?: string
  ) => {
    if (isLocked) return;

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      if (!current) return;
      const next = { ...current, [key]: nextValue };
      app.setObjectTransform(targetId, current, next, mergeKey, 'inspector');
      return;
    }

    const baseCurrent = app.getObjectTransform(targetId);
    if (!baseCurrent) return;
    const isScrubbing = Boolean(mergeKey);
    const delta = nextValue - baseCurrent[key];
    const updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }> = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemCurrent = app.getObjectTransform(id);
      if (!itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      updates.push({
        id,
        prev: itemCurrent,
        next: {
          ...itemCurrent,
          [key]: isScrubbing ? itemCurrent[key] + delta : nextValue,
        },
      });
    }

    app.applyBatchTransformUpdates(updates, mergeKey, 'inspector');
  };

  const toggleScaleLock = () => {
    app.setNodesScaleLocked(selectedIds, !scaleLocked);
    scaleDragStartRef.current = null;
    setScaleLockTick((prev) => prev + 1);
  };

  const updateScaleField = (axis: 'x' | 'y' | 'z', nextValue: number, mergeKey?: string) => {
    const key: 'scaleX' | 'scaleY' | 'scaleZ' =
      axis === 'x' ? 'scaleX' : axis === 'y' ? 'scaleY' : 'scaleZ';
    if (!scaleLocked) {
      scaleDragStartRef.current = null;
      updateTransformField(key, nextValue, mergeKey);
      return;
    }
    if (isLocked) return;

    // Capture drag-start baseline once per scrub session to avoid cumulative rounding drift
    let dragSnapshots: Map<string, TransformSnapshot> | null = null;
    if (mergeKey) {
      if (scaleDragStartRef.current?.mergeKey === mergeKey) {
        dragSnapshots = scaleDragStartRef.current.snapshots;
      } else {
        dragSnapshots = new Map<string, TransformSnapshot>();
        for (let i = 0; i < selectedIds.length; i += 1) {
          const id = selectedIds[i];
          const tf = app.getObjectTransform(id);
          if (tf) dragSnapshots.set(id, tf);
        }
        scaleDragStartRef.current = { mergeKey, snapshots: dragSnapshots };
      }
    } else {
      scaleDragStartRef.current = null;
    }

    const applyUniformFrom = (
      baseline: TransformSnapshot,
      current: TransformSnapshot
    ): TransformSnapshot => {
      const baseAxis = baseline[key];
      if (Math.abs(baseAxis) > 1e-5) {
        const ratio = nextValue / baseAxis;
        return {
          ...current,
          scaleX: key === 'scaleX' ? nextValue : roundTransformVal(baseline.scaleX * ratio),
          scaleY: key === 'scaleY' ? nextValue : roundTransformVal(baseline.scaleY * ratio),
          scaleZ: key === 'scaleZ' ? nextValue : roundTransformVal(baseline.scaleZ * ratio),
        };
      }
      return {
        ...current,
        scaleX: nextValue,
        scaleY: nextValue,
        scaleZ: nextValue,
      };
    };

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      if (!current) return;
      const baseline = dragSnapshots?.get(targetId) ?? current;
      app.setObjectTransform(
        targetId,
        current,
        applyUniformFrom(baseline, current),
        mergeKey,
        'inspector'
      );
      return;
    }

    const baseCurrent = dragSnapshots?.get(targetId) ?? app.getObjectTransform(targetId);
    if (!baseCurrent) return;
    const prevBase = baseCurrent[key];
    const hasRatio = Math.abs(prevBase) > 1e-5;
    const ratio = hasRatio ? nextValue / prevBase : 1;
    const delta = nextValue - prevBase;
    const updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }> = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemCurrent = app.getObjectTransform(id);
      if (!itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      const itemBaseline = dragSnapshots?.get(id) ?? itemCurrent;
      updates.push({
        id,
        prev: itemCurrent,
        next: computeUniformScaleSnapshot(itemCurrent, itemBaseline, hasRatio, ratio, delta),
      });
    }

    if (updates.length > 0) {
      app.applyBatchTransformUpdates(updates, mergeKey, 'inspector');
    }
  };

  const copyTransform = () => {
    const current = app.getObjectTransform(targetId);
    if (!current) return;
    copiedTransformClipboard = { ...current };
    setHasCopiedTransform(true);
  };

  const pasteTransform = () => {
    if (isLocked || !copiedTransformClipboard) return;
    const pasted = { ...copiedTransformClipboard };

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      if (!current) return;
      app.setObjectTransform(targetId, current, pasted, undefined, 'inspector');
      return;
    }

    const updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }> = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemCurrent = app.getObjectTransform(id);
      if (!itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      updates.push({
        id,
        prev: itemCurrent,
        next: { ...pasted },
      });
    }
    if (updates.length > 0) {
      app.applyBatchTransformUpdates(updates, undefined, 'inspector');
    }
  };

  const resetTransform = () => {
    if (isLocked) return;

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      const resetTarget = isGltfSubnode
        ? (app.getInitialGltfSubnodeTransform(targetId) ?? IDENTITY_TRANSFORM)
        : IDENTITY_TRANSFORM;
      if (!current || matchesTransform(current, resetTarget)) return;
      app.setObjectTransform(targetId, current, resetTarget, undefined, 'inspector');
      return;
    }

    const updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }> = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemCurrent = app.getObjectTransform(id);
      const itemTarget = app.isGltfSubnode(id)
        ? (app.getInitialGltfSubnodeTransform(id) ?? IDENTITY_TRANSFORM)
        : IDENTITY_TRANSFORM;
      if (!itemCurrent || app.isNodeEffectivelyLocked(id) || matchesTransform(itemCurrent, itemTarget)) {
        continue;
      }
      updates.push({
        id,
        prev: itemCurrent,
        next: itemTarget,
      });
    }

    if (updates.length > 0) {
      app.applyBatchTransformUpdates(updates, undefined, 'inspector');
    }
  };

  const resetTransformGroup = (group: TransformGroupKey) => {
    if (isLocked) return;

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      const resetTarget = isGltfSubnode
        ? (app.getInitialGltfSubnodeTransform(targetId) ?? IDENTITY_TRANSFORM)
        : IDENTITY_TRANSFORM;
      if (!current) return;
      const next = buildGroupResetTransform(current, resetTarget, group);
      if (matchesTransform(current, next)) return;
      app.setObjectTransform(targetId, current, next, undefined, 'inspector');
      return;
    }

    const updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }> = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemCurrent = app.getObjectTransform(id);
      const itemTarget = app.isGltfSubnode(id)
        ? (app.getInitialGltfSubnodeTransform(id) ?? IDENTITY_TRANSFORM)
        : IDENTITY_TRANSFORM;
      if (!itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      const next = buildGroupResetTransform(itemCurrent, itemTarget, group);
      if (matchesTransform(itemCurrent, next)) continue;
      updates.push({
        id,
        prev: itemCurrent,
        next,
      });
    }

    if (updates.length > 0) {
      app.applyBatchTransformUpdates(updates, undefined, 'inspector');
    }
  };

  const defaultTransform = isGltfSubnode
    ? (app.getInitialGltfSubnodeTransform(targetId) ?? IDENTITY_TRANSFORM)
    : IDENTITY_TRANSFORM;
  const isPositionModified =
    Boolean(mixedFields?.x || mixedFields?.y || mixedFields?.z) ||
    isVec3Modified(
      transform.x,
      transform.y,
      transform.z,
      defaultTransform.x,
      defaultTransform.y,
      defaultTransform.z
    );
  const isRotationModified =
    Boolean(mixedFields?.rotationX || mixedFields?.rotationY || mixedFields?.rotationZ) ||
    isVec3Modified(
      transform.rotationX,
      transform.rotationY,
      transform.rotationZ,
      defaultTransform.rotationX,
      defaultTransform.rotationY,
      defaultTransform.rotationZ
    );
  const isScaleModified =
    Boolean(mixedFields?.scaleX || mixedFields?.scaleY || mixedFields?.scaleZ) ||
    isVec3Modified(
      transform.scaleX,
      transform.scaleY,
      transform.scaleZ,
      defaultTransform.scaleX,
      defaultTransform.scaleY,
      defaultTransform.scaleZ
    );

  return (
    <CollapsibleSection
      title="Transform"
      defaultOpen={true}
      headerActions={
        hideHeaderActions ? undefined : (
          <>
            {!isMultiSelect ? (
              <EditorTooltip content="Set Transform Keyframes at Current Timeline Time">
                <button
                  type="button"
                  className={styles.sectionActionButton}
                  data-testid="transform-keyframe-btn"
                  aria-label="Keyframe Transform"
                  onClick={() => {
                    const t = app.timeline.currentTime;
                    app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.POS_X, t);
                    app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.POS_Y, t);
                    app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.POS_Z, t);
                    if (!hideRotation) {
                      app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.ROT_X, t);
                      app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.ROT_Y, t);
                      app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.ROT_Z, t);
                    }
                    if (!hideScale) {
                      app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.SCALE_X, t);
                      app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.SCALE_Y, t);
                      app.timeline.upsertKeyframe(targetId, ANIMATION_PROPERTY.SCALE_Z, t);
                    }
                    app.notify('info', `Keyframed Transform @ ${t.toFixed(2)}s`, 'Timeline');
                  }}
                >
                  <Diamond size={11} />
                </button>
              </EditorTooltip>
            ) : null}
            <EditorTooltip content="Copy Transform">
              <button
                type="button"
                className={styles.sectionActionButton}
                data-testid="transform-copy-btn"
                aria-label="Copy Transform"
                onClick={copyTransform}
              >
                <Copy size={13} />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Paste Transform">
              <button
                type="button"
                className={styles.sectionActionButton}
                data-testid="transform-paste-btn"
                aria-label="Paste Transform"
                disabled={isLocked || !hasCopiedTransform}
                onClick={pasteTransform}
              >
                <ClipboardPaste size={13} />
              </button>
            </EditorTooltip>
            <button
              type="button"
              className={styles.sectionActionButton}
              data-testid="transform-reset-btn"
              aria-label="Reset Transform"
              disabled={isLocked}
              onClick={resetTransform}
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          </>
        )
      }
    >
      <PropertyRow
        label="Position"
        isModified={isPositionModified}
        resetDisabled={isLocked}
        onReset={() => resetTransformGroup('position')}
      >
        <VectorInput
          x={transform.x}
          y={transform.y}
          z={transform.z}
          mixedX={Boolean(mixedFields?.x)}
          mixedY={Boolean(mixedFields?.y)}
          mixedZ={Boolean(mixedFields?.z)}
          step={0.1}
          disabled={isLocked}
          onChange={(axis, value, mergeKey) => updateTransformField(axis, value, mergeKey)}
        />
      </PropertyRow>
      {!hideRotation ? (
        <PropertyRow
          label="Rotation"
          isModified={isRotationModified}
          resetDisabled={isLocked || Boolean(rotationDisabledReason)}
          disabledReason={rotationDisabledReason}
          onReset={() => resetTransformGroup('rotation')}
        >
          <VectorInput
            x={transform.rotationX}
            y={transform.rotationY}
            z={transform.rotationZ}
            mixedX={Boolean(mixedFields?.rotationX)}
            mixedY={Boolean(mixedFields?.rotationY)}
            mixedZ={Boolean(mixedFields?.rotationZ)}
            step={1}
            disabled={isLocked || Boolean(rotationDisabledReason)}
            onChange={(axis, value, mergeKey) => {
              const field = axis === 'x' ? 'rotationX' : axis === 'y' ? 'rotationY' : 'rotationZ';
              updateTransformField(field, value, mergeKey);
            }}
          />
        </PropertyRow>
      ) : null}
      {derivedDirection ? (
        <PropertyRow label="Direction">
          <div className={styles.derivedVecGrid}>
            <div className={styles.derivedVecCell}>
              <span className={`${styles.derivedVecBadge} ${styles.derivedVecBadgeX}`}>X</span>
              <span className={styles.derivedVecValue}>{derivedDirection.x.toFixed(3)}</span>
            </div>
            <div className={styles.derivedVecCell}>
              <span className={`${styles.derivedVecBadge} ${styles.derivedVecBadgeY}`}>Y</span>
              <span className={styles.derivedVecValue}>{derivedDirection.y.toFixed(3)}</span>
            </div>
            <div className={styles.derivedVecCell}>
              <span className={`${styles.derivedVecBadge} ${styles.derivedVecBadgeZ}`}>Z</span>
              <span className={styles.derivedVecValue}>{derivedDirection.z.toFixed(3)}</span>
            </div>
          </div>
        </PropertyRow>
      ) : null}
      {!hideScale ? (
        <PropertyRow
          label="Scale"
          isModified={isScaleModified}
          resetDisabled={isLocked || Boolean(scaleDisabledReason)}
          disabledReason={scaleDisabledReason}
          onReset={() => resetTransformGroup('scale')}
          labelAction={
            <EditorTooltip
              content={scaleLocked ? 'Uniform Scale Lock (On)' : 'Uniform Scale Lock (Off)'}
            >
              <button
                type="button"
                className={
                  scaleLocked
                    ? `${styles.scaleLockButton} ${styles.scaleLockButtonActive}`
                    : styles.scaleLockButton
                }
                data-testid="transform-scale-lock-btn"
                aria-label="Toggle Uniform Scale Lock"
                aria-pressed={scaleLocked}
                disabled={isLocked || Boolean(scaleDisabledReason)}
                onClick={toggleScaleLock}
              >
                {scaleLocked ? <Link2 size={13} /> : <Unlink2 size={13} />}
              </button>
            </EditorTooltip>
          }
        >
          <VectorInput
            x={transform.scaleX}
            y={transform.scaleY}
            z={transform.scaleZ}
            mixedX={Boolean(mixedFields?.scaleX)}
            mixedY={Boolean(mixedFields?.scaleY)}
            mixedZ={Boolean(mixedFields?.scaleZ)}
            step={0.05}
            disabled={isLocked || Boolean(scaleDisabledReason)}
            onChange={updateScaleField}
          />
        </PropertyRow>
      ) : null}
    </CollapsibleSection>
  );
}
