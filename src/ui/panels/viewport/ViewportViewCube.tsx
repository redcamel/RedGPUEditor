import { useEffect, useRef } from 'react';
import { useEditorApp } from '../../EditorAppContext';
import styles from './ViewportViewCube.module.css';

interface AxisHandleSpec {
  id: 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';
  label: string;
  positive: boolean;
  vx: number;
  vy: number;
  vz: number;
  targetPan: number;
  targetTilt: number;
  color: string;
  sx: number;
  sy: number;
  sz: number;
}

const CUBE_SIZE = 88;
const CENTER = CUBE_SIZE * 0.5;
const ARM_LEN = 29;
const POS_RADIUS = 10;
const NEG_RADIUS = 7.5;
const HIT_RADIUS = 12;
const DEG_TO_RAD = Math.PI / 180;

function createAxisHandles(): AxisHandleSpec[] {
  return [
    {
      id: 'px',
      label: 'X',
      positive: true,
      vx: 1,
      vy: 0,
      vz: 0,
      targetPan: 90,
      targetTilt: 0,
      color: '#ef4444',
      sx: 0,
      sy: 0,
      sz: 0,
    },
    {
      id: 'nx',
      label: '-X',
      positive: false,
      vx: -1,
      vy: 0,
      vz: 0,
      targetPan: -90,
      targetTilt: 0,
      color: '#ef4444',
      sx: 0,
      sy: 0,
      sz: 0,
    },
    {
      id: 'py',
      label: 'Y',
      positive: true,
      vx: 0,
      vy: 1,
      vz: 0,
      targetPan: 0,
      targetTilt: -89.9,
      color: '#22c55e',
      sx: 0,
      sy: 0,
      sz: 0,
    },
    {
      id: 'ny',
      label: '-Y',
      positive: false,
      vx: 0,
      vy: -1,
      vz: 0,
      targetPan: 0,
      targetTilt: 89.9,
      color: '#22c55e',
      sx: 0,
      sy: 0,
      sz: 0,
    },
    {
      id: 'pz',
      label: 'Z',
      positive: true,
      vx: 0,
      vy: 0,
      vz: 1,
      targetPan: 0,
      targetTilt: 0,
      color: '#3b82f6',
      sx: 0,
      sy: 0,
      sz: 0,
    },
    {
      id: 'nz',
      label: '-Z',
      positive: false,
      vx: 0,
      vy: 0,
      vz: -1,
      targetPan: 180,
      targetTilt: 0,
      color: '#3b82f6',
      sx: 0,
      sy: 0,
      sz: 0,
    },
  ];
}

export function ViewportViewCube() {
  const app = useEditorApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(CUBE_SIZE * dpr);
    canvas.height = Math.round(CUBE_SIZE * dpr);
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    const handles = createAxisHandles();
    const order = [0, 1, 2, 3, 4, 5];
    const orientBuf = new Float32Array(2);
    let currentPan = 35;
    let currentTilt = -28;
    let hoveredId: AxisHandleSpec['id'] | null = null;
    let isPointerDown = false;
    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;

    const projectAll = (panDeg: number, tiltDeg: number) => {
      const p = panDeg * DEG_TO_RAD;
      const t = tiltDeg * DEG_TO_RAD;
      const cosP = Math.cos(p);
      const sinP = Math.sin(p);
      const cosT = Math.cos(t);
      const sinT = Math.sin(t);

      for (let i = 0; i < handles.length; i += 1) {
        const h = handles[i];
        const x1 = h.vx * cosP - h.vz * sinP;
        const y1 = h.vy;
        const z1 = h.vx * sinP + h.vz * cosP;

        const x2 = x1;
        const y2 = y1 * cosT + z1 * sinT;
        const z2 = -y1 * sinT + z1 * cosT;

        h.sx = CENTER + x2 * ARM_LEN;
        h.sy = CENTER - y2 * ARM_LEN;
        h.sz = z2;
      }

      // In-place insertion sort back-to-front by depth (Zero-GC)
      for (let i = 1; i < 6; i += 1) {
        const key = order[i];
        const keyDepth = handles[key].sz;
        let j = i - 1;
        while (j >= 0 && handles[order[j]].sz > keyDepth) {
          order[j + 1] = order[j];
          j -= 1;
        }
        order[j + 1] = key;
      }
    };

    const draw = () => {
      projectAll(currentPan, currentTilt);
      ctx2d.clearRect(0, 0, CUBE_SIZE, CUBE_SIZE);

      // Draw axis lines first (back to front)
      ctx2d.lineWidth = 1.75;
      ctx2d.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const h = handles[order[i]];
        if (!h.positive) continue;
        ctx2d.beginPath();
        ctx2d.moveTo(CENTER, CENTER);
        ctx2d.lineTo(h.sx, h.sy);
        ctx2d.strokeStyle = h.color;
        ctx2d.globalAlpha = h.sz < -0.2 ? 0.45 : 0.92;
        ctx2d.stroke();
      }
      ctx2d.globalAlpha = 1;

      // Draw handles back-to-front
      ctx2d.font = '700 10px Inter, system-ui, sans-serif';
      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'middle';

      for (let i = 0; i < 6; i += 1) {
        const h = handles[order[i]];
        const isHover = h.id === hoveredId;
        const r = h.positive ? POS_RADIUS : NEG_RADIUS;
        const depthAlpha = h.sz < -0.25 ? 0.52 : 1;

        ctx2d.beginPath();
        ctx2d.arc(h.sx, h.sy, isHover ? r + 1.2 : r, 0, Math.PI * 2);

        if (h.positive) {
          ctx2d.globalAlpha = isHover ? 1 : depthAlpha;
          ctx2d.fillStyle = h.color;
          ctx2d.fill();
          if (isHover) {
            ctx2d.lineWidth = 1.5;
            ctx2d.strokeStyle = '#ffffff';
            ctx2d.stroke();
          }
          ctx2d.fillStyle = '#0f1116';
          ctx2d.fillText(h.label, h.sx, h.sy + 0.5);
        } else {
          ctx2d.globalAlpha = isHover ? 0.95 : depthAlpha * 0.72;
          ctx2d.fillStyle = isHover ? h.color : 'rgba(20, 23, 30, 0.82)';
          ctx2d.fill();
          ctx2d.lineWidth = 1.4;
          ctx2d.strokeStyle = isHover ? '#ffffff' : h.color;
          ctx2d.stroke();
          if (isHover) {
            ctx2d.fillStyle = '#0f1116';
            ctx2d.fillText(h.label, h.sx, h.sy + 0.5);
          }
        }
      }
      ctx2d.globalAlpha = 1;
    };

    const hitTestHandle = (localX: number, localY: number): AxisHandleSpec | null => {
      // Iterate front-to-back
      for (let i = 5; i >= 0; i -= 1) {
        const h = handles[order[i]];
        const dx = localX - h.sx;
        const dy = localY - h.sy;
        if (dx * dx + dy * dy <= HIT_RADIUS * HIT_RADIUS) {
          return h;
        }
      }
      return null;
    };

    const syncCursorClass = () => {
      canvas.classList.toggle(styles.canvasDragging, isDragging);
      canvas.classList.toggle(styles.canvasHoverAxis, !isDragging && hoveredId !== null);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      isPointerDown = true;
      isDragging = false;
      downX = event.clientX;
      downY = event.clientY;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    };

    const handlePointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;

      if (isPointerDown) {
        event.stopPropagation();
        const totalDist = Math.hypot(event.clientX - downX, event.clientY - downY);
        if (!isDragging && totalDist >= 4) {
          isDragging = true;
          hoveredId = null;
          syncCursorClass();
        }
        if (isDragging) {
          const dx = event.clientX - lastX;
          const dy = event.clientY - lastY;
          lastX = event.clientX;
          lastY = event.clientY;
          app.viewport.orbitCameraByDelta(-dx * 0.6, -dy * 0.6);
        }
        return;
      }

      const hit = hitTestHandle(localX, localY);
      const nextHover = hit ? hit.id : null;
      if (nextHover !== hoveredId) {
        hoveredId = nextHover;
        canvas.title = hit ? `Snap to ${hit.label} View (or drag to orbit)` : 'Drag to Orbit Camera';
        syncCursorClass();
        draw();
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!isPointerDown) return;
      event.stopPropagation();
      const wasDragging = isDragging;
      isPointerDown = false;
      isDragging = false;
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }

      if (!wasDragging) {
        const rect = canvas.getBoundingClientRect();
        const hit = hitTestHandle(event.clientX - rect.left, event.clientY - rect.top);
        if (hit) {
          app.viewport.setCameraOrientation(hit.targetPan, hit.targetTilt);
        }
      }
      syncCursorClass();
      draw();
    };

    const handlePointerLeave = () => {
      if (isPointerDown) return;
      if (hoveredId !== null) {
        hoveredId = null;
        syncCursorClass();
        draw();
      }
    };

    const unsubOrient = app.viewport.onCameraOrientationChange((pan, tilt) => {
      currentPan = pan;
      currentTilt = tilt;
      draw();
    });

    if (app.viewport.getCameraOrientation(orientBuf)) {
      currentPan = orientBuf[0];
      currentTilt = orientBuf[1];
    }
    draw();

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);
    canvas.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      unsubOrient();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [app]);

  return (
    <div className={styles.wrapper} data-testid="viewport-viewcube">
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-label="Viewport Orientation Gizmo"
        title="Click an axis to snap view, or drag to orbit"
      />
    </div>
  );
}
