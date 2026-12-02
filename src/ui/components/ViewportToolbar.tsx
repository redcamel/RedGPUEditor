import {
  Axis3d,
  Box as BoxIcon,
  Crosshair,
  Globe,
  Grid3x3,
  LayoutGrid,
  Magnet,
  Maximize2,
  Move,
  RotateCw,
  Square,
} from 'lucide-react';
import { useState } from 'react';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../../editor/core/EditorState';
import {
  CAMERA_PRESET,
  SHADING_MODE,
  VIEWPORT_LAYOUT,
  type CameraPreset,
  type ShadingMode,
} from '../../editor/core/RenderDiagnosticsTypes';
import { useEditorApp } from '../EditorAppContext';
import {
  useGizmoMode,
  useSnapEnabled,
  useTransformSpace,
  useViewportConfig,
} from '../hooks/useEditorState';
import styles from './ViewportToolbar.module.css';

export function ViewportToolbar() {
  const app = useEditorApp();
  const gizmoMode = useGizmoMode();
  const space = useTransformSpace();
  const snapEnabled = useSnapEnabled();
  const viewportConfig = useViewportConfig();
  const [preset, setPreset] = useState<CameraPreset>(CAMERA_PRESET.PERSPECTIVE);

  return (
    <div
      className={styles.toolbar}
      data-testid="viewport-toolbar"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className={styles.section}>
        <select
          className={styles.select}
          aria-label="Camera Preset"
          value={preset}
          onChange={(event) => {
            const nextPreset = event.target.value as CameraPreset;
            setPreset(nextPreset);
            app.applyCameraPreset(nextPreset);
          }}
        >
          <option value={CAMERA_PRESET.PERSPECTIVE}>Persp</option>
          <option value={CAMERA_PRESET.TOP}>Top</option>
          <option value={CAMERA_PRESET.FRONT}>Front</option>
          <option value={CAMERA_PRESET.RIGHT}>Right</option>
          <option value={CAMERA_PRESET.ISOMETRIC}>Iso</option>
        </select>

        <select
          className={styles.select}
          aria-label="Shading Mode"
          value={viewportConfig.shadingMode}
          onChange={(event) => {
            app.setShadingMode(event.target.value as ShadingMode);
          }}
        >
          <option value={SHADING_MODE.LIT}>Lit</option>
          <option value={SHADING_MODE.UNLIT}>Unlit</option>
          <option value={SHADING_MODE.WIREFRAME}>Wireframe</option>
          <option value={SHADING_MODE.BOUNDS}>Bounds</option>
        </select>

        <button
          type="button"
          className={`${styles.button} ${styles.iconButton}`}
          onClick={() => app.focusSelectedObjects()}
          aria-label="Focus Selected"
          title="Focus Selected (F)"
        >
          <Crosshair size={13} />
        </button>

        <span className={styles.divider} />

        <button
          type="button"
          className={
            viewportConfig.showGrid
              ? `${styles.button} ${styles.iconButton} ${styles.buttonSecondaryActive}`
              : `${styles.button} ${styles.iconButton}`
          }
          onClick={() => app.setShowGrid(!viewportConfig.showGrid)}
          aria-label="Toggle Grid"
          aria-pressed={viewportConfig.showGrid}
          title="Toggle Viewport Grid"
        >
          <Grid3x3 size={13} />
        </button>

        <button
          type="button"
          className={
            viewportConfig.showAxis
              ? `${styles.button} ${styles.iconButton} ${styles.buttonSecondaryActive}`
              : `${styles.button} ${styles.iconButton}`
          }
          onClick={() => app.setShowAxis(!viewportConfig.showAxis)}
          aria-label="Toggle Axis"
          aria-pressed={viewportConfig.showAxis}
          title="Toggle World Axis"
        >
          <Axis3d size={13} />
        </button>
      </div>

      <div className={styles.section}>
        <div className={styles.group} role="group" aria-label="Transform Gizmo Mode">
          <button
            type="button"
            className={
              gizmoMode === GIZMO_MODE.TRANSLATE
                ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                : `${styles.button} ${styles.iconButton}`
            }
            onClick={() => app.state.setGizmoMode(GIZMO_MODE.TRANSLATE)}
            aria-label="Move"
            title="Translate (W)"
          >
            <Move size={13} />
          </button>
          <button
            type="button"
            className={
              gizmoMode === GIZMO_MODE.ROTATE
                ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                : `${styles.button} ${styles.iconButton}`
            }
            onClick={() => app.state.setGizmoMode(GIZMO_MODE.ROTATE)}
            aria-label="Rotate"
            title="Rotate (E)"
          >
            <RotateCw size={13} />
          </button>
          <button
            type="button"
            className={
              gizmoMode === GIZMO_MODE.SCALE
                ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                : `${styles.button} ${styles.iconButton}`
            }
            onClick={() => app.state.setGizmoMode(GIZMO_MODE.SCALE)}
            aria-label="Scale"
            title="Scale (R)"
          >
            <Maximize2 size={13} />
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
            className={
              viewportConfig.layout === VIEWPORT_LAYOUT.QUAD
                ? `${styles.button} ${styles.buttonSecondaryActive}`
                : styles.button
            }
            onClick={() =>
              app.setViewportLayout(
                viewportConfig.layout === VIEWPORT_LAYOUT.QUAD
                  ? VIEWPORT_LAYOUT.SINGLE
                  : VIEWPORT_LAYOUT.QUAD
              )
            }
            title="Toggle Single / 4-View Split"
          >
            {viewportConfig.layout === VIEWPORT_LAYOUT.QUAD ? (
              <LayoutGrid size={13} />
            ) : (
              <Square size={13} />
            )}
            <span>{viewportConfig.layout === VIEWPORT_LAYOUT.QUAD ? '4-View' : '1-View'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
