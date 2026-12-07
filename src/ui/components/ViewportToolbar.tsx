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
import { useRef } from 'react';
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
import { EditorTooltip } from './EditorTooltip';
import styles from './ViewportToolbar.module.css';

type BaseShadingMode =
  | typeof SHADING_MODE.LIT
  | typeof SHADING_MODE.UNLIT
  | typeof SHADING_MODE.WIREFRAME
  | typeof SHADING_MODE.BOUNDS;

type GBufferSelectValue =
  | 'off'
  | typeof SHADING_MODE.GBUFFER_NORMAL
  | typeof SHADING_MODE.GBUFFER_DEPTH
  | typeof SHADING_MODE.GBUFFER_MOTION;

const SHADING_MODE_OPTIONS: SelectOption<BaseShadingMode>[] = [
  { value: SHADING_MODE.LIT, label: 'Lit', icon: <Sun size={14} /> },
  { value: SHADING_MODE.UNLIT, label: 'Unlit', icon: <Circle size={14} /> },
  { value: SHADING_MODE.WIREFRAME, label: 'Wireframe', icon: <Grid3x3 size={14} /> },
  { value: SHADING_MODE.BOUNDS, label: 'Bounds', icon: <Scan size={14} /> },
];

const GBUFFER_DEBUG_OPTIONS: SelectOption<GBufferSelectValue>[] = [
  { value: 'off', label: 'G-Buffer: Off', icon: <Layers size={14} /> },
  { value: SHADING_MODE.GBUFFER_NORMAL, label: 'Normal', icon: <Compass size={14} /> },
  { value: SHADING_MODE.GBUFFER_DEPTH, label: 'Depth', icon: <Layers size={14} /> },
  { value: SHADING_MODE.GBUFFER_MOTION, label: 'Motion Vector', icon: <Activity size={14} /> },
];

function isGBufferShadingMode(mode: ShadingMode): mode is Exclude<GBufferSelectValue, 'off'> {
  return (
    mode === SHADING_MODE.GBUFFER_NORMAL ||
    mode === SHADING_MODE.GBUFFER_DEPTH ||
    mode === SHADING_MODE.GBUFFER_MOTION
  );
}

export function ViewportToolbar() {
  const app = useEditorApp();
  const gizmoMode = useGizmoMode();
  const space = useTransformSpace();
  const snapEnabled = useSnapEnabled();
  const viewportConfig = useViewportConfig();
  const lastShadingModeRef = useRef<BaseShadingMode>(SHADING_MODE.LIT);

  const currentMode = viewportConfig.shadingMode;
  const gbufferValue: GBufferSelectValue = isGBufferShadingMode(currentMode)
    ? currentMode
    : 'off';
  if (!isGBufferShadingMode(currentMode)) {
    lastShadingModeRef.current = currentMode;
  }
  const shadingValue: BaseShadingMode = isGBufferShadingMode(currentMode)
    ? lastShadingModeRef.current
    : currentMode;

  return (
    <div
      className={styles.toolbar}
      data-testid="viewport-toolbar"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className={styles.section}>
        <EditorTooltip content="Toggle Single / 4-View Split">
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
          >
            {viewportConfig.layout === VIEWPORT_LAYOUT.QUAD ? (
              <LayoutGrid size={14} />
            ) : (
              <Square size={14} />
            )}
            <span>{viewportConfig.layout === VIEWPORT_LAYOUT.QUAD ? '4-View' : '1-View'}</span>
          </button>
        </EditorTooltip>

        <SelectInput
          variant="compact"
          menuMinWidth={136}
          ariaLabel="Shading Mode"
          title="Viewport Shading Mode"
          dataTestId="viewport-shading-select"
          value={shadingValue}
          options={SHADING_MODE_OPTIONS}
          onChange={(nextMode) => {
            lastShadingModeRef.current = nextMode;
            app.setShadingMode(nextMode);
          }}
        />

        <SelectInput
          variant="compact"
          menuMinWidth={152}
          ariaLabel="G-Buffer Debug View"
          title="G-Buffer Debug Channel"
          dataTestId="viewport-gbuffer-select"
          value={gbufferValue}
          options={GBUFFER_DEBUG_OPTIONS}
          onChange={(nextVal) => {
            if (nextVal === 'off') {
              app.setShadingMode(lastShadingModeRef.current);
            } else {
              app.setShadingMode(nextVal);
            }
          }}
        />

        <span className={styles.divider} />

        <div className={styles.segmentedGroup} role="group" aria-label="Viewport Overlays">
          <EditorTooltip content="Toggle Viewport Grid">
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
            >
              <Grid3x3 size={14} />
            </button>
          </EditorTooltip>

          <EditorTooltip content="Toggle World Axis">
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
            >
              <Axis3d size={14} />
            </button>
          </EditorTooltip>

          <EditorTooltip content="Toggle ViewCube">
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
            >
              <BoxIcon size={14} />
            </button>
          </EditorTooltip>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.segmentedGroup} role="group" aria-label="Transform Gizmo Mode">
          <EditorTooltip content="Select (Q)">
            <button
              type="button"
              className={
                gizmoMode === GIZMO_MODE.SELECT
                  ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                  : `${styles.button} ${styles.iconButton}`
              }
              onClick={() => app.state.setGizmoMode(GIZMO_MODE.SELECT)}
              aria-label="Select"
            >
              <MousePointer2 size={14} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Translate (W)">
            <button
              type="button"
              className={
                gizmoMode === GIZMO_MODE.TRANSLATE
                  ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                  : `${styles.button} ${styles.iconButton}`
              }
              onClick={() => app.state.setGizmoMode(GIZMO_MODE.TRANSLATE)}
              aria-label="Move"
            >
              <Move size={14} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Rotate (E)">
            <button
              type="button"
              className={
                gizmoMode === GIZMO_MODE.ROTATE
                  ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                  : `${styles.button} ${styles.iconButton}`
              }
              onClick={() => app.state.setGizmoMode(GIZMO_MODE.ROTATE)}
              aria-label="Rotate"
            >
              <RotateCw size={14} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Scale (R)">
            <button
              type="button"
              className={
                gizmoMode === GIZMO_MODE.SCALE
                  ? `${styles.button} ${styles.iconButton} ${styles.buttonActive}`
                  : `${styles.button} ${styles.iconButton}`
              }
              onClick={() => app.state.setGizmoMode(GIZMO_MODE.SCALE)}
              aria-label="Scale"
            >
              <Maximize2 size={14} />
            </button>
          </EditorTooltip>
        </div>

        <span className={styles.divider} />

        <div className={styles.group}>
          <EditorTooltip content="Toggle World / Local Space">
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
            >
              {space === TRANSFORM_SPACE.WORLD ? <Globe size={14} /> : <BoxIcon size={14} />}
              <span>{space === TRANSFORM_SPACE.WORLD ? 'World' : 'Local'}</span>
            </button>
          </EditorTooltip>

          <EditorTooltip content="Toggle Grid Snap (or hold Ctrl while dragging)">
            <button
              type="button"
              className={
                snapEnabled
                  ? `${styles.button} ${styles.buttonSecondaryActive}`
                  : styles.button
              }
              onClick={() => app.state.setSnapEnabled(!snapEnabled)}
            >
              <Magnet size={14} />
              <span>Snap</span>
            </button>
          </EditorTooltip>
        </div>
      </div>
    </div>
  );
}
