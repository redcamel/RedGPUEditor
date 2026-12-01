import type * as RedGPU from 'redgpu';
import type { BatchTransformItem } from '../../../editor/core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';
import { PropertyRow } from '../../components/PropertyRow';
import { VectorInput } from '../../components/VectorInput';
import { useEditorApp } from '../../EditorAppContext';
import { usePropertyRevision, useSelectedIds } from '../../hooks/useEditorState';
import styles from './InspectorPanel.module.css';

export function InspectorPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const targetId = selectedIds.length > 0 ? selectedIds[0] : null;
  usePropertyRevision(targetId);

  if (!targetId) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Select an object in the Viewport or Hierarchy.</div>
      </div>
    );
  }

  const mesh = app.idMap.getObject<RedGPU.Display.Mesh>(targetId);
  const transform = app.getObjectTransform(targetId);
  if (!mesh || !transform) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>Selected object is no longer in the scene.</div>
      </div>
    );
  }

  const isMultiSelect = selectedIds.length > 1;

  const updateTransformField = (
    key: keyof TransformSnapshot,
    nextValue: number,
    mergeKey?: string
  ) => {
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
      if (!itemMesh || !itemCurrent) continue;
      batchItems.push({
        target: itemMesh as unknown as TransformSnapshot,
        targetId: id,
        prev: itemCurrent,
        next: { ...itemCurrent, [key]: itemCurrent[key] + delta },
      });
    }

    app.applyBatchTransform(batchItems, mergeKey, 'inspector');
  };

  return (
    <div className={styles.panel}>
      <div className={styles.sectionHeader}>
        {isMultiSelect ? `Selection (${selectedIds.length} objects)` : 'Object'}
      </div>
      <div className={styles.sectionBody}>
        <PropertyRow label="Name">
          <div className={styles.nameDisplay}>
            {isMultiSelect
              ? `${selectedIds.length} objects selected`
              : mesh.name || targetId.slice(0, 8)}
          </div>
        </PropertyRow>
        {!isMultiSelect ? (
          <PropertyRow label="UUID">
            <div className={styles.nameDisplay}>{targetId.slice(0, 13)}</div>
          </PropertyRow>
        ) : null}
      </div>

      <div className={styles.sectionHeader}>Transform</div>
      <div className={styles.sectionBody}>
        <PropertyRow label="Position">
          <VectorInput
            x={transform.x}
            y={transform.y}
            z={transform.z}
            step={0.1}
            onChange={(axis, value, mergeKey) => updateTransformField(axis, value, mergeKey)}
          />
        </PropertyRow>
        <PropertyRow label="Rotation">
          <VectorInput
            x={transform.rotationX}
            y={transform.rotationY}
            z={transform.rotationZ}
            step={1}
            onChange={(axis, value, mergeKey) => {
              const field =
                axis === 'x' ? 'rotationX' : axis === 'y' ? 'rotationY' : 'rotationZ';
              updateTransformField(field, value, mergeKey);
            }}
          />
        </PropertyRow>
        <PropertyRow label="Scale">
          <VectorInput
            x={transform.scaleX}
            y={transform.scaleY}
            z={transform.scaleZ}
            step={0.05}
            onChange={(axis, value, mergeKey) => {
              const field = axis === 'x' ? 'scaleX' : axis === 'y' ? 'scaleY' : 'scaleZ';
              updateTransformField(field, value, mergeKey);
            }}
          />
        </PropertyRow>
      </div>
    </div>
  );
}
