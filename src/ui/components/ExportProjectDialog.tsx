import { Check, Code2, Copy, Download, Globe, Package } from 'lucide-react';
import { useMemo, useState } from 'react';
import { sanitizeSceneFilename } from '../../editor/core/SceneTemplateCatalog';
import {
  EXPORT_LANGUAGE,
  generateRuntimeCodeSnippet,
  type ExportLanguage,
} from '../../editor/serialization/CodeSnippetGenerator';
import { useEditorApp } from '../EditorAppContext';
import { useSceneName } from '../hooks/useEditorState';
import { ICON_SIZE } from '../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import { SegmentedControl, type SegmentedOption } from './SegmentedControl';
import { ToggleInput } from './ToggleInput';
import styles from './ExportProjectDialog.module.css';

export interface ExportProjectDialogProps {
  open: boolean;
  onClose: () => void;
}

const EXPORT_TAB = {
  HTML: 'html',
  ZIP: 'zip',
  SNIPPET: 'snippet',
} as const;

type ExportTab = (typeof EXPORT_TAB)[keyof typeof EXPORT_TAB];

const LANGUAGE_OPTIONS: SegmentedOption<ExportLanguage>[] = [
  { value: EXPORT_LANGUAGE.JS, label: 'JavaScript', dataTestId: 'export-lang-js' },
  { value: EXPORT_LANGUAGE.TS, label: 'TypeScript', dataTestId: 'export-lang-ts' },
];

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
  const [activeTab, setActiveTab] = useState<ExportTab>(EXPORT_TAB.HTML);
  const [language, setLanguage] = useState<ExportLanguage>(EXPORT_LANGUAGE.JS);
  const [autoPlayAnimation, setAutoPlayAnimation] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  const safeSlug = sanitizeSceneFilename(sceneName);
  const htmlFilename = `${safeSlug}.html`;
  const zipFilename = `${safeSlug}_web.zip`;
  const entryFile = language === EXPORT_LANGUAGE.TS ? 'src/main.ts' : 'src/main.js';

  const snippet = useMemo(
    () =>
      generateRuntimeCodeSnippet({
        language,
        sceneFilePath: './scene.redgpu.json',
        assetBaseUrl: './assets/',
        autoPlayAnimation,
      }),
    [language, autoPlayAnimation]
  );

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

  const handleExportZip = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await app.exportWebProjectZipBlob({
        language,
        autoPlayAnimation,
      });
      triggerBlobDownload(blob, filename);
      app.notify('info', `Exported "${filename}"`, 'Export');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      app.notify('error', `Web Export failed: ${msg}`, 'Export');
    } finally {
      setExporting(false);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      app.notify('info', 'Runtime code snippet copied to clipboard.', 'Export');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      app.notify('error', 'Clipboard write failed in this browser context.', 'Export');
    }
  };

  return (
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="Export Web Project"
      subtitle="Export an instant double-click HTML file, a Vite project archive, or a code snippet."
      icon={<Package size={ICON_SIZE.MD} />}
      size={DIALOG_SIZE.LG}
      bodyNoPadding
      dataTestId="export-project-dialog"
      footerLeft={
        <span>
          {activeTab === EXPORT_TAB.HTML
            ? `Zero build · Open directly in browser · ${htmlFilename}`
            : activeTab === EXPORT_TAB.ZIP
              ? `Standalone Vite app · ${zipFilename}`
              : `Zero editor dependencies · redgpu + loadRedGPUScene`}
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
          {activeTab === EXPORT_TAB.HTML ? (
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
          ) : activeTab === EXPORT_TAB.ZIP ? (
            <button
              type="button"
              className={dialogShellStyles.btnPrimary}
              data-testid="export-download-zip-btn"
              disabled={exporting}
              onClick={() => void handleExportZip()}
            >
              <Download size={ICON_SIZE.SM} />
              <span>{exporting ? 'Packaging...' : 'Export .zip'}</span>
            </button>
          ) : (
            <button
              type="button"
              className={dialogShellStyles.btnPrimary}
              data-testid="export-copy-snippet-btn"
              onClick={() => void handleCopySnippet()}
            >
              {copied ? <Check size={ICON_SIZE.SM} /> : <Copy size={ICON_SIZE.SM} />}
              <span>{copied ? 'Copied' : 'Copy Snippet'}</span>
            </button>
          )}
        </>
      }
    >
      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === EXPORT_TAB.HTML}
          data-testid="export-tab-html"
          className={
            activeTab === EXPORT_TAB.HTML
              ? `${styles.tabBtn} ${styles.tabBtnActive}`
              : styles.tabBtn
          }
          onClick={() => setActiveTab(EXPORT_TAB.HTML)}
        >
          <Globe size={ICON_SIZE.SM} />
          <span>Standalone HTML (.html)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === EXPORT_TAB.ZIP}
          data-testid="export-tab-zip"
          className={
            activeTab === EXPORT_TAB.ZIP
              ? `${styles.tabBtn} ${styles.tabBtnActive}`
              : styles.tabBtn
          }
          onClick={() => setActiveTab(EXPORT_TAB.ZIP)}
        >
          <Package size={ICON_SIZE.SM} />
          <span>Vite Project (.zip)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === EXPORT_TAB.SNIPPET}
          data-testid="export-tab-snippet"
          className={
            activeTab === EXPORT_TAB.SNIPPET
              ? `${styles.tabBtn} ${styles.tabBtnActive}`
              : styles.tabBtn
          }
          onClick={() => setActiveTab(EXPORT_TAB.SNIPPET)}
        >
          <Code2 size={ICON_SIZE.SM} />
          <span>Code Snippet</span>
        </button>
      </div>

      <div className={styles.contentWrap}>
        <div className={styles.card}>
          {activeTab !== EXPORT_TAB.HTML ? (
            <div className={styles.row}>
              <div className={styles.labelCol}>
                <span className={styles.label}>Target Language</span>
                <span className={styles.hint}>Choose JavaScript or TypeScript entry template</span>
              </div>
              <SegmentedControl
                value={language}
                options={LANGUAGE_OPTIONS}
                ariaLabel="Export language"
                onChange={setLanguage}
              />
            </div>
          ) : null}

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

        {activeTab === EXPORT_TAB.HTML ? (
          <div className={styles.card}>
            <div className={styles.row}>
              <div className={styles.labelCol}>
                <span className={styles.label}>Single-File Instant Preview</span>
                <span className={styles.hint}>
                  No npm install or build step — double-click to view or drop onto any static host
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
        ) : activeTab === EXPORT_TAB.ZIP ? (
          <div className={styles.card}>
            <div className={styles.row}>
              <span className={styles.label}>Output Archive</span>
              <span className={styles.filePreview}>{zipFilename}</span>
            </div>
            <div className={styles.includedList}>
              <span className={styles.fileChip}>index.html</span>
              <span className={styles.fileChip}>package.json</span>
              <span className={styles.fileChip}>{entryFile}</span>
              <span className={styles.fileChip}>src/redgpu-scene-loader.js</span>
              <span className={styles.fileChip}>public/scene.redgpu.json</span>
              <span className={styles.fileChip}>public/assets/*</span>
              <span className={styles.fileChip}>README.md</span>
            </div>
          </div>
        ) : (
          <pre className={styles.codeBox} data-testid="export-snippet-code">
            <code>{snippet}</code>
          </pre>
        )}
      </div>
    </EditorDialogShell>
  );
}
