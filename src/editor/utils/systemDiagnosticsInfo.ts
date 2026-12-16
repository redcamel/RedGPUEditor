import type * as RedGPU from 'redgpu';

export type RedGPUDetectorReport = ReturnType<
  RedGPU.Context.RedGPUContext['detector']['toReport']
>;

export function getDetectorReport(
  redGPUContext: RedGPU.Context.RedGPUContext | null | undefined
): RedGPUDetectorReport | null {
  if (!redGPUContext || redGPUContext.destroyed) return null;
  try {
    return redGPUContext.detector.toReport();
  } catch {
    return null;
  }
}

export function formatGpuAdapterSummary(report: RedGPUDetectorReport | null): string {
  if (!report) return 'WebGPU context not initialized';
  const { gpu } = report;
  const primary = gpu.description || gpu.device || gpu.vendor || 'Unknown GPU';
  const arch = gpu.architecture && gpu.architecture !== 'unknown' ? ` (${gpu.architecture})` : '';
  return gpu.isFallback ? `${primary}${arch} [Fallback]` : `${primary}${arch}`;
}

export function formatDetectorReportJson(
  editorVersion: string,
  reddokiaVersion: string,
  report: RedGPUDetectorReport
): string {
  return JSON.stringify(
    {
      editorVersion,
      reddokiaVersion,
      detector: report,
    },
    null,
    2
  );
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return false;

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return ok;
}
