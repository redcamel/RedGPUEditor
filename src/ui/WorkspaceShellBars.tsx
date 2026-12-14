import { useEffect, useRef, useState } from 'react';
import packageJson from '../../package.json';
import { formatBytesToMB } from '../editor/core/RenderDiagnosticsTypes';
import { DEFAULT_SCENE_NAME, normalizeSceneName } from '../editor/core/SceneTemplateCatalog';
import { useEditorApp } from './EditorAppContext';
import { StatusBarTaskProgress } from './components/StatusBarTaskProgress';
import {
  useHistoryStatus,
  useIsDirty,
  useLastSavedAt,
  useLocalFileState,
  usePerformanceMetrics,
  useSceneName,
  useSelectedIds,
} from './hooks/useEditorState';
import styles from './WorkspaceShell.module.css';

const EDITOR_VERSION = packageJson.version;

function formatSavedTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function ViewportSceneTitle() {
  const app = useEditorApp();
  const sceneName = useSceneName();
  const localFile = useLocalFileState();
  const isDirty = useIsDirty();
  const [draft, setDraft] = useState(sceneName);
  const cancelledRef = useRef(false);

  useEffect(() => {
    setDraft(sceneName);
  }, [sceneName]);

  const commit = () => {
    const normalized = normalizeSceneName(draft);
    setDraft(normalized);
    if (normalized !== sceneName) {
      app.setSceneName(normalized);
    }
  };

  return (
    <div className={styles.viewportTitleWrap}>
      {isDirty ? (
        <span
          className={styles.viewportTitleDirtyDot}
          title="Unsaved changes"
          aria-hidden="true"
        />
      ) : null}
      <input
        type="text"
        className={styles.viewportTitleInput}
        data-testid="viewport-scene-title-input"
        aria-label="Scene title"
        title="Click to rename scene"
        value={draft}
        placeholder={DEFAULT_SCENE_NAME}
        maxLength={80}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (cancelledRef.current) {
            cancelledRef.current = false;
            return;
          }
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelledRef.current = true;
            setDraft(sceneName);
            event.currentTarget.blur();
          }
        }}
      />
      {localFile.fileName ? (
        <span
          className={styles.viewportTitleFileBadge}
          data-testid="viewport-local-file-badge"
          title={`Linked file: ${localFile.fileName}`}
        >
          {localFile.fileName}
        </span>
      ) : null}
    </div>
  );
}

export function StatusBarLeft() {
  const sceneName = useSceneName();
  const localFile = useLocalFileState();
  const selectedIds = useSelectedIds();
  const history = useHistoryStatus();
  const savedAt = useLastSavedAt();
  const isDirty = useIsDirty();
  const displayName = localFile.fileName ?? sceneName;
  const titleText = localFile.fileName ? `${sceneName} (${localFile.fileName})` : sceneName;
  return (
    <div className={styles.statusSegment}>
      <span
        className={styles.statusSceneName}
        data-testid="status-scene-name"
        title={titleText}
      >
        {displayName}
      </span>
      <span>Selected: {selectedIds.length}</span>
      <span>
        Undo: {history.undoCount} / Redo: {history.redoCount}
      </span>
      {isDirty ? (
        <span className={styles.statusDirty} data-testid="status-dirty">
          <span className={styles.statusDirtyDot} aria-hidden="true" />
          Unsaved changes
        </span>
      ) : (
        <span data-testid="status-saved">
          {savedAt ? `Saved ${formatSavedTime(savedAt)}` : 'Unsaved'}
        </span>
      )}
      <StatusBarTaskProgress />
    </div>
  );
}

export function StatusBarRight() {
  const metrics = usePerformanceMetrics();
  return (
    <div className={styles.statusSegment} data-testid="status-telemetry">
      <span>{metrics.fps} FPS</span>
      <span>DC: {metrics.drawCalls}</span>
      <span>Tri: {metrics.triangles.toLocaleString()}</span>
      <span>VRAM: {formatBytesToMB(metrics.vramTotalBytes)}</span>
      <span className={styles.statusAccent}>WebGPU</span>
      <span>{`RedGPU Editor v${EDITOR_VERSION}`}</span>
    </div>
  );
}
