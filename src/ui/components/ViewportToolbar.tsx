import {
  Crosshair,
  Globe,
  LayoutGrid,
  Magnet,
  Maximize2,
  Move,
  Pause,
  Play,
  RotateCw,
  Square,
  Box as BoxIcon,
} from 'lucide-react';
import { useState } from 'react';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../../editor/core/EditorState';
import {
  CAMERA_PRESET,
  SHADING_MODE,
  VIEWPORT_LAYOUT,
  type CameraPreset,
} from '../../editor/core/RenderDiagnosticsTypes';
import { PLAYBACK_STATE } from '../../editor/core/RuntimeSimulationTypes';
import { useEditorApp } from '../EditorAppContext';
import {
  useGizmoMode,
  usePlaybackState,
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
  const playback = usePlaybackState();
  const [preset, setPreset] = useState<CameraPreset>(CAMERA_PRESET.PERSPECTIVE);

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

      <span className={styles.divider} />

      <div className={styles.group} role="group" aria-label="Viewport Shading Mode">
        {[
          { mode: SHADING_MODE.LIT, label: 'Lit' },
          { mode: SHADING_MODE.UNLIT, label: 'Unlit' },
          { mode: SHADING_MODE.WIREFRAME, label: 'Wire' },
          { mode: SHADING_MODE.BOUNDS, label: 'Bounds' },
        ].map((item) => (
          <button
            key={item.mode}
            type="button"
            className={
              viewportConfig.shadingMode === item.mode
                ? `${styles.button} ${styles.buttonSecondaryActive}`
                : styles.button
            }
            onClick={() => app.setShadingMode(item.mode)}
            title={`Shading Mode: ${item.label}`}
          >
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <span className={styles.divider} />

      <div className={styles.group}>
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

      <span className={styles.divider} />

      <div className={styles.group} role="group" aria-label="Simulation Playback">
        <button
          type="button"
          className={
            playback.state === PLAYBACK_STATE.PLAYING
              ? `${styles.button} ${styles.buttonPlayActive}`
              : styles.button
          }
          onClick={() => void app.playSimulation()}
          title="Play Simulation"
          aria-label="Play Simulation"
        >
          <Play size={12} />
          <span>Play</span>
        </button>
        <button
          type="button"
          className={
            playback.state === PLAYBACK_STATE.PAUSED
              ? `${styles.button} ${styles.buttonSecondaryActive}`
              : styles.button
          }
          disabled={playback.state === PLAYBACK_STATE.EDIT}
          onClick={() => app.pauseSimulation()}
          title="Pause Simulation"
          aria-label="Pause Simulation"
        >
          <Pause size={12} />
        </button>
        <button
          type="button"
          className={styles.button}
          disabled={playback.state === PLAYBACK_STATE.EDIT}
          onClick={() => app.stopSimulation()}
          title="Stop & Restore Initial Scene"
          aria-label="Stop Simulation"
        >
          <Square size={11} />
        </button>
        {playback.state !== PLAYBACK_STATE.EDIT ? (
          <span className={styles.playbackTimer} data-testid="playback-timer">
            {playback.elapsedSec.toFixed(1)}s
          </span>
        ) : null}
      </div>
    </div>
  );
}
