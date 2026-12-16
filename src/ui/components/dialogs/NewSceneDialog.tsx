import { AlertTriangle, Check, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ENVIRONMENT_PRESETS } from '../../../editor/core/EnvironmentPresets';
import {
  TONE_MAPPING_MODES,
  formatSkyModeBadge,
  type ToneMappingModeValue,
} from '../../../editor/core/LookDevTypes';
import { AA_MODE, type AAMode } from '../../../editor/core/RenderDiagnosticsTypes';
import { RENDERING_PRESETS } from '../../../editor/core/RenderingPresets';
import {
  SCENE_TEMPLATES,
  getSceneTemplateById,
  normalizeSceneName,
  type NewSceneOptions,
  type SceneTemplateDefinition,
  type SceneTemplateId,
} from '../../../editor/core/SceneTemplateCatalog';
import { usePresetRevision } from '../../hooks/usePresetRevision';
import { ICON_SIZE } from '../../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import { NewSceneTemplatePreview } from './NewSceneTemplatePreview';
import { SegmentedControl, type SegmentedOption } from '../inputs/SegmentedControl';
import { SelectInput, type SelectOption } from '../inputs/SelectInput';
import { ToggleInput } from '../inputs/ToggleInput';
import styles from './NewSceneDialog.module.css';

export interface NewSceneDialogProps {
  open: boolean;
  isDirty: boolean;
  onCreate: (options: NewSceneOptions) => void;
  onCancel: () => void;
}

const TONE_MAPPING_OPTIONS: SelectOption<ToneMappingModeValue>[] = [
  { value: TONE_MAPPING_MODES.ACES_FILMIC_HILL, label: 'ACES Filmic (Hill)', badge: 'Filmic' },
  { value: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL, label: 'Khronos PBR Neutral', badge: 'Neutral' },
  { value: TONE_MAPPING_MODES.ACES_FILMIC_NARKOWICZ, label: 'ACES Filmic (Narkowicz)', badge: 'Game' },
  { value: TONE_MAPPING_MODES.LINEAR, label: 'Linear (Raw)', badge: 'Debug' },
];

const TONE_MAPPING_SHORT_LABEL: Record<ToneMappingModeValue, string> = {
  [TONE_MAPPING_MODES.ACES_FILMIC_HILL]: 'ACES Hill',
  [TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL]: 'Khronos PBR',
  [TONE_MAPPING_MODES.ACES_FILMIC_NARKOWICZ]: 'ACES Narkowicz',
  [TONE_MAPPING_MODES.LINEAR]: 'Linear',
};

const AA_OPTIONS: SegmentedOption<AAMode>[] = [
  { value: AA_MODE.NONE, label: 'Off', dataTestId: 'new-scene-aa-none' },
  { value: AA_MODE.MSAA, label: 'MSAA', dataTestId: 'new-scene-aa-msaa' },
  { value: AA_MODE.FXAA, label: 'FXAA', dataTestId: 'new-scene-aa-fxaa' },
  { value: AA_MODE.TAA, label: 'TAA', dataTestId: 'new-scene-aa-taa' },
];

const AA_SHORT_LABEL: Record<AAMode, string> = {
  [AA_MODE.NONE]: 'AA Off',
  [AA_MODE.MSAA]: 'MSAA',
  [AA_MODE.FXAA]: 'FXAA',
  [AA_MODE.TAA]: 'TAA',
};

export function NewSceneDialog({
  open,
  isDirty,
  onCreate,
  onCancel,
}: NewSceneDialogProps) {
  const presetRevision = usePresetRevision();
  const initialTemplate = SCENE_TEMPLATES[0];

  const [sceneName, setSceneName] = useState('');
  const [nameError, setNameError] = useState(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [templateId, setTemplateId] = useState<SceneTemplateId>(initialTemplate.id);
  const [environmentPresetId, setEnvironmentPresetId] = useState(
    initialTemplate.defaultEnvironmentPresetId
  );
  const [renderingPresetId, setRenderingPresetId] = useState(
    initialTemplate.defaultRenderingPresetId
  );
  const [toneMappingMode, setToneMappingMode] = useState<ToneMappingModeValue>(
    initialTemplate.defaultToneMappingMode
  );
  const [aaMode, setAaMode] = useState<AAMode>(initialTemplate.defaultAAMode);
  const [includeGroundPlane, setIncludeGroundPlane] = useState(
    initialTemplate.defaultIncludeGroundPlane
  );

  useEffect(() => {
    if (!open) return;
    const baseTemplate = SCENE_TEMPLATES[0];
    setSceneName('');
    setNameError(false);
    setTemplateId(baseTemplate.id);
    setEnvironmentPresetId(baseTemplate.defaultEnvironmentPresetId);
    setRenderingPresetId(baseTemplate.defaultRenderingPresetId);
    setToneMappingMode(baseTemplate.defaultToneMappingMode);
    setAaMode(baseTemplate.defaultAAMode);
    setIncludeGroundPlane(baseTemplate.defaultIncludeGroundPlane);
  }, [open]);

  const environmentOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return ENVIRONMENT_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.label,
      badge: formatSkyModeBadge(preset.environment.skyMode),
      group: preset.group,
    }));
  }, [presetRevision]);

  const renderingOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return RENDERING_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.label,
      badge: preset.badge,
      group: preset.group,
    }));
  }, [presetRevision]);

  const activeTemplate = getSceneTemplateById(templateId);

  const handleSelectTemplate = (template: SceneTemplateDefinition) => {
    setTemplateId(template.id);
    setEnvironmentPresetId(template.defaultEnvironmentPresetId);
    setRenderingPresetId(template.defaultRenderingPresetId);
    setToneMappingMode(template.defaultToneMappingMode);
    setAaMode(template.defaultAAMode);
    setIncludeGroundPlane(template.defaultIncludeGroundPlane);
  };

  const handleSubmit = () => {
    if (sceneName.trim().length === 0) {
      setNameError(true);
      nameInputRef.current?.focus();
      return;
    }
    setNameError(false);
    onCreate({
      sceneName: normalizeSceneName(sceneName),
      templateId,
      environmentPresetId,
      renderingPresetId,
      toneMappingMode,
      aaMode,
      includeGroundPlane,
    });
  };

  return (
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
      title="New Scene"
      subtitle="Choose a starter template, lighting environment, tone mapping, and anti-aliasing."
      icon={<Sparkles size={ICON_SIZE.MD} />}
      size={DIALOG_SIZE.XL}
      bodyNoPadding
      dataTestId="new-scene-dialog"
      footerLeft={
        <span className={styles.footerSummary}>
          <span>{activeTemplate.label}</span>
          <span className={styles.footerDot}>·</span>
          <span>{TONE_MAPPING_SHORT_LABEL[toneMappingMode]}</span>
          <span className={styles.footerDot}>·</span>
          <span>{AA_SHORT_LABEL[aaMode]}</span>
        </span>
      }
      footerRight={
        <>
          <button
            type="button"
            className={dialogShellStyles.btnSecondary}
            data-testid="new-scene-cancel-btn"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={dialogShellStyles.btnPrimary}
            data-testid="new-scene-create-btn"
            onClick={handleSubmit}
          >
            Create Scene
          </button>
        </>
      }
    >
      {isDirty ? (
        <div className={styles.dirtyBanner} role="status">
          <AlertTriangle size={ICON_SIZE.SM} aria-hidden="true" />
          <span>Current scene has unsaved changes. Creating a new scene will discard them.</span>
        </div>
      ) : null}

      <div className={styles.splitLayout}>
        <section className={styles.templatePane} aria-label="Scene templates">
          <span className={styles.paneHeading}>Templates</span>
          <div className={styles.templateGrid}>
            {SCENE_TEMPLATES.map((template) => {
              const isSelected = template.id === templateId;
              return (
                <button
                  key={template.id}
                  type="button"
                  className={
                    isSelected
                      ? `${styles.templateCard} ${styles.templateCardActive}`
                      : styles.templateCard
                  }
                  data-testid={`new-scene-template-${template.id}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectTemplate(template)}
                >
                  <div className={styles.previewWrap}>
                    <NewSceneTemplatePreview
                      templateId={template.id}
                      className={styles.previewSvg}
                    />
                    {isSelected ? (
                      <span className={styles.selectedBadge} aria-hidden="true">
                        <Check size={ICON_SIZE.XS} />
                      </span>
                    ) : null}
                  </div>
                  <div className={styles.cardBody}>
                    <span className={styles.templateLabel}>{template.label}</span>
                    <span className={styles.templateDesc}>{template.description}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className={styles.configPane} aria-label="Scene settings">
          <span className={styles.paneHeading}>Scene Setup</span>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Scene Name</span>
            <input
              ref={nameInputRef}
              type="text"
              className={
                nameError ? `${styles.textInput} ${styles.textInputError}` : styles.textInput
              }
              data-testid="new-scene-name-input"
              aria-invalid={nameError}
              value={sceneName}
              placeholder="Enter scene name..."
              onChange={(event) => {
                const next = event.target.value;
                setSceneName(next);
                if (nameError && next.trim().length > 0) {
                  setNameError(false);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
            />
            {nameError ? (
              <span
                className={styles.fieldError}
                role="alert"
                data-testid="new-scene-name-error"
              >
                <AlertTriangle size={ICON_SIZE.XS} aria-hidden="true" />
                <span>Please enter a scene name.</span>
              </span>
            ) : null}
          </label>

          <div className={styles.configDivider} />

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Environment Preset</span>
            <SelectInput
              value={environmentPresetId}
              options={environmentOptions}
              onChange={setEnvironmentPresetId}
              ariaLabel="Environment preset"
              dataTestId="new-scene-env-select"
              inModal
            />
          </div>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Rendering Look</span>
            <SelectInput
              value={renderingPresetId}
              options={renderingOptions}
              onChange={setRenderingPresetId}
              ariaLabel="Rendering look preset"
              dataTestId="new-scene-render-select"
              inModal
            />
          </div>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Tone Mapping</span>
            <SelectInput
              value={toneMappingMode}
              options={TONE_MAPPING_OPTIONS}
              onChange={setToneMappingMode}
              ariaLabel="Tone mapping mode"
              dataTestId="new-scene-tonemap-select"
              inModal
            />
          </div>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Anti-Aliasing</span>
            <SegmentedControl
              value={aaMode}
              options={AA_OPTIONS}
              ariaLabel="Anti-aliasing mode"
              onChange={setAaMode}
            />
          </div>

          <div className={styles.configDivider} />

          <div className={styles.toggleRow}>
            <div className={styles.toggleMeta}>
              <span className={styles.fieldLabel}>Ground Plane</span>
              <span className={styles.toggleHint}>Matte shadow-receiving stage floor</span>
            </div>
            <ToggleInput
              checked={includeGroundPlane}
              onChange={setIncludeGroundPlane}
              ariaLabel="Include ground plane"
            />
          </div>
        </section>
      </div>
    </EditorDialogShell>
  );
}
