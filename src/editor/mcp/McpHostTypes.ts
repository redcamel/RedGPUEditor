import type {
  AnimationClip,
  AnimationInterpolation,
  AnimationPropertyPath,
  EasingPreset,
  TangentMode,
} from '../core/AnimationTypes';
import type { AssetEntry } from '../core/AssetRegistry';
import type { GizmoMode, TransformSpace } from '../core/EditorEventBus';
import type {
  EnvironmentSnapshot,
  LightSnapshot,
  MeshRenderStateSnapshot,
  PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import type { ParticleEmitterSnapshot } from '../core/ParticleTypes';
import type {
  GeneralPostEffectKind,
  GeneralPostEffectParamValue,
} from '../core/PostEffectCatalog';
import type { NodeKind } from '../core/PrimitiveTypes';
import type {
  CameraSnapshot,
  PerformanceMetricsSnapshot,
  PostEffectSnapshot,
  ShadingMode,
  ViewGizmoStyle,
  ViewportLayout,
} from '../core/RenderDiagnosticsTypes';
import type {
  CustomShaderSnapshot,
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
  WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { NewSceneOptions } from '../core/SceneTemplateCatalog';
import type {
  Sprite2DSnapshot,
  SpriteSheet2DSnapshot,
  TextField2DSnapshot,
  Transform2DSnapshot,
} from '../core/UI2DTypes';
import type {
  BatchKeyframeInput,
  BatchKeyframeResult,
  KeyframeRef,
} from '../controllers/TimelineController';
import type { LayerOrder2DAction } from '../core/commands/Reorder2DLayerCommand';
import type { DropPlacement } from '../core/commands/ReparentCommand';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { ViewportCameraPoseSnapshot } from '../serialization/ViewportPrefsStore';
import type { NodeWorldBoundsSnapshot } from '../viewport/ViewportBridge';
import type { ParticlePlaybackAction } from '../viewport/ViewportParticleNodeHelper';
import type { McpToolDeclaration, McpToolResult } from './McpTypes';

export interface McpTimelineHost {
  getClips(): AnimationClip[];
  getActiveClipId(): string;
  getCurrentTime(): number;
  isPlaying(): boolean;
  getAutoKeyEnabled(): boolean;
  setAutoKeyEnabled(enabled: boolean): void;
  createClip(name?: string): string;
  deleteClip?(clipId: string): boolean;
  setActiveClip(clipId: string): boolean;
  updateClipMeta(
    patch: { name?: string; duration?: number; fps?: number; loop?: boolean }
  ): boolean;
  addTrack(nodeId: string, property: AnimationPropertyPath): string | null;
  removeTrack(trackId: string): boolean;
  upsertKeyframe(
    nodeId: string,
    property: AnimationPropertyPath,
    time: number,
    value?: number
  ): boolean;
  upsertKeyframesMulti?(entries: BatchKeyframeInput[]): BatchKeyframeResult[];
  updateKeyframeProps(
    trackId: string,
    keyframeId: string,
    patch: {
      time?: number;
      value?: number;
      interpolation?: AnimationInterpolation;
      tangentMode?: TangentMode;
      inTangent?: [number, number];
      outTangent?: [number, number];
    }
  ): boolean;
  removeKeyframes(refs: KeyframeRef[]): boolean;
  applyEasingPreset(refs: KeyframeRef[], preset: EasingPreset): boolean;
  play(): void;
  pause(): void;
  stop(): void;
  seek(time: number): void;
}

export interface McpToolHost {
  // Core Scene & History
  exportSceneJson(): string;
  importSceneJsonAsync?(rawJson: string): Promise<void>;
  getSceneName?(): string;
  setSceneName?(name: string): void;
  newScene?(options?: Partial<NewSceneOptions>): Promise<void>;
  undo(): boolean;
  redo(): boolean;

  // Selection & Hierarchy
  getSelectedIds(): string[];
  setSelection(ids: string[]): void;
  addNode(kind: NodeKind, parentId?: string | null): string | null;
  renameObject(nodeId: string, nextName: string): boolean;
  removeSelectedObjects(): void;
  reparentRelative(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement,
    keepWorldTransform?: boolean
  ): boolean;
  setNodeVisibility(nodeId: string, visible: boolean): boolean;
  setBatchNodeVisibility?(nodeIds: string[], visible: boolean): boolean;
  setNodeLocked?(nodeId: string, locked: boolean): boolean;
  setNodesScaleLocked?(nodeIds: string[], locked: boolean): void;
  duplicateSelectedObjects?(): string[];
  groupSelectedObjects?(): string | null;
  resetSelectedTransforms?(): boolean;
  getObjectTransform(id: string): TransformSnapshot | null;
  setObjectTransform(id: string, next: TransformSnapshot): boolean;
  getNodeWorldBounds?(id: string): NodeWorldBoundsSnapshot | null;

  // Viewport, Camera & Diagnostics
  runBatchedEvents?<T>(fn: () => Promise<T> | T): Promise<T>;
  captureViewportScreenshot(maxWidth?: number): Promise<string | null>;
  setShadingMode(mode: ShadingMode): void;
  getCameraState(id: string): CameraSnapshot | null;
  setCameraState?(id: string, patch: Partial<CameraSnapshot>): boolean;
  getPipCameraNodeId?(): string | null;
  setPipCameraNode?(nodeId: string | null): void;
  getEditorCameraPose?(): ViewportCameraPoseSnapshot | null;
  setEditorCameraPose?(pose: Partial<ViewportCameraPoseSnapshot>): ViewportCameraPoseSnapshot | null;
  focusSelectedObjects?(): void;
  getShowGrid?(): boolean;
  setShowGrid?(enabled: boolean): void;
  getShowAxis?(): boolean;
  setShowAxis?(enabled: boolean): void;
  getShowViewCube?(): boolean;
  setShowViewCube?(enabled: boolean): void;
  getViewGizmoStyle?(): ViewGizmoStyle;
  setViewGizmoStyle?(style: ViewGizmoStyle): void;
  getViewportLayout?(): ViewportLayout;
  setViewportLayout?(layout: ViewportLayout): void;
  getGizmoMode?(): GizmoMode;
  setGizmoMode?(mode: GizmoMode): void;
  getTransformSpace?(): TransformSpace;
  setTransformSpace?(space: TransformSpace): void;
  getSnapEnabled?(): boolean;
  setSnapEnabled?(enabled: boolean): void;
  getPerformanceMetrics?(): PerformanceMetricsSnapshot;

  // Materials, Render State & Custom Shaders
  getPBRMaterialState(id: string): PBRMaterialSnapshot | null;
  setPBRMaterialState(id: string, next: PBRMaterialSnapshot): boolean;
  setBatchPBRMaterialState?(nodeIds: string[], next: PBRMaterialSnapshot): boolean;
  getMeshRenderState?(id: string): MeshRenderStateSnapshot | null;
  setMeshRenderState?(id: string, patch: Partial<MeshRenderStateSnapshot>): boolean;
  setBatchMeshRenderState?(nodeIds: string[], patch: Partial<MeshRenderStateSnapshot>): boolean;
  listSharedMaterials?(): AssetEntry[];
  createSharedMaterial?(name?: string, initialPbr?: PBRMaterialSnapshot): AssetEntry;
  duplicateSharedMaterial?(sharedMaterialId: string): AssetEntry | null;
  getSharedMaterialPbrState?(sharedMaterialId: string): PBRMaterialSnapshot | null;
  setSharedMaterialPbrState?(sharedMaterialId: string, next: PBRMaterialSnapshot): boolean;
  assignSharedMaterial?(nodeIds: string[], sharedMaterialId: string | null): boolean;
  saveNodesMaterialAsShared?(nodeIds: string[], name?: string): string | null;
  compileSharedShaderMaterial?(
    assetId: string,
    nextShader: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }>;
  getCustomShaderState?(nodeId: string): CustomShaderSnapshot | null;
  compileCustomShader?(
    nodeId: string,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }>;
  setCustomShaderUniform?(nodeId: string, name: string, value: number | number[]): boolean;

  // Lights, Environment, Rendering, PostEffect Stack & Wind
  getLightState(id: string): LightSnapshot | null;
  setLightState(id: string, patch: Partial<LightSnapshot>): boolean;
  getEnvironmentState(): EnvironmentSnapshot;
  setEnvironmentState(patch: Partial<EnvironmentSnapshot>): boolean;
  applyEnvironmentPreset(presetId: string): boolean;
  applyEnvironmentAsset?(hdrAssetId: string | null): boolean;
  getPostEffectState(): PostEffectSnapshot;
  setPostEffectState(patch: Partial<PostEffectSnapshot>): boolean;
  applyRenderingPreset(presetId: string): boolean;
  addGeneralPostEffect?(kind: GeneralPostEffectKind): string;
  removeGeneralPostEffect?(effectId: string): boolean;
  moveGeneralPostEffect?(effectId: string, direction: -1 | 1): boolean;
  toggleGeneralPostEffect?(effectId: string, enabled: boolean): boolean;
  updateGeneralPostEffectParam?(
    effectId: string,
    key: string,
    value: GeneralPostEffectParamValue
  ): boolean;
  resetGeneralPostEffect?(effectId: string): boolean;
  getWindState?(): WindSnapshot;
  setWindState?(patch: Partial<WindSnapshot>): boolean;

  // Assets, 3D Media, Particles & glTF
  listAssets(): AssetEntry[];
  importAssetFiles(files: File[]): Promise<AssetEntry[]>;
  instantiateGltfAsset(assetId: string): Promise<string | null>;
  renameAsset?(assetId: string, nextName: string): boolean;
  findAssetReferenceNodeIds?(assetId: string): string[];
  selectAssetReferences?(assetId: string): number;
  deleteUnusedAsset?(assetId: string): Promise<boolean>;
  purgeUnusedAssets?(): Promise<string[]>;
  getTextField3DState?(nodeId: string): TextField3DSnapshot | null;
  setTextField3DState?(nodeId: string, patch: Partial<TextField3DSnapshot>): boolean;
  getSprite3DState?(nodeId: string): Sprite3DSnapshot | null;
  setSprite3DState?(nodeId: string, patch: Partial<Sprite3DSnapshot>): boolean;
  getSpriteSheet3DState?(nodeId: string): SpriteSheet3DSnapshot | null;
  setSpriteSheet3DState?(nodeId: string, patch: Partial<SpriteSheet3DSnapshot>): boolean;
  controlSpriteSheetPlayback?(nodeId: string, action: 'play' | 'pause' | 'stop'): boolean;
  getParticleEmitterState?(nodeId: string): ParticleEmitterSnapshot | null;
  setParticleEmitterState?(nodeId: string, patch: Partial<ParticleEmitterSnapshot>): boolean;
  applyParticlePreset?(nodeId: string, presetId: string): boolean;
  controlParticlePlayback?(nodeId: string, action: ParticlePlaybackAction): boolean;
  burstParticleEmitter?(nodeId: string, count: number): boolean;
  getGltfInspection?(nodeId: string): GltfInspectionInfo | null;
  getGltfSubnodeInspection?(nodeId: string): GltfSubnodeInspectionInfo | null;
  selectGltfRoot?(nodeId: string): boolean;
  applyGltfVariant?(nodeId: string, variant: string | null): boolean;
  playGltfAnimation?(nodeId: string, clipIndex: number | null): boolean;

  // 2D UI Overlay (View2D)
  getUI2DOverlayVisible?(): boolean;
  setUI2DOverlayVisible?(visible: boolean): void;
  getTransform2DState?(nodeId: string): Transform2DSnapshot | null;
  setTransform2DState?(nodeId: string, patch: Partial<Transform2DSnapshot>): boolean;
  getSprite2DState?(nodeId: string): Sprite2DSnapshot | null;
  setSprite2DState?(nodeId: string, patch: Partial<Sprite2DSnapshot>): boolean;
  getSpriteSheet2DState?(nodeId: string): SpriteSheet2DSnapshot | null;
  setSpriteSheet2DState?(nodeId: string, patch: Partial<SpriteSheet2DSnapshot>): boolean;
  controlSpriteSheet2DPlayback?(nodeId: string, action: 'play' | 'pause' | 'stop'): boolean;
  getTextField2DState?(nodeId: string): TextField2DSnapshot | null;
  setTextField2DState?(nodeId: string, patch: Partial<TextField2DSnapshot>): boolean;
  reorder2DNodes?(action: LayerOrder2DAction, targetIds?: string[]): boolean;

  // Timeline
  timeline?: McpTimelineHost;
}

export type McpToolHandler = (
  args: Record<string, unknown>
) => McpToolResult | Promise<McpToolResult>;

export interface McpToolModule {
  declarations: McpToolDeclaration[];
  handlers: Record<string, McpToolHandler>;
}

export interface EditorMcpTimelineSource
  extends Omit<
    McpTimelineHost,
    'getClips' | 'getActiveClipId' | 'getCurrentTime' | 'isPlaying' | 'getAutoKeyEnabled'
  > {
  clips: AnimationClip[];
  activeClipId: string;
  currentTime: number;
  isPlaying: boolean;
  autoKeyEnabled: boolean;
}

export interface EditorMcpAppSource
  extends Required<
    Omit<
      McpToolHost,
      | 'getSceneName'
      | 'undo'
      | 'redo'
      | 'getSelectedIds'
      | 'setSelection'
      | 'setObjectTransform'
      | 'getGizmoMode'
      | 'setGizmoMode'
      | 'getTransformSpace'
      | 'setTransformSpace'
      | 'getSnapEnabled'
      | 'setSnapEnabled'
      | 'listAssets'
      | 'timeline'
    >
  > {
  sceneName: string;
  history: {
    undo(): boolean;
    redo(): boolean;
  };
  state: {
    selectedIds: string[];
    setSelection(ids: string[]): void;
    gizmoMode: GizmoMode;
    setGizmoMode(mode: GizmoMode): void;
    transformSpace: TransformSpace;
    setTransformSpace(space: TransformSpace): void;
    snapEnabled: boolean;
    setSnapEnabled(enabled: boolean): void;
  };
  setObjectTransform(id: string, prev: TransformSnapshot, next: TransformSnapshot): boolean;
  assetRegistry: {
    listByKind(): AssetEntry[];
  };
  timeline: EditorMcpTimelineSource;
}
