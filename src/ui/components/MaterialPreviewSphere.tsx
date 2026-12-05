import { memo, useEffect, useRef, useState } from 'react';
import type { PBRMaterialSnapshot } from '../../editor/core/LookDevTypes';
import styles from './MaterialPreviewSphere.module.css';

function arePbrSnapshotsEqual(
  a: PBRMaterialSnapshot | null,
  b: PBRMaterialSnapshot
): boolean {
  if (a === b) return true;
  if (!a) return false;
  for (const key in b) {
    if (
      a[key as keyof PBRMaterialSnapshot] !== b[key as keyof PBRMaterialSnapshot]
    ) {
      return false;
    }
  }
  return true;
}

export interface MaterialPreviewSphereProps {
  pbr: PBRMaterialSnapshot;
  mixedFields?: Partial<Record<keyof PBRMaterialSnapshot, boolean>>;
  materialMixed?: boolean;
  materialTitle?: string;
  onExtensionTagClick?: () => void;
  renderPreview?: (pbr: PBRMaterialSnapshot) => Promise<string | null>;
  previewRevision?: string | number;
}

const PREVIEW_SIZE = 56;

export const MaterialPreviewSphere = memo(function MaterialPreviewSphere({
  pbr,
  mixedFields,
  materialMixed = false,
  materialTitle,
  onExtensionTagClick,
  renderPreview,
  previewRevision = 0,
}: MaterialPreviewSphereProps) {
  const renderPreviewRef = useRef(renderPreview);
  renderPreviewRef.current = renderPreview;
  const lastPbrRef = useRef<PBRMaterialSnapshot | null>(null);
  const pbrVersionRef = useRef(0);
  if (!arePbrSnapshotsEqual(lastPbrRef.current, pbr)) {
    lastPbrRef.current = pbr;
    pbrVersionRef.current += 1;
  }
  const pbrVersion = pbrVersionRef.current;
  const [gpuPreviewUrl, setGpuPreviewUrl] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const nextReqIdRef = useRef(0);
  const appliedReqIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const fn = renderPreviewRef.current;
    if (!fn) {
      setGpuPreviewUrl(null);
      return;
    }
    const reqId = nextReqIdRef.current + 1;
    nextReqIdRef.current = reqId;
    void fn(pbr).then((dataUrl) => {
      if (!mountedRef.current || !dataUrl || reqId < appliedReqIdRef.current) {
        return;
      }
      appliedReqIdRef.current = reqId;
      setGpuPreviewUrl(dataUrl);
    });
  }, [pbrVersion, previewRevision]);

  const hasAnyMixed =
    materialMixed ||
    Boolean(mixedFields && Object.values(mixedFields).some((flag) => flag === true));
  const hasVisualMixed =
    materialMixed ||
    Boolean(
      mixedFields?.baseColorHex ||
        mixedFields?.metallicFactor ||
        mixedFields?.roughnessFactor ||
        mixedFields?.emissiveHex ||
        mixedFields?.opacity ||
        mixedFields?.unlit
    );
  const resolvedTitle = materialMixed
    ? 'Multiple Materials'
    : materialTitle?.trim() || 'Default Material';

  const activeTags: string[] = [];
  if (pbr.unlit && !mixedFields?.unlit) activeTags.push('Unlit');
  if (pbr.useClearcoat && !mixedFields?.useClearcoat) activeTags.push('Clearcoat');
  if (pbr.useTransmission && !mixedFields?.useTransmission) activeTags.push('Transmission');
  if (pbr.useSheen && !mixedFields?.useSheen) activeTags.push('Sheen');
  if (pbr.useIridescence && !mixedFields?.useIridescence) activeTags.push('Iridescence');
  if (pbr.useSpecular && !mixedFields?.useSpecular) activeTags.push('Specular');
  if (pbr.useAnisotropy && !mixedFields?.useAnisotropy) activeTags.push('Anisotropy');

  const metallicText = mixedFields?.metallicFactor ? '—' : pbr.metallicFactor.toFixed(2);
  const roughnessText = mixedFields?.roughnessFactor ? '—' : pbr.roughnessFactor.toFixed(2);
  const iorText = mixedFields?.ior ? '—' : pbr.ior.toFixed(2);

  return (
    <div className={styles.card}>
      <div className={styles.canvasWrap}>
        {gpuPreviewUrl ? (
          <img
            src={gpuPreviewUrl}
            alt={resolvedTitle}
            width={PREVIEW_SIZE}
            height={PREVIEW_SIZE}
            className={styles.canvas}
            data-testid="material-preview-3d"
          />
        ) : (
          <div className={styles.fallbackWrap} data-testid="material-preview-fallback">
            <span
              className={styles.fallbackSphere}
              style={{
                background: `radial-gradient(circle at 32% 30%, #ffffff66 0%, ${pbr.baseColorHex} 45%, #00000099 100%)`,
                opacity: Math.max(0.25, pbr.opacity),
              }}
            />
          </div>
        )}
        {hasVisualMixed ? <span className={styles.mixedOverlay}>Mixed</span> : null}
      </div>
      <div className={styles.summary}>
        <div className={styles.titleRow}>
          <span className={styles.title}>{resolvedTitle}</span>
          {hasAnyMixed ? <span className={styles.mixedBadge}>Mixed</span> : null}
        </div>
        <div className={styles.meta}>
          M {metallicText} · R {roughnessText} · IOR {iorText}
        </div>
        {activeTags.length > 0 ? (
          <div className={styles.tags}>
            {activeTags.map((tag) =>
              onExtensionTagClick && tag !== 'Unlit' ? (
                <button
                  key={tag}
                  type="button"
                  className={`${styles.tag} ${styles.tagButton}`}
                  title={`Jump to Extensions (${tag})`}
                  onClick={onExtensionTagClick}
                >
                  {tag}
                </button>
              ) : (
                <span key={tag} className={styles.tag}>
                  {tag}
                </span>
              )
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
});
