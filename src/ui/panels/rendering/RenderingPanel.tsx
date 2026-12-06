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
import { PanelPresetBar } from '../../components/PanelPresetBar';
import { PanelScrollShell } from '../../components/PanelScrollShell';
import type { SelectOption } from '../../components/SelectInput';
import { useEditorApp } from '../../EditorAppContext';
import { useSceneRevision } from '../../hooks/useEditorState';
import { usePresetRevision } from '../../hooks/usePresetRevision';
import { RenderingBuiltInSection } from './sections/RenderingBuiltInSection';
import { RenderingCoreSection } from './sections/RenderingCoreSection';
import { RenderingGeneralStackSection } from './sections/RenderingGeneralStackSection';

export function RenderingPanel() {
  const app = useEditorApp();
  const presetRevision = usePresetRevision();
  const sceneRevision = useSceneRevision();

  const lookPresetOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return RENDERING_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.label,
      badge: preset.badge,
      group: preset.group,
    }));
  }, [presetRevision]);

  const envState = useMemo(() => {
    void sceneRevision;
    return app.getEnvironmentState();
  }, [app, sceneRevision]);

  const postEffectState = useMemo(() => {
    void sceneRevision;
    return app.getPostEffectState();
  }, [app, sceneRevision]);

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
    <PanelScrollShell
      dataTestId="rendering-panel"
      header={
        <PanelPresetBar
          placeholder="Apply Rendering..."
          ariaLabel="Rendering Preset"
          title="Apply Rendering & Post-Effect Preset"
          menuMinWidth={220}
          options={lookPresetOptions}
          selectTestId="rendering-preset-select"
          cardStoragePrefix="rendering:"
          toggleAllTestId="rendering-toggle-all-cards"
          resetTitle="Reset Rendering & Post-Effects to Defaults"
          onApplyPreset={handleApplyLookPreset}
          onResetAll={handleResetAll}
        />
      }
    >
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
    </PanelScrollShell>
  );
}
