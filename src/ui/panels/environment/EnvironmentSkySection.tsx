import { Image as ImageIcon, Sun } from 'lucide-react';
import { memo, useState } from 'react';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import {
  DEFAULT_ENVIRONMENT_SNAPSHOT,
  SKY_MODE,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../../../editor/core/LookDevTypes';
import { ASSET_DRAG_MIME, AssetSlot, getAssetKindDragMime } from '../../components/AssetSlot';
import { ColorInput } from '../../components/ColorInput';
import { PanelCard } from '../../components/PanelCard';
import { PropertyRow } from '../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../components/propertyResetUtils';
import { SliderInput } from '../../components/SliderInput';
import styles from './EnvironmentPanel.module.css';
import { EnvironmentSkyAtmosphereCard } from './EnvironmentSkyAtmosphereCard';

const DEFAULT_ENV = DEFAULT_ENVIRONMENT_SNAPSHOT;

export interface EnvironmentSkySectionProps {
  envState: EnvironmentSnapshot;
  environmentAssetId: string | null;
  hdrAssets: AssetEntry[];
  sunLight: LightSnapshot | null;
  sunLightName: string | null;
  onApplyEnvironmentAsset: (assetId: string | null) => void;
  onUpdateEnvironment: (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => void;
  onUpdateSunLight: (patch: Partial<LightSnapshot>, mergeKey?: string) => void;
  onSelectSunLight: () => void;
  onAddDirectionalLight: () => void;
}

export const EnvironmentSkySection = memo(function EnvironmentSkySection({
  envState,
  environmentAssetId,
  hdrAssets,
  sunLight,
  sunLightName,
  onApplyEnvironmentAsset,
  onUpdateEnvironment,
  onUpdateSunLight,
  onSelectSunLight,
  onAddDirectionalLight,
}: EnvironmentSkySectionProps) {
  const [isHdriDragOver, setIsHdriDragOver] = useState(false);

  const activeHdr = environmentAssetId
    ? hdrAssets.find((entry) => entry.id === environmentAssetId) ?? null
    : null;
  const hdrThumbUrl =
    activeHdr && typeof activeHdr.metadata?.thumbnailDataUrl === 'string'
      ? activeHdr.metadata.thumbnailDataUrl
      : null;
  const hasIbl = Boolean(environmentAssetId);
  const hdrDragMime = getAssetKindDragMime(ASSET_KIND.HDR);

  const isSkyBoxActive = envState.skyMode === SKY_MODE.SKYBOX && envState.showSkybox;
  const isAtmosphereActive = envState.skyMode === SKY_MODE.ATMOSPHERE;
  const bgCoveredReason = isAtmosphereActive
    ? 'Overridden by SkyAtmosphere'
    : isSkyBoxActive && hasIbl && envState.skyboxOpacity >= 0.999
      ? 'Overridden by SkyBox'
      : null;

  const isIblModified =
    isNumberModified(envState.iblLuminance, DEFAULT_ENV.iblLuminance) ||
    isNumberModified(envState.iblIntensity, DEFAULT_ENV.iblIntensity);

  const isSkyBoxModified =
    isNumberModified(envState.skyboxLuminance, DEFAULT_ENV.skyboxLuminance) ||
    isNumberModified(envState.skyboxBlur, DEFAULT_ENV.skyboxBlur) ||
    isNumberModified(envState.skyboxOpacity, DEFAULT_ENV.skyboxOpacity) ||
    isNumberModified(envState.skyboxIntensity, DEFAULT_ENV.skyboxIntensity);

  const isAtmosphereModified =
    isNumberModified(envState.cloudCoverage, DEFAULT_ENV.cloudCoverage) ||
    isNumberModified(envState.cloudDensity, DEFAULT_ENV.cloudDensity) ||
    isNumberModified(envState.cloudHeight, DEFAULT_ENV.cloudHeight) ||
    isNumberModified(envState.cloudTimeMultiplier, DEFAULT_ENV.cloudTimeMultiplier) ||
    isNumberModified(envState.sunSize, DEFAULT_ENV.sunSize) ||
    isNumberModified(envState.sunLimbDarkening, DEFAULT_ENV.sunLimbDarkening) ||
    isNumberModified(envState.mieAnisotropy, DEFAULT_ENV.mieAnisotropy) ||
    isNumberModified(envState.multiScatteringFactor, DEFAULT_ENV.multiScatteringFactor) ||
    isNumberModified(
      envState.aerialPerspectiveDistanceScale,
      DEFAULT_ENV.aerialPerspectiveDistanceScale
    ) ||
    isNumberModified(
      envState.aerialPerspectiveStartDepth,
      DEFAULT_ENV.aerialPerspectiveStartDepth
    );

  const handleToggleSkyBox = (checked: boolean) => {
    if (checked) {
      onUpdateEnvironment({
        skyMode: SKY_MODE.SKYBOX,
        showSkybox: true,
        useSkyAtmosphere: false,
      });
    } else {
      onUpdateEnvironment({
        skyMode: SKY_MODE.SOLID,
        showSkybox: false,
        useSkyAtmosphere: false,
      });
    }
  };

  const handleToggleAtmosphere = (checked: boolean) => {
    if (checked) {
      onUpdateEnvironment({
        skyMode: SKY_MODE.ATMOSPHERE,
        useSkyAtmosphere: true,
      });
    } else {
      onUpdateEnvironment({
        skyMode: envState.showSkybox && hasIbl ? SKY_MODE.SKYBOX : SKY_MODE.SOLID,
        useSkyAtmosphere: false,
      });
    }
  };

  return (
    <>
      {/* IBL (HDRI) Card */}
      <PanelCard
        title="IBL (HDRI Lighting)"
        storageKey="env:ibl"
        icon={<Sun size={13} />}
        active={hasIbl}
        showReset={isIblModified}
        resetTitle="Reset IBL Settings"
        onReset={() =>
          onUpdateEnvironment({
            iblLuminance: DEFAULT_ENV.iblLuminance,
            iblIntensity: DEFAULT_ENV.iblIntensity,
          })
        }
      >
          <div
            className={
              isHdriDragOver
                ? `${styles.hdriPreviewCard} ${styles.hdriPreviewCardDragOver}`
                : styles.hdriPreviewCard
            }
            data-testid="env-hdri-preview-card"
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes(hdrDragMime)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                if (!isHdriDragOver) setIsHdriDragOver(true);
              }
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              if (isHdriDragOver) setIsHdriDragOver(false);
            }}
            onDrop={(event) => {
              const raw = event.dataTransfer.getData(ASSET_DRAG_MIME);
              if (!raw) return;
              event.preventDefault();
              event.stopPropagation();
              setIsHdriDragOver(false);
              try {
                const parsed = JSON.parse(raw) as { id?: string; kind?: AssetKind };
                if (parsed.id && parsed.kind === ASSET_KIND.HDR) {
                  onApplyEnvironmentAsset(parsed.id);
                }
              } catch {
                // Ignore malformed drag payload.
              }
            }}
          >
            {hdrThumbUrl ? (
              <img
                src={hdrThumbUrl}
                alt={activeHdr?.name ?? 'HDRI Environment'}
                className={styles.hdriPreviewImg}
              />
            ) : (
              <div className={styles.hdriPreviewEmpty}>
                <ImageIcon size={18} />
                <span>{hasIbl ? (activeHdr?.name ?? 'HDRI Loaded') : 'Drop HDR asset here'}</span>
              </div>
            )}
          </div>

          <PropertyRow
            label="HDR Asset"
            isModified={hasIbl}
            onReset={() => onApplyEnvironmentAsset(null)}
          >
            <AssetSlot
              acceptKind={ASSET_KIND.HDR}
              assetId={environmentAssetId}
              assets={hdrAssets}
              placeholder="None (Drop HDR)"
              onChange={onApplyEnvironmentAsset}
            />
          </PropertyRow>

          <PropertyRow
            label="Luminance (cd/m²)"
            isModified={isNumberModified(envState.iblLuminance, DEFAULT_ENV.iblLuminance)}
            disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
            onReset={() => onUpdateEnvironment({ iblLuminance: DEFAULT_ENV.iblLuminance })}
          >
            <SliderInput
              value={envState.iblLuminance}
              min={0}
              max={100000}
              hardMax={500000}
              step={500}
              precision={0}
              disabled={!hasIbl}
              mergeKeyPrefix="env-ibl-luminance"
              ariaLabel="IBL Luminance (cd/m²)"
              onChange={(val, mk) => onUpdateEnvironment({ iblLuminance: val }, mk)}
            />
          </PropertyRow>

          <PropertyRow
            label="Intensity Mult"
            isModified={isNumberModified(envState.iblIntensity, DEFAULT_ENV.iblIntensity)}
            disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
            onReset={() => onUpdateEnvironment({ iblIntensity: DEFAULT_ENV.iblIntensity })}
          >
            <SliderInput
              value={envState.iblIntensity}
              min={0}
              max={5}
              hardMax={20}
              step={0.05}
              unit="×"
              disabled={!hasIbl}
              mergeKeyPrefix="env-ibl-intensity"
              ariaLabel="IBL Intensity Multiplier"
              onChange={(val, mk) => onUpdateEnvironment({ iblIntensity: val }, mk)}
            />
          </PropertyRow>
      </PanelCard>

      {/* SkyBox Card */}
      <PanelCard
        title="SkyBox"
        storageKey="env:skybox"
        toggleChecked={isSkyBoxActive}
        toggleAriaLabel="Toggle SkyBox"
        onToggle={handleToggleSkyBox}
        showReset={isSkyBoxActive && isSkyBoxModified}
        resetTitle="Reset SkyBox Settings"
        onReset={() =>
          onUpdateEnvironment({
            skyboxLuminance: DEFAULT_ENV.skyboxLuminance,
            skyboxBlur: DEFAULT_ENV.skyboxBlur,
            skyboxOpacity: DEFAULT_ENV.skyboxOpacity,
            skyboxIntensity: DEFAULT_ENV.skyboxIntensity,
          })
        }
      >
            {!hasIbl ? (
              <div className={styles.hintText}>
                Drop an HDR asset above to display SkyBox (currently showing background color).
              </div>
            ) : null}
            <PropertyRow
              label="Luminance (cd/m²)"
              isModified={isNumberModified(envState.skyboxLuminance, DEFAULT_ENV.skyboxLuminance)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() =>
                onUpdateEnvironment({ skyboxLuminance: DEFAULT_ENV.skyboxLuminance })
              }
            >
              <SliderInput
                value={envState.skyboxLuminance}
                min={0}
                max={100000}
                hardMax={500000}
                step={500}
                precision={0}
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-luminance"
                ariaLabel="SkyBox Luminance (cd/m²)"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxLuminance: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Intensity Mult"
              isModified={isNumberModified(envState.skyboxIntensity, DEFAULT_ENV.skyboxIntensity)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() =>
                onUpdateEnvironment({ skyboxIntensity: DEFAULT_ENV.skyboxIntensity })
              }
            >
              <SliderInput
                value={envState.skyboxIntensity}
                min={0}
                max={3}
                hardMax={10}
                step={0.05}
                unit="×"
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-intensity"
                ariaLabel="SkyBox Intensity Multiplier"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Blur"
              isModified={isNumberModified(envState.skyboxBlur, DEFAULT_ENV.skyboxBlur)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() => onUpdateEnvironment({ skyboxBlur: DEFAULT_ENV.skyboxBlur })}
            >
              <SliderInput
                value={envState.skyboxBlur}
                min={0}
                max={1}
                step={0.01}
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-blur"
                ariaLabel="SkyBox Blur"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxBlur: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Opacity"
              isModified={isNumberModified(envState.skyboxOpacity, DEFAULT_ENV.skyboxOpacity)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() => onUpdateEnvironment({ skyboxOpacity: DEFAULT_ENV.skyboxOpacity })}
            >
              <SliderInput
                value={envState.skyboxOpacity}
                min={0}
                max={1}
                step={0.01}
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-opacity"
                ariaLabel="SkyBox Opacity"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxOpacity: val }, mk)}
              />
            </PropertyRow>
      </PanelCard>

      {/* SkyAtmosphere Card */}
      <EnvironmentSkyAtmosphereCard
        envState={envState}
        isAtmosphereActive={isAtmosphereActive}
        isAtmosphereModified={isAtmosphereModified}
        sunLight={sunLight}
        sunLightName={sunLightName}
        onToggleAtmosphere={handleToggleAtmosphere}
        onUpdateEnvironment={onUpdateEnvironment}
        onUpdateSunLight={onUpdateSunLight}
        onSelectSunLight={onSelectSunLight}
        onAddDirectionalLight={onAddDirectionalLight}
      />

      {/* Custom Background Color Card */}
      <PanelCard
        title="Background Color"
        storageKey="env:background-color"
        toggleChecked={envState.useCustomBackground}
        toggleDisabled={Boolean(bgCoveredReason)}
        toggleAriaLabel="Toggle Custom Background Color"
        onToggle={(checked) => onUpdateEnvironment({ useCustomBackground: checked })}
        meta={bgCoveredReason}
        showReset={
          !bgCoveredReason &&
          envState.useCustomBackground &&
          isHexColorModified(envState.backgroundHex, DEFAULT_ENV.backgroundHex)
        }
        resetTitle="Reset Background Color"
        onReset={() =>
          onUpdateEnvironment({
            useCustomBackground: DEFAULT_ENV.useCustomBackground,
            backgroundHex: DEFAULT_ENV.backgroundHex,
          })
        }
      >
        <PropertyRow
          label="Color"
          isModified={isHexColorModified(envState.backgroundHex, DEFAULT_ENV.backgroundHex)}
          onReset={() => onUpdateEnvironment({ backgroundHex: DEFAULT_ENV.backgroundHex })}
        >
          <ColorInput
            value={envState.backgroundHex}
            mergeKeyPrefix="env-bg-color"
            ariaLabel="Background Color"
            onChange={(hex, mk) => onUpdateEnvironment({ backgroundHex: hex }, mk)}
          />
        </PropertyRow>
      </PanelCard>
    </>
  );
});
