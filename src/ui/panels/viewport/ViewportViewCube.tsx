import { useEffect, useRef } from 'react';
import { EditorTooltip } from '../../components/EditorTooltip';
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

interface ViewportViewCubeProps {
  isQuad?: boolean;
  quadSplitX?: number;
}

export function ViewportViewCube({ isQuad = false, quadSplitX = 0.5 }: ViewportViewCubeProps) {
  const app = useEditorApp();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const cubeRef = useRef<HTMLDivElement | null>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const cube = cubeRef.current;
    if (!wrapper || !cube) return;

    const orientBuf = new Float32Array(2);
    const applyTransform = (pan: number, tilt: number) => {
      cube.style.transform = `rotateX(${tilt.toFixed(2)}deg) rotateY(${(-pan).toFixed(2)}deg)`;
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
  }, [app]);

  return (
    <div
      ref={wrapperRef}
      className={styles.wrapper}
      style={
        isQuad ? { right: `calc(${((1 - quadSplitX) * 100).toFixed(3)}% + 12px)` } : undefined
      }
      data-testid="viewport-viewcube"
      aria-label="Viewport Orientation Cube"
    >
      <div ref={cubeRef} className={styles.cube}>
        {FACES.map((face) => (
          <EditorTooltip
            key={face.id}
            content={`Snap to ${face.label} View (or drag to orbit)`}
          >
            <button
              type="button"
              className={`${styles.face} ${face.faceClass} ${face.axisClass}`}
              aria-label={`Snap to ${face.label} View`}
              onClick={(event) => {
                event.stopPropagation();
                if (draggedRef.current) {
                  draggedRef.current = false;
                  return;
                }
                app.viewport.setCameraOrientation(face.targetPan, face.targetTilt);
              }}
            >
              <span className={styles.faceLabel}>{face.label}</span>
            </button>
          </EditorTooltip>
        ))}
      </div>
    </div>
  );
}
