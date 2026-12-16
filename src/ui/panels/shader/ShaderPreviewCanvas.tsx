import * as RedGPU from 'redgpu';
import { Box, ChevronDown, ChevronRight, Circle, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  isShaderPipelineChanged,
  type CustomShaderSnapshot,
} from '../../../editor/core/ShaderTypes';
import { createShaderMaterialFromSnapshot } from '../../../editor/viewport/material/ViewportMaterialBridge';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import styles from './ShaderPreviewCanvas.module.css';

const PREVIEW_SHAPE = Object.freeze({
  SPHERE: 'sphere',
  BOX: 'box',
  PLANE: 'plane',
} as const);

type PreviewShape = (typeof PREVIEW_SHAPE)[keyof typeof PREVIEW_SHAPE];

export interface ShaderPreviewCanvasProps {
  shader: CustomShaderSnapshot;
  hasCompileError?: boolean;
}

type PreviewGeometry =
  | RedGPU.Primitive.Sphere
  | RedGPU.Primitive.Box
  | RedGPU.Primitive.Plane;

interface PreviewRuntime {
  ctx: RedGPU.Context.RedGPUContext;
  renderer: RedGPU.Renderer;
  camera: RedGPU.Camera.PerspectiveCamera;
  mesh: RedGPU.Display.Mesh;
  geometries: Record<PreviewShape, PreviewGeometry>;
  material: RedGPU.Material.ShaderMaterial;
  appliedShader: CustomShaderSnapshot;
  yaw: number;
  pitch: number;
  elapsedSec: number;
  lastFrameMs: number;
  running: boolean;
}

const ORBIT_RADIUS = 2.6;

function updateCameraOrbit(
  camera: RedGPU.Camera.PerspectiveCamera,
  yaw: number,
  pitch: number
): void {
  const cosPitch = Math.cos(pitch);
  const cx = ORBIT_RADIUS * cosPitch * Math.sin(yaw);
  const cy = ORBIT_RADIUS * Math.sin(pitch);
  const cz = ORBIT_RADIUS * cosPitch * Math.cos(yaw);
  camera.setPosition(cx, cy, cz);
  camera.lookAt(0, 0, 0);
}

export function ShaderPreviewCanvas({
  shader,
  hasCompileError = false,
}: ShaderPreviewCanvasProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [shape, setShape] = useState<PreviewShape>(PREVIEW_SHAPE.SPHERE);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<PreviewRuntime | null>(null);
  const latestShaderRef = useRef<CustomShaderSnapshot>(shader);
  const latestShapeRef = useRef<PreviewShape>(shape);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  latestShaderRef.current = shader;
  latestShapeRef.current = shape;

  // Mount independent lightweight RedGPUContext on an effect-owned <canvas>
  // (RedGPUContext.destroy() detaches its canvas from DOM, so React StrictMode double-mount
  // must own a dedicated canvas element per effect invocation rather than sharing a JSX ref).
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof navigator === 'undefined' || !('gpu' in navigator)) {
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.className = styles.canvas;
    box.appendChild(canvas);

    let disposed = false;
    let visibilityObserver: IntersectionObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let isVisibleInDom = true;

    const syncRunning = () => {
      const rt = runtimeRef.current;
      if (!rt || disposed) return;
      const shouldRun = isVisibleInDom && document.visibilityState === 'visible';
      if (shouldRun && !rt.running) {
        rt.lastFrameMs = performance.now();
        rt.running = true;
        rt.renderer.start(rt.ctx, (nowMs: number) => {
          const dtSec = (nowMs - rt.lastFrameMs) * 0.001;
          rt.lastFrameMs = nowMs;
          const clamped = dtSec > 0 ? (dtSec > 0.05 ? 0.05 : dtSec) : 0;
          rt.elapsedSec += clamped;
          if (rt.material.getUniform('uTime') !== undefined) {
            rt.material.setUniform('uTime', rt.elapsedSec);
          }
        });
      } else if (!shouldRun && rt.running) {
        rt.running = false;
        rt.renderer.stop(rt.ctx);
      }
    };

    const handleVisibilityChange = () => {
      syncRunning();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (typeof IntersectionObserver !== 'undefined') {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          const first = entries[0];
          isVisibleInDom = Boolean(first && first.isIntersecting && first.intersectionRect.width > 0);
          syncRunning();
        },
        { threshold: 0.01 }
      );
      visibilityObserver.observe(box);
    }

    RedGPU.init(
      canvas,
      (ctx) => {
        if (disposed) {
          try {
            ctx.destroy();
          } catch {
            // ignore teardown errors
          }
          return;
        }

        ctx.backgroundColor.setColorByHEX('#0f131a');
        const initRect = box.getBoundingClientRect();
        if (initRect.width > 0 && initRect.height > 0) {
          ctx.setSize(Math.round(initRect.width), Math.round(initRect.height));
        }
        const scene = new RedGPU.Display.Scene();
        const camera = new RedGPU.Camera.PerspectiveCamera();
        camera.fieldOfView = 42;
        camera.nearClipping = 0.1;
        camera.farClipping = 30;
        const initYaw = 0.45;
        const initPitch = 0.25;
        updateCameraOrbit(camera, initYaw, initPitch);

        const view = new RedGPU.Display.View3D(ctx, scene, camera);
        view.setSize('100%', '100%');
        ctx.addView(view);

        const geometries: Record<PreviewShape, PreviewGeometry> = {
          [PREVIEW_SHAPE.SPHERE]: new RedGPU.Primitive.Sphere(ctx, 0.85, 48, 36),
          [PREVIEW_SHAPE.BOX]: new RedGPU.Primitive.Box(ctx, 1.25, 1.25, 1.25),
          [PREVIEW_SHAPE.PLANE]: new RedGPU.Primitive.Plane(ctx, 1.7, 1.7),
        };
        const initialSnap = latestShaderRef.current;
        const material = createShaderMaterialFromSnapshot(ctx, initialSnap);
        const mesh = new RedGPU.Display.Mesh(ctx, geometries[latestShapeRef.current], material);
        scene.addChild(mesh);

        const renderer = new RedGPU.Renderer();
        runtimeRef.current = {
          ctx,
          renderer,
          camera,
          mesh,
          geometries,
          material,
          appliedShader: initialSnap,
          yaw: initYaw,
          pitch: initPitch,
          elapsedSec: 0,
          lastFrameMs: performance.now(),
          running: false,
        };

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            const rt = runtimeRef.current;
            if (!rt || disposed || rt.ctx.destroyed) return;
            const rect = box.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              rt.ctx.setSize(Math.round(rect.width), Math.round(rect.height));
            }
          });
          resizeObserver.observe(box);
        }

        syncRunning();
      },
      () => {
        // Silently degrade if secondary WebGPU context cannot initialize (e.g. headless test).
      }
    );

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      visibilityObserver?.disconnect();
      resizeObserver?.disconnect();
      const rt = runtimeRef.current;
      runtimeRef.current = null;
      if (rt) {
        try {
          if (rt.running) rt.renderer.stop(rt.ctx);
          rt.renderer.destroy();
        } catch {
          // ignore teardown errors
        }
        try {
          rt.material.destroy();
        } catch {
          // ignore teardown errors
        }
        try {
          rt.ctx.destroy();
        } catch {
          // ignore teardown errors
        }
      }
      if (canvas.parentNode) {
        canvas.remove();
      }
    };
  }, []);

  // Sync geometry shape changes without recreating context
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.mesh.geometry = rt.geometries[shape];
  }, [shape]);

  // Sync shader source / uniform updates cleanly
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt || rt.ctx.destroyed) return;

    if (isShaderPipelineChanged(rt.appliedShader, shader)) {
      const prevMat = rt.material;
      const nextMat = createShaderMaterialFromSnapshot(rt.ctx, shader);
      rt.mesh.material = nextMat;
      rt.material = nextMat;
      rt.appliedShader = shader;
      if (nextMat.getUniform('uTime') !== undefined) {
        nextMat.setUniform('uTime', rt.elapsedSec);
      }
      if (prevMat !== nextMat) {
        try {
          prevMat.destroy();
        } catch {
          // ignore teardown errors
        }
      }
      return;
    }

    for (let i = 0; i < shader.uniforms.length; i += 1) {
      const entry = shader.uniforms[i];
      if (entry.name === 'uTime' || entry.kind === 'texture') continue;
      if (typeof entry.value === 'number' || Array.isArray(entry.value)) {
        rt.material.setUniform(entry.name, entry.value);
      }
    }
    rt.appliedShader = shader;
  }, [shader]);

  return (
    <div className={styles.wrap} data-testid="shader-preview-container">
      <div className={styles.header}>
        <button
          type="button"
          className={styles.titleBtn}
          aria-expanded={isOpen}
          data-testid="shader-preview-toggle"
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span>Live Preview</span>
        </button>
        {isOpen ? (
          <div className={styles.shapeGroup}>
            <EditorTooltip content="Sphere">
              <button
                type="button"
                className={
                  shape === PREVIEW_SHAPE.SPHERE
                    ? `${styles.shapeBtn} ${styles.shapeBtnActive}`
                    : styles.shapeBtn
                }
                aria-label="Preview Sphere"
                onClick={() => setShape(PREVIEW_SHAPE.SPHERE)}
              >
                <Circle size={12} />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Box">
              <button
                type="button"
                className={
                  shape === PREVIEW_SHAPE.BOX
                    ? `${styles.shapeBtn} ${styles.shapeBtnActive}`
                    : styles.shapeBtn
                }
                aria-label="Preview Box"
                onClick={() => setShape(PREVIEW_SHAPE.BOX)}
              >
                <Box size={12} />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Plane">
              <button
                type="button"
                className={
                  shape === PREVIEW_SHAPE.PLANE
                    ? `${styles.shapeBtn} ${styles.shapeBtnActive}`
                    : styles.shapeBtn
                }
                aria-label="Preview Plane"
                onClick={() => setShape(PREVIEW_SHAPE.PLANE)}
              >
                <Square size={12} />
              </button>
            </EditorTooltip>
          </div>
        ) : null}
      </div>

      <div
        ref={boxRef}
        className={[
          styles.canvasBox,
          hasCompileError ? styles.canvasBoxError : '',
          !isOpen ? styles.canvasBoxHidden : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          dragRef.current.active = true;
          dragRef.current.lastX = event.clientX;
          dragRef.current.lastY = event.clientY;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!dragRef.current.active) return;
          const dx = event.clientX - dragRef.current.lastX;
          const dy = event.clientY - dragRef.current.lastY;
          dragRef.current.lastX = event.clientX;
          dragRef.current.lastY = event.clientY;
          const rt = runtimeRef.current;
          if (!rt) return;
          rt.yaw -= dx * 0.012;
          rt.pitch = Math.max(-1.35, Math.min(1.35, rt.pitch + dy * 0.012));
          updateCameraOrbit(rt.camera, rt.yaw, rt.pitch);
        }}
        onPointerUp={(event) => {
          dragRef.current.active = false;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
      >
        {hasCompileError ? <span className={styles.errorBadge}>WGSL Error</span> : null}
      </div>
    </div>
  );
}
