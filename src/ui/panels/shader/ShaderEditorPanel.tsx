import { ICON_SIZE } from '../../iconSizes';
import { AppWindow, Columns2 } from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { MATERIAL_TYPE } from '../../../editor/core/LookDevTypes';
import {
  getPresetRevision,
  shaderPresetsStore,
  subscribePresetStore,
} from '../../../editor/core/PresetStore';
import {
  SHADER_PRESETS,
  SHADER_PRESET_ID,
  cloneCustomShaderSnapshot,
  createDefaultCustomShaderSnapshot,
  type CustomShaderSnapshot,
  type ShaderPresetDefinition,
  type ShaderUniformEntry,
} from '../../../editor/core/ShaderTypes';
import {
  READONLY_SHADER_FOOTER_PREVIEW,
  buildReadonlyShaderHeaderPreview,
} from '../../../editor/core/ShaderUniformUtils';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { SelectInput, type SelectOption } from '../../components/inputs/SelectInput';
import { ToggleInput } from '../../components/inputs/ToggleInput';
import { useEditorApp } from '../../EditorAppContext';
import { WORKSPACE_LAYOUT_PRESET } from '../../layoutPresets';
import {
  useAssetsRevision,
  usePropertyRevision,
  useSelectedAssetId,
  useSelectedIds,
  useShaderCompileStatus,
} from '../../hooks/useEditorState';
import { ShaderBuiltinsReference } from './ShaderBuiltinsReference';
import { ShaderPreviewCanvas } from './ShaderPreviewCanvas';
import { ShaderUniformList } from './ShaderUniformList';
import { useShaderPanelLayout } from './useShaderPanelLayout';
import styles from './ShaderEditorPanel.module.css';

const LazyWgslCodeEditor = lazy(() => import('./WgslCodeEditor'));

const FALLBACK_SHADER_PRESETS: ShaderPresetDefinition[] = Object.values(SHADER_PRESETS);

function resolveMatchingPresetId(
  snapshot: CustomShaderSnapshot | null | undefined,
  presets: ShaderPresetDefinition[]
): string {
  if (!snapshot) return presets[0]?.id ?? SHADER_PRESET_ID.PLASMA_WAVE;
  for (let i = 0; i < presets.length; i += 1) {
    if (
      presets[i].label === snapshot.label ||
      presets[i].fragmentBody === snapshot.fragmentBody
    ) {
      return presets[i].id;
    }
  }
  return presets[0]?.id ?? SHADER_PRESET_ID.PLASMA_WAVE;
}

interface ResolvedShaderTarget {
  mode: 'sharedAsset' | 'inlineNode';
  id: string;
  displayName: string;
  shader: CustomShaderSnapshot;
}

export function ShaderEditorPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const selectedAssetId = useSelectedAssetId();
  const assetsRevision = useAssetsRevision();
  const presetRevision = useSyncExternalStore(subscribePresetStore, getPresetRevision);

  const availablePresets = useMemo<ShaderPresetDefinition[]>(() => {
    void presetRevision;
    return shaderPresetsStore.length > 0 ? shaderPresetsStore : FALLBACK_SHADER_PRESETS;
  }, [presetRevision]);

  const presetOptions = useMemo<SelectOption<string>[]>(
    () => availablePresets.map((p) => ({ value: p.id, label: p.label })),
    [availablePresets]
  );

  const [explicitTarget, setExplicitTarget] = useState<{
    assetId: string | null;
    nodeId: string | null;
  }>(() => app.getActiveShaderEditorTarget());

  const [isSplitLayout, setIsSplitLayout] = useState(true);

  useEffect(() => {
    const offOpen = app.eventBus.on(EDITOR_EVENT.SHADER_EDITOR_OPEN_REQUESTED, (payload) => {
      setExplicitTarget({
        assetId: payload.assetId ?? null,
        nodeId: payload.nodeId ?? null,
      });
    });
    const offLayout = app.eventBus.on(EDITOR_EVENT.LAYOUT_PRESET_REQUESTED, ({ presetId }) => {
      setIsSplitLayout(presetId === WORKSPACE_LAYOUT_PRESET.SHADER);
    });
    return () => {
      offOpen();
      offLayout();
    };
  }, [app]);

  const textureAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind(ASSET_KIND.TEXTURE);
  }, [app, assetsRevision]);

  const resolveTarget = (): ResolvedShaderTarget | null => {
    void assetsRevision;
    const trySharedAsset = (assetId: string | null): ResolvedShaderTarget | null => {
      if (!assetId) return null;
      const entry = app.assetRegistry.get(assetId);
      const pbr = app.getSharedMaterialPbrState(assetId);
      if (!entry || !pbr || pbr.materialType !== MATERIAL_TYPE.SHADER) return null;
      return {
        mode: 'sharedAsset',
        id: assetId,
        displayName: entry.name || assetId,
        shader: pbr.customShader
          ? cloneCustomShaderSnapshot(pbr.customShader)
          : createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE, true),
      };
    };

    const tryInlineNode = (nodeId: string | null): ResolvedShaderTarget | null => {
      if (!nodeId) return null;
      const mesh = app.idMap.getObject<{ name?: string }>(nodeId);
      if (!mesh) return null;
      const sharedId = app.getNodeSharedMaterialId(nodeId);
      const sharedMatch = trySharedAsset(sharedId);
      if (sharedMatch) return sharedMatch;

      const pbr = app.getPBRMaterialState(nodeId);
      if (pbr && pbr.materialType === MATERIAL_TYPE.SHADER) {
        return {
          mode: 'inlineNode',
          id: nodeId,
          displayName: mesh.name || nodeId,
          shader: pbr.customShader
            ? cloneCustomShaderSnapshot(pbr.customShader)
            : createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE, true),
        };
      }

      const legacyShader = app.getCustomShaderState(nodeId);
      if (legacyShader) {
        return {
          mode: 'inlineNode',
          id: nodeId,
          displayName: mesh.name || nodeId,
          shader: cloneCustomShaderSnapshot(legacyShader),
        };
      }
      return null;
    };

    return (
      trySharedAsset(explicitTarget.assetId) ??
      tryInlineNode(explicitTarget.nodeId) ??
      trySharedAsset(selectedAssetId) ??
      tryInlineNode(selectedIds.length === 1 ? selectedIds[0] : null)
    );
  };

  const resolved = resolveTarget();
  const targetId = resolved?.id ?? null;
  const propRevision = usePropertyRevision(targetId);
  const compileStatus = useShaderCompileStatus(targetId);

  const [draft, setDraft] = useState<CustomShaderSnapshot>(() =>
    resolved
      ? cloneCustomShaderSnapshot(resolved.shader)
      : createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE, true)
  );
  const [selectedPreset, setSelectedPreset] = useState<string>(() =>
    resolveMatchingPresetId(resolved?.shader, availablePresets)
  );
  const [insertRequest, setInsertRequest] = useState<{ seq: number; text: string } | null>(null);
  const {
    showWrapper,
    setShowWrapper,
    builtinsPlacement,
    setBuiltinsPlacement,
    sideWidth,
    bottomHeight,
    handleSideResizeStart,
    handleSideResizeMove,
    handleBottomResizeStart,
    handleBottomResizeMove,
    handleResizeEnd,
    resetSideWidth,
    resetBottomHeight,
  } = useShaderPanelLayout();

  const readonlyHeaderCode = useMemo(
    () => buildReadonlyShaderHeaderPreview(draft.uniforms, draft.fragmentBody, draft.helpers),
    [draft.uniforms, draft.fragmentBody, draft.helpers]
  );

  useEffect(() => {
    if (resolved) {
      setDraft(cloneCustomShaderSnapshot(resolved.shader));
      setSelectedPreset(resolveMatchingPresetId(resolved.shader, availablePresets));
    }
  }, [targetId, propRevision, availablePresets]);

  if (!resolved || !targetId) {
    return (
      <div className={styles.root} data-testid="shader-studio-panel">
        <div className={styles.empty}>
          Create or double-click a Shader Material (WGSL) in Asset Browser, or select a mesh with
          Shader material and click Edit in Shader Studio.
        </div>
      </div>
    );
  }

  const runCompile = (candidate: CustomShaderSnapshot) => {
    if (resolved.mode === 'sharedAsset') {
      void app.compileSharedShaderMaterial(targetId, candidate);
      return;
    }
    const pbr = app.getPBRMaterialState(targetId);
    if (pbr && pbr.materialType === MATERIAL_TYPE.SHADER) {
      void app.viewport.validateCustomShaderAsync(targetId, candidate).then((res) => {
        if (res.ok) {
          app.setPBRMaterialState(targetId, {
            materialType: MATERIAL_TYPE.SHADER,
            customShader: { ...candidate, enabled: true },
          });
        }
      });
      return;
    }
    void app.compileCustomShader(targetId, candidate);
  };

  const applyPreset = (presetId: string) => {
    setSelectedPreset(presetId);
    const preset = availablePresets.find((p) => p.id === presetId) ?? availablePresets[0];
    if (!preset) return;
    const next: CustomShaderSnapshot = {
      enabled: resolved.mode === 'sharedAsset' ? true : draft.enabled,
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

  const updateUniformLocalAndGpu = (
    name: string,
    nextVal: number | number[] | string | null,
    mergeKey?: string
  ) => {
    const nextUniforms = draft.uniforms.map((u) =>
      u.name === name
        ? { ...u, value: Array.isArray(nextVal) ? [...nextVal] : nextVal }
        : u
    );
    const nextDraft: CustomShaderSnapshot = {
      ...draft,
      uniforms: nextUniforms,
    };
    setDraft(nextDraft);

    if (resolved.mode === 'sharedAsset') {
      app.setSharedMaterialPbrState(
        targetId,
        {
          materialType: MATERIAL_TYPE.SHADER,
          customShader: { ...nextDraft, enabled: true },
        },
        mergeKey ?? `shader-uniform:${targetId}:${name}`
      );
      return;
    }

    const pbr = app.getPBRMaterialState(targetId);
    if (pbr && pbr.materialType === MATERIAL_TYPE.SHADER) {
      app.setPBRMaterialState(
        targetId,
        {
          materialType: MATERIAL_TYPE.SHADER,
          customShader: { ...nextDraft, enabled: true },
        },
        mergeKey ?? `shader-uniform:${targetId}:${name}`
      );
      return;
    }

    if (resolved.shader.enabled && (typeof nextVal === 'number' || Array.isArray(nextVal))) {
      app.setCustomShaderUniform(targetId, name, nextVal);
    }
  };

  const replaceUniforms = (nextUniforms: ShaderUniformEntry[], requiresRecompile: boolean) => {
    const nextDraft: CustomShaderSnapshot = {
      ...draft,
      uniforms: nextUniforms,
    };
    setDraft(nextDraft);
    if (requiresRecompile && (resolved.mode === 'sharedAsset' || nextDraft.enabled)) {
      runCompile(nextDraft);
    }
  };

  const handleCompile = () => {
    const next = { ...draft, enabled: true };
    setDraft(next);
    runCompile(next);
  };

  return (
    <div className={styles.root} data-testid="shader-studio-panel">
      <div className={styles.toolbar}>
        <span className={styles.targetBadge} data-testid="shader-studio-target">
          {resolved.mode === 'sharedAsset' ? `Asset: ${resolved.displayName}` : resolved.displayName}
        </span>

        {resolved.mode === 'inlineNode' ? (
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
        ) : null}

        <SelectInput
          variant="compact"
          menuMinWidth={158}
          ariaLabel="Shader Preset"
          value={selectedPreset}
          options={presetOptions}
          onChange={applyPreset}
        />

        <ToggleInput
          checked={draft.transparent}
          label="Transparent"
          ariaLabel="Shader Transparent"
          onChange={(checked) => {
            const next = { ...draft, transparent: checked };
            setDraft(next);
            if (resolved.mode === 'sharedAsset' || next.enabled) {
              runCompile(next);
            }
          }}
        />

        <ToggleInput
          checked={showWrapper}
          label="Wrapper"
          ariaLabel="Show Read-Only WGSL Wrapper"
          onChange={setShowWrapper}
        />

        <div className={styles.toolbarRight}>
          <EditorTooltip
            content={
              isSplitLayout
                ? 'Switch to Tabbed Mode (next to 3D Viewport)'
                : 'Split Side-by-Side with 3D Viewport'
            }
          >
            <button
              type="button"
              className={
                isSplitLayout ? `${styles.splitBtn} ${styles.splitBtnActive}` : styles.splitBtn
              }
              data-testid="shader-split-layout-btn"
              aria-label="Toggle Split with 3D Viewport"
              aria-pressed={isSplitLayout}
              onClick={() => {
                if (isSplitLayout) {
                  app.eventBus.emit(EDITOR_EVENT.LAYOUT_PRESET_REQUESTED, {
                    presetId: WORKSPACE_LAYOUT_PRESET.DEFAULT,
                    openViewId: 'shader',
                  });
                } else {
                  app.eventBus.emit(EDITOR_EVENT.LAYOUT_PRESET_REQUESTED, {
                    presetId: WORKSPACE_LAYOUT_PRESET.SHADER,
                  });
                }
              }}
            >
              {isSplitLayout ? <AppWindow size={ICON_SIZE.SM} /> : <Columns2 size={ICON_SIZE.SM} />}
              <span>{isSplitLayout ? 'Tab' : 'Split'}</span>
            </button>
          </EditorTooltip>

          <button
            type="button"
            className={styles.compileBtn}
            data-testid="shader-compile-btn"
            onClick={handleCompile}
          >
            Compile & Apply
          </button>
        </div>
      </div>

      <div className={styles.bodySplit}>
        <div className={styles.editorCol}>
          <Suspense fallback={<div className={styles.editorFallback}>Loading WGSL Editor…</div>}>
            <LazyWgslCodeEditor
              value={draft.fragmentBody}
              readonlyHeader={showWrapper ? readonlyHeaderCode : ''}
              readonlyFooter={showWrapper ? READONLY_SHADER_FOOTER_PREVIEW : ''}
              diagnostics={compileStatus?.diagnostics ?? []}
              insertRequest={insertRequest}
              onChange={(nextCode) =>
                setDraft((prev) => ({ ...prev, fragmentBody: nextCode }))
              }
              onCompileShortcut={handleCompile}
            />
          </Suspense>
          {compileStatus ? (
            <div className={styles.statusBar} data-testid="shader-compile-status">
              {compileStatus.ok ? (
                <span className={styles.statusOk}>Compiled OK (Ctrl+Enter to recompile)</span>
              ) : (
                <span className={styles.statusErr}>{compileStatus.error}</span>
              )}
            </div>
          ) : null}
        </div>

        <div
          className={styles.vResizer}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Shader Sidebar width"
          data-testid="shader-sidebar-resizer"
          onPointerDown={handleSideResizeStart}
          onPointerMove={handleSideResizeMove}
          onPointerUp={handleResizeEnd}
          onPointerCancel={handleResizeEnd}
          onDoubleClick={resetSideWidth}
        />

        <div className={styles.sideCol} style={{ width: sideWidth }}>
          <ShaderPreviewCanvas
            shader={draft}
            hasCompileError={Boolean(compileStatus && !compileStatus.ok)}
          />
          <div className={styles.sideScroll}>
            <ShaderUniformList
              targetId={targetId}
              uniforms={draft.uniforms}
              textureAssets={textureAssets}
              onUpdateValue={updateUniformLocalAndGpu}
              onReplaceUniforms={replaceUniforms}
            />
            {builtinsPlacement === 'side' ? (
              <ShaderBuiltinsReference
                placement="side"
                onTogglePlacement={() => setBuiltinsPlacement('bottom')}
                onInsertSnippet={(expr) =>
                  setInsertRequest((prev) => ({ seq: (prev?.seq ?? 0) + 1, text: expr }))
                }
              />
            ) : null}
          </div>
        </div>
      </div>

      {builtinsPlacement === 'bottom' ? (
        <ShaderBuiltinsReference
          placement="bottom"
          bottomHeight={bottomHeight}
          onStartResizeBottom={handleBottomResizeStart}
          onMoveResizeBottom={handleBottomResizeMove}
          onEndResizeBottom={handleResizeEnd}
          onResetBottomHeight={resetBottomHeight}
          onTogglePlacement={() => setBuiltinsPlacement('side')}
          onInsertSnippet={(expr) =>
            setInsertRequest((prev) => ({ seq: (prev?.seq ?? 0) + 1, text: expr }))
          }
        />
      ) : null}
    </div>
  );
}
