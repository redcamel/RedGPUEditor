import { AlertTriangle, CheckCircle2, Download, Rocket } from 'lucide-react';
import { useState } from 'react';
import { sanitizeSceneFilename } from '../../../editor/core/SceneTemplateCatalog';
import { useEditorApp } from '../../EditorAppContext';
import { useSceneName } from '../../hooks/useEditorState';
import { ICON_SIZE } from '../../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import { ToggleInput } from '../inputs/ToggleInput';
import styles from './ExportProjectDialog.module.css';

export interface ExportProjectDialogProps {
  open: boolean;
  onClose: () => void;
}

const EXPORT_MODE = {
  WEB_BUNDLE: 'web-bundle',
  STANDALONE_HTML: 'standalone-html',
} as const;

type ExportMode = (typeof EXPORT_MODE)[keyof typeof EXPORT_MODE];

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ExportProjectDialog({ open, onClose }: ExportProjectDialogProps) {
  const app = useEditorApp();
  const sceneName = useSceneName();
  const [mode, setMode] = useState<ExportMode>(EXPORT_MODE.WEB_BUNDLE);
  const [autoPlayAnimation, setAutoPlayAnimation] = useState(true);
  const [useCurrentCameraView, setUseCurrentCameraView] = useState(true);
  const [preventUnderFloor, setPreventUnderFloor] = useState(true);
  const [lockCameraControls, setLockCameraControls] = useState(false);
  const [minDistance, setMinDistance] = useState(0.5);
  const [maxDistance, setMaxDistance] = useState(200);
  const [exporting, setExporting] = useState(false);

  const safeSlug = sanitizeSceneFilename(sceneName);
  const isWebBundle = mode === EXPORT_MODE.WEB_BUNDLE;
  const outputFilename = isWebBundle ? `${safeSlug}-web.zip` : `${safeSlug}.html`;

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const publishOptions = {
        autoPlayAnimation,
        useCurrentCameraView,
        preventUnderFloor,
        lockCameraControls,
        minDistance,
        maxDistance,
      };
      const result = isWebBundle
        ? await app.exportStaticWebBundleZipBlob(publishOptions)
        : await app.exportStandaloneHtmlBlob(publishOptions);
      triggerBlobDownload(result.blob, result.filename);
      app.notify(
        'info',
        `Published ${isWebBundle ? 'web bundle' : 'standalone HTML'} "${result.filename}"`,
        'Publish'
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      app.notify('error', `Publish failed: ${msg}`, 'Publish');
    } finally {
      setExporting(false);
    }
  };

  return (
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="Publish Scene"
      subtitle="Package for static web hosting or download a single offline HTML file."
      icon={<Rocket size={ICON_SIZE.MD} />}
      size={DIALOG_SIZE.LG}
      bodyNoPadding
      dataTestId="export-project-dialog"
      footerLeft={
        <span>
          {isWebBundle
            ? 'Zero build · Binary streaming · Cached runtime'
            : 'Single file · Works offline via file://'}
        </span>
      }
      footerRight={
        <>
          <button
            type="button"
            className={dialogShellStyles.btnSecondary}
            data-testid="export-close-btn"
            onClick={onClose}
          >
            Close
          </button>
          <button
            type="button"
            className={dialogShellStyles.btnPrimary}
            data-testid={isWebBundle ? 'export-download-zip-btn' : 'export-download-html-btn'}
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            <Download size={ICON_SIZE.SM} />
            <span>
              {exporting ? 'Building...' : isWebBundle ? 'Download .zip' : 'Download .html'}
            </span>
          </button>
        </>
      }
    >
      <div className={styles.contentWrap}>
        <div className={styles.modeGrid} role="radiogroup" aria-label="Export format">
          <button
            type="button"
            role="radio"
            aria-checked={isWebBundle}
            className={`${styles.modeCard} ${isWebBundle ? styles.modeCardActive : ''}`}
            data-testid="export-mode-web-bundle"
            onClick={() => setMode(EXPORT_MODE.WEB_BUNDLE)}
          >
            <div className={styles.modeHeader}>
              <span className={styles.modeRadio}>
                {isWebBundle && <span className={styles.modeRadioDot} />}
              </span>
              <span className={styles.modeTitle}>Web Hosting Bundle</span>
              <span className={styles.modeExt}>.zip</span>
            </div>
            <span className={styles.modeDesc}>
              Upload unzipped folder to S3, Netlify, Vercel, or Nginx.
            </span>
            <div className={styles.modeBadges}>
              <span className={`${styles.modePill} ${styles.modePillWarn}`}>HTTP Server Only</span>
              <span className={`${styles.modePill} ${styles.modePillNeutral}`}>Production</span>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={!isWebBundle}
            className={`${styles.modeCard} ${!isWebBundle ? styles.modeCardActive : ''}`}
            data-testid="export-mode-standalone"
            onClick={() => setMode(EXPORT_MODE.STANDALONE_HTML)}
          >
            <div className={styles.modeHeader}>
              <span className={styles.modeRadio}>
                {!isWebBundle && <span className={styles.modeRadioDot} />}
              </span>
              <span className={styles.modeTitle}>Standalone HTML</span>
              <span className={styles.modeExt}>.html</span>
            </div>
            <span className={styles.modeDesc}>
              Share 1 file for reviews, demos, or offline presentations.
            </span>
            <div className={styles.modeBadges}>
              <span className={`${styles.modePill} ${styles.modePillOk}`}>
                Double-click (file://)
              </span>
              <span className={`${styles.modePill} ${styles.modePillNeutral}`}>Offline</span>
            </div>
          </button>
        </div>

        <div
          className={`${styles.callout} ${isWebBundle ? styles.calloutWarn : styles.calloutOk}`}
          role="note"
        >
          <span className={styles.calloutIcon}>
            {isWebBundle ? (
              <AlertTriangle size={ICON_SIZE.SM} />
            ) : (
              <CheckCircle2 size={ICON_SIZE.SM} />
            )}
          </span>
          <span>
            {isWebBundle ? (
              <>
                Requires an HTTP/HTTPS server (e.g.{' '}
                <code className={styles.calloutCode}>npx serve .</code> or static hosting) — cannot
                be opened directly by double-clicking <code className={styles.calloutCode}>index.html</code>.
              </>
            ) : (
              <>
                Opens directly by double-clicking — no local server or internet connection required.
              </>
            )}
          </span>
        </div>

        <div className={styles.card}>
          <div className={styles.row}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Auto-Play Timeline Animation</span>
              <span className={styles.hint}>Start active animation clip immediately on load</span>
            </div>
            <ToggleInput
              checked={autoPlayAnimation}
              onChange={setAutoPlayAnimation}
              ariaLabel="Auto-play timeline animation"
            />
          </div>

          <div className={styles.rowDivider} />

          <div className={styles.row}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Start From Current Viewport</span>
              <span className={styles.hint}>
                Capture current editor camera angle & framing as initial view
              </span>
            </div>
            <ToggleInput
              checked={useCurrentCameraView}
              onChange={setUseCurrentCameraView}
              ariaLabel="Start from current viewport camera"
            />
          </div>

          <div className={styles.row}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Lock Camera Controls</span>
              <span className={styles.hint}>
                Disable user orbit & zoom for fixed showcase or cinematic playback
              </span>
            </div>
            <ToggleInput
              checked={lockCameraControls}
              onChange={setLockCameraControls}
              ariaLabel="Lock camera controls"
            />
          </div>

          <div className={`${styles.row} ${lockCameraControls ? styles.rowDisabled : ''}`}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Prevent Under-Floor Orbit</span>
              <span className={styles.hint}>Clamp vertical tilt above ground plane</span>
            </div>
            <ToggleInput
              checked={preventUnderFloor}
              onChange={setPreventUnderFloor}
              ariaLabel="Prevent under-floor orbit"
            />
          </div>

          <div className={`${styles.row} ${lockCameraControls ? styles.rowDisabled : ''}`}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Zoom Distance Limits</span>
              <span className={styles.hint}>Minimum and maximum camera orbit distance</span>
            </div>
            <div className={styles.zoomInputs}>
              <label className={styles.zoomField}>
                <span>Min</span>
                <input
                  type="number"
                  className={styles.zoomInput}
                  min={0.1}
                  step={0.5}
                  value={minDistance}
                  disabled={lockCameraControls}
                  onChange={(e) => {
                    const next = Number.parseFloat(e.target.value);
                    if (Number.isFinite(next) && next >= 0.1) {
                      setMinDistance(next);
                    }
                  }}
                />
              </label>
              <label className={styles.zoomField}>
                <span>Max</span>
                <input
                  type="number"
                  className={styles.zoomInput}
                  min={0.1}
                  step={5}
                  value={maxDistance}
                  disabled={lockCameraControls}
                  onChange={(e) => {
                    const next = Number.parseFloat(e.target.value);
                    if (Number.isFinite(next) && next >= 0.1) {
                      setMaxDistance(next);
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.row}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Output Package</span>
              <span className={styles.hint}>
                {isWebBundle ? 'Zero-build static deploy files' : 'All assets embedded inside HTML'}
              </span>
            </div>
            <span className={styles.filePreview} title={outputFilename}>
              {outputFilename}
            </span>
          </div>
          <div className={styles.includedList}>
            {isWebBundle ? (
              <>
                <span className={styles.fileChip}>index.html</span>
                <span className={styles.fileChip}>runtime.js (cached ESM)</span>
                <span className={styles.fileChip}>scene.redgpu (binary)</span>
                <span className={styles.fileChip}>logo.webp</span>
              </>
            ) : (
              <>
                <span className={styles.fileChip}>embedded RedGPU engine</span>
                <span className={styles.fileChip}>inlined scene loader</span>
                <span className={styles.fileChip}>inlined scene.redgpu.json</span>
                <span className={styles.fileChip}>embedded Data URL assets</span>
              </>
            )}
          </div>
        </div>
      </div>
    </EditorDialogShell>
  );
}
