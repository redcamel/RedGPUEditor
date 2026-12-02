import { useMemo } from 'react';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import type { EnvironmentSnapshot } from '../../../editor/core/LookDevTypes';
import type { LandscapeSnapshot, WindSnapshot } from '../../../editor/core/RuntimeSimulationTypes';
import { AssetSlot } from '../../components/AssetSlot';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import { ColorInput } from '../../components/ColorInput';
import { PropertyRow } from '../../components/PropertyRow';
import { SliderInput } from '../../components/SliderInput';
import { ToggleInput } from '../../components/ToggleInput';
import { useEditorApp } from '../../EditorAppContext';
import { useAssetsRevision, useSceneRevision } from '../../hooks/useEditorState';
import styles from './EnvironmentPanel.module.css';

export function EnvironmentPanel() {
  const app = useEditorApp();
  const assetsRevision = useAssetsRevision();
  const sceneRevision = useSceneRevision();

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

  const landscapeState = useMemo(() => {
    void sceneRevision;
    return app.getLandscapeState();
  }, [app, sceneRevision]);

  const updateEnvironment = (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => {
    app.setEnvironmentState(patch, mergeKey);
  };

  const updateWind = (patch: Partial<WindSnapshot>, mergeKey?: string) => {
    app.setWindState(patch, mergeKey);
  };

  const updateLandscape = (patch: Partial<LandscapeSnapshot>, mergeKey?: string) => {
    app.setLandscapeState(patch, mergeKey);
  };

  const hasIbl = Boolean(app.environmentAssetId);

  return (
    <div className={styles.panel} data-testid="environment-panel">
      <CollapsibleSection title="IBL & Sky" defaultOpen={true}>
        <PropertyRow label="IBL (HDR)">
          <AssetSlot
            acceptKind={ASSET_KIND.HDR}
            assetId={app.environmentAssetId}
            assets={hdrAssets}
            placeholder="None (Drop HDR)"
            onChange={(assetId) => {
              app.applyEnvironmentAsset(assetId);
            }}
          />
        </PropertyRow>

        {hasIbl ? (
          <div className={styles.subGroup}>
            <div className={styles.subGroupTitle}>SkyBox</div>
            <PropertyRow label="Blur">
              <SliderInput
                value={envState.skyboxBlur}
                min={0}
                max={1}
                step={0.01}
                mergeKeyPrefix="env-skybox-blur"
                ariaLabel="SkyBox Blur"
                onChange={(val, mk) => updateEnvironment({ skyboxBlur: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Opacity">
              <SliderInput
                value={envState.skyboxOpacity}
                min={0}
                max={1}
                step={0.01}
                mergeKeyPrefix="env-skybox-opacity"
                ariaLabel="SkyBox Opacity"
                onChange={(val, mk) => updateEnvironment({ skyboxOpacity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Intensity">
              <SliderInput
                value={envState.skyboxIntensity}
                min={0}
                max={3}
                step={0.05}
                mergeKeyPrefix="env-skybox-intensity"
                ariaLabel="SkyBox Intensity"
                onChange={(val, mk) => updateEnvironment({ skyboxIntensity: val }, mk)}
              />
            </PropertyRow>
          </div>
        ) : null}

        <div className={styles.subGroup}>
          <div className={styles.subGroupTitle}>Atmosphere & Sky</div>
          <PropertyRow label="SkyAtmosphere">
            <ToggleInput
              checked={envState.useSkyAtmosphere}
              label={envState.useSkyAtmosphere ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle SkyAtmosphere"
              onChange={(checked) => updateEnvironment({ useSkyAtmosphere: checked })}
            />
          </PropertyRow>
          {envState.useSkyAtmosphere ? (
            <>
              <PropertyRow label="Cloud Cover">
                <SliderInput
                  value={envState.cloudCoverage}
                  min={0}
                  max={1}
                  step={0.01}
                  mergeKeyPrefix="env-cloud-cov"
                  ariaLabel="Cloud Coverage"
                  onChange={(val, mk) => updateEnvironment({ cloudCoverage: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Cloud Density">
                <SliderInput
                  value={envState.cloudDensity}
                  min={0}
                  max={1}
                  step={0.01}
                  mergeKeyPrefix="env-cloud-den"
                  ariaLabel="Cloud Density"
                  onChange={(val, mk) => updateEnvironment({ cloudDensity: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Sun Size">
                <SliderInput
                  value={envState.sunSize}
                  min={0.05}
                  max={5}
                  step={0.05}
                  mergeKeyPrefix="env-sun-size"
                  ariaLabel="Sun Size"
                  onChange={(val, mk) => updateEnvironment({ sunSize: val }, mk)}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Ambient & Shadows" defaultOpen={true}>
        <div className={styles.subGroupTitle}>Ambient Light</div>
        <PropertyRow label="Ambient Light">
          <ToggleInput
            checked={envState.useAmbientLight}
            label={envState.useAmbientLight ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Ambient Light"
            onChange={(checked) => updateEnvironment({ useAmbientLight: checked })}
          />
        </PropertyRow>
        {envState.useAmbientLight ? (
          <>
            <PropertyRow label="Color">
              <ColorInput
                value={envState.ambientColorHex}
                mergeKeyPrefix="env-ambient-color"
                ariaLabel="Ambient Light Color"
                onChange={(hex, mk) => updateEnvironment({ ambientColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Lux">
              <SliderInput
                value={envState.ambientLux}
                min={0}
                max={500}
                step={1}
                precision={0}
                unit="lx"
                mergeKeyPrefix="env-ambient-lux"
                ariaLabel="Ambient Light Lux"
                onChange={(val, mk) => updateEnvironment({ ambientLux: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}

        <div className={styles.subGroup}>
          <div className={styles.subGroupTitle}>Directional Shadows</div>
          <PropertyRow label="Bias">
            <SliderInput
              value={envState.shadowBias}
              min={0}
              max={0.05}
              step={0.0005}
              precision={4}
              mergeKeyPrefix="env-shadow-bias"
              ariaLabel="Shadow Bias"
              onChange={(val, mk) => updateEnvironment({ shadowBias: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Strength">
            <SliderInput
              value={envState.shadowStrength}
              min={0}
              max={1}
              step={0.02}
              mergeKeyPrefix="env-shadow-strength"
              ariaLabel="Shadow Strength"
              onChange={(val, mk) => updateEnvironment({ shadowStrength: val }, mk)}
            />
          </PropertyRow>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Wind & Landscape" defaultOpen={true}>
        <div className={styles.subGroupTitle}>Wind</div>
        <PropertyRow label="Enabled">
          <ToggleInput
            checked={windState.enabled}
            label={windState.enabled ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Wind"
            onChange={(checked) => updateWind({ enabled: checked })}
          />
        </PropertyRow>
        {windState.enabled ? (
          <>
            <PropertyRow label="Direction">
              <SliderInput
                value={windState.directionAngle}
                min={0}
                max={360}
                step={1}
                precision={0}
                unit="°"
                mergeKeyPrefix="env-wind-dir"
                ariaLabel="Wind Direction"
                onChange={(val, mk) => updateWind({ directionAngle: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Speed">
              <SliderInput
                value={windState.speed}
                min={0}
                max={10}
                step={0.1}
                mergeKeyPrefix="env-wind-spd"
                ariaLabel="Wind Speed"
                onChange={(val, mk) => updateWind({ speed: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Strength">
              <SliderInput
                value={windState.strength}
                min={0}
                max={10}
                step={0.1}
                mergeKeyPrefix="env-wind-str"
                ariaLabel="Wind Strength"
                onChange={(val, mk) => updateWind({ strength: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}

        <div className={styles.subGroup}>
          <div className={styles.subGroupTitle}>Landscape Terrain</div>
          <PropertyRow label="Terrain">
            <ToggleInput
              checked={landscapeState.enabled}
              label={landscapeState.enabled ? 'Enabled' : 'Disabled'}
              ariaLabel="Toggle Landscape"
              onChange={(checked) => updateLandscape({ enabled: checked })}
            />
          </PropertyRow>
          {landscapeState.enabled ? (
            <>
              <PropertyRow label="Height Scale">
                <SliderInput
                  value={landscapeState.heightScale}
                  min={1}
                  max={120}
                  step={1}
                  precision={0}
                  mergeKeyPrefix="env-land-h"
                  ariaLabel="Landscape Height Scale"
                  onChange={(val, mk) => updateLandscape({ heightScale: val }, mk)}
                />
              </PropertyRow>
              <PropertyRow label="Wireframe">
                <ToggleInput
                  checked={landscapeState.wireframe}
                  label={landscapeState.wireframe ? 'On' : 'Off'}
                  ariaLabel="Landscape Wireframe"
                  onChange={(checked) => updateLandscape({ wireframe: checked })}
                />
              </PropertyRow>
            </>
          ) : null}
        </div>
      </CollapsibleSection>
    </div>
  );
}
