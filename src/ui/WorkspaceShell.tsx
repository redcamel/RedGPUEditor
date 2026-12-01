import { useEffect, useMemo, useRef } from 'react';
import {
  RedDokia,
  type RedDokiaLayoutSchema,
  type RedDokiaViewSchema,
} from 'reddokia/react';
import { PRIMITIVE_KIND } from '../editor/core/PrimitiveTypes';
import { useEditorApp } from './EditorAppContext';
import { useHistoryStatus, useSelectedIds } from './hooks/useEditorState';
import { HierarchyPanel } from './panels/hierarchy/HierarchyPanel';
import { InspectorPanel } from './panels/inspector/InspectorPanel';
import { ViewportPanel } from './panels/viewport/ViewportPanel';
import styles from './WorkspaceShell.module.css';

function StatusBarLeft() {
  const selectedIds = useSelectedIds();
  const history = useHistoryStatus();
  return (
    <div className={styles.statusSegment}>
      <span>Selected: {selectedIds.length}</span>
      <span>
        Undo: {history.undoCount} / Redo: {history.redoCount}
      </span>
    </div>
  );
}

function StatusBarRight() {
  return (
    <div className={styles.statusSegment}>
      <span className={styles.statusAccent}>WebGPU</span>
      <span>RedGPU Editor v0.0.1</span>
    </div>
  );
}

function downloadJsonFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function WorkspaceShell() {
  const app = useEditorApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    app.keymap.attach(window);
    return () => {
      app.keymap.detach();
    };
  }, [app]);

  const views = useMemo<RedDokiaViewSchema[]>(
    () => [
      {
        id: 'hierarchy',
        title: 'Hierarchy',
        component: HierarchyPanel,
        closable: false,
      },
      {
        id: 'viewport',
        title: '3D Viewport',
        component: ViewportPanel,
        closable: false,
      },
      {
        id: 'inspector',
        title: 'Inspector',
        component: InspectorPanel,
        closable: false,
      },
    ],
    []
  );

  const layout = useMemo<RedDokiaLayoutSchema>(
    () => ({
      topBar: {
        logoText: 'REDGPU',
        title: 'Editor v0.0.1',
        menus: [
          {
            id: 'file',
            label: 'File',
            items: [
              {
                id: 'export-json',
                label: 'Export scene.redgpu.json',
                action: () => {
                  const json = app.exportSceneJson();
                  downloadJsonFile('scene.redgpu.json', json);
                },
              },
              {
                id: 'import-json',
                label: 'Import scene.redgpu.json...',
                action: () => {
                  fileInputRef.current?.click();
                },
              },
            ],
          },
          {
            id: 'edit',
            label: 'Edit',
            items: [
              {
                id: 'undo',
                label: 'Undo',
                shortcut: 'Ctrl+Z',
                action: () => {
                  app.history.undo();
                },
              },
              {
                id: 'redo',
                label: 'Redo',
                shortcut: 'Ctrl+Shift+Z',
                action: () => {
                  app.history.redo();
                },
              },
              {
                id: 'delete',
                label: 'Delete Selected',
                shortcut: 'Del',
                dividerBefore: true,
                danger: true,
                action: () => {
                  app.removeSelectedObjects();
                },
              },
            ],
          },
          {
            id: 'create',
            label: 'Create',
            items: [
              {
                id: 'create-box',
                label: 'Box',
                action: () => {
                  app.addPrimitive(PRIMITIVE_KIND.BOX);
                },
              },
              {
                id: 'create-sphere',
                label: 'Sphere',
                action: () => {
                  app.addPrimitive(PRIMITIVE_KIND.SPHERE);
                },
              },
              {
                id: 'create-plane',
                label: 'Plane',
                action: () => {
                  app.addPrimitive(PRIMITIVE_KIND.PLANE);
                },
              },
            ],
          },
          {
            id: 'view',
            label: 'View',
            items: [
              {
                id: 'reset-layout',
                label: 'Reset Layout',
                action: (controller) => {
                  controller.resetLayout();
                },
              },
            ],
          },
        ],
      },
      leftTopEdgeBar: {
        children: ['hierarchy'],
        size: 260,
        minSize: 180,
      },
      contents: {
        children: ['viewport'],
      },
      rightTopEdgeBar: {
        children: ['inspector'],
        size: 300,
        minSize: 220,
      },
      statusBar: {
        left: StatusBarLeft,
        right: StatusBarRight,
      },
    }),
    [app]
  );

  return (
    <div className={styles.shellRoot}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className={styles.hiddenFileInput}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          void file.text().then((text) => {
            app.importSceneJson(text);
          });
        }}
      />
      <RedDokia
        views={views}
        layout={layout}
        theme="dark"
        storageKey="redgpu-editor-layout-v0.0.1"
        onViewResize={(events) => {
          const viewportResize = events.viewport;
          if (viewportResize) {
            app.viewport.requestResize(viewportResize.width, viewportResize.height);
          }
        }}
      />
    </div>
  );
}
