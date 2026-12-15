import type * as RedGPU from 'redgpu';

export declare const LOAD_SCENE_PHASE: {
  DOWNLOAD: 'download';
  DECODE: 'decode';
  NODES: 'nodes';
  MODELS: 'models';
  ENVIRONMENT: 'environment';
  FINALIZE: 'finalize';
};

export type LoadRedGPUScenePhase = (typeof LOAD_SCENE_PHASE)[keyof typeof LOAD_SCENE_PHASE];

export interface LoadRedGPUSceneProgress {
  percent: number;
  label: string;
  phase: LoadRedGPUScenePhase;
  loadedBytes?: number;
  totalBytes?: number;
}

export interface LoadRedGPUSceneOptions {
  assetBaseUrl?: string;
  assetUrlOverrides?: Record<string, string>;
  autoPlayAnimation?: boolean;
  view?: RedGPU.Display.View3D;
  signal?: AbortSignal;
  onProgress?: (progress: LoadRedGPUSceneProgress) => void;
}

export interface RuntimeAnimatedTarget {
  x?: number;
  y?: number;
  z?: number;
  rotationX?: number;
  rotationY?: number;
  rotationZ?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  visible?: boolean;
  intensity?: number;
  lux?: number;
  lumen?: number;
  fieldOfView?: number;
}

export declare class RuntimeAnimationPlayer {
  get clips(): Array<{ id: string; name: string; duration: number; loop: boolean }>;
  activeClipId: string | null;
  currentTime: number;
  isPlaying: boolean;
  speed: number;
  play(clipId?: string): void;
  pause(): void;
  stop(): void;
  seek(timeSec: number): void;
  tick(deltaSec: number): void;
  rebindNodes(): void;
  dispose(): void;
}

export interface LoadedRedGPUSceneHandle {
  scene: RedGPU.Display.Scene;
  view: RedGPU.Display.View3D;
  view2D?: RedGPU.Display.View2D;
  sceneData: Record<string, unknown>;
  nodesById: Map<string, object>;
  animation: RuntimeAnimationPlayer;
  dispose(): void;
}

export declare function loadRedGPUScene(
  redGPUContext: RedGPU.Context.RedGPUContext,
  source: string | URL | Blob | Record<string, unknown>,
  options?: LoadRedGPUSceneOptions
): Promise<LoadedRedGPUSceneHandle>;
