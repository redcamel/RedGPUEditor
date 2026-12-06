import { useCallback, useMemo } from 'react';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import { ENVIRONMENT_PRESETS } from '../../../editor/core/EnvironmentPresets';
import {
  SKY_MODE,
  createDefaultEnvironmentSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type SkyMode,
} from '../../../editor/core/LookDevTypes';
import { NODE_KIND } from '../../../editor/core/PrimitiveTypes';
import type { WindSnapshot } from '../../../editor/core/RuntimeSimulationTypes';
import { PanelPresetBar } from '../../components/PanelPresetBar';
import { PanelScrollShell } from '../../components/PanelScrollShell';
import type { SelectOption } from '../../components/SelectInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  useHierarchyRevision,
  usePropertyRevision,
  useSceneRevision,
} from '../../hooks/useEditorState';
import { usePresetRevision } from '../../hooks/usePresetRevision';
import { EnvironmentLightingSection } from './EnvironmentLightingSection';
import { EnvironmentSkySection } from './EnvironmentSkySection';
import { EnvironmentWindSection } from './EnvironmentWindSection';

function formatSkyModeBadge(mode: SkyMode | undefined): string {
  if (mode === SKY_MODE.ATMOSPHERE) return 'Atmosphere';
  if (mode === SKY_MODE.SKYBOX) return 'SkyBox';
  return 'Solid';
}

export function EnvironmentPanel() {
  const app = useEditorApp();
  const presetRevision = usePresetRevision();
  const assetsRevision = useAssetsRevision();
  const sceneRevision = useSceneRevision();
  const hierarchyRevision = useHierarchyRevision();

  const presetOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return ENVIRONMENT_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.label,
      badge: formatSkyModeBadge(preset.environment.skyMode),
      group: preset.group,
    }));
  }, [presetRevision]);

  const hdrAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.HDR);
  }, [app, assetsRevision]);

  const envState = useMemo(() => {
    void sceneRevision;
    return app.getEnvironmentState();
  }, [app, sceneRevision]);

  const windState = useMemo(() => {
    void sceneRevision;
    return app.getWindState();
  }, [app, sceneRevision]);

  const sunLightId = useMemo(() => {
    void hierarchyRevision;
    return app.getPrimaryDirectionalLightId();
  }, [app, hierarchyRevision]);

  const sunLightRevision = usePropertyRevision(sunLightId);

  const sunLight = useMemo(() => {
    void sunLightRevision;
    void sceneRevision;
    return sunLightId ? app.getLightState(sunLightId) : null;
  }, [app, sunLightId, sunLightRevision, sceneRevision]);

  const sunLightName = useMemo(() => {
    void sunLightRevision;
    void hierarchyRevision;
    void sceneRevision;
    if (!sunLightId) return null;
    const node = app.idMap.getObject<{ name?: string }>(sunLightId);
    const trimmed = typeof node?.name === 'string' ? node.name.trim() : '';
    return trimmed.length > 0 ? trimmed : 'Directional Light';
  }, [app, sunLightId, sunLightRevision, hierarchyRevision, sceneRevision]);

  const updateEnvironment = useCallback(
    (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => {
      app.setEnvironmentState(patch, mergeKey);
    },
    [app]
  );

  const updateWind = useCallback(
    (patch: Partial<WindSnapshot>, mergeKey?: string) => {
      app.setWindState(patch, mergeKey);
    },
    [app]
  );

  const updateSunLight = useCallback(
    (patch: Partial<LightSnapshot>, mergeKey?: string) => {
      if (!sunLightId) return;
      app.setLightState(sunLightId, patch, mergeKey);
    },
    [app, sunLightId]
  );

  const handleSelectSunLight = useCallback(() => {
    if (!sunLightId) return;
    app.state.setSelection([sunLightId]);
  }, [app, sunLightId]);

  const handleAddDirectionalLight = useCallback(() => {
    app.addNode(NODE_KIND.DIRECTIONAL_LIGHT);
  }, [app]);

  const handleApplyEnvironmentAsset = useCallback(
    (assetId: string | null) => {
      app.applyEnvironmentAsset(assetId);
    },
    [app]
  );

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      if (presetId) {
        app.applyEnvironmentPreset(presetId);
      }
    },
    [app]
  );

  const handleResetAll = useCallback(() => {
    app.setEnvironmentState(createDefaultEnvironmentSnapshot());
  }, [app]);

  return (
    <PanelScrollShell
      dataTestId="environment-panel"
      header={
        <PanelPresetBar
          placeholder="Apply Environment..."
          ariaLabel="Environment Lighting Preset"
          title="Apply Environment & Lighting Preset"
          menuMinWidth={240}
          options={presetOptions}
          selectTestId="env-preset-select"
          cardStoragePrefix="env:"
          toggleAllTestId="env-toggle-all-cards"
          resetTitle="Reset Environment to Defaults"
          onApplyPreset={handleApplyPreset}
          onResetAll={handleResetAll}
        />
      }
    >
      <EnvironmentSkySection
          envState={envState}
          environmentAssetId={app.environmentAssetId}
          hdrAssets={hdrAssets}
          sunLight={sunLight}
          sunLightName={sunLightName}
          onApplyEnvironmentAsset={handleApplyEnvironmentAsset}
          onUpdateEnvironment={updateEnvironment}
          onUpdateSunLight={updateSunLight}
          onSelectSunLight={handleSelectSunLight}
          onAddDirectionalLight={handleAddDirectionalLight}
        />

        <EnvironmentLightingSection
          envState={envState}
          onUpdateEnvironment={updateEnvironment}
        />

      <EnvironmentWindSection windState={windState} onUpdateWind={updateWind} />
    </PanelScrollShell>
  );
}
