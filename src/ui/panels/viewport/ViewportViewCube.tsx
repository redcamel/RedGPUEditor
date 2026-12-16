import { Axis3d, Box as BoxIcon, EyeOff } from 'lucide-react';
import { useEffect, useId, useMemo, useRef } from 'react';
import { VIEW_GIZMO_STYLE, type ViewGizmoStyle } from '../../../editor/core/RenderDiagnosticsTypes';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/overlays/ContextMenu';
import { useEditorApp } from '../../EditorAppContext';
import styles from './ViewportViewCube.module.css';

interface ViewCubeFaceDef {
  id: 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom';
  label: string;
  faceClass: string;
  axisClass: string;
  targetPan: number;
  targetTilt: number;
}

const FACES: ViewCubeFaceDef[] = [
  {
    id: 'front',
    label: 'FRONT',
    faceClass: styles.front,
    axisClass: styles.faceZ,
    targetPan: 0,
    targetTilt: 0,
  },
  {
    id: 'back',
    label: 'BACK',
    faceClass: styles.back,
    axisClass: styles.faceZ,
    targetPan: 180,
    targetTilt: 0,
  },
  {
    id: 'right',
    label: 'RIGHT',
    faceClass: styles.right,
    axisClass: styles.faceX,
    targetPan: 90,
    targetTilt: 0,
  },
  {
    id: 'left',
    label: 'LEFT',
    faceClass: styles.left,
    axisClass: styles.faceX,
    targetPan: -90,
    targetTilt: 0,
  },
  {
    id: 'top',
    label: 'TOP',
    faceClass: styles.top,
    axisClass: styles.faceY,
    targetPan: 0,
    targetTilt: -89.9,
  },
  {
    id: 'bottom',
    label: 'BOTTOM',
    faceClass: styles.bottom,
    axisClass: styles.faceY,
    targetPan: 0,
    targetTilt: 89.9,
  },
];

interface AxisNodeDef {
  id: 'posX' | 'negX' | 'posY' | 'negY' | 'posZ' | 'negZ';
  axisKey: 'x' | 'y' | 'z';
  label: string;
  ariaLabel: string;
  vx: number;
  vy: number;
  vz: number;
  positive: boolean;
  stemColor: string;
  ringColor: string;
  targetPan: number;
  targetTilt: number;
}

const AXIS_NODES: AxisNodeDef[] = [
  {
    id: 'posX',
    axisKey: 'x',
    label: 'X',
    ariaLabel: 'Snap to Right (+X) View',
    vx: 1,
    vy: 0,
    vz: 0,
    positive: true,
    stemColor: '#d95360',
    ringColor: '#c94c59',
    targetPan: 90,
    targetTilt: 0,
  },
  {
    id: 'negX',
    axisKey: 'x',
    label: '-X',
    ariaLabel: 'Snap to Left (-X) View',
    vx: -1,
    vy: 0,
    vz: 0,
    positive: false,
    stemColor: '#d95360',
    ringColor: 'rgba(217, 83, 96, 0.72)',
    targetPan: -90,
    targetTilt: 0,
  },
  {
    id: 'posY',
    axisKey: 'y',
    label: 'Y',
    ariaLabel: 'Snap to Top (+Y) View',
    vx: 0,
    vy: 1,
    vz: 0,
    positive: true,
    stemColor: '#43b574',
    ringColor: '#3ca368',
    targetPan: 0,
    targetTilt: -89.9,
  },
  {
    id: 'negY',
    axisKey: 'y',
    label: '-Y',
    ariaLabel: 'Snap to Bottom (-Y) View',
    vx: 0,
    vy: -1,
    vz: 0,
    positive: false,
    stemColor: '#43b574',
    ringColor: 'rgba(67, 181, 116, 0.72)',
    targetPan: 0,
    targetTilt: 89.9,
  },
  {
    id: 'posZ',
    axisKey: 'z',
    label: 'Z',
    ariaLabel: 'Snap to Front (+Z) View',
    vx: 0,
    vy: 0,
    vz: 1,
    positive: true,
    stemColor: '#4a89f0',
    ringColor: '#3f7be0',
    targetPan: 0,
    targetTilt: 0,
  },
  {
    id: 'negZ',
    axisKey: 'z',
    label: '-Z',
    ariaLabel: 'Snap to Back (-Z) View',
    vx: 0,
    vy: 0,
    vz: -1,
    positive: false,
    stemColor: '#4a89f0',
    ringColor: 'rgba(74, 137, 240, 0.72)',
    targetPan: 180,
    targetTilt: 0,
  },
];

const AXIS_CENTER = 42;
const AXIS_RADIUS = 27;
const DEG_TO_RAD = Math.PI / 180;

interface ViewportViewCubeProps {
  style?: ViewGizmoStyle;
  isQuad?: boolean;
  quadSplitX?: number;
}

export function ViewportViewCube({
  style = VIEW_GIZMO_STYLE.AXIS,
  isQuad = false,
  quadSplitX = 0.5,
}: ViewportViewCubeProps) {
  const app = useEditorApp();
  const gradPrefix = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const cubeRef = useRef<HTMLDivElement | null>(null);
  const axisLayerRef = useRef<SVGGElement | null>(null);
  const axisGroupRefs = useRef<Array<SVGGElement | null>>([null, null, null, null, null, null]);
  const axisLineRefs = useRef<Array<SVGLineElement | null>>([null, null, null, null, null, null]);
  const axisCapRefs = useRef<Array<SVGCircleElement | null>>([null, null, null, null, null, null]);
  const axisTextRefs = useRef<Array<SVGTextElement | null>>([null, null, null, null, null, null]);
  const draggedRef = useRef(false);

  const contextMenuEntries = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'gizmo-style-axis',
        label:
          style === VIEW_GIZMO_STYLE.AXIS
            ? '✓ Axis Gizmo (PlayCanvas)'
            : 'Axis Gizmo (PlayCanvas)',
        icon: <Axis3d size={14} />,
        onSelect: () => app.setViewGizmoStyle(VIEW_GIZMO_STYLE.AXIS),
      },
      {
        id: 'gizmo-style-cube',
        label: style === VIEW_GIZMO_STYLE.CUBE ? '✓ View Cube' : 'View Cube',
        icon: <BoxIcon size={14} />,
        onSelect: () => app.setViewGizmoStyle(VIEW_GIZMO_STYLE.CUBE),
      },
      { type: 'divider', id: 'gizmo-style-div' },
      {
        id: 'gizmo-hide',
        label: 'Hide Orientation Gizmo',
        icon: <EyeOff size={14} />,
        onSelect: () => app.setShowViewCube(false),
      },
    ],
    [app, style]
  );

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const orientBuf = new Float32Array(2);
    // Scratch buffers for Zero-GC 3D axis projection and in-place depth sort
    const projBuf = new Float32Array(18);
    const orderBuf = new Uint8Array(6);
    const prevOrderBuf = new Uint8Array([255, 255, 255, 255, 255, 255]);

    const applyTransform = (pan: number, tilt: number) => {
      if (style === VIEW_GIZMO_STYLE.CUBE) {
        const cube = cubeRef.current;
        if (cube) {
          cube.style.transform = `rotateX(${tilt.toFixed(2)}deg) rotateY(${(-pan).toFixed(2)}deg)`;
        }
        return;
      }

      const layer = axisLayerRef.current;
      if (!layer) return;

      const panRad = pan * DEG_TO_RAD;
      const tiltRad = tilt * DEG_TO_RAD;
      const cosP = Math.cos(panRad);
      const sinP = Math.sin(panRad);
      const cosT = Math.cos(tiltRad);
      const sinT = Math.sin(tiltRad);

      for (let i = 0; i < 6; i += 1) {
        const def = AXIS_NODES[i];
        const x1 = def.vx * cosP - def.vz * sinP;
        const z1 = def.vx * sinP + def.vz * cosP;
        const y1 = def.vy;

        const x2 = x1;
        const y2 = y1 * cosT + z1 * sinT;
        const z2 = -y1 * sinT + z1 * cosT;

        const base = i * 3;
        projBuf[base] = AXIS_CENTER + x2 * AXIS_RADIUS;
        projBuf[base + 1] = AXIS_CENTER - y2 * AXIS_RADIUS;
        projBuf[base + 2] = z2;
        orderBuf[i] = i;
      }

      // In-place insertion sort by projected depth (back-to-front)
      for (let i = 1; i < 6; i += 1) {
        const keyIdx = orderBuf[i];
        const keyZ = projBuf[keyIdx * 3 + 2];
        let j = i - 1;
        while (j >= 0 && projBuf[orderBuf[j] * 3 + 2] > keyZ) {
          orderBuf[j + 1] = orderBuf[j];
          j -= 1;
        }
        orderBuf[j + 1] = keyIdx;
      }

      let orderChanged = false;
      for (let i = 0; i < 6; i += 1) {
        if (orderBuf[i] !== prevOrderBuf[i]) {
          orderChanged = true;
          prevOrderBuf[i] = orderBuf[i];
        }
      }

      for (let k = 0; k < 6; k += 1) {
        const idx = orderBuf[k];
        const base = idx * 3;
        const sx = projBuf[base];
        const sy = projBuf[base + 1];
        const sz = projBuf[base + 2];
        const sxStr = sx.toFixed(2);
        const syStr = sy.toFixed(2);
        const opacity = sz >= 0 ? '1' : (0.42 + (sz + 1) * 0.42).toFixed(2);

        const groupEl = axisGroupRefs.current[idx];
        if (groupEl) {
          groupEl.style.opacity = opacity;
          if (orderChanged) {
            layer.appendChild(groupEl);
          }
        }
        const lineEl = axisLineRefs.current[idx];
        if (lineEl) {
          lineEl.setAttribute('x2', sxStr);
          lineEl.setAttribute('y2', syStr);
        }
        const capEl = axisCapRefs.current[idx];
        if (capEl) {
          capEl.setAttribute('cx', sxStr);
          capEl.setAttribute('cy', syStr);
        }
        const textEl = axisTextRefs.current[idx];
        if (textEl) {
          textEl.setAttribute('x', sxStr);
          textEl.setAttribute('y', syStr);
        }
      }
    };

    if (app.viewport.getCameraOrientation(orientBuf)) {
      applyTransform(orientBuf[0], orientBuf[1]);
    } else {
      applyTransform(35, -28);
    }

    const unsubOrient = app.viewport.onCameraOrientationChange(applyTransform);

    let isPointerDown = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      isPointerDown = true;
      draggedRef.current = false;
      downX = event.clientX;
      downY = event.clientY;
      lastX = event.clientX;
      lastY = event.clientY;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!isPointerDown) return;
      event.stopPropagation();
      const totalDist = Math.hypot(event.clientX - downX, event.clientY - downY);
      if (!draggedRef.current && totalDist >= 4) {
        draggedRef.current = true;
        wrapper.classList.add(styles.wrapperDragging);
      }
      if (draggedRef.current) {
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        lastX = event.clientX;
        lastY = event.clientY;
        app.viewport.orbitCameraByDelta(-dx * 0.6, -dy * 0.6);
      }
    };

    const handlePointerUp = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      wrapper.classList.remove(styles.wrapperDragging);
    };

    wrapper.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      unsubOrient();
      wrapper.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [app, style]);

  const handleSnap = (targetPan: number, targetTilt: number) => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    app.viewport.setCameraOrientation(targetPan, targetTilt);
  };

  return (
    <EditorContextMenu entries={contextMenuEntries}>
      <div
        ref={wrapperRef}
        className={styles.wrapper}
        style={
          isQuad ? { right: `calc(${((1 - quadSplitX) * 100).toFixed(3)}% + 12px)` } : undefined
        }
        data-testid="viewport-viewcube"
        data-gizmo-style={style}
        aria-label={
          style === VIEW_GIZMO_STYLE.AXIS
            ? 'Viewport Orientation Axis Gizmo'
            : 'Viewport Orientation Cube'
        }
      >
        {style === VIEW_GIZMO_STYLE.CUBE ? (
          <div ref={cubeRef} className={styles.cube}>
            {FACES.map((face) => (
              <button
                key={face.id}
                type="button"
                className={`${styles.face} ${face.faceClass} ${face.axisClass}`}
                aria-label={`Snap to ${face.label} View`}
                onClick={(event) => {
                  event.stopPropagation();
                  handleSnap(face.targetPan, face.targetTilt);
                }}
              >
                <span className={styles.faceLabel}>{face.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <svg
            className={styles.axisSvg}
            viewBox="0 0 84 84"
            role="group"
            aria-label="3D Orientation Axes"
          >
            <defs>
              <radialGradient id={`${gradPrefix}-x`} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#f07884" />
                <stop offset="55%" stopColor="#d94e5d" />
                <stop offset="100%" stopColor="#9e2a38" />
              </radialGradient>
              <radialGradient id={`${gradPrefix}-y`} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#6cd69a" />
                <stop offset="55%" stopColor="#3cae6e" />
                <stop offset="100%" stopColor="#237547" />
              </radialGradient>
              <radialGradient id={`${gradPrefix}-z`} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#7bb0ff" />
                <stop offset="55%" stopColor="#4684eb" />
                <stop offset="100%" stopColor="#2554ad" />
              </radialGradient>
            </defs>
            <circle cx={AXIS_CENTER} cy={AXIS_CENTER} r={39} className={styles.axisBackplate} />
            <circle cx={AXIS_CENTER} cy={AXIS_CENTER} r={2.3} className={styles.axisCenterDot} />
            <g ref={axisLayerRef}>
              {AXIS_NODES.map((node, index) => (
                <g
                  key={node.id}
                  ref={(el) => {
                    axisGroupRefs.current[index] = el;
                  }}
                  className={styles.axisNodeGroup}
                  role="button"
                  tabIndex={0}
                  aria-label={node.ariaLabel}
                  onClick={(event) => {
                    event.stopPropagation();
                    handleSnap(node.targetPan, node.targetTilt);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleSnap(node.targetPan, node.targetTilt);
                    }
                  }}
                >
                  {node.positive ? (
                    <line
                      ref={(el) => {
                        axisLineRefs.current[index] = el;
                      }}
                      x1={AXIS_CENTER}
                      y1={AXIS_CENTER}
                      x2={AXIS_CENTER}
                      y2={AXIS_CENTER}
                      stroke={node.stemColor}
                      className={styles.axisStem}
                    />
                  ) : null}
                  <circle
                    ref={(el) => {
                      axisCapRefs.current[index] = el;
                    }}
                    cx={AXIS_CENTER}
                    cy={AXIS_CENTER}
                    r={node.positive ? 8.5 : 6}
                    fill={node.positive ? `url(#${gradPrefix}-${node.axisKey})` : undefined}
                    stroke={node.positive ? undefined : node.ringColor}
                    className={node.positive ? styles.axisCapPositive : styles.axisCapNegative}
                  />
                  <text
                    ref={(el) => {
                      axisTextRefs.current[index] = el;
                    }}
                    x={AXIS_CENTER}
                    y={AXIS_CENTER}
                    className={node.positive ? styles.axisLabelPositive : styles.axisLabelNegative}
                  >
                    {node.label}
                  </text>
                </g>
              ))}
            </g>
          </svg>
        )}
      </div>
    </EditorContextMenu>
  );
}
