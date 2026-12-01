import { createContext, useContext } from 'react';
import type { EditorApp } from '../editor/EditorApp';

export const EditorAppContext = createContext<EditorApp | null>(null);

export function useEditorApp(): EditorApp {
  const app = useContext(EditorAppContext);
  if (!app) {
    throw new Error('useEditorApp must be used inside EditorAppContext.Provider.');
  }
  return app;
}
