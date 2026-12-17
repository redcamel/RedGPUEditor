import { ExternalLink, Info } from 'lucide-react';
import { useMemo } from 'react';
import {
  REDGPU_EXTERNAL_URLS,
  formatGpuAdapterSummary,
  getDetectorReport,
} from '../../../editor/core/systemDiagnosticsInfo';
import { useEditorApp } from '../../EditorAppContext';
import { ICON_SIZE } from '../../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import styles from './AboutDialog.module.css';

const ABOUT_LINKS = Object.freeze([
  { label: 'RedGPU GitHub', url: REDGPU_EXTERNAL_URLS.REDGPU_GITHUB },
  { label: 'RedGPUEditor GitHub', url: REDGPU_EXTERNAL_URLS.REDGPU_EDITOR_GITHUB },
] as const);

export interface AboutDialogProps {
  open: boolean;
  editorVersion: string;
  redgpuVersion: string;
  reddokiaVersion: string;
  onClose: () => void;
}

export function AboutDialog({
  open,
  editorVersion,
  redgpuVersion,
  reddokiaVersion,
  onClose,
}: AboutDialogProps) {
  const app = useEditorApp();

  const detectorReport = useMemo(() => {
    if (!open) return null;
    return getDetectorReport(app.viewport.redGPUContext);
  }, [open, app]);

  const gpuSummary = formatGpuAdapterSummary(detectorReport);

  return (
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="About RedGPU Editor"
      subtitle="WebGPU 3D Scene Authoring & Publishing Studio"
      icon={<Info size={ICON_SIZE.MD} />}
      size={DIALOG_SIZE.MD}
      dataTestId="about-dialog"
      footerRight={
        <button type="button" className={dialogShellStyles.btnPrimary} onClick={onClose}>
          Close
        </button>
      }
    >
      <div className={styles.body}>
        <div className={styles.hero}>
          <img
            src={`${import.meta.env.BASE_URL}icons/logo-512.webp`}
            alt="RedGPU"
            className={styles.logo}
          />
          <div className={styles.heroText}>
            <div className={styles.titleRow}>
              <span className={styles.brandName}>RedGPU Editor</span>
              <span className={styles.versionBadge}>v{editorVersion}</span>
            </div>
            <div className={styles.tagline}>
              Built on RedGPU (WebGPU 3D/2D Engine) and RedDokia dockable workspace framework.
            </div>
          </div>
        </div>

        <div className={styles.infoCard}>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>Editor Version</span>
            <span className={styles.infoValue}>v{editorVersion}</span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>RedGPU Engine</span>
            <span className={styles.infoValue}>{redgpuVersion}</span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>RedDokia UI</span>
            <span className={styles.infoValue}>{reddokiaVersion}</span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>WebGPU Adapter</span>
            <span className={styles.infoValue} title={gpuSummary}>
              {gpuSummary}
            </span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>License</span>
            <span className={styles.infoValue}>MIT License</span>
          </div>
        </div>

        <div className={styles.linksRow}>
          {ABOUT_LINKS.map((item) => (
            <a
              key={item.label}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.linkBtn}
            >
              <span>{item.label}</span>
              <ExternalLink size={ICON_SIZE.XS} />
            </a>
          ))}
        </div>
      </div>
    </EditorDialogShell>
  );
}
