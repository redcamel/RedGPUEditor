import { ChevronsDownUp, ChevronsUpDown, RotateCcw } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import {
  createDefaultEnvironmentSnapshot,
  type EnvironmentSnapshot,
} from '../../../editor/core/LookDevTypes';
import {
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
} from '../../../editor/core/RenderDiagnosticsTypes';
import { RENDERING_PRESETS } from '../../../editor/core/RenderingPresets';
import {
  setPanelCardsOpenByPrefix,
  usePanelCardsAnyOpen,
} from '../../components/panelCardStateStore';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
import { useEditorApp } from '../../EditorAppContext';
import { useSceneRevision } from '../../hooks/useEditorState';
import styles from './RenderingPanel.module.css';
import { RenderingBuiltInSection } from './sections/RenderingBuiltInSection';
import { RenderingCoreSection } from './sections/RenderingCoreSection';
import { RenderingGeneralStackSection } from './sections/RenderingGeneralStackSection';

const LOOK_PRESET_OPTIONS: SelectOption<string>[] = RENDERING_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
  badge: preset.badge,
  group: preset.group,
}));

export function RenderingPanel() {
  const app = useEditorApp();
  const sceneRevision = useSceneRevision();

  const envState = useMemo(() => {
    void sceneRevision;
    return app.getEnvironmentState();
  }, [app, sceneRevision]);

  const postEffectState = useMemo(() => {
    void sceneRevision;
    return app.getPostEffectState();
  }, [app, sceneRevision]);

  const anyCardOpen = usePanelCardsAnyOpen('rendering:', true);

  const updateEnvironment = useCallback(
    (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => {
      app.setEnvironmentState(patch, mergeKey);
    },
    [app]
  );

  const updatePostEffect = useCallback(
    (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => {
      app.setPostEffectState(patch, mergeKey);
    },
    [app]
  );

  const handleApplyLookPreset = useCallback(
    (presetId: string) => {
      if (presetId) {
        app.applyRenderingPreset(presetId);
      }
    },
    [app]
  );

  const handleResetAll = useCallback(() => {
    const defaultEnv = createDefaultEnvironmentSnapshot();
    const defaultPost = createDefaultPostEffectSnapshot();
    app.setEnvironmentState({
      toneMappingMode: defaultEnv.toneMappingMode,
      toneMappingContrast: defaultEnv.toneMappingContrast,
      toneMappingBrightness: defaultEnv.toneMappingBrightness,
    });
    app.setPostEffectState(defaultPost);
  }, [app]);

  return (
    <div className={styles.panel} data-testid="rendering-panel">
      <div className={styles.presetBar}>
        <span className={styles.presetLabel}>Preset</span>
        <div className={styles.presetSelectWrap}>
          <SelectInput
            value=""
            placeholder="Apply Rendering..."
            ariaLabel="Rendering Preset"
            title="Apply Rendering & Post-Effect Preset"
            menuMinWidth={220}
            options={LOOK_PRESET_OPTIONS}
            dataTestId="rendering-preset-select"
            onChange={handleApplyLookPreset}
          />
        </div>
        <button
          type="button"
          className={styles.cardResetBtn}
          title={anyCardOpen ? 'Collapse All Cards' : 'Expand All Cards'}
          aria-label={anyCardOpen ? 'Collapse All Cards' : 'Expand All Cards'}
          data-testid="rendering-toggle-all-cards"
          onClick={() => setPanelCardsOpenByPrefix('rendering:', !anyCardOpen)}
        >
          {anyCardOpen ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
        </button>
        <button
          type="button"
          className={styles.cardResetBtn}
          title="Reset Rendering & Post-Effects to Defaults"
          aria-label="Reset Rendering & Post-Effects to Defaults"
          onClick={handleResetAll}
        >
          <RotateCcw size={13} />
        </button>
      </div>

      <div className={styles.sectionStack}>
        <RenderingCoreSection
          envState={envState}
          postEffectState={postEffectState}
          onUpdateEnvironment={updateEnvironment}
          onUpdatePostEffect={updatePostEffect}
        />

        <RenderingBuiltInSection
          postEffectState={postEffectState}
          onUpdatePostEffect={updatePostEffect}
        />

        <RenderingGeneralStackSection generalEffects={postEffectState.generalEffects} />
      </div>
    </div>
  );
}
