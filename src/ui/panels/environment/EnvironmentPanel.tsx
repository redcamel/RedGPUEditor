import { ChevronsDownUp, ChevronsUpDown, RotateCcw } from 'lucide-react';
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
import {
  setPanelCardsOpenByPrefix,
  usePanelCardsAnyOpen,
} from '../../components/panelCardStateStore';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  useHierarchyRevision,
  usePropertyRevision,
  useSceneRevision,
} from '../../hooks/useEditorState';
import { EnvironmentLightingSection } from './EnvironmentLightingSection';
import styles from './EnvironmentPanel.module.css';
import { EnvironmentSkySection } from './EnvironmentSkySection';
import { EnvironmentWindSection } from './EnvironmentWindSection';

function formatSkyModeBadge(mode: SkyMode | undefined): string {
  if (mode === SKY_MODE.ATMOSPHERE) return 'Atmosphere';
  if (mode === SKY_MODE.SKYBOX) return 'SkyBox';
  return 'Solid';
}

const PRESET_OPTIONS: SelectOption<string>[] = ENVIRONMENT_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
  badge: formatSkyModeBadge(preset.environment.skyMode),
  group: preset.group,
}));

export function EnvironmentPanel() {
  const app = useEditorApp();
  const assetsRevision = useAssetsRevision();
  const sceneRevision = useSceneRevision();
  const hierarchyRevision = useHierarchyRevision();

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

  const anyCardOpen = usePanelCardsAnyOpen('env:', true);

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
    <div className={styles.panel} data-testid="environment-panel">
      <div className={styles.presetBar}>
        <span className={styles.presetLabel}>Preset</span>
        <div className={styles.presetSelectWrap}>
          <SelectInput
            value=""
            placeholder="Apply Environment..."
            ariaLabel="Environment Lighting Preset"
            title="Apply Environment & Lighting Preset"
            menuMinWidth={240}
            options={PRESET_OPTIONS}
            dataTestId="env-preset-select"
            onChange={handleApplyPreset}
          />
        </div>
        <button
          type="button"
          className={styles.cardResetBtn}
          title={anyCardOpen ? 'Collapse All Cards' : 'Expand All Cards'}
          aria-label={anyCardOpen ? 'Collapse All Cards' : 'Expand All Cards'}
          data-testid="env-toggle-all-cards"
          onClick={() => setPanelCardsOpenByPrefix('env:', !anyCardOpen)}
        >
          {anyCardOpen ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
        </button>
        <button
          type="button"
          className={styles.cardResetBtn}
          title="Reset Environment to Defaults"
          aria-label="Reset Environment to Defaults"
          onClick={handleResetAll}
        >
          <RotateCcw size={13} />
        </button>
      </div>

      <div className={styles.sectionStack}>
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
      </div>
    </div>
  );
}
