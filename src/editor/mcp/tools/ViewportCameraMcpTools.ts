import type { GizmoMode, TransformSpace } from '../../core/EditorEventBus';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../../core/EditorState';
import {
  SHADING_MODE,
  VIEW_GIZMO_STYLE,
  VIEWPORT_LAYOUT,
  type CameraSnapshot,
  type ShadingMode,
  type ViewGizmoStyle,
  type ViewportLayout,
} from '../../core/RenderDiagnosticsTypes';
import type { ViewportCameraPoseSnapshot } from '../../serialization/ViewportPrefsStore';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import { asString, clampNumber, isFiniteNumber, isRecord } from '../McpValidation';

const VALID_SHADING_MODES: ShadingMode[] = Object.values(SHADING_MODE);
const VALID_VIEWPORT_LAYOUTS: ViewportLayout[] = Object.values(VIEWPORT_LAYOUT);
const VALID_VIEW_GIZMO_STYLES: ViewGizmoStyle[] = Object.values(VIEW_GIZMO_STYLE);
const VALID_GIZMO_MODES: GizmoMode[] = Object.values(GIZMO_MODE);
const VALID_TRANSFORM_SPACES: TransformSpace[] = Object.values(TRANSFORM_SPACE);

const PRESET_VIEWS: Record<string, { pan: number; tilt: number }> = Object.freeze({
  front: { pan: 0, tilt: 0 },
  back: { pan: 180, tilt: 0 },
  right: { pan: 90, tilt: 0 },
  left: { pan: -90, tilt: 0 },
  top: { pan: 0, tilt: -89 },
  iso: { pan: 35, tilt: -28 },
});

export function createViewportCameraMcpTools(host: McpToolHost): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'capture_viewport_screenshot',
      description:
        'Captures a JPEG screenshot of the live 3D WebGPU viewport for visual verification. Optionally snaps the editor camera pose immediately before capturing in a single call.',
      parameters: {
        type: 'object',
        properties: {
          maxWidth: {
            type: 'number',
            description: 'Optional max width in pixels (160..1280, default 640).',
          },
          cameraPose: {
            type: 'object',
            description:
              'Optional one-shot orbit camera pose { centerX?, centerY?, centerZ?, pan?, tilt?, distance? } applied immediately before capture.',
          },
        },
      },
    },
    {
      name: 'set_shading_mode',
      description: 'Changes the 3D viewport shading/debug mode.',
      parameters: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            description: 'Target shading mode.',
            enum: VALID_SHADING_MODES,
          },
        },
        required: ['mode'],
      },
    },
    {
      name: 'set_camera',
      description:
        'Updates a scene Camera node (projection, fov, near, far, orthoZoom, enableDebugger) and optionally sets it as the active PiP preview camera.',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target camera node ID.' },
          projection: {
            type: 'string',
            enum: ['perspective', 'orthographic'],
            description: 'Camera projection mode.',
          },
          fov: { type: 'number', description: 'Vertical FOV in degrees (perspective).' },
          near: { type: 'number', description: 'Near clipping plane (> 0).' },
          far: { type: 'number', description: 'Far clipping plane (> near).' },
          orthoZoom: { type: 'number', description: 'Orthographic zoom scale (> 0).' },
          enableDebugger: { type: 'boolean', description: 'Show frustum visualizer.' },
          setAsPip: {
            type: 'boolean',
            description: 'true to activate PiP preview for this camera, false to close PiP.',
          },
        },
        required: ['nodeId'],
      },
    },
    {
      name: 'set_editor_camera',
      description:
        'Controls the editor viewport camera orbit pose (centerX/Y/Z, pan/tilt in degrees, distance), frames current selection, or snaps to a standard preset view.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['get', 'set_pose', 'focus_selection', 'preset_view'],
            description: 'Editor camera action.',
          },
          centerX: { type: 'number', description: 'Orbit target X (meters).' },
          centerY: { type: 'number', description: 'Orbit target Y (meters).' },
          centerZ: { type: 'number', description: 'Orbit target Z (meters).' },
          pan: { type: 'number', description: 'Horizontal orbit angle in degrees.' },
          tilt: {
            type: 'number',
            description: 'Vertical orbit angle in degrees (-89.9..89.9, negative looks down).',
          },
          distance: { type: 'number', description: 'Distance from target in meters (> 0).' },
          preset: {
            type: 'string',
            enum: ['front', 'back', 'left', 'right', 'top', 'iso'],
            description: 'Standard view preset for preset_view.',
          },
        },
        required: ['action'],
      },
    },
    {
      name: 'set_viewport_options',
      description:
        'Reads or updates editor viewport display and gizmo options (grid, axis, viewCube, viewGizmoStyle, viewportLayout, gizmoMode, transformSpace, snapEnabled).',
      parameters: {
        type: 'object',
        properties: {
          showGrid: { type: 'boolean', description: 'Show or hide viewport floor grid.' },
          showAxis: { type: 'boolean', description: 'Show or hide world axis lines.' },
          showViewCube: { type: 'boolean', description: 'Show or hide viewport orientation gizmo.' },
          viewGizmoStyle: {
            type: 'string',
            enum: VALID_VIEW_GIZMO_STYLES,
            description: 'Orientation gizmo style (axis or cube).',
          },
          viewportLayout: {
            type: 'string',
            enum: VALID_VIEWPORT_LAYOUTS,
            description: 'Viewport layout (single or quad).',
          },
          gizmoMode: {
            type: 'string',
            enum: VALID_GIZMO_MODES,
            description: 'Active transform gizmo mode.',
          },
          transformSpace: {
            type: 'string',
            enum: VALID_TRANSFORM_SPACES,
            description: 'Transform coordinate space (world or local).',
          },
          snapEnabled: { type: 'boolean', description: 'Enable or disable transform snapping.' },
        },
      },
    },
    {
      name: 'get_viewport_diagnostics',
      description:
        'Returns live WebGPU viewport performance metrics (FPS, frameTimeMs, cpuRecordingMs, drawCalls, triangles, objects, VRAM breakdown).',
      parameters: { type: 'object', properties: {} },
    },
  ];

  const handlers: Record<
    string,
    (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>
  > = {
    capture_viewport_screenshot: async (args) => {
      const maxWidth = isFiniteNumber(args.maxWidth)
        ? Math.max(160, Math.min(1280, Math.round(args.maxWidth)))
        : 640;
      let appliedPose: ViewportCameraPoseSnapshot | null = null;
      if (isRecord(args.cameraPose) && host.setEditorCameraPose) {
        const posePatch: Partial<ViewportCameraPoseSnapshot> = {};
        if (isFiniteNumber(args.cameraPose.centerX)) posePatch.centerX = args.cameraPose.centerX;
        if (isFiniteNumber(args.cameraPose.centerY)) posePatch.centerY = args.cameraPose.centerY;
        if (isFiniteNumber(args.cameraPose.centerZ)) posePatch.centerZ = args.cameraPose.centerZ;
        if (isFiniteNumber(args.cameraPose.pan)) posePatch.pan = args.cameraPose.pan;
        if (isFiniteNumber(args.cameraPose.tilt)) {
          posePatch.tilt = clampNumber(args.cameraPose.tilt, -89.9, 89.9);
        }
        if (isFiniteNumber(args.cameraPose.distance) && args.cameraPose.distance > 0) {
          posePatch.distance = clampNumber(args.cameraPose.distance, 0.1, 2000);
        }
        if (Object.keys(posePatch).length > 0) {
          appliedPose = host.setEditorCameraPose(posePatch);
        }
      }
      const dataUrl = await host.captureViewportScreenshot(maxWidth);
      if (!dataUrl) {
        return {
          ok: false,
          error:
            'Viewport screenshot capture timed out or viewport is not ready (check if the editor tab is visible and WebGPU is initialized).',
        };
      }
      return {
        ok: true,
        data: appliedPose ? { dataUrl, maxWidth, pose: appliedPose } : { dataUrl, maxWidth },
      };
    },

    set_shading_mode: (args) => {
      const mode = asString(args.mode) as ShadingMode | null;
      if (!mode || !VALID_SHADING_MODES.includes(mode)) {
        return {
          ok: false,
          error: `Invalid shading mode. Allowed: ${VALID_SHADING_MODES.join(', ')}`,
        };
      }
      host.setShadingMode(mode);
      return { ok: true, data: { mode } };
    },

    set_camera: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      if (!host.getCameraState(nodeId)) {
        return { ok: false, error: `Camera node "${nodeId}" not found.` };
      }
      const patch: Partial<CameraSnapshot> = {};
      if (args.projection === 'perspective' || args.projection === 'orthographic') {
        patch.projection = args.projection;
      }
      if (isFiniteNumber(args.fov)) patch.fov = clampNumber(args.fov, 1, 179);
      if (isFiniteNumber(args.near)) patch.near = Math.max(0.001, args.near);
      if (isFiniteNumber(args.far)) patch.far = Math.max(0.1, args.far);
      if (isFiniteNumber(args.orthoZoom)) patch.orthoZoom = Math.max(0.01, args.orthoZoom);
      if (typeof args.enableDebugger === 'boolean') patch.enableDebugger = args.enableDebugger;

      let updated = true;
      if (Object.keys(patch).length > 0) {
        if (!host.setCameraState) return { ok: false, error: 'setCameraState is not available.' };
        updated = host.setCameraState(nodeId, patch);
      }
      if (typeof args.setAsPip === 'boolean' && host.setPipCameraNode) {
        host.setPipCameraNode(args.setAsPip ? nodeId : null);
      }
      return updated
        ? {
            ok: true,
            data: {
              nodeId,
              camera: host.getCameraState(nodeId),
              pipCameraNodeId: host.getPipCameraNodeId ? host.getPipCameraNodeId() : null,
            },
          }
        : { ok: false, error: `Failed to update camera "${nodeId}".` };
    },

    set_editor_camera: (args) => {
      const action = asString(args.action);
      if (action === 'get') {
        const pose = host.getEditorCameraPose ? host.getEditorCameraPose() : null;
        return pose
          ? { ok: true, data: { pose } }
          : { ok: false, error: 'Editor camera pose is not available.' };
      }
      if (action === 'focus_selection') {
        if (!host.focusSelectedObjects) {
          return { ok: false, error: 'focusSelectedObjects is not available.' };
        }
        host.focusSelectedObjects();
        return {
          ok: true,
          data: { pose: host.getEditorCameraPose ? host.getEditorCameraPose() : null },
        };
      }
      if (action === 'preset_view') {
        if (!host.setEditorCameraPose) {
          return { ok: false, error: 'setEditorCameraPose is not available.' };
        }
        const presetKey = asString(args.preset);
        const preset = presetKey ? PRESET_VIEWS[presetKey] : undefined;
        if (!preset) {
          return {
            ok: false,
            error: `Invalid preset. Allowed: ${Object.keys(PRESET_VIEWS).join(', ')}`,
          };
        }
        const patch: Partial<ViewportCameraPoseSnapshot> = {
          pan: preset.pan,
          tilt: preset.tilt,
        };
        if (isFiniteNumber(args.distance)) patch.distance = Math.max(0.05, args.distance);
        if (isFiniteNumber(args.centerX)) patch.centerX = args.centerX;
        if (isFiniteNumber(args.centerY)) patch.centerY = args.centerY;
        if (isFiniteNumber(args.centerZ)) patch.centerZ = args.centerZ;
        const pose = host.setEditorCameraPose(patch);
        return pose
          ? { ok: true, data: { preset: presetKey, pose } }
          : { ok: false, error: 'Failed to apply preset editor camera view.' };
      }
      if (action === 'set_pose') {
        if (!host.setEditorCameraPose) {
          return { ok: false, error: 'setEditorCameraPose is not available.' };
        }
        const patch: Partial<ViewportCameraPoseSnapshot> = {};
        if (isFiniteNumber(args.centerX)) patch.centerX = args.centerX;
        if (isFiniteNumber(args.centerY)) patch.centerY = args.centerY;
        if (isFiniteNumber(args.centerZ)) patch.centerZ = args.centerZ;
        if (isFiniteNumber(args.pan)) patch.pan = args.pan;
        if (isFiniteNumber(args.tilt)) patch.tilt = clampNumber(args.tilt, -89.9, 89.9);
        if (isFiniteNumber(args.distance)) patch.distance = Math.max(0.05, args.distance);
        const pose = host.setEditorCameraPose(patch);
        return pose
          ? { ok: true, data: { pose } }
          : { ok: false, error: 'Failed to set editor camera pose.' };
      }
      return {
        ok: false,
        error: 'action must be one of: get, set_pose, focus_selection, preset_view.',
      };
    },

    set_viewport_options: (args) => {
      if (typeof args.showGrid === 'boolean') host.setShowGrid?.(args.showGrid);
      if (typeof args.showAxis === 'boolean') host.setShowAxis?.(args.showAxis);
      if (typeof args.showViewCube === 'boolean') host.setShowViewCube?.(args.showViewCube);
      const gizmoStyle = asString(args.viewGizmoStyle) as ViewGizmoStyle | null;
      if (gizmoStyle && VALID_VIEW_GIZMO_STYLES.includes(gizmoStyle)) {
        host.setViewGizmoStyle?.(gizmoStyle);
      }
      const layout = asString(args.viewportLayout) as ViewportLayout | null;
      if (layout && VALID_VIEWPORT_LAYOUTS.includes(layout)) {
        host.setViewportLayout?.(layout);
      }
      const gizmoMode = asString(args.gizmoMode) as GizmoMode | null;
      if (gizmoMode && VALID_GIZMO_MODES.includes(gizmoMode)) {
        host.setGizmoMode?.(gizmoMode);
      }
      const space = asString(args.transformSpace) as TransformSpace | null;
      if (space && VALID_TRANSFORM_SPACES.includes(space)) {
        host.setTransformSpace?.(space);
      }
      if (typeof args.snapEnabled === 'boolean') host.setSnapEnabled?.(args.snapEnabled);

      return {
        ok: true,
        data: {
          showGrid: host.getShowGrid?.() ?? null,
          showAxis: host.getShowAxis?.() ?? null,
          showViewCube: host.getShowViewCube?.() ?? null,
          viewGizmoStyle: host.getViewGizmoStyle?.() ?? null,
          viewportLayout: host.getViewportLayout?.() ?? null,
          gizmoMode: host.getGizmoMode?.() ?? null,
          transformSpace: host.getTransformSpace?.() ?? null,
          snapEnabled: host.getSnapEnabled?.() ?? null,
        },
      };
    },

    get_viewport_diagnostics: () => {
      if (!host.getPerformanceMetrics) {
        return { ok: false, error: 'getPerformanceMetrics is not available.' };
      }
      return { ok: true, data: host.getPerformanceMetrics() as unknown as Record<string, unknown> };
    },
  };

  return { declarations, handlers };
}
