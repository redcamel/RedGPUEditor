import { Columns2 } from 'lucide-react';
import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { MATERIAL_TYPE } from '../../../editor/core/LookDevTypes';
import {
  SHADER_PRESETS,
  SHADER_PRESET_ID,
  cloneCustomShaderSnapshot,
  createDefaultCustomShaderSnapshot,
  type CustomShaderSnapshot,
  type ShaderPresetId,
  type ShaderUniformEntry,
} from '../../../editor/core/ShaderTypes';
import {
  READONLY_SHADER_FOOTER_PREVIEW,
  buildReadonlyShaderHeaderPreview,
} from '../../../editor/shader/ShaderUniformUtils';
import { EditorTooltip } from '../../components/EditorTooltip';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
import { ToggleInput } from '../../components/ToggleInput';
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
import styles from './ShaderEditorPanel.module.css';

const LazyWgslCodeEditor = lazy(() => import('./WgslCodeEditor'));

const DEFAULT_SIDE_WIDTH = 252;
const MIN_SIDE_WIDTH = 220;
const MAX_SIDE_WIDTH = 460;
const DEFAULT_BOTTOM_HEIGHT = 210;
const MIN_BOTTOM_HEIGHT = 110;
const MAX_BOTTOM_HEIGHT = 420;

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

  const [explicitTarget, setExplicitTarget] = useState<{
    assetId: string | null;
    nodeId: string | null;
  }>(() => app.getActiveShaderEditorTarget());

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.SHADER_EDITOR_OPEN_REQUESTED, (payload) => {
      setExplicitTarget({
        assetId: payload.assetId ?? null,
        nodeId: payload.nodeId ?? null,
      });
    });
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
  const [selectedPreset, setSelectedPreset] = useState<ShaderPresetId>(() =>
    resolveMatchingPresetId(resolved?.shader)
  );
  const [insertRequest, setInsertRequest] = useState<{ seq: number; text: string } | null>(null);
  const [showWrapper, setShowWrapper] = useState(true);
  const [builtinsPlacement, setBuiltinsPlacement] = useState<'side' | 'bottom'>('side');
  const [sideWidth, setSideWidth] = useState(DEFAULT_SIDE_WIDTH);
  const [bottomHeight, setBottomHeight] = useState(DEFAULT_BOTTOM_HEIGHT);

  const dragStateRef = useRef<{
    axis: 'side' | 'bottom' | null;
    startCoord: number;
    startSize: number;
  }>({ axis: null, startCoord: 0, startSize: 0 });

  const handleSideResizeStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current.axis = 'side';
    dragStateRef.current.startCoord = e.clientX;
    dragStateRef.current.startSize = sideWidth;
  };

  const handleSideResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.axis !== 'side') return;
    const dx = dragStateRef.current.startCoord - e.clientX;
    const next = Math.max(
      MIN_SIDE_WIDTH,
      Math.min(MAX_SIDE_WIDTH, Math.round(dragStateRef.current.startSize + dx))
    );
    setSideWidth(next);
  };

  const handleBottomResizeStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current.axis = 'bottom';
    dragStateRef.current.startCoord = e.clientY;
    dragStateRef.current.startSize = bottomHeight;
  };

  const handleBottomResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.axis !== 'bottom') return;
    const dy = dragStateRef.current.startCoord - e.clientY;
    const next = Math.max(
      MIN_BOTTOM_HEIGHT,
      Math.min(MAX_BOTTOM_HEIGHT, Math.round(dragStateRef.current.startSize + dy))
    );
    setBottomHeight(next);
  };

  const handleResizeEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.axis === null) return;
    dragStateRef.current.axis = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const readonlyHeaderCode = useMemo(
    () => buildReadonlyShaderHeaderPreview(draft.uniforms, draft.fragmentBody, draft.helpers),
    [draft.uniforms, draft.fragmentBody, draft.helpers]
  );

  useEffect(() => {
    if (resolved) {
      setDraft(cloneCustomShaderSnapshot(resolved.shader));
      setSelectedPreset(resolveMatchingPresetId(resolved.shader));
    }
  }, [targetId, propRevision]);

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

  const applyPreset = (presetId: ShaderPresetId) => {
    setSelectedPreset(presetId);
    const preset = SHADER_PRESETS[presetId];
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
          <EditorTooltip content="Split Side-by-Side with 3D Viewport">
            <button
              type="button"
              className={styles.splitBtn}
              data-testid="shader-split-layout-btn"
              aria-label="Split with 3D Viewport"
              onClick={() =>
                app.eventBus.emit(EDITOR_EVENT.LAYOUT_PRESET_REQUESTED, {
                  presetId: WORKSPACE_LAYOUT_PRESET.SHADER,
                })
              }
            >
              <Columns2 size={13} />
              <span>Split</span>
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
          onDoubleClick={() => setSideWidth(DEFAULT_SIDE_WIDTH)}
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
          onResetBottomHeight={() => setBottomHeight(DEFAULT_BOTTOM_HEIGHT)}
          onTogglePlacement={() => setBuiltinsPlacement('side')}
          onInsertSnippet={(expr) =>
            setInsertRequest((prev) => ({ seq: (prev?.seq ?? 0) + 1, text: expr }))
          }
        />
      ) : null}
    </div>
  );
}
