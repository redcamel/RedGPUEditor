import { useEffect, useState } from 'react';
import {
  SHADER_PRESETS,
  SHADER_PRESET_ID,
  cloneCustomShaderSnapshot,
  createDefaultCustomShaderSnapshot,
  type CustomShaderSnapshot,
  type ShaderPresetId,
} from '../../../editor/core/RuntimeSimulationTypes';
import {
  colorFloatArrayToHex,
  hexToColorFloatRgba,
} from '../../../editor/shader/ShaderUniformUtils';
import { ColorInput } from '../../components/ColorInput';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
import { SliderInput } from '../../components/SliderInput';
import { ToggleInput } from '../../components/ToggleInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  usePropertyRevision,
  useSelectedIds,
  useShaderCompileStatus,
} from '../../hooks/useEditorState';
import styles from './ShaderEditorPanel.module.css';

const SHADER_PRESET_OPTIONS: SelectOption<ShaderPresetId>[] = [
  { value: SHADER_PRESET_ID.PLASMA_WAVE, label: 'Plasma Wave' },
  { value: SHADER_PRESET_ID.FRESNEL_RIM, label: 'Fresnel Rim' },
  { value: SHADER_PRESET_ID.GRID_HOLOGRAM, label: 'Grid Hologram' },
];

function resolveMatchingPresetId(
  snapshot: CustomShaderSnapshot | null | undefined
): ShaderPresetId {
  if (!snapshot) return SHADER_PRESET_ID.PLASMA_WAVE;
  const presets = Object.values(SHADER_PRESETS);
  for (let i = 0; i < presets.length; i += 1) {
    if (
      presets[i].label === snapshot.label ||
      presets[i].fragmentBody === snapshot.fragmentBody
    ) {
      return presets[i].id;
    }
  }
  return SHADER_PRESET_ID.PLASMA_WAVE;
}

export function ShaderEditorPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const targetId = selectedIds.length === 1 ? selectedIds[0] : null;
  const propRevision = usePropertyRevision(targetId);
  const compileStatus = useShaderCompileStatus(targetId);

  const savedShaderState = targetId ? app.getCustomShaderState(targetId) : null;
  const targetMesh = targetId ? app.idMap.getObject<{ name?: string }>(targetId) : null;

  const [draft, setDraft] = useState<CustomShaderSnapshot>(() =>
    savedShaderState ? cloneCustomShaderSnapshot(savedShaderState) : createDefaultCustomShaderSnapshot()
  );
  const [selectedPreset, setSelectedPreset] = useState<ShaderPresetId>(() =>
    resolveMatchingPresetId(savedShaderState)
  );

  useEffect(() => {
    if (savedShaderState) {
      setDraft(cloneCustomShaderSnapshot(savedShaderState));
      setSelectedPreset(resolveMatchingPresetId(savedShaderState));
    }
  }, [targetId, propRevision]);

  if (!targetId || !savedShaderState || !targetMesh) {
    return (
      <div className={styles.root} data-testid="shader-studio-panel">
        <div className={styles.empty}>
          Select a single primitive mesh (Box / Sphere / Plane) to edit and live-compile WGSL ShaderMaterial.
        </div>
      </div>
    );
  }

  const runCompile = (candidate: CustomShaderSnapshot) => {
    void app.compileCustomShader(targetId, candidate);
  };

  const applyPreset = (presetId: ShaderPresetId) => {
    setSelectedPreset(presetId);
    const preset = SHADER_PRESETS[presetId];
    const next: CustomShaderSnapshot = {
      enabled: draft.enabled,
      label: preset.label,
      fragmentBody: preset.fragmentBody,
      helpers: preset.helpers,
      uniforms: preset.uniforms.map((u) => ({
        ...u,
        value: Array.isArray(u.value) ? [...u.value] : u.value,
      })),
      transparent: preset.transparent,
    };
    setDraft(next);
    if (next.enabled) {
      runCompile(next);
    }
  };

  const updateUniformLocalAndGpu = (name: string, nextVal: number | number[]) => {
    setDraft((prev) => ({
      ...prev,
      uniforms: prev.uniforms.map((u) =>
        u.name === name
          ? { ...u, value: Array.isArray(nextVal) ? [...nextVal] : nextVal }
          : u
      ),
    }));
    if (savedShaderState.enabled) {
      app.setCustomShaderUniform(targetId, name, nextVal);
    }
  };

  const addQuickUniform = (kind: 'float' | 'color') => {
    const idx = draft.uniforms.length + 1;
    const name = kind === 'color' ? `uTint${idx}` : `uParam${idx}`;
    const value = kind === 'color' ? [1, 0.7, 0.25, 1] : 1.0;
    const next: CustomShaderSnapshot = {
      ...draft,
      uniforms: [...draft.uniforms, { name, kind, value }],
    };
    setDraft(next);
  };

  return (
    <div className={styles.root} data-testid="shader-studio-panel">
      <div className={styles.toolbar}>
        <span className={styles.targetBadge}>{targetMesh.name || targetId}</span>

        <ToggleInput
          checked={draft.enabled}
          label={draft.enabled ? 'Shader ON' : 'Shader OFF'}
          ariaLabel="Enable Custom Shader"
          onChange={(checked) => {
            const next = { ...draft, enabled: checked };
            setDraft(next);
            runCompile(next);
          }}
        />

        <SelectInput
          variant="compact"
          menuMinWidth={148}
          ariaLabel="Shader Preset"
          value={selectedPreset}
          options={SHADER_PRESET_OPTIONS}
          onChange={applyPreset}
        />

        <ToggleInput
          checked={draft.transparent}
          label="Transparent"
          ariaLabel="Shader Transparent"
          onChange={(checked) => {
            const next = { ...draft, transparent: checked };
            setDraft(next);
            if (next.enabled) {
              runCompile(next);
            }
          }}
        />

        <button
          type="button"
          className={styles.compileBtn}
          onClick={() => {
            const next = { ...draft, enabled: true };
            setDraft(next);
            runCompile(next);
          }}
        >
          Compile & Apply
        </button>
      </div>

      <div className={styles.bodySplit}>
        <div className={styles.editorCol}>
          <textarea
            className={styles.textarea}
            aria-label="WGSL Fragment Body"
            spellCheck={false}
            value={draft.fragmentBody}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, fragmentBody: event.target.value }))
            }
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault();
                const next = { ...draft, enabled: true };
                setDraft(next);
                runCompile(next);
              }
            }}
          />
          <div className={styles.statusBar} data-testid="shader-compile-status">
            {compileStatus ? (
              compileStatus.ok ? (
                <span className={styles.statusOk}>Compiled OK (Ctrl+Enter to recompile)</span>
              ) : (
                <span className={styles.statusErr}>{compileStatus.error}</span>
              )
            ) : (
              <span className={styles.statusMuted}>
                Inputs: inputData.uv, inputData.vertexNormal, uniforms.*
              </span>
            )}
          </div>
        </div>

        <div className={styles.uniformsCol}>
          <div className={styles.uniformsHeader}>
            <span>Uniforms</span>
            <div>
              <button
                type="button"
                className={styles.miniBtn}
                onClick={() => addQuickUniform('float')}
              >
                + Float
              </button>{' '}
              <button
                type="button"
                className={styles.miniBtn}
                onClick={() => addQuickUniform('color')}
              >
                + Color
              </button>
            </div>
          </div>

          {draft.uniforms.map((entry) => (
            <div key={entry.name} className={styles.uniformRow}>
              <span className={styles.uniformName}>
                {entry.name} ({entry.kind})
              </span>
              {entry.kind === 'color' ? (
                <ColorInput
                  value={colorFloatArrayToHex(entry.value)}
                  mergeKeyPrefix={`shader-${targetId}-${entry.name}`}
                  ariaLabel={`Uniform ${entry.name}`}
                  onChange={(hex) =>
                    updateUniformLocalAndGpu(entry.name, hexToColorFloatRgba(hex))
                  }
                />
              ) : entry.name === 'uTime' ? (
                <span className={styles.statusMuted}>Auto-driven (sec)</span>
              ) : (
                <SliderInput
                  value={typeof entry.value === 'number' ? entry.value : 1}
                  min={0}
                  max={25}
                  step={0.1}
                  mergeKeyPrefix={`shader-${targetId}-${entry.name}`}
                  ariaLabel={`Uniform ${entry.name}`}
                  onChange={(val) => updateUniformLocalAndGpu(entry.name, val)}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
