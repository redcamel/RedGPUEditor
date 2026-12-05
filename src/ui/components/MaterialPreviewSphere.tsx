import { memo, useEffect, useRef, useState } from 'react';
import { hexToRgb01, type PBRMaterialSnapshot } from '../../editor/core/LookDevTypes';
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
const INV_HALF = 1 / 25;

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

export const MaterialPreviewSphere = memo(function MaterialPreviewSphere({
  pbr,
  mixedFields,
  materialMixed = false,
  materialTitle,
  onExtensionTagClick,
  renderPreview,
  previewRevision = 0,
}: MaterialPreviewSphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!imageDataRef.current) {
      imageDataRef.current = ctx.createImageData(PREVIEW_SIZE, PREVIEW_SIZE);
    }
    const imageData = imageDataRef.current;
    const data = imageData.data;

    const baseRgb = hexToRgb01(pbr.baseColorHex);
    const emissiveRgb = hexToRgb01(pbr.emissiveHex);
    const sheenRgb = hexToRgb01(pbr.sheenColorHex);
    const emissiveBoost = Math.min(2.5, Math.max(0, pbr.emissiveStrength));

    const metallic = Math.max(0, Math.min(1, pbr.metallicFactor));
    const roughness = Math.max(0.05, Math.min(1, pbr.roughnessFactor));
    const specPower = Math.pow(2, (1 - roughness) * 7 + 1);
    const clearcoatPower = Math.pow(
      2,
      (1 - Math.max(0.04, pbr.clearcoatRoughnessFactor)) * 8 + 2
    );

    // Light direction (normalized [-0.45, -0.58, 0.68])
    const lx = -0.45;
    const ly = -0.58;
    const lz = 0.68;
    // Half vector with view [0, 0, 1]
    const hLen = Math.hypot(lx, ly, lz + 1);
    const hx = lx / hLen;
    const hy = ly / hLen;
    const hz = (lz + 1) / hLen;

    const half = PREVIEW_SIZE * 0.5;
    const alphaScale = pbr.useTransmission
      ? Math.max(0.28, 1 - pbr.transmissionFactor * 0.65)
      : pbr.opacity;

    for (let py = 0; py < PREVIEW_SIZE; py += 1) {
      const ny = (py + 0.5 - half) * INV_HALF;
      for (let px = 0; px < PREVIEW_SIZE; px += 1) {
        const idx = (py * PREVIEW_SIZE + px) * 4;
        const checker = (((px >> 3) + (py >> 3)) & 1) === 0 ? 44 : 28;
        const nx = (px + 0.5 - half) * INV_HALF;
        const r2 = nx * nx + ny * ny;

        if (r2 > 1) {
          data[idx] = checker;
          data[idx + 1] = checker;
          data[idx + 2] = checker + 4;
          data[idx + 3] = 255;
          continue;
        }

        const nz = Math.sqrt(Math.max(0, 1 - r2));
        if (pbr.unlit) {
          const sr = baseRgb[0] * 255 + emissiveRgb[0] * emissiveBoost * 180;
          const sg = baseRgb[1] * 255 + emissiveRgb[1] * emissiveBoost * 180;
          const sb = baseRgb[2] * 255 + emissiveRgb[2] * emissiveBoost * 180;
          data[idx] = clampByte(checker * (1 - alphaScale) + sr * alphaScale);
          data[idx + 1] = clampByte(checker * (1 - alphaScale) + sg * alphaScale);
          data[idx + 2] = clampByte(checker * (1 - alphaScale) + sb * alphaScale);
          data[idx + 3] = 255;
          continue;
        }

        const nDotL = Math.max(0, nx * lx + ny * ly + nz * lz);
        const nDotH = Math.max(0, nx * hx + ny * hy + nz * hz);
        const rim = Math.pow(1 - nz, 3);
        const envHorizon = 0.22 + (0.5 - ny * 0.5) * 0.35;

        const diffuseWeight = (1 - metallic) * (0.18 + nDotL * 0.85);
        const specWeight = Math.pow(nDotH, specPower) * (0.35 + metallic * 0.85);
        const f0r = 0.04 * (1 - metallic) + baseRgb[0] * metallic;
        const f0g = 0.04 * (1 - metallic) + baseRgb[1] * metallic;
        const f0b = 0.04 * (1 - metallic) + baseRgb[2] * metallic;

        let rr =
          baseRgb[0] * diffuseWeight +
          f0r * (specWeight + envHorizon * (0.25 + metallic * 0.6)) +
          emissiveRgb[0] * emissiveBoost;
        let gg =
          baseRgb[1] * diffuseWeight +
          f0g * (specWeight + envHorizon * (0.25 + metallic * 0.6)) +
          emissiveRgb[1] * emissiveBoost;
        let bb =
          baseRgb[2] * diffuseWeight +
          f0b * (specWeight + envHorizon * (0.25 + metallic * 0.6)) +
          emissiveRgb[2] * emissiveBoost;

        if (pbr.useClearcoat) {
          const coatSpec = Math.pow(nDotH, clearcoatPower) * pbr.clearcoatFactor * 0.9;
          rr += coatSpec + rim * 0.12 * pbr.clearcoatFactor;
          gg += coatSpec + rim * 0.12 * pbr.clearcoatFactor;
          bb += coatSpec + rim * 0.12 * pbr.clearcoatFactor;
        }
        if (pbr.useSheen) {
          const sheenBoost = rim * (0.5 + (1 - pbr.sheenRoughnessFactor) * 0.4);
          rr += sheenRgb[0] * sheenBoost;
          gg += sheenRgb[1] * sheenBoost;
          bb += sheenRgb[2] * sheenBoost;
        }
        if (pbr.useIridescence) {
          const phase = (1 - nz) * pbr.iridescenceIor * 4.2;
          const strength = pbr.iridescenceFactor * 0.35;
          rr += (0.5 + 0.5 * Math.sin(phase)) * strength;
          gg += (0.5 + 0.5 * Math.sin(phase + 2.1)) * strength;
          bb += (0.5 + 0.5 * Math.sin(phase + 4.2)) * strength;
        }

        const linR = Math.min(1, rr) * 255;
        const linG = Math.min(1, gg) * 255;
        const linB = Math.min(1, bb) * 255;

        data[idx] = clampByte(checker * (1 - alphaScale) + linR * alphaScale);
        data[idx + 1] = clampByte(checker * (1 - alphaScale) + linG * alphaScale);
        data[idx + 2] = clampByte(checker * (1 - alphaScale) + linB * alphaScale);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }, [pbr, gpuPreviewUrl]);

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
          <canvas
            ref={canvasRef}
            width={PREVIEW_SIZE}
            height={PREVIEW_SIZE}
            className={styles.canvas}
          />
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
