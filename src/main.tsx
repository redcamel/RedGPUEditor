import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import 'reddokia/style.css';
import './ui/tokens.css';
import { EditorApp } from './editor/EditorApp';
import { loadAllPresets } from './editor/core/PresetStore';
import { EditorAppContext } from './ui/EditorAppContext';
import { EditorTooltipProvider } from './ui/components/overlays/EditorTooltip';
import { applyEditorTheme, loadSavedEditorTheme } from './ui/themes';
import { WorkspaceShell } from './ui/WorkspaceShell';

applyEditorTheme(loadSavedEditorTheme());
const editorApp = new EditorApp();

const rootElement = document.getElementById('editor-root');
if (!rootElement) {
  throw new Error('Failed to find #editor-root container.');
}

const presetsPromise = loadAllPresets(import.meta.env.BASE_URL);
const bootTimeout = new Promise<void>((resolve) => {
  setTimeout(resolve, 150);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Service worker registration is optional for PWA installability.
    });
  });
}

void Promise.race([presetsPromise, bootTimeout]).then(() => {
  createRoot(rootElement).render(
    <StrictMode>
      <EditorTooltipProvider>
        <EditorAppContext.Provider value={editorApp}>
          <WorkspaceShell />
        </EditorAppContext.Provider>
      </EditorTooltipProvider>
    </StrictMode>
  );
});
