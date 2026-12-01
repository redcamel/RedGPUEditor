import {
  Crosshair,
  Globe,
  Magnet,
  Maximize2,
  Move,
  RotateCw,
  Box as BoxIcon,
} from 'lucide-react';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../../editor/core/EditorState';
import { useEditorApp } from '../EditorAppContext';
import {
  useGizmoMode,
  useSnapEnabled,
  useTransformSpace,
} from '../hooks/useEditorState';
import styles from './ViewportToolbar.module.css';

export function ViewportToolbar() {
  const app = useEditorApp();
  const gizmoMode = useGizmoMode();
  const space = useTransformSpace();
  const snapEnabled = useSnapEnabled();

  return (
    <div
      className={styles.toolbar}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className={styles.group} role="group" aria-label="Transform Gizmo Mode">
        <button
          type="button"
          className={
            gizmoMode === GIZMO_MODE.TRANSLATE
              ? `${styles.button} ${styles.buttonActive}`
              : styles.button
          }
          onClick={() => app.state.setGizmoMode(GIZMO_MODE.TRANSLATE)}
          title="Translate (W)"
        >
          <Move size={13} />
          <span>Move</span>
        </button>
        <button
          type="button"
          className={
            gizmoMode === GIZMO_MODE.ROTATE
              ? `${styles.button} ${styles.buttonActive}`
              : styles.button
          }
          onClick={() => app.state.setGizmoMode(GIZMO_MODE.ROTATE)}
          title="Rotate (E)"
        >
          <RotateCw size={13} />
          <span>Rotate</span>
        </button>
        <button
          type="button"
          className={
            gizmoMode === GIZMO_MODE.SCALE
              ? `${styles.button} ${styles.buttonActive}`
              : styles.button
          }
          onClick={() => app.state.setGizmoMode(GIZMO_MODE.SCALE)}
          title="Scale (R)"
        >
          <Maximize2 size={13} />
          <span>Scale</span>
        </button>
      </div>

      <span className={styles.divider} />

      <div className={styles.group}>
        <button
          type="button"
          className={
            space === TRANSFORM_SPACE.LOCAL
              ? `${styles.button} ${styles.buttonSecondaryActive}`
              : styles.button
          }
          onClick={() =>
            app.state.setTransformSpace(
              space === TRANSFORM_SPACE.WORLD ? TRANSFORM_SPACE.LOCAL : TRANSFORM_SPACE.WORLD
            )
          }
          title="Toggle World / Local Space"
        >
          {space === TRANSFORM_SPACE.WORLD ? <Globe size={13} /> : <BoxIcon size={13} />}
          <span>{space === TRANSFORM_SPACE.WORLD ? 'World' : 'Local'}</span>
        </button>

        <button
          type="button"
          className={
            snapEnabled
              ? `${styles.button} ${styles.buttonSecondaryActive}`
              : styles.button
          }
          onClick={() => app.state.setSnapEnabled(!snapEnabled)}
          title="Toggle Grid Snap (or hold Ctrl while dragging)"
        >
          <Magnet size={13} />
          <span>Snap</span>
        </button>

        <button
          type="button"
          className={styles.button}
          onClick={() => app.focusSelectedObjects()}
          title="Focus Selected (F)"
        >
          <Crosshair size={13} />
        </button>
      </div>
    </div>
  );
}
