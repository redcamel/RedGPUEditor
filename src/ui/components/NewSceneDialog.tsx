import { AlertTriangle, Box, Grid2x2, Sparkles, Sun, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ENVIRONMENT_PRESETS } from '../../editor/core/EnvironmentPresets';
import { SKY_MODE, type SkyMode } from '../../editor/core/LookDevTypes';
import { RENDERING_PRESETS } from '../../editor/core/RenderingPresets';
import {
  DEFAULT_SCENE_NAME,
  SCENE_TEMPLATES,
  SCENE_TEMPLATE_ID,
  normalizeSceneName,
  type NewSceneOptions,
  type SceneTemplateDefinition,
  type SceneTemplateId,
} from '../../editor/core/SceneTemplateCatalog';
import { usePresetRevision } from '../hooks/usePresetRevision';
import { SelectInput, type SelectOption } from './SelectInput';
import { ToggleInput } from './ToggleInput';
import styles from './NewSceneDialog.module.css';

export interface NewSceneDialogProps {
  open: boolean;
  isDirty: boolean;
  onCreate: (options: NewSceneOptions) => void;
  onCancel: () => void;
}

function formatSkyModeBadge(mode: SkyMode | undefined): string {
  if (mode === SKY_MODE.ATMOSPHERE) return 'Atmosphere';
  if (mode === SKY_MODE.SKYBOX) return 'SkyBox';
  return 'Solid';
}

function renderTemplateIcon(templateId: SceneTemplateId): ReactNode {
  switch (templateId) {
    case SCENE_TEMPLATE_ID.EMPTY_3D:
      return <Grid2x2 size={13} />;
    case SCENE_TEMPLATE_ID.PRODUCT_TURNTABLE:
      return <Sparkles size={13} />;
    case SCENE_TEMPLATE_ID.OUTDOOR_DAYLIGHT:
      return <Sun size={13} />;
    case SCENE_TEMPLATE_ID.STUDIO_SHOWCASE:
    default:
      return <Box size={13} />;
  }
}

export function NewSceneDialog({
  open,
  isDirty,
  onCreate,
  onCancel,
}: NewSceneDialogProps) {
  const presetRevision = usePresetRevision();
  const initialTemplate = SCENE_TEMPLATES[0];

  const [sceneName, setSceneName] = useState(DEFAULT_SCENE_NAME);
  const [templateId, setTemplateId] = useState<SceneTemplateId>(initialTemplate.id);
  const [environmentPresetId, setEnvironmentPresetId] = useState(
    initialTemplate.defaultEnvironmentPresetId
  );
  const [renderingPresetId, setRenderingPresetId] = useState(
    initialTemplate.defaultRenderingPresetId
  );
  const [includeGroundPlane, setIncludeGroundPlane] = useState(
    initialTemplate.defaultIncludeGroundPlane
  );

  useEffect(() => {
    if (!open) return;
    const baseTemplate = SCENE_TEMPLATES[0];
    setSceneName(DEFAULT_SCENE_NAME);
    setTemplateId(baseTemplate.id);
    setEnvironmentPresetId(baseTemplate.defaultEnvironmentPresetId);
    setRenderingPresetId(baseTemplate.defaultRenderingPresetId);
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

  const handleSelectTemplate = (template: SceneTemplateDefinition) => {
    setTemplateId(template.id);
    setEnvironmentPresetId(template.defaultEnvironmentPresetId);
    setRenderingPresetId(template.defaultRenderingPresetId);
    setIncludeGroundPlane(template.defaultIncludeGroundPlane);
  };

  const handleSubmit = () => {
    onCreate({
      sceneName: normalizeSceneName(sceneName),
      templateId,
      environmentPresetId,
      renderingPresetId,
      includeGroundPlane,
    });
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onCancel();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={styles.content}
          data-testid="new-scene-dialog"
        >
          <div className={styles.header}>
            <div className={styles.headerText}>
              <Dialog.Title className={styles.title}>New Scene</Dialog.Title>
              <Dialog.Description className={styles.description}>
                Choose a starter template, lighting environment, and rendering look.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close dialog"
              >
                <X size={14} />
              </button>
            </Dialog.Close>
          </div>

          {isDirty ? (
            <div className={styles.dirtyBanner} data-testid="new-scene-dirty-banner">
              <AlertTriangle size={14} className={styles.dirtyBannerIcon} aria-hidden="true" />
              <span>
                Current scene has unsaved changes. Creating a new scene will discard them.
              </span>
            </div>
          ) : null}

          <div className={styles.section}>
            <label className={styles.sectionLabel} htmlFor="new-scene-name-input">
              Scene Name
            </label>
            <input
              id="new-scene-name-input"
              type="text"
              className={styles.textInput}
              data-testid="new-scene-name-input"
              value={sceneName}
              placeholder={DEFAULT_SCENE_NAME}
              maxLength={80}
              onChange={(event) => setSceneName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
            />
          </div>

          <div className={styles.section}>
            <span className={styles.sectionLabel}>Template</span>
            <div className={styles.templateGrid} role="radiogroup" aria-label="Scene template">
              {SCENE_TEMPLATES.map((template) => {
                const selected = template.id === templateId;
                return (
                  <button
                    key={template.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={
                      selected
                        ? `${styles.templateCard} ${styles.templateCardSelected}`
                        : styles.templateCard
                    }
                    data-testid={`new-scene-template-${template.id}`}
                    onClick={() => handleSelectTemplate(template)}
                  >
                    <div className={styles.templateCardHead}>
                      <span className={styles.templateIcon} aria-hidden="true">
                        {renderTemplateIcon(template.id)}
                      </span>
                      <span className={styles.templateTitle}>{template.label}</span>
                    </div>
                    <span className={styles.templateDesc}>{template.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionLabel}>Initial Presets</span>
            <div className={styles.optionsBox}>
              <div className={styles.formRow}>
                <span className={styles.formLabel}>Environment Preset</span>
                <SelectInput
                  value={environmentPresetId}
                  options={environmentOptions}
                  onChange={setEnvironmentPresetId}
                  ariaLabel="Environment preset"
                  dataTestId="new-scene-env-select"
                  inModal
                />
              </div>

              <div className={styles.formRow}>
                <span className={styles.formLabel}>Rendering Look</span>
                <SelectInput
                  value={renderingPresetId}
                  options={renderingOptions}
                  onChange={setRenderingPresetId}
                  ariaLabel="Rendering look preset"
                  dataTestId="new-scene-render-select"
                  inModal
                />
              </div>

              <div className={styles.formRow}>
                <span className={styles.formLabel}>Ground Plane</span>
                <ToggleInput
                  checked={includeGroundPlane}
                  onChange={setIncludeGroundPlane}
                  label={includeGroundPlane ? 'Included (Matte Shadow Receiver)' : 'None'}
                  ariaLabel="Include ground plane"
                />
              </div>
            </div>
          </div>

          <div className={styles.footer}>
            <Dialog.Close asChild>
              <button
                type="button"
                className={styles.cancelBtn}
                data-testid="new-scene-cancel-btn"
              >
                Cancel
              </button>
            </Dialog.Close>
            <button
              type="button"
              className={styles.createBtn}
              data-testid="new-scene-create-btn"
              onClick={handleSubmit}
            >
              Create Scene
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
