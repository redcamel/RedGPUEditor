import { useEffect, useRef, useState } from 'react';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { PRIMITIVE_KIND } from '../../../editor/core/PrimitiveTypes';
import { ViewportToolbar } from '../../components/ViewportToolbar';
import { useEditorApp } from '../../EditorAppContext';
import styles from './ViewportPanel.module.css';

export function ViewportPanel() {
  const app = useEditorApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const unsubScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, () => {
      setInitError(app.viewport.initError);
    });

    app.viewport.onReady(() => {
      if (app.viewport.getUserSceneChildren().length === 0) {
        app.addPrimitive(PRIMITIVE_KIND.BOX);
      }
    });

    void app.viewport.mount(canvas);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      app.viewport.requestResize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      unsubScene();
      app.viewport.unmount();
    };
  }, [app]);

  return (
    <div ref={containerRef} className={styles.viewportContainer}>
      <ViewportToolbar />
      <canvas ref={canvasRef} className={styles.canvas} />
      {initError ? <div className={styles.errorOverlay}>{initError}</div> : null}
    </div>
  );
}
