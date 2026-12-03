import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import 'reddokia/style.css';
import './ui/tokens.css';
import { EditorApp } from './editor/EditorApp';
import { EditorAppContext } from './ui/EditorAppContext';
import { applyEditorTheme, loadSavedEditorTheme } from './ui/themes';
import { WorkspaceShell } from './ui/WorkspaceShell';

applyEditorTheme(loadSavedEditorTheme());
const editorApp = new EditorApp();

const rootElement = document.getElementById('editor-root');
if (!rootElement) {
  throw new Error('Failed to find #editor-root container.');
}

createRoot(rootElement).render(
  <StrictMode>
    <EditorAppContext.Provider value={editorApp}>
      <WorkspaceShell />
    </EditorAppContext.Provider>
  </StrictMode>
);
