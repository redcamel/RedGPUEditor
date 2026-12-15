import { Download, Globe } from 'lucide-react';
import { useState } from 'react';
import { sanitizeSceneFilename } from '../../editor/core/SceneTemplateCatalog';
import { useEditorApp } from '../EditorAppContext';
import { useSceneName } from '../hooks/useEditorState';
import { ICON_SIZE } from '../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import { ToggleInput } from './ToggleInput';
import styles from './ExportProjectDialog.module.css';

export interface ExportProjectDialogProps {
  open: boolean;
  onClose: () => void;
}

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
  const [autoPlayAnimation, setAutoPlayAnimation] = useState(true);
  const [exporting, setExporting] = useState(false);

  const safeSlug = sanitizeSceneFilename(sceneName);
  const htmlFilename = `${safeSlug}.html`;

  const handleExportHtml = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await app.exportStandaloneHtmlBlob({ autoPlayAnimation });
      triggerBlobDownload(blob, filename);
      app.notify('info', `Exported standalone "${filename}"`, 'Export');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      app.notify('error', `HTML Export failed: ${msg}`, 'Export');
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
      title="Export Standalone HTML"
      subtitle="Export a self-contained offline HTML file that opens directly in any WebGPU browser."
      icon={<Globe size={ICON_SIZE.MD} />}
      size={DIALOG_SIZE.MD}
      bodyNoPadding
      dataTestId="export-project-dialog"
      footerLeft={<span>Zero build · Double-click to preview · {htmlFilename}</span>}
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
            data-testid="export-download-html-btn"
            disabled={exporting}
            onClick={() => void handleExportHtml()}
          >
            <Download size={ICON_SIZE.SM} />
            <span>{exporting ? 'Building...' : 'Export .html'}</span>
          </button>
        </>
      }
    >
      <div className={styles.contentWrap}>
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
        </div>

        <div className={styles.card}>
          <div className={styles.row}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Output File</span>
              <span className={styles.hint}>
                No server or npm install required — works directly via file:// or static hosting
              </span>
            </div>
            <span className={styles.filePreview}>{htmlFilename}</span>
          </div>
          <div className={styles.includedList}>
            <span className={styles.fileChip}>embedded RedGPU engine (offline)</span>
            <span className={styles.fileChip}>inlined redgpu-scene-loader</span>
            <span className={styles.fileChip}>inlined scene.redgpu.json</span>
            <span className={styles.fileChip}>embedded Data URL assets</span>
          </div>
        </div>
      </div>
    </EditorDialogShell>
  );
}
