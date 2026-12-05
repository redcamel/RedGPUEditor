import { ClipboardPaste, Copy, Link2, RotateCcw, Unlink2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT } from '../../../../editor/core/EditorEventBus';
import type { BatchTransformItem } from '../../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../../editor/core/commands/SetTransformCommand';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { PropertyRow } from '../../../components/PropertyRow';
import { isVec3Modified } from '../../../components/propertyResetUtils';
import { VectorInput } from '../../../components/VectorInput';
import { useEditorApp } from '../../../EditorAppContext';
import type { MixedFieldMap } from '../multiSelectUtils';
import styles from '../InspectorPanel.module.css';

let copiedTransformClipboard: TransformSnapshot | null = null;

function roundTransformVal(val: number): number {
  const rounded = Math.round(val * 1000) / 1000;
  return Number.isFinite(rounded) ? rounded : 0;
}

const IDENTITY_TRANSFORM: TransformSnapshot = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  rotationX: 0,
  rotationY: 0,
  rotationZ: 0,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
});

function matchesTransform(a: TransformSnapshot, b: TransformSnapshot): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.z === b.z &&
    a.rotationX === b.rotationX &&
    a.rotationY === b.rotationY &&
    a.rotationZ === b.rotationZ &&
    a.scaleX === b.scaleX &&
    a.scaleY === b.scaleY &&
    a.scaleZ === b.scaleZ
  );
}

interface InspectorTransformSectionProps {
  targetId: string;
  selectedIds: string[];
  transform: TransformSnapshot;
  mixedFields?: MixedFieldMap<TransformSnapshot>;
  isLocked: boolean;
  isGltfSubnode: boolean;
}

export function InspectorTransformSection({
  targetId,
  selectedIds,
  transform,
  mixedFields,
  isLocked,
  isGltfSubnode,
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
    const batchItems: BatchTransformItem[] = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: {
          ...itemCurrent,
          [key]: isScrubbing ? itemCurrent[key] + delta : nextValue,
        },
      });
    }

    app.applyBatchTransform(batchItems, mergeKey, 'inspector');
  };

  const toggleScaleLock = () => {
    const next = !scaleLocked;
    for (let i = 0; i < selectedIds.length; i += 1) {
      const m = app.idMap.getObject<RedGPU.Display.Mesh>(selectedIds[i]);
      if (m) {
        app.nodeMeta.setScaleLocked(m, next);
      }
    }
    scaleDragStartRef.current = null;
    setScaleLockTick((prev) => prev + 1);
    app.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'rename',
      targetId,
    });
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
    const batchItems: BatchTransformItem[] = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      const itemBaseline = dragSnapshots?.get(id) ?? itemCurrent;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: hasRatio
          ? {
              ...itemCurrent,
              scaleX: roundTransformVal(itemBaseline.scaleX * ratio),
              scaleY: roundTransformVal(itemBaseline.scaleY * ratio),
              scaleZ: roundTransformVal(itemBaseline.scaleZ * ratio),
            }
          : {
              ...itemCurrent,
              scaleX: roundTransformVal(itemBaseline.scaleX + delta),
              scaleY: roundTransformVal(itemBaseline.scaleY + delta),
              scaleZ: roundTransformVal(itemBaseline.scaleZ + delta),
            },
      });
    }

    if (batchItems.length > 0) {
      app.applyBatchTransform(batchItems, mergeKey, 'inspector');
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

    const batchItems: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: { ...pasted },
      });
    }
    if (batchItems.length > 0) {
      app.applyBatchTransform(batchItems, undefined, 'inspector');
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

    const batchItems: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      const itemTarget = app.isGltfSubnode(id)
        ? (app.getInitialGltfSubnodeTransform(id) ?? IDENTITY_TRANSFORM)
        : IDENTITY_TRANSFORM;
      if (
        !itemMesh ||
        !itemCurrent ||
        app.isNodeEffectivelyLocked(id) ||
        matchesTransform(itemCurrent, itemTarget)
      ) {
        continue;
      }
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: itemTarget,
      });
    }

    if (batchItems.length > 0) {
      app.applyBatchTransform(batchItems, undefined, 'inspector');
    }
  };

  const resetTransformGroup = (group: 'position' | 'rotation' | 'scale') => {
    if (isLocked) return;

    const buildNext = (current: TransformSnapshot, fallback: TransformSnapshot): TransformSnapshot => {
      if (group === 'position') {
        return { ...current, x: fallback.x, y: fallback.y, z: fallback.z };
      }
      if (group === 'rotation') {
        return {
          ...current,
          rotationX: fallback.rotationX,
          rotationY: fallback.rotationY,
          rotationZ: fallback.rotationZ,
        };
      }
      return {
        ...current,
        scaleX: fallback.scaleX,
        scaleY: fallback.scaleY,
        scaleZ: fallback.scaleZ,
      };
    };

    if (!isMultiSelect) {
      const current = app.getObjectTransform(targetId);
      const resetTarget = isGltfSubnode
        ? (app.getInitialGltfSubnodeTransform(targetId) ?? IDENTITY_TRANSFORM)
        : IDENTITY_TRANSFORM;
      if (!current) return;
      const next = buildNext(current, resetTarget);
      if (matchesTransform(current, next)) return;
      app.setObjectTransform(targetId, current, next, undefined, 'inspector');
      return;
    }

    const batchItems: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      const itemTarget = app.isGltfSubnode(id)
        ? (app.getInitialGltfSubnodeTransform(id) ?? IDENTITY_TRANSFORM)
        : IDENTITY_TRANSFORM;
      if (!itemMesh || !itemCurrent || app.isNodeEffectivelyLocked(id)) continue;
      const next = buildNext(itemCurrent, itemTarget);
      if (matchesTransform(itemCurrent, next)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next,
      });
    }

    if (batchItems.length > 0) {
      app.applyBatchTransform(batchItems, undefined, 'inspector');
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
        <>
          <button
            type="button"
            className={styles.sectionActionButton}
            data-testid="transform-copy-btn"
            title="Copy Transform"
            aria-label="Copy Transform"
            onClick={copyTransform}
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            className={styles.sectionActionButton}
            data-testid="transform-paste-btn"
            title="Paste Transform"
            aria-label="Paste Transform"
            disabled={isLocked || !hasCopiedTransform}
            onClick={pasteTransform}
          >
            <ClipboardPaste size={13} />
          </button>
          <button
            type="button"
            className={styles.sectionActionButton}
            data-testid="transform-reset-btn"
            title="Reset Transform (Pos 0, Rot 0, Scale 1)"
            aria-label="Reset Transform"
            disabled={isLocked}
            onClick={resetTransform}
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </>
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
      <PropertyRow
        label="Rotation"
        isModified={isRotationModified}
        resetDisabled={isLocked}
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
          disabled={isLocked}
          onChange={(axis, value, mergeKey) => {
            const field = axis === 'x' ? 'rotationX' : axis === 'y' ? 'rotationY' : 'rotationZ';
            updateTransformField(field, value, mergeKey);
          }}
        />
      </PropertyRow>
      <PropertyRow
        label="Scale"
        isModified={isScaleModified}
        resetDisabled={isLocked}
        onReset={() => resetTransformGroup('scale')}
        labelAction={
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
            title={scaleLocked ? 'Uniform Scale Lock (On)' : 'Uniform Scale Lock (Off)'}
            disabled={isLocked}
            onClick={toggleScaleLock}
          >
            {scaleLocked ? <Link2 size={13} /> : <Unlink2 size={13} />}
          </button>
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
          disabled={isLocked}
          onChange={updateScaleField}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}
