import { Check, Copy, Cpu } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  copyTextToClipboard,
  formatDetectorReportJson,
  getDetectorReport,
  type RedGPUDetectorReport,
} from '../../../editor/core/systemDiagnosticsInfo';
import { useEditorApp } from '../../EditorAppContext';
import { ICON_SIZE } from '../../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import styles from './WebGpuDetectorDialog.module.css';

const DETECTOR_TAB = Object.freeze({
  OVERVIEW: 'overview',
  FEATURES: 'features',
  LIMITS: 'limits',
} as const);

type DetectorTab = (typeof DETECTOR_TAB)[keyof typeof DETECTOR_TAB];

const ALL_KNOWN_WEBGPU_FEATURES = Object.freeze([
  'core-features-and-limits',
  'depth-clip-control',
  'depth32float-stencil8',
  'texture-compression-bc',
  'texture-compression-bc-sliced-3d',
  'texture-compression-etc2',
  'texture-compression-astc',
  'texture-compression-astc-sliced-3d',
  'timestamp-query',
  'indirect-first-instance',
  'shader-f16',
  'rg11b10ufloat-renderable',
  'bgra8unorm-storage',
  'float32-filterable',
  'float32-blendable',
  'clip-distances',
  'dual-source-blending',
  'subgroups',
  'texture-formats-tier1',
  'texture-formats-tier2',
  'primitive-index',
  'texture-component-swizzle',
] as const);

const BYTE_UNITS = Object.freeze(['B', 'KB', 'MB', 'GB', 'TB'] as const);

export interface WebGpuDetectorDialogProps {
  open: boolean;
  editorVersion: string;
  reddokiaVersion: string;
  onClose: () => void;
  onCopiedReport?: () => void;
}

function formatNumber(value: number | undefined | null): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'N/A';
  return value.toLocaleString();
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const idx = Math.min(
    BYTE_UNITS.length - 1,
    Math.floor(Math.log(Math.abs(bytes)) / Math.log(k))
  );
  const scaled = bytes / Math.pow(k, idx);
  return `${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)} ${BYTE_UNITS[idx]}`;
}

function detectBrowserName(browser: RedGPUDetectorReport['browser']): string {
  if (browser.isChromium) return 'Chromium';
  if (browser.isSafari) return 'Safari';
  if (browser.isFirefox) return 'Firefox';
  return 'Unknown';
}

function detectPlatformName(platform: RedGPUDetectorReport['platform']): string {
  if (platform.isIOS) return 'iOS';
  if (platform.isAndroid) return 'Android';
  return platform.isMobile ? 'Mobile' : 'Desktop';
}

export function WebGpuDetectorDialog({
  open,
  editorVersion,
  reddokiaVersion,
  onClose,
  onCopiedReport,
}: WebGpuDetectorDialogProps) {
  const app = useEditorApp();
  const [activeTab, setActiveTab] = useState<DetectorTab>(DETECTOR_TAB.OVERVIEW);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
    }
  }, [open]);

  const redGPUContext = open ? app.viewport.redGPUContext : null;

  const report = useMemo<RedGPUDetectorReport | null>(() => {
    if (!open) return null;
    return getDetectorReport(redGPUContext);
  }, [open, redGPUContext]);

  const contextInfo = useMemo(() => {
    if (!redGPUContext || redGPUContext.destroyed) return null;
    const canvas = redGPUContext.htmlCanvas;
    const aa = redGPUContext.antialiasingManager;
    return {
      width: redGPUContext.width,
      height: redGPUContext.height,
      canvasWidth: canvas?.clientWidth ?? 0,
      canvasHeight: canvas?.clientHeight ?? 0,
      dpr: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
      renderScale: redGPUContext.renderScale,
      alphaMode: redGPUContext.alphaMode,
      useMSAA: Boolean(aa?.useMSAA),
      useFXAA: Boolean(aa?.useFXAA),
      useTAA: Boolean(aa?.useTAA),
    };
  }, [redGPUContext]);

  const featureRows = useMemo(() => {
    if (!report) return [];
    const knownSet = new Set<string>(ALL_KNOWN_WEBGPU_FEATURES);
    const extraFeatures = Object.keys(report.gpu.supportedFeatures)
      .filter((name) => !knownSet.has(name))
      .sort((a, b) => a.localeCompare(b));
    const orderedNames = [...ALL_KNOWN_WEBGPU_FEATURES, ...extraFeatures];
    return orderedNames.map((name) => ({
      name,
      supported: Boolean(report.gpu.supportedFeatures[name]),
      active: Boolean(report.gpu.activeFeatures[name]),
    }));
  }, [report]);

  const activeFeatureCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < featureRows.length; i += 1) {
      if (featureRows[i].active) count += 1;
    }
    return count;
  }, [featureRows]);

  const limitRows = useMemo(() => {
    if (!report) return [];
    const keySet = new Set<string>([
      ...Object.keys(report.gpu.supportedLimits),
      ...Object.keys(report.gpu.activeLimits),
    ]);
    return Array.from(keySet)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => {
        const supported = report.gpu.supportedLimits[name];
        const active = report.gpu.activeLimits[name];
        const isSize = name.toLowerCase().endsWith('size');
        const isRestricted =
          typeof active === 'number' && typeof supported === 'number' && active < supported;
        return { name, supported, active, isSize, isRestricted };
      });
  }, [report]);

  const handleCopyReport = () => {
    if (!report) return;
    const json = formatDetectorReportJson(editorVersion, reddokiaVersion, report);
    void copyTextToClipboard(json).then((ok) => {
      if (ok) {
        setCopied(true);
        onCopiedReport?.();
      }
    });
  };

  const renderLimitValue = (val: number | undefined, isSize: boolean) => {
    if (typeof val !== 'number' || Number.isNaN(val)) return 'N/A';
    const formatted = formatNumber(val);
    if (!isSize) return <span>{formatted}</span>;
    return (
      <div className={styles.limitStack}>
        <span className={styles.limitRaw}>{formatted}</span>
        <span className={styles.limitBytes}>{formatBytes(val)}</span>
      </div>
    );
  };

  return (
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="RedGPU WebGPU Detector"
      subtitle="Live RedGPUContext, GPU adapter, WebGPU features, and device limits."
      icon={<Cpu size={ICON_SIZE.MD} />}
      size={DIALOG_SIZE.LG}
      dataTestId="webgpu-detector-dialog"
      footerLeft={
        <button
          type="button"
          className={dialogShellStyles.btnSecondary}
          onClick={handleCopyReport}
          disabled={!report}
        >
          {copied ? <Check size={ICON_SIZE.XS} /> : <Copy size={ICON_SIZE.XS} />}
          {copied ? 'Copied JSON' : 'Copy JSON Report'}
        </button>
      }
      footerRight={
        <button type="button" className={dialogShellStyles.btnPrimary} onClick={onClose}>
          Close
        </button>
      }
    >
      {!report ? (
        <div className={styles.emptyState}>
          RedGPUContext is not initialized yet. Open a 3D viewport and try again.
        </div>
      ) : (
        <div className={styles.container}>
          <div className={styles.tabs} role="tablist" aria-label="Detector sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === DETECTOR_TAB.OVERVIEW}
              className={`${styles.tabBtn} ${activeTab === DETECTOR_TAB.OVERVIEW ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab(DETECTOR_TAB.OVERVIEW)}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === DETECTOR_TAB.FEATURES}
              className={`${styles.tabBtn} ${activeTab === DETECTOR_TAB.FEATURES ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab(DETECTOR_TAB.FEATURES)}
            >
              <span>GPU Features</span>
              <span className={styles.tabCount}>
                {activeFeatureCount}/{featureRows.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === DETECTOR_TAB.LIMITS}
              className={`${styles.tabBtn} ${activeTab === DETECTOR_TAB.LIMITS ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab(DETECTOR_TAB.LIMITS)}
            >
              <span>GPU Limits</span>
              <span className={styles.tabCount}>{limitRows.length}</span>
            </button>
          </div>

          {activeTab === DETECTOR_TAB.OVERVIEW && (
            <div className={styles.overviewGrid}>
              <section className={styles.sectionCard}>
                <div className={styles.sectionTitle}>Adapter Info</div>
                <div className={styles.sectionBody}>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Vendor</span>
                    <span className={styles.kvValue}>{report.gpu.vendor || 'Unknown'}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Architecture</span>
                    <span className={styles.kvValue}>{report.gpu.architecture || 'Unknown'}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Device</span>
                    <span className={styles.kvValue}>{report.gpu.device || 'Unknown'}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Description</span>
                    <span className={styles.kvValue}>{report.gpu.description || 'Unknown'}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Fallback</span>
                    <span
                      className={`${styles.badgeBase} ${report.gpu.isFallback ? styles.badgeSupportedNo : styles.badgeActiveNo}`}
                    >
                      {report.gpu.isFallback ? 'YES' : 'NO'}
                    </span>
                  </div>
                </div>
              </section>

              <section className={styles.sectionCard}>
                <div className={styles.sectionTitle}>Environment</div>
                <div className={styles.sectionBody}>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Platform</span>
                    <span className={styles.kvValue}>{detectPlatformName(report.platform)}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Browser</span>
                    <span className={styles.kvValue}>{detectBrowserName(report.browser)}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>CPU Cores</span>
                    <span className={styles.kvValue}>{report.hardware.hardwareConcurrency}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Device Memory</span>
                    <span className={styles.kvValue}>~{report.hardware.deviceMemory}GB</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvLabel}>Active Features</span>
                    <span className={styles.kvValue}>
                      {activeFeatureCount} / {featureRows.length}
                    </span>
                  </div>
                </div>
              </section>

              {contextInfo && (
                <>
                  <section className={styles.sectionCard}>
                    <div className={styles.sectionTitle}>RedGPUContext Info</div>
                    <div className={styles.sectionBody}>
                      <div className={styles.kvRow}>
                        <span className={styles.kvLabel}>Canvas Size</span>
                        <span className={styles.kvValue}>
                          {formatNumber(contextInfo.canvasWidth)} x{' '}
                          {formatNumber(contextInfo.canvasHeight)}
                        </span>
                      </div>
                      <div className={styles.kvRow}>
                        <span className={styles.kvLabel}>Device Pixel Ratio</span>
                        <span className={styles.kvValue}>{contextInfo.dpr}</span>
                      </div>
                      <div className={styles.kvRow}>
                        <span className={styles.kvLabel}>Render Scale</span>
                        <span className={styles.kvValue}>{contextInfo.renderScale}</span>
                      </div>
                      <div className={styles.kvRow}>
                        <span className={styles.kvLabel}>Alpha Mode</span>
                        <span className={styles.kvValue}>{contextInfo.alphaMode}</span>
                      </div>
                    </div>
                  </section>

                  <section className={styles.sectionCard}>
                    <div className={styles.sectionTitle}>Antialiasing</div>
                    <div className={styles.sectionBody}>
                      <div className={styles.kvRow}>
                        <span className={styles.kvLabel}>useMSAA</span>
                        <span
                          className={`${styles.badgeBase} ${contextInfo.useMSAA ? styles.badgeActiveYes : styles.badgeActiveNo}`}
                        >
                          {contextInfo.useMSAA ? 'YES' : 'NO'}
                        </span>
                      </div>
                      <div className={styles.kvRow}>
                        <span className={styles.kvLabel}>useFXAA</span>
                        <span
                          className={`${styles.badgeBase} ${contextInfo.useFXAA ? styles.badgeActiveYes : styles.badgeActiveNo}`}
                        >
                          {contextInfo.useFXAA ? 'YES' : 'NO'}
                        </span>
                      </div>
                      <div className={styles.kvRow}>
                        <span className={styles.kvLabel}>useTAA</span>
                        <span
                          className={`${styles.badgeBase} ${contextInfo.useTAA ? styles.badgeActiveYes : styles.badgeActiveNo}`}
                        >
                          {contextInfo.useTAA ? 'YES' : 'NO'}
                        </span>
                      </div>
                    </div>
                  </section>
                </>
              )}

              <section className={`${styles.sectionCard} ${styles.sectionCardFull}`}>
                <div className={styles.sectionTitle}>User Agent</div>
                <div className={styles.sectionBody}>
                  <div className={styles.uaBox}>{report.platform.userAgent}</div>
                </div>
              </section>
            </div>
          )}

          {activeTab === DETECTOR_TAB.FEATURES && (
            <div className={styles.scrollArea}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Feature Name</th>
                    <th className={styles.colCenter}>Supported</th>
                    <th className={styles.colCenter}>Active</th>
                  </tr>
                </thead>
                <tbody>
                  {featureRows.map((item) => (
                    <tr key={item.name}>
                      <td className={item.supported ? styles.featureName : styles.featureNameDim}>
                        {item.name}
                      </td>
                      <td className={styles.colCenter}>
                        <span
                          className={`${styles.badgeBase} ${item.supported ? styles.badgeSupportedYes : styles.badgeSupportedNo}`}
                        >
                          {item.supported ? 'YES' : 'NO'}
                        </span>
                      </td>
                      <td className={styles.colCenter}>
                        {item.supported ? (
                          <span
                            className={`${styles.badgeBase} ${item.active ? styles.badgeActiveYes : styles.badgeActiveNo}`}
                          >
                            {item.active ? 'YES' : 'NO'}
                          </span>
                        ) : (
                          <span className={styles.dashMuted}>-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === DETECTOR_TAB.LIMITS && (
            <div className={styles.scrollArea}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th className={styles.colRight}>Max</th>
                    <th className={styles.colRight}>Active</th>
                  </tr>
                </thead>
                <tbody>
                  {limitRows.map((row) => (
                    <tr key={row.name}>
                      <td className={styles.limitKey} title={row.name}>
                        {row.name}
                      </td>
                      <td
                        className={`${styles.limitCell} ${row.isRestricted ? styles.limitMaxRestricted : ''}`}
                      >
                        {renderLimitValue(row.supported, row.isSize)}
                      </td>
                      <td
                        className={`${styles.limitCell} ${row.isRestricted ? styles.limitActiveRestricted : ''}`}
                      >
                        {renderLimitValue(row.active, row.isSize)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </EditorDialogShell>
  );
}
