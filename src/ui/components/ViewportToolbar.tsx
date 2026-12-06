import {
  Activity,
  Axis3d,
  Box as BoxIcon,
  Circle,
  Compass,
  Globe,
  Grid3x3,
  Layers,
  LayoutGrid,
  Magnet,
  Maximize2,
  MousePointer2,
  Move,
  RotateCw,
  Scan,
  Square,
  Sun,
} from 'lucide-react';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../../editor/core/EditorState';
import {
  SHADING_MODE,
  VIEWPORT_LAYOUT,
  type ShadingMode,
} from '../../editor/core/RenderDiagnosticsTypes';
import { useEditorApp } from '../EditorAppContext';
import {
  useGizmoMode,
  useSnapEnabled,
  useTransformSpace,
  useViewportConfig,
} from '../hooks/useEditorState';
import { SelectInput, type SelectOption } from './SelectInput';
import styles from './ViewportToolbar.module.css';

const SHADING_MODE_OPTIONS: SelectOption<ShadingMode>[] = [
  { value: SHADING_MODE.LIT, label: 'Lit', group: 'Shading', icon: <Sun size={14} /> },
  { value: SHADING_MODE.UNLIT, label: 'Unlit', group: 'Shading', icon: <Circle size={14} /> },
  {
    value: SHADING_MODE.WIREFRAME,
    label: 'Wireframe',
    group: 'Shading',
    icon: <Grid3x3 size={14} />,
  },
  { value: SHADING_MODE.BOUNDS, label: 'Bounds', group: 'Shading', icon: <Scan size={14} /> },
  {
    value: SHADING_MODE.GBUFFER_NORMAL,
    label: 'Normal',
    group: 'G-Buffer Debug',
    icon: <Compass size={14} />,
  },
  {
    value: SHADING_MODE.GBUFFER_DEPTH,
    label: 'Depth',
    group: 'G-Buffer Debug',
    icon: <Layers size={14} />,
  },
  {
    value: SHADING_MODE.GBUFFER_MOTION,
    label: 'Motion Vector',
    group: 'G-Buffer Debug',
    icon: <Activity size={14} />,
  },
];

export function ViewportToolbar() {
  const app = useEditorApp();
  const gizmoMode = useGizmoMode();
  const space = useTransformSpace();
  const snapEnabled = useSnapEnabled();
  const viewportConfig = useViewportConfig();

  return (
    <div
      className={styles.toolbar}
      data-testid="viewport-toolbar"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className={styles.section}>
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
            <LayoutGrid size={14} />
          ) : (
            <Square size={14} />
          )}
          <span>{viewportConfig.layout === VIEWPORT_LAYOUT.QUAD ? '4-View' : '1-View'}</span>
        </button>

        <SelectInput
          variant="compact"
          menuMinWidth={168}
          ariaLabel="Shading Mode"
          title="Viewport Shading Mode"
          dataTestId="viewport-shading-select"
          value={viewportConfig.shadingMode}
          options={SHADING_MODE_OPTIONS}
          onChange={(nextMode) => {
            app.setShadingMode(nextMode);
          }}
        />

        <span className={styles.divider} />

        <div className={styles.segmentedGroup} role="group" aria-label="Viewport Overlays">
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
            <Grid3x3 size={14} />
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
            <Axis3d size={14} />
          </button>

          <button
            type="button"
            className={
              viewportConfig.showViewCube
                ? `${styles.button} ${styles.iconButton} ${styles.buttonSecondaryActive}`
                : `${styles.button} ${styles.iconButton}`
            }
            onClick={() => app.setShowViewCube(!viewportConfig.showViewCube)}
            aria-label="Toggle ViewCube"
            aria-pressed={viewportConfig.showViewCube}
            title="Toggle ViewCube"
          >
            <BoxIcon size={14} />
          </button>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.segmentedGroup} role="group" aria-label="Transform Gizmo Mode">
          <button
            type="button"
            className={
              gizmoMode === GIZMO_MODE.SELECT
                ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                : `${styles.button} ${styles.iconButton}`
            }
            onClick={() => app.state.setGizmoMode(GIZMO_MODE.SELECT)}
            aria-label="Select"
            title="Select (Q)"
          >
            <MousePointer2 size={14} />
          </button>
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
            <Move size={14} />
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
            <RotateCw size={14} />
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
            <Maximize2 size={14} />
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
            {space === TRANSFORM_SPACE.WORLD ? <Globe size={14} /> : <BoxIcon size={14} />}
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
            <Magnet size={14} />
            <span>Snap</span>
          </button>
        </div>
      </div>
    </div>
  );
}
