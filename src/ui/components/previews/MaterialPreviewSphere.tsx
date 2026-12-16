import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MATERIAL_TYPE, type PBRMaterialSnapshot } from '../../../editor/core/LookDevTypes';
import type { CustomShaderSnapshot } from '../../../editor/core/ShaderTypes';
import {
  PREVIEW_BACKDROP,
  type PreviewBackdrop,
} from '../../../editor/viewport/material/OffscreenPreviewRenderer';
import { EditorContextMenu, type ContextMenuEntry } from '../overlays/ContextMenu';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './MaterialPreviewSphere.module.css';

const BACKDROP_CYCLE: PreviewBackdrop[] = [
  PREVIEW_BACKDROP.CHECKER,
  PREVIEW_BACKDROP.BLACK,
  PREVIEW_BACKDROP.WHITE,
];

function getBackdropShortLabel(mode: PreviewBackdrop): string {
  if (mode === PREVIEW_BACKDROP.BLACK) return 'Black';
  if (mode === PREVIEW_BACKDROP.WHITE) return 'White';
  return 'Checker';
}

function getBackdropSwatchClass(mode: PreviewBackdrop): string {
  if (mode === PREVIEW_BACKDROP.BLACK) return styles.backdropSwatchBlack;
  if (mode === PREVIEW_BACKDROP.WHITE) return styles.backdropSwatchWhite;
  return styles.backdropSwatchChecker;
}

function areCustomShadersEqual(
  a: CustomShaderSnapshot | undefined,
  b: CustomShaderSnapshot | undefined
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (
    a.enabled !== b.enabled ||
    a.fragmentBody !== b.fragmentBody ||
    a.helpers !== b.helpers ||
    a.transparent !== b.transparent ||
    a.uniforms.length !== b.uniforms.length
  ) {
    return false;
  }
  for (let i = 0; i < a.uniforms.length; i += 1) {
    const ua = a.uniforms[i];
    const ub = b.uniforms[i];
    if (ua.name !== ub.name || ua.kind !== ub.kind) return false;
    if (Array.isArray(ua.value) && Array.isArray(ub.value)) {
      if (ua.value.length !== ub.value.length) return false;
      for (let j = 0; j < ua.value.length; j += 1) {
        if (ua.value[j] !== ub.value[j]) return false;
      }
    } else if (ua.value !== ub.value) {
      return false;
    }
  }
  return true;
}

function arePbrSnapshotsEqual(
  a: PBRMaterialSnapshot | null,
  b: PBRMaterialSnapshot
): boolean {
  if (a === b) return true;
  if (!a) return false;
  for (const key in b) {
    const k = key as keyof PBRMaterialSnapshot;
    if (k === 'materialName') continue;
    if (k === 'customShader') {
      if (!areCustomShadersEqual(a.customShader, b.customShader)) return false;
      continue;
    }
    if (k === 'samplerOverrides') {
      if (JSON.stringify(a.samplerOverrides) !== JSON.stringify(b.samplerOverrides)) {
        return false;
      }
      continue;
    }
    if (a[k] !== b[k]) {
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
  onRenameMaterial?: (nextName: string) => void;
  badge?: ReactNode;
  actions?: ReactNode;
  onExtensionTagClick?: () => void;
  renderPreview?: (pbr: PBRMaterialSnapshot) => Promise<string | null>;
  previewBackdrop?: PreviewBackdrop;
  onChangePreviewBackdrop?: (mode: PreviewBackdrop) => void;
  previewRevision?: string | number;
}

const PREVIEW_SIZE = 64;

export const MaterialPreviewSphere = memo(function MaterialPreviewSphere({
  pbr,
  mixedFields,
  materialMixed = false,
  materialTitle,
  onRenameMaterial,
  badge,
  actions,
  onExtensionTagClick,
  renderPreview,
  previewBackdrop = PREVIEW_BACKDROP.CHECKER,
  onChangePreviewBackdrop,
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
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const nextReqIdRef = useRef(0);
  const appliedReqIdRef = useRef(0);

  const hasRenderedInitialRef = useRef(false);
  const lastPreviewRevisionRef = useRef(previewRevision);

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
    const revisionChanged = lastPreviewRevisionRef.current !== previewRevision;
    lastPreviewRevisionRef.current = previewRevision;
    const shouldRenderImmediately = !hasRenderedInitialRef.current || revisionChanged;

    const runRender = () => {
      const reqId = nextReqIdRef.current + 1;
      nextReqIdRef.current = reqId;
      void fn(pbr).then((dataUrl) => {
        if (!mountedRef.current || !dataUrl || reqId < appliedReqIdRef.current) {
          return;
        }
        hasRenderedInitialRef.current = true;
        appliedReqIdRef.current = reqId;
        setGpuPreviewUrl(dataUrl);
      });
    };

    if (shouldRenderImmediately) {
      runRender();
      return;
    }

    const timerId = window.setTimeout(runRender, 120);
    return () => {
      window.clearTimeout(timerId);
    };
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
  const canRenameTitle = Boolean(onRenameMaterial) && !materialMixed;
  const displayedTitleDraft = titleDraft ?? resolvedTitle;

  const commitTitleEdit = () => {
    const draft = titleDraft;
    setTitleDraft(null);
    if (draft === null) return;
    const trimmed = draft.trim();
    if (trimmed && trimmed !== resolvedTitle && onRenameMaterial) {
      onRenameMaterial(trimmed);
    }
  };

  const activeTags: string[] = [];
  if (pbr.unlit && !mixedFields?.unlit) activeTags.push('Unlit');
  if (pbr.useClearcoat && !mixedFields?.useClearcoat) activeTags.push('Clearcoat');
  if (pbr.useTransmission && !mixedFields?.useTransmission) activeTags.push('Transmission');
  if (pbr.useVolume && !mixedFields?.useVolume) activeTags.push('Volume');
  if (pbr.dispersion > 0.0001 && !mixedFields?.dispersion) activeTags.push('Dispersion');
  if (pbr.useDiffuseTransmission && !mixedFields?.useDiffuseTransmission) {
    activeTags.push('Diffuse Trans.');
  }
  if (pbr.useSheen && !mixedFields?.useSheen) activeTags.push('Sheen');
  if (pbr.useIridescence && !mixedFields?.useIridescence) activeTags.push('Iridescence');
  if (pbr.useSpecular && !mixedFields?.useSpecular) activeTags.push('Specular');
  if (pbr.useAnisotropy && !mixedFields?.useAnisotropy) activeTags.push('Anisotropy');

  const metallicText = mixedFields?.metallicFactor ? '—' : pbr.metallicFactor.toFixed(2);
  const roughnessText = mixedFields?.roughnessFactor ? '—' : pbr.roughnessFactor.toFixed(2);
  const iorText = mixedFields?.ior ? '—' : pbr.ior.toFixed(2);

  const backdropContextMenu = useMemo<ContextMenuEntry[]>(() => {
    if (!onChangePreviewBackdrop) return [];
    return [
      { type: 'label', id: 'backdrop-label', label: 'Preview Backdrop' },
      {
        id: 'preview-backdrop-checker',
        label: 'Checkerboard',
        checked: previewBackdrop === PREVIEW_BACKDROP.CHECKER,
        onSelect: () => onChangePreviewBackdrop(PREVIEW_BACKDROP.CHECKER),
      },
      {
        id: 'preview-backdrop-black',
        label: 'Black',
        checked: previewBackdrop === PREVIEW_BACKDROP.BLACK,
        onSelect: () => onChangePreviewBackdrop(PREVIEW_BACKDROP.BLACK),
      },
      {
        id: 'preview-backdrop-white',
        label: 'White',
        checked: previewBackdrop === PREVIEW_BACKDROP.WHITE,
        onSelect: () => onChangePreviewBackdrop(PREVIEW_BACKDROP.WHITE),
      },
    ];
  }, [onChangePreviewBackdrop, previewBackdrop]);

  const handleCycleBackdrop = () => {
    if (!onChangePreviewBackdrop) return;
    const idx = BACKDROP_CYCLE.indexOf(previewBackdrop);
    const next = BACKDROP_CYCLE[(idx + 1) % BACKDROP_CYCLE.length];
    onChangePreviewBackdrop(next);
  };

  const previewBox = (
    <div className={styles.canvasWrap}>
      {gpuPreviewUrl ? (
        <img
          src={gpuPreviewUrl}
          alt={resolvedTitle}
          width={PREVIEW_SIZE}
          height={PREVIEW_SIZE}
          className={styles.canvas}
          draggable={false}
          data-testid="material-preview-3d"
        />
      ) : (
        <div className={styles.fallbackWrap} data-testid="material-preview-fallback" />
      )}
      {hasVisualMixed ? <span className={styles.mixedOverlay}>Mixed</span> : null}
    </div>
  );

  return (
    <div className={styles.card}>
      <div className={styles.topRow}>
        {onChangePreviewBackdrop ? (
          <EditorContextMenu entries={backdropContextMenu}>{previewBox}</EditorContextMenu>
        ) : (
          previewBox
        )}
        <div className={styles.summary}>
          <div className={styles.titleRow}>
            {canRenameTitle ? (
              <input
                type="text"
                className={styles.titleInput}
                data-testid="material-title-input"
                aria-label="Material Name"
                value={displayedTitleDraft}
                onFocus={() => setTitleDraft(resolvedTitle)}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitleEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    setTitleDraft(null);
                    e.currentTarget.blur();
                  }
                }}
              />
            ) : (
              <span className={styles.title}>{resolvedTitle}</span>
            )}
            {badge}
            {hasAnyMixed ? <span className={styles.mixedBadge}>Mixed</span> : null}
          </div>
          <div className={styles.meta}>
            {pbr.materialType === MATERIAL_TYPE.PHONG
              ? `Phong · Shininess ${mixedFields?.shininess ? '—' : Math.round(pbr.shininess)} · Spec ${mixedFields?.specularFactor ? '—' : pbr.specularFactor.toFixed(2)}`
              : pbr.materialType === MATERIAL_TYPE.COLOR
                ? `Color · ${mixedFields?.baseColorHex ? '—' : pbr.baseColorHex.toUpperCase()}`
                : pbr.materialType === MATERIAL_TYPE.BITMAP
                  ? 'Bitmap · Unlit Texture'
                  : pbr.materialType === MATERIAL_TYPE.SHADER
                    ? `WGSL · ${pbr.customShader?.uniforms.length ?? 0} uniforms`
                    : `M ${metallicText} · R ${roughnessText} · IOR ${iorText}`}
          </div>
          {onChangePreviewBackdrop || actions ? (
            <div className={styles.actionRow}>
              {onChangePreviewBackdrop ? (
                <EditorTooltip
                  content={`Preview Backdrop: ${getBackdropShortLabel(previewBackdrop)} (Click to cycle · Right-click to choose)`}
                >
                  <button
                    type="button"
                    className={styles.backdropButton}
                    aria-label={`Cycle preview backdrop (current: ${getBackdropShortLabel(previewBackdrop)})`}
                    data-testid="preview-backdrop-toggle"
                    onClick={handleCycleBackdrop}
                  >
                    <span
                      className={`${styles.backdropSwatch} ${getBackdropSwatchClass(previewBackdrop)}`}
                      aria-hidden="true"
                    />
                    <span>{getBackdropShortLabel(previewBackdrop)}</span>
                  </button>
                </EditorTooltip>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
      </div>
      {activeTags.length > 0 ? (
        <div className={styles.tags}>
          {activeTags.map((tag) =>
            onExtensionTagClick ? (
              <EditorTooltip key={tag} content={`Jump to Extensions (${tag})`}>
                <button
                  type="button"
                  className={`${styles.tag} ${styles.tagButton}`}
                  onClick={onExtensionTagClick}
                >
                  {tag}
                </button>
              </EditorTooltip>
            ) : (
              <span key={tag} className={styles.tag}>
                {tag}
              </span>
            )
          )}
        </div>
      ) : null}
    </div>
  );
});
