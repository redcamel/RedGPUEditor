import { useMemo } from 'react';
import {
  TONE_MAPPING_MODES,
  type EnvironmentSnapshot,
  type ToneMappingModeValue,
} from '../../../editor/core/LookDevTypes';
import {
  AA_MODE,
  type AAMode,
  type PostEffectSnapshot,
} from '../../../editor/core/RenderDiagnosticsTypes';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import { PropertyRow } from '../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
import { SliderInput } from '../../components/SliderInput';
import { useEditorApp } from '../../EditorAppContext';
import { useSceneRevision } from '../../hooks/useEditorState';
import styles from './RenderingPanel.module.css';
import { RenderingBuiltInSection } from './sections/RenderingBuiltInSection';
import { RenderingGeneralStackSection } from './sections/RenderingGeneralStackSection';

const AA_MODE_OPTIONS: SelectOption<AAMode>[] = [
  { value: AA_MODE.NONE, label: 'None' },
  { value: AA_MODE.MSAA, label: 'MSAA' },
  { value: AA_MODE.FXAA, label: 'FXAA' },
  { value: AA_MODE.TAA, label: 'TAA' },
];

const TONE_MAPPING_OPTIONS: SelectOption<ToneMappingModeValue>[] = [
  { value: TONE_MAPPING_MODES.ACES_FILMIC_HILL, label: 'ACES Filmic (Hill)' },
  { value: TONE_MAPPING_MODES.ACES_FILMIC_NARKOWICZ, label: 'ACES Filmic (Narkowicz)' },
  { value: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL, label: 'Khronos PBR Neutral' },
  { value: TONE_MAPPING_MODES.LINEAR, label: 'Linear' },
];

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

  const updateEnvironment = (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => {
    app.setEnvironmentState(patch, mergeKey);
  };

  const updatePostEffect = (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => {
    app.setPostEffectState(patch, mergeKey);
  };

  return (
    <div className={styles.panel} data-testid="rendering-panel">
      <CollapsibleSection title="Anti-Aliasing & Tone Mapping" defaultOpen={true}>
        <PropertyRow label="Anti-Aliasing">
          <SelectInput
            variant="field"
            value={postEffectState.aaMode}
            options={AA_MODE_OPTIONS}
            ariaLabel="Anti-Aliasing Mode"
            onChange={(nextMode) => {
              updatePostEffect({ aaMode: nextMode });
            }}
          />
        </PropertyRow>

        <div className={styles.subGroup}>
          <PropertyRow label="Tone Mode">
            <SelectInput
              variant="field"
              value={envState.toneMappingMode}
              options={TONE_MAPPING_OPTIONS}
              ariaLabel="Tone Mapping Mode"
              onChange={(nextMode) => {
                updateEnvironment({
                  toneMappingMode: nextMode,
                });
              }}
            />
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

      <RenderingBuiltInSection
        postEffectState={postEffectState}
        onUpdatePostEffect={updatePostEffect}
      />

      <RenderingGeneralStackSection generalEffects={postEffectState.generalEffects} />
    </div>
  );
}
