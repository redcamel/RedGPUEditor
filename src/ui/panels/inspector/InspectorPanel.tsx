import type * as RedGPU from 'redgpu';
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

  const updateTransformField = (
    key: keyof typeof transform,
    nextValue: number,
    mergeKey?: string
  ) => {
    const current = app.getObjectTransform(targetId);
    if (!current) return;
    const next = { ...current, [key]: nextValue };
    app.setObjectTransform(targetId, current, next, mergeKey, 'inspector');
  };

  return (
    <div className={styles.panel}>
      <div className={styles.sectionHeader}>Object</div>
      <div className={styles.sectionBody}>
        <PropertyRow label="Name">
          <div className={styles.nameDisplay}>{mesh.name || targetId.slice(0, 8)}</div>
        </PropertyRow>
        <PropertyRow label="UUID">
          <div className={styles.nameDisplay}>{targetId.slice(0, 13)}</div>
        </PropertyRow>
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
