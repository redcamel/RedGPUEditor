import { useEffect, useRef, useState } from 'react';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { NODE_KIND } from '../../../editor/core/PrimitiveTypes';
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

    let disposed = false;

    const unsubScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, () => {
      setInitError(app.viewport.initError);
    });

    const unsubReady = app.viewport.onReady(() => {
      void app.restoreAutoSnapshot().then((restored) => {
        if (disposed || !app.viewport.isReady) return;
        if (!restored && app.viewport.getUserSceneChildren().length === 0) {
          app.addNode(NODE_KIND.BOX);
        }
      });
    });

    void app.viewport.mount(canvas);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      app.viewport.requestResize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(container);

    return () => {
      disposed = true;
      observer.disconnect();
      unsubReady();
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
