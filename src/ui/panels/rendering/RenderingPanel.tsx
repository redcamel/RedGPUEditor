import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  TONE_MAPPING_MODES,
  type EnvironmentSnapshot,
  type ToneMappingModeValue,
} from '../../../editor/core/LookDevTypes';
import {
  GENERAL_POST_EFFECT_CATEGORY,
  GENERAL_POST_EFFECT_DEFINITIONS,
  getGeneralPostEffectDefinition,
  type GeneralPostEffectCategory,
  type GeneralPostEffectDropPosition,
  type GeneralPostEffectEntry,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamSpec,
} from '../../../editor/core/PostEffectCatalog';
import {
  AA_MODE,
  type AAMode,
  type PostEffectSnapshot,
} from '../../../editor/core/RenderDiagnosticsTypes';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import { ColorInput } from '../../components/ColorInput';
import { PropertyRow } from '../../components/PropertyRow';
import { SliderInput } from '../../components/SliderInput';
import { ToggleInput } from '../../components/ToggleInput';
import { useEditorApp } from '../../EditorAppContext';
import { useSceneRevision } from '../../hooks/useEditorState';
import styles from './RenderingPanel.module.css';

const TONE_MAPPING_LABELS: Array<{ value: ToneMappingModeValue; label: string }> = [
  { value: TONE_MAPPING_MODES.ACES_FILMIC_HILL, label: 'ACES Filmic (Hill)' },
  { value: TONE_MAPPING_MODES.ACES_FILMIC_NARKOWICZ, label: 'ACES Filmic (Narkowicz)' },
  { value: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL, label: 'Khronos PBR Neutral' },
  { value: TONE_MAPPING_MODES.LINEAR, label: 'Linear' },
];

const CATEGORY_GROUPS: Array<{ category: GeneralPostEffectCategory; label: string }> = [
  { category: GENERAL_POST_EFFECT_CATEGORY.ADJUSTMENTS, label: 'Adjustments' },
  { category: GENERAL_POST_EFFECT_CATEGORY.BLUR, label: 'Blur' },
  { category: GENERAL_POST_EFFECT_CATEGORY.FILTER, label: 'Filter' },
];

const GENERAL_EFFECT_DRAG_MIME = 'application/x-redgpu-post-effect';

export function RenderingPanel() {
  const app = useEditorApp();
  const sceneRevision = useSceneRevision();

  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [addMenuStyle, setAddMenuStyle] = useState<CSSProperties>({});
  const [collapsedEffectIds, setCollapsedEffectIds] = useState<Record<string, boolean>>({});
  const [draggedEffectId, setDraggedEffectId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetId: string;
    position: GeneralPostEffectDropPosition;
  } | null>(null);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);
  const draggedEffectIdRef = useRef<string | null>(null);

  const envState = useMemo(() => {
    void sceneRevision;
    return app.getEnvironmentState();
  }, [app, sceneRevision]);

  const postEffectState = useMemo(() => {
    void sceneRevision;
    return app.getPostEffectState();
  }, [app, sceneRevision]);

  const enabledBuiltInCount = useMemo(() => {
    let count = 0;
    if (postEffectState.useBloom) count += 1;
    if (postEffectState.useSSAO) count += 1;
    if (postEffectState.useSSR) count += 1;
    if (postEffectState.useDOF) count += 1;
    if (postEffectState.useFog) count += 1;
    if (postEffectState.useHeightFog) count += 1;
    if (postEffectState.useLensFlare) count += 1;
    if (postEffectState.useLensDistortion) count += 1;
    if (postEffectState.useVignetting) count += 1;
    if (postEffectState.useChromaticAberration) count += 1;
    if (postEffectState.useFilmGrain) count += 1;
    return count;
  }, [postEffectState]);

  useEffect(() => {
    if (!isAddMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        (addButtonRef.current && target && addButtonRef.current.contains(target)) ||
        (addMenuRef.current && target && addMenuRef.current.contains(target))
      ) {
        return;
      }
      setIsAddMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAddMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAddMenuOpen]);

  const toggleAddMenu = () => {
    if (isAddMenuOpen) {
      setIsAddMenuOpen(false);
      return;
    }

    const rect = addButtonRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = Math.max(80, window.innerHeight - rect.bottom - 12);
      const spaceAbove = Math.max(80, rect.top - 12);
      const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
      const rightOffset = Math.max(8, window.innerWidth - rect.right);

      setAddMenuStyle(
        openUpward
          ? {
              right: `${rightOffset}px`,
              bottom: `${window.innerHeight - rect.top + 4}px`,
              maxHeight: `${Math.min(300, spaceAbove)}px`,
            }
          : {
              right: `${rightOffset}px`,
              top: `${rect.bottom + 4}px`,
              maxHeight: `${Math.min(300, spaceBelow)}px`,
            }
      );
    }

    setIsAddMenuOpen(true);
  };

  const handleAddEffect = (kind: GeneralPostEffectKind) => {
    const newId = app.addGeneralPostEffect(kind);
    if (newId) {
      setCollapsedEffectIds((prev) => {
        if (!prev[newId]) return prev;
        const next = { ...prev };
        delete next[newId];
        return next;
      });
    }
    setIsAddMenuOpen(false);
  };

  const toggleCardCollapsed = (id: string) => {
    setCollapsedEffectIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const updateEnvironment = (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => {
    app.setEnvironmentState(patch, mergeKey);
  };

  const updatePostEffect = (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => {
    app.setPostEffectState(patch, mergeKey);
  };

  const renderGeneralParam = (
    entry: GeneralPostEffectEntry,
    spec: GeneralPostEffectParamSpec
  ) => {
    const rawValue = entry.params[spec.key] ?? spec.defaultValue;

    if (spec.control === 'boolean') {
      const boolValue = Boolean(rawValue);
      return (
        <PropertyRow key={spec.key} label={spec.label}>
          <ToggleInput
            checked={boolValue}
            label={boolValue ? 'On' : 'Off'}
            ariaLabel={`${entry.kind} ${spec.label}`}
            onChange={(checked) =>
              app.updateGeneralPostEffectParam(entry.id, spec.key, checked)
            }
          />
        </PropertyRow>
      );
    }

    if (spec.control === 'select') {
      const strValue = typeof rawValue === 'string' ? rawValue : String(spec.defaultValue);
      return (
        <PropertyRow key={spec.key} label={spec.label}>
          <select
            className={styles.selectInput}
            value={strValue}
            aria-label={`${entry.kind} ${spec.label}`}
            onChange={(event) =>
              app.updateGeneralPostEffectParam(entry.id, spec.key, event.target.value)
            }
          >
            {(spec.options ?? []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </PropertyRow>
      );
    }

    const numValue =
      typeof rawValue === 'number' && Number.isFinite(rawValue)
        ? rawValue
        : Number(spec.defaultValue);

    return (
      <PropertyRow key={spec.key} label={spec.label}>
        <SliderInput
          value={numValue}
          min={spec.min ?? 0}
          max={spec.max ?? 1}
          step={spec.step ?? 0.05}
          mergeKeyPrefix={`gefx-${entry.id}-${spec.key}`}
          ariaLabel={`${entry.kind} ${spec.label}`}
          onChange={(val, mk) =>
            app.updateGeneralPostEffectParam(entry.id, spec.key, val, mk)
          }
        />
      </PropertyRow>
    );
  };

  return (
    <div className={styles.panel} data-testid="rendering-panel">
      <CollapsibleSection title="Anti-Aliasing & Tone Mapping" defaultOpen={true}>
        <PropertyRow label="Anti-Aliasing">
          <select
            className={styles.selectInput}
            value={postEffectState.aaMode}
            aria-label="Anti-Aliasing Mode"
            onChange={(event) => {
              updatePostEffect({ aaMode: event.target.value as AAMode });
            }}
          >
            <option value={AA_MODE.NONE}>None</option>
            <option value={AA_MODE.MSAA}>MSAA</option>
            <option value={AA_MODE.FXAA}>FXAA</option>
            <option value={AA_MODE.TAA}>TAA</option>
          </select>
        </PropertyRow>

        <div className={styles.subGroup}>
          <PropertyRow label="Tone Mode">
            <select
              className={styles.selectInput}
              value={envState.toneMappingMode}
              aria-label="Tone Mapping Mode"
              onChange={(event) => {
                updateEnvironment({
                  toneMappingMode: event.target.value as ToneMappingModeValue,
                });
              }}
            >
              {TONE_MAPPING_LABELS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </PropertyRow>
          <PropertyRow label="Contrast">
            <SliderInput
              value={envState.toneMappingContrast}
              min={0}
              max={2}
              step={0.02}
              mergeKeyPrefix="env-tm-contrast"
              ariaLabel="Tone Mapping Contrast"
              onChange={(val, mk) => updateEnvironment({ toneMappingContrast: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Brightness">
            <SliderInput
              value={envState.toneMappingBrightness}
              min={-1}
              max={1}
              step={0.02}
              mergeKeyPrefix="env-tm-brightness"
              ariaLabel="Tone Mapping Brightness"
              onChange={(val, mk) => updateEnvironment({ toneMappingBrightness: val }, mk)}
            />
          </PropertyRow>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Built-in Post Effects"
        defaultOpen={true}
        badge={<span className={styles.countBadge}>{enabledBuiltInCount} / 11</span>}
      >
        <PropertyRow label="Bloom">
          <ToggleInput
            checked={postEffectState.useBloom}
            label={postEffectState.useBloom ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Bloom"
            onChange={(checked) => updatePostEffect({ useBloom: checked })}
          />
        </PropertyRow>
        {postEffectState.useBloom ? (
          <>
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.bloomIntensity}
                min={0}
                max={3}
                step={0.05}
                mergeKeyPrefix="pfx-bloom-int"
                ariaLabel="Bloom Intensity"
                onChange={(val, mk) => updatePostEffect({ bloomIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Threshold">
              <SliderInput
                value={postEffectState.bloomThreshold}
                min={0}
                max={5}
                step={0.05}
                mergeKeyPrefix="pfx-bloom-thr"
                ariaLabel="Bloom Threshold"
                onChange={(val, mk) => updatePostEffect({ bloomThreshold: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Radius">
              <SliderInput
                value={postEffectState.bloomRadius}
                min={0}
                max={1}
                step={0.02}
                mergeKeyPrefix="pfx-bloom-rad"
                ariaLabel="Bloom Radius"
                onChange={(val, mk) => updatePostEffect({ bloomRadius: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}

        <div className={styles.subGroup}>
          <PropertyRow label="SSAO">
            <ToggleInput
              checked={postEffectState.useSSAO}
              label={postEffectState.useSSAO ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle SSAO"
              onChange={(checked) => updatePostEffect({ useSSAO: checked })}
            />
          </PropertyRow>
          {postEffectState.useSSAO ? (
            <>
              <PropertyRow label="Intensity">
                <SliderInput
                  value={postEffectState.ssaoIntensity}
                  min={0}
                  max={5}
                  step={0.05}
                  mergeKeyPrefix="pfx-ssao-int"
                  ariaLabel="SSAO Intensity"
                  onChange={(val, mk) => updatePostEffect({ ssaoIntensity: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Radius">
                <SliderInput
                  value={postEffectState.ssaoRadius}
                  min={0.05}
                  max={3}
                  step={0.05}
                  mergeKeyPrefix="pfx-ssao-rad"
                  ariaLabel="SSAO Radius"
                  onChange={(val, mk) => updatePostEffect({ ssaoRadius: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="SSR">
            <ToggleInput
              checked={postEffectState.useSSR}
              label={postEffectState.useSSR ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle SSR"
              onChange={(checked) => updatePostEffect({ useSSR: checked })}
            />
          </PropertyRow>
          {postEffectState.useSSR ? (
            <>
              <PropertyRow label="Intensity">
                <SliderInput
                  value={postEffectState.ssrIntensity}
                  min={0}
                  max={3}
                  step={0.05}
                  mergeKeyPrefix="pfx-ssr-int"
                  ariaLabel="SSR Intensity"
                  onChange={(val, mk) => updatePostEffect({ ssrIntensity: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Max Dist">
                <SliderInput
                  value={postEffectState.ssrMaxDistance}
                  min={1}
                  max={50}
                  step={0.5}
                  mergeKeyPrefix="pfx-ssr-dist"
                  ariaLabel="SSR Max Distance"
                  onChange={(val, mk) => updatePostEffect({ ssrMaxDistance: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Depth of Field">
            <ToggleInput
              checked={postEffectState.useDOF}
              label={postEffectState.useDOF ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle DOF"
              onChange={(checked) => updatePostEffect({ useDOF: checked })}
            />
          </PropertyRow>
          {postEffectState.useDOF ? (
            <>
              <PropertyRow label="Focus Dist">
                <SliderInput
                  value={postEffectState.dofFocusDistance}
                  min={0.2}
                  max={100}
                  step={0.2}
                  mergeKeyPrefix="pfx-dof-focus"
                  ariaLabel="DOF Focus Distance"
                  onChange={(val, mk) => updatePostEffect({ dofFocusDistance: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Aperture">
                <SliderInput
                  value={postEffectState.dofAperture}
                  min={0.5}
                  max={16}
                  step={0.1}
                  mergeKeyPrefix="pfx-dof-aper"
                  ariaLabel="DOF Aperture"
                  onChange={(val, mk) => updatePostEffect({ dofAperture: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Focal Length">
                <SliderInput
                  value={postEffectState.dofFocalLength}
                  min={12}
                  max={200}
                  step={1}
                  precision={0}
                  unit="mm"
                  mergeKeyPrefix="pfx-dof-fl"
                  ariaLabel="DOF Focal Length"
                  onChange={(val, mk) => updatePostEffect({ dofFocalLength: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Fog">
            <ToggleInput
              checked={postEffectState.useFog}
              label={postEffectState.useFog ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Fog"
              onChange={(checked) => updatePostEffect({ useFog: checked })}
            />
          </PropertyRow>
          {postEffectState.useFog ? (
            <>
              <PropertyRow label="Fog Color">
                <ColorInput
                  value={postEffectState.fogColorHex}
                  mergeKeyPrefix="pfx-fog-color"
                  ariaLabel="Fog Color"
                  onChange={(hex, mk) => updatePostEffect({ fogColorHex: hex }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Density">
                <SliderInput
                  value={postEffectState.fogDensity}
                  min={0}
                  max={0.25}
                  step={0.005}
                  precision={3}
                  mergeKeyPrefix="pfx-fog-den"
                  ariaLabel="Fog Density"
                  onChange={(val, mk) => updatePostEffect({ fogDensity: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Near">
                <SliderInput
                  value={postEffectState.fogNear}
                  min={0}
                  max={50}
                  step={0.5}
                  mergeKeyPrefix="pfx-fog-near"
                  ariaLabel="Fog Near Distance"
                  onChange={(val, mk) => updatePostEffect({ fogNear: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Far">
                <SliderInput
                  value={postEffectState.fogFar}
                  min={1}
                  max={200}
                  step={1}
                  precision={0}
                  mergeKeyPrefix="pfx-fog-far"
                  ariaLabel="Fog Far Distance"
                  onChange={(val, mk) => updatePostEffect({ fogFar: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Height Fog">
            <ToggleInput
              checked={postEffectState.useHeightFog}
              label={postEffectState.useHeightFog ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Height Fog"
              onChange={(checked) => updatePostEffect({ useHeightFog: checked })}
            />
          </PropertyRow>
          {postEffectState.useHeightFog ? (
            <>
              <PropertyRow label="Color">
                <ColorInput
                  value={postEffectState.heightFogColorHex}
                  mergeKeyPrefix="pfx-hfog-color"
                  ariaLabel="Height Fog Color"
                  onChange={(hex, mk) => updatePostEffect({ heightFogColorHex: hex }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Density">
                <SliderInput
                  value={postEffectState.heightFogDensity}
                  min={0}
                  max={1}
                  step={0.005}
                  precision={3}
                  mergeKeyPrefix="pfx-hfog-den"
                  ariaLabel="Height Fog Density"
                  onChange={(val, mk) => updatePostEffect({ heightFogDensity: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Base Y">
                <SliderInput
                  value={postEffectState.heightFogBaseHeight}
                  min={-50}
                  max={50}
                  step={0.5}
                  mergeKeyPrefix="pfx-hfog-base"
                  ariaLabel="Height Fog Base Height"
                  onChange={(val, mk) => updatePostEffect({ heightFogBaseHeight: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Thickness">
                <SliderInput
                  value={postEffectState.heightFogHeight}
                  min={0.5}
                  max={100}
                  step={0.5}
                  mergeKeyPrefix="pfx-hfog-h"
                  ariaLabel="Height Fog Thickness"
                  onChange={(val, mk) => updatePostEffect({ heightFogHeight: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Far">
                <SliderInput
                  value={postEffectState.heightFogFar}
                  min={1}
                  max={250}
                  step={1}
                  precision={0}
                  mergeKeyPrefix="pfx-hfog-far"
                  ariaLabel="Height Fog Far Distance"
                  onChange={(val, mk) => updatePostEffect({ heightFogFar: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Lens Flare">
            <ToggleInput
              checked={postEffectState.useLensFlare}
              label={postEffectState.useLensFlare ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Lens Flare"
              onChange={(checked) => updatePostEffect({ useLensFlare: checked })}
            />
          </PropertyRow>
          {postEffectState.useLensFlare ? (
            <>
              <PropertyRow label="Intensity">
                <SliderInput
                  value={postEffectState.lensFlareIntensity}
                  min={0}
                  max={5}
                  step={0.05}
                  mergeKeyPrefix="pfx-flare-int"
                  ariaLabel="Lens Flare Intensity"
                  onChange={(val, mk) => updatePostEffect({ lensFlareIntensity: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Threshold">
                <SliderInput
                  value={postEffectState.lensFlareThreshold}
                  min={0.1}
                  max={10}
                  step={0.1}
                  mergeKeyPrefix="pfx-flare-thr"
                  ariaLabel="Lens Flare Threshold"
                  onChange={(val, mk) => updatePostEffect({ lensFlareThreshold: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Lens Distortion">
            <ToggleInput
              checked={postEffectState.useLensDistortion}
              label={postEffectState.useLensDistortion ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Lens Distortion"
              onChange={(checked) => updatePostEffect({ useLensDistortion: checked })}
            />
          </PropertyRow>
          {postEffectState.useLensDistortion ? (
            <PropertyRow label="Distortion">
              <SliderInput
                value={postEffectState.lensDistortionStrength}
                min={-1}
                max={1}
                step={0.02}
                mergeKeyPrefix="pfx-ldist-str"
                ariaLabel="Lens Distortion Strength"
                onChange={(val, mk) => updatePostEffect({ lensDistortionStrength: val }, mk)}
              />
            </PropertyRow>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Vignetting">
            <ToggleInput
              checked={postEffectState.useVignetting}
              label={postEffectState.useVignetting ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Vignetting"
              onChange={(checked) => updatePostEffect({ useVignetting: checked })}
            />
          </PropertyRow>
          {postEffectState.useVignetting ? (
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.vignettingIntensity}
                min={0}
                max={2}
                step={0.05}
                mergeKeyPrefix="pfx-vig-int"
                ariaLabel="Vignetting Intensity"
                onChange={(val, mk) => updatePostEffect({ vignettingIntensity: val }, mk)}
              />
            </PropertyRow>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Chromatic Abr">
            <ToggleInput
              checked={postEffectState.useChromaticAberration}
              label={postEffectState.useChromaticAberration ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Chromatic Aberration"
              onChange={(checked) => updatePostEffect({ useChromaticAberration: checked })}
            />
          </PropertyRow>
          {postEffectState.useChromaticAberration ? (
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.chromaticIntensity}
                min={0}
                max={2}
                step={0.05}
                mergeKeyPrefix="pfx-chrom-int"
                ariaLabel="Chromatic Aberration Intensity"
                onChange={(val, mk) => updatePostEffect({ chromaticIntensity: val }, mk)}
              />
            </PropertyRow>
          ) : null}
        </div>

        <div className={styles.subGroup}>
          <PropertyRow label="Film Grain">
            <ToggleInput
              checked={postEffectState.useFilmGrain}
              label={postEffectState.useFilmGrain ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Film Grain"
              onChange={(checked) => updatePostEffect({ useFilmGrain: checked })}
            />
          </PropertyRow>
          {postEffectState.useFilmGrain ? (
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.filmGrainIntensity}
                min={0}
                max={0.5}
                step={0.01}
                mergeKeyPrefix="pfx-grain-int"
                ariaLabel="Film Grain Intensity"
                onChange={(val, mk) => updatePostEffect({ filmGrainIntensity: val }, mk)}
              />
            </PropertyRow>
          ) : null}
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="General Post Effects"
        defaultOpen={true}
        badge={
          <span className={styles.countBadge}>{postEffectState.generalEffects.length}</span>
        }
        headerActions={
          <button
            ref={addButtonRef}
            type="button"
            className={
              isAddMenuOpen ? `${styles.addTrigger} ${styles.addTriggerOpen}` : styles.addTrigger
            }
            data-testid="add-post-effect-btn"
            aria-label="Add Post Effect"
            aria-expanded={isAddMenuOpen}
            aria-haspopup="menu"
            onClick={toggleAddMenu}
          >
            <Plus size={11} />
            <span>Add</span>
          </button>
        }
      >
        {isAddMenuOpen ? (
          <div
            ref={addMenuRef}
            className={styles.addMenu}
            style={addMenuStyle}
            role="menu"
            aria-label="Add General Post Effect"
          >
            {CATEGORY_GROUPS.map((group, groupIndex) => {
              const items = GENERAL_POST_EFFECT_DEFINITIONS.filter(
                (def) => def.category === group.category
              );
              return (
                <div key={group.category}>
                  {groupIndex > 0 ? <div className={styles.addMenuDivider} /> : null}
                  <div className={styles.addMenuGroupLabel}>{group.label}</div>
                  {items.map((def) => (
                    <button
                      key={def.kind}
                      type="button"
                      role="menuitem"
                      className={styles.addMenuItem}
                      onClick={() => handleAddEffect(def.kind)}
                    >
                      <span>{def.label}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : null}

        {postEffectState.generalEffects.length === 0 ? (
          <div className={styles.emptyGeneral}>
            No general effects. Click "+ Add" to append effects.
          </div>
        ) : (
          <div className={styles.effectList}>
            {postEffectState.generalEffects.map((entry, index) => {
              const def = getGeneralPostEffectDefinition(entry.kind);
              const label = def?.label ?? entry.kind;
              const isCollapsed = Boolean(collapsedEffectIds[entry.id]);
              const isDragging = draggedEffectId === entry.id;
              const dropPos =
                dropIndicator?.targetId === entry.id ? dropIndicator.position : null;

              const cardClasses = [styles.effectCard];
              if (!entry.enabled) cardClasses.push(styles.effectCardDisabled);
              if (isDragging) cardClasses.push(styles.effectCardDragging);
              if (dropPos === 'before') cardClasses.push(styles.effectCardDropBefore);
              if (dropPos === 'after') cardClasses.push(styles.effectCardDropAfter);

              const clearDragState = () => {
                draggedEffectIdRef.current = null;
                setDraggedEffectId(null);
                setDropIndicator(null);
              };

              return (
                <div
                  key={entry.id}
                  className={cardClasses.join(' ')}
                  data-testid="general-effect-card"
                  onDragOver={(event) => {
                    const sourceId =
                      draggedEffectIdRef.current ??
                      draggedEffectId ??
                      event.dataTransfer.getData(GENERAL_EFFECT_DRAG_MIME);
                    const hasMime = event.dataTransfer.types.includes(GENERAL_EFFECT_DRAG_MIME);
                    if (!hasMime && !sourceId) return;
                    if (sourceId === entry.id) return;

                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                    const rect = event.currentTarget.getBoundingClientRect();
                    const position: GeneralPostEffectDropPosition =
                      event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                    setDropIndicator((prev) =>
                      prev?.targetId === entry.id && prev.position === position
                        ? prev
                        : { targetId: entry.id, position }
                    );
                  }}
                  onDragLeave={(event) => {
                    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                    setDropIndicator((prev) => (prev?.targetId === entry.id ? null : prev));
                  }}
                  onDrop={(event) => {
                    const sourceId =
                      draggedEffectIdRef.current ??
                      draggedEffectId ??
                      event.dataTransfer.getData(GENERAL_EFFECT_DRAG_MIME) ??
                      event.dataTransfer.getData('text/plain');
                    if (!sourceId || sourceId === entry.id) {
                      clearDragState();
                      return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    const rect = event.currentTarget.getBoundingClientRect();
                    const position: GeneralPostEffectDropPosition =
                      event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                    app.reorderGeneralPostEffect(sourceId, entry.id, position);
                    clearDragState();
                  }}
                >
                  <div
                    className={styles.effectCardHeader}
                    data-testid="general-effect-header"
                    draggable={true}
                    onDragStart={(event) => {
                      draggedEffectIdRef.current = entry.id;
                      setDraggedEffectId(entry.id);
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData(GENERAL_EFFECT_DRAG_MIME, entry.id);
                      event.dataTransfer.setData('text/plain', entry.id);
                    }}
                    onDragEnd={clearDragState}
                  >
                    <span
                      className={styles.dragHandle}
                      data-testid="general-effect-drag-handle"
                      title="Drag to reorder"
                    >
                      <GripVertical size={12} />
                    </span>
                    <span className={styles.effectIndex}>#{index + 1}</span>
                    <button
                      type="button"
                      className={
                        entry.enabled
                          ? `${styles.effectIconBtn} ${styles.effectIconBtnActive}`
                          : styles.effectIconBtn
                      }
                      aria-label={`Toggle ${label}`}
                      title={entry.enabled ? `Disable ${label}` : `Enable ${label}`}
                      onClick={() => app.toggleGeneralPostEffect(entry.id, !entry.enabled)}
                    >
                      {entry.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      type="button"
                      className={styles.effectNameButton}
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleCardCollapsed(entry.id)}
                    >
                      {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                      <span className={styles.effectNameLabel}>{label}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.effectIconBtn}
                      aria-label="Move Up"
                      title="Move Up"
                      disabled={index === 0}
                      onClick={() => app.moveGeneralPostEffect(entry.id, -1)}
                    >
                      <ChevronUp size={12} />
                    </button>
                    <button
                      type="button"
                      className={styles.effectIconBtn}
                      aria-label="Move Down"
                      title="Move Down"
                      disabled={index === postEffectState.generalEffects.length - 1}
                      onClick={() => app.moveGeneralPostEffect(entry.id, 1)}
                    >
                      <ChevronDown size={12} />
                    </button>
                    <button
                      type="button"
                      className={`${styles.effectIconBtn} ${styles.effectIconBtnDanger}`}
                      aria-label={`Remove ${label}`}
                      title={`Remove ${label}`}
                      onClick={() => app.removeGeneralPostEffect(entry.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  {!isCollapsed ? (
                    <div className={styles.effectCardBody}>
                      {!def || def.params.length === 0 ? (
                        <div className={styles.noParamsNote}>No adjustable parameters.</div>
                      ) : (
                        def.params.map((spec) => renderGeneralParam(entry, spec))
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </CollapsibleSection>
    </div>
  );
}
