import { ClipboardPaste, Copy, Link2, RotateCcw, Unlink2 } from 'lucide-react';
import { useState } from 'react';
import type * as RedGPU from 'redgpu';
import type { BatchTransformItem } from '../../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../../editor/core/commands/SetTransformCommand';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { PropertyRow } from '../../../components/PropertyRow';
import { VectorInput } from '../../../components/VectorInput';
import { useEditorApp } from '../../../EditorAppContext';
import styles from '../InspectorPanel.module.css';

const SCALE_LOCK_STORAGE_KEY = 'redgpu-editor-ui-scale-lock';
let copiedTransformClipboard: TransformSnapshot | null = null;

function readSavedScaleLock(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SCALE_LOCK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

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
  isLocked: boolean;
  isGltfSubnode: boolean;
}

export function InspectorTransformSection({
  targetId,
  selectedIds,
  transform,
  isLocked,
  isGltfSubnode,
}: InspectorTransformSectionProps) {
  const app = useEditorApp();
  const isMultiSelect = selectedIds.length > 1;
  const [scaleLocked, setScaleLocked] = useState<boolean>(() => readSavedScaleLock());
  const [hasCopiedTransform, setHasCopiedTransform] = useState<boolean>(
    () => copiedTransformClipboard !== null
  );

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
    const delta = nextValue - baseCurrent[key];
    const batchItems: BatchTransformItem[] = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const itemMesh = app.idMap.getObject<RedGPU.Display.Mesh>(id);
      const itemCurrent = app.getObjectTransform(id);
      if (!itemMesh || !itemCurrent || app.nodeMeta.isLocked(itemMesh)) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: { ...itemCurrent, [key]: itemCurrent[key] + delta },
      });
    }

    app.applyBatchTransform(batchItems, mergeKey, 'inspector');
  };

  const toggleScaleLock = () => {
    setScaleLocked((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SCALE_LOCK_STORAGE_KEY, next ? '1' : '0');
        } catch {
          // Ignore storage write errors.
        }
      }
      return next;
    });
  };

  const updateScaleField = (axis: 'x' | 'y' | 'z', nextValue: number, mergeKey?: string) => {
    const key: 'scaleX' | 'scaleY' | 'scaleZ' =
      axis === 'x' ? 'scaleX' : axis === 'y' ? 'scaleY' : 'scaleZ';
    if (!scaleLocked) {
      updateTransformField(key, nextValue, mergeKey);
      return;
    }
    if (isLocked) return;

    const applyUniform = (current: TransformSnapshot): TransformSnapshot => {
      const prevAxis = current[key];
      if (Math.abs(prevAxis) > 1e-5) {
        const ratio = nextValue / prevAxis;
        return {
          ...current,
          scaleX: key === 'scaleX' ? nextValue : roundTransformVal(current.scaleX * ratio),
          scaleY: key === 'scaleY' ? nextValue : roundTransformVal(current.scaleY * ratio),
          scaleZ: key === 'scaleZ' ? nextValue : roundTransformVal(current.scaleZ * ratio),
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
      app.setObjectTransform(targetId, current, applyUniform(current), mergeKey, 'inspector');
      return;
    }

    const baseCurrent = app.getObjectTransform(targetId);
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
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: hasRatio
          ? {
              ...itemCurrent,
              scaleX: roundTransformVal(itemCurrent.scaleX * ratio),
              scaleY: roundTransformVal(itemCurrent.scaleY * ratio),
              scaleZ: roundTransformVal(itemCurrent.scaleZ * ratio),
            }
          : {
              ...itemCurrent,
              scaleX: roundTransformVal(itemCurrent.scaleX + delta),
              scaleY: roundTransformVal(itemCurrent.scaleY + delta),
              scaleZ: roundTransformVal(itemCurrent.scaleZ + delta),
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
      <PropertyRow label="Position">
        <VectorInput
          x={transform.x}
          y={transform.y}
          z={transform.z}
          step={0.1}
          disabled={isLocked}
          onChange={(axis, value, mergeKey) => updateTransformField(axis, value, mergeKey)}
        />
      </PropertyRow>
      <PropertyRow label="Rotation">
        <VectorInput
          x={transform.rotationX}
          y={transform.rotationY}
          z={transform.rotationZ}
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
          step={0.05}
          disabled={isLocked}
          onChange={updateScaleField}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}
