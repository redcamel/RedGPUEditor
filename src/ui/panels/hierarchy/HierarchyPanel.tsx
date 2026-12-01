import { Box, Circle, Square, Trash2 } from 'lucide-react';
import { PRIMITIVE_KIND } from '../../../editor/core/PrimitiveTypes';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useSelectedIds } from '../../hooks/useEditorState';
import styles from './HierarchyPanel.module.css';

export function HierarchyPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  useHierarchyRevision();

  const children = app.viewport.getUserSceneChildren();

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.actionButton}
          onClick={() => app.addPrimitive(PRIMITIVE_KIND.BOX)}
          title="Add Box"
        >
          <Box size={12} />
          <span>Box</span>
        </button>
        <button
          type="button"
          className={styles.actionButton}
          onClick={() => app.addPrimitive(PRIMITIVE_KIND.SPHERE)}
          title="Add Sphere"
        >
          <Circle size={12} />
          <span>Sphere</span>
        </button>
        <button
          type="button"
          className={styles.actionButton}
          onClick={() => app.addPrimitive(PRIMITIVE_KIND.PLANE)}
          title="Add Plane"
        >
          <Square size={12} />
          <span>Plane</span>
        </button>
        <button
          type="button"
          className={styles.deleteButton}
          disabled={selectedIds.length === 0}
          onClick={() => app.removeSelectedObjects()}
          title="Delete Selected (Del)"
        >
          <Trash2 size={12} />
        </button>
      </div>

      <div className={styles.list} onClick={() => app.state.clearSelection()}>
        {children.length === 0 ? (
          <div className={styles.empty}>Scene is empty. Add a primitive above.</div>
        ) : (
          children.map((mesh) => {
            const id = app.idMap.register(mesh);
            const selected = selectedIds.includes(id);
            return (
              <div
                key={id}
                className={selected ? `${styles.item} ${styles.itemSelected}` : styles.item}
                onClick={(event) => {
                  event.stopPropagation();
                  if (event.shiftKey) {
                    const orderedIds = children.map((child) => app.idMap.register(child));
                    app.state.selectRange(orderedIds, id);
                  } else if (event.ctrlKey || event.metaKey) {
                    app.state.toggleSelection(id);
                  } else {
                    app.state.setSelection([id]);
                  }
                }}
              >
                <Box size={12} />
                <span>{mesh.name || id.slice(0, 8)}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
