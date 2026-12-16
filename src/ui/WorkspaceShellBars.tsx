import { Play, Rocket } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import packageJson from '../../package.json';
import { EDITOR_EVENT } from '../editor/core/EditorEventBus';
import { formatBytesToMB } from '../editor/core/RenderDiagnosticsTypes';
import { DEFAULT_SCENE_NAME, normalizeSceneName } from '../editor/core/SceneTemplateCatalog';
import { useEditorApp } from './EditorAppContext';
import { McpStatusPopover } from './components/overlays/McpStatusPopover';
import { StatusBarTaskProgress } from './components/overlays/StatusBarTaskProgress';
import { ICON_SIZE } from './iconSizes';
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
  const app = useEditorApp();
  const sceneName = useSceneName();
  const localFile = useLocalFileState();
  const selectedIds = useSelectedIds();
  const history = useHistoryStatus();
  const savedAt = useLastSavedAt();
  const isDirty = useIsDirty();
  const displayName = localFile.fileName ?? sceneName;
  const titleText = localFile.fileName ? `${sceneName} (${localFile.fileName})` : sceneName;
  const savedLabel = savedAt
    ? `${localFile.hasHandle ? 'Saved (Local)' : 'Saved (Browser)'} ${formatSavedTime(savedAt)}`
    : 'Unsaved';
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
        <button
          type="button"
          className={styles.statusDirtyBtn}
          data-testid="status-dirty"
          title="Click to save now (Ctrl+S)"
          onClick={() => {
            app.eventBus.emit(EDITOR_EVENT.LOCAL_FILE_ACTION_REQUESTED, { action: 'save' });
          }}
        >
          <span className={styles.statusDirtyDot} aria-hidden="true" />
          Unsaved changes
        </button>
      ) : (
        <span data-testid="status-saved">{savedLabel}</span>
      )}
      <StatusBarTaskProgress />
    </div>
  );
}

export function TopBarRight() {
  const app = useEditorApp();
  return (
    <div className={styles.topBarRight}>
      <McpStatusPopover />
      <button
        type="button"
        className={styles.topBarPreviewBtn}
        data-testid="topbar-preview-btn"
        title="Preview published runtime in a new browser tab"
        onClick={() => {
          app.eventBus.emit(EDITOR_EVENT.LOCAL_FILE_ACTION_REQUESTED, { action: 'preview' });
        }}
      >
        <Play size={ICON_SIZE.XS} />
        <span>Preview</span>
      </button>
      <button
        type="button"
        className={styles.topBarPublishBtn}
        data-testid="topbar-publish-btn"
        title="Publish scene for web hosting or standalone HTML"
        onClick={() => {
          app.eventBus.emit(EDITOR_EVENT.LOCAL_FILE_ACTION_REQUESTED, { action: 'publish' });
        }}
      >
        <Rocket size={ICON_SIZE.XS} />
        <span>Publish</span>
      </button>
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
      <span>{`RedGPU Editor v${EDITOR_VERSION}`}</span>
    </div>
  );
}
