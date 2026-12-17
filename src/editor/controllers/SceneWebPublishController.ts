import { sanitizeSceneFilename } from '../core/SceneTemplateCatalog';
import type { PackableProjectAsset } from '../serialization/RedgpuProjectPackage';
import { collectReferencedAssetIdsFromSceneJson } from '../serialization/SceneAssetRefCollector';
import type { RuntimeCameraConfig, SerializedScene } from '../serialization/SceneSchema';
import {
  arrayBufferToBase64,
  buildStandaloneHtmlBlob,
  buildStaticWebBundleZipBlob,
} from '../serialization/WebProjectExporter';
import type { ViewportCameraPoseSnapshot } from '../serialization/ViewportPrefsStore';

export interface PublishWebOptions {
  autoPlayAnimation?: boolean;
  useCurrentCameraView?: boolean;
  preventUnderFloor?: boolean;
  lockCameraControls?: boolean;
  minDistance?: number;
  maxDistance?: number;
}

export interface SceneWebPublishDeps {
  exportSceneJson: () => string;
  getSceneName: () => string;
  getCameraPose: () => ViewportCameraPoseSnapshot | null;
  exportAssetForPackage: (assetId: string) => Promise<PackableProjectAsset | null>;
}

export function buildRuntimeCameraConfig(
  pose: ViewportCameraPoseSnapshot | null,
  options?: PublishWebOptions
): RuntimeCameraConfig {
  const useCurrentView = options?.useCurrentCameraView ?? true;
  const activePose = useCurrentView ? pose : null;
  const minDistance =
    typeof options?.minDistance === 'number' && Number.isFinite(options.minDistance)
      ? Math.max(0.1, options.minDistance)
      : 0.5;
  const maxDistance =
    typeof options?.maxDistance === 'number' && Number.isFinite(options.maxDistance)
      ? Math.max(minDistance, options.maxDistance)
      : 500;
  const preventUnderFloor = options?.preventUnderFloor ?? true;
  const minTilt = -89;
  const maxTilt = preventUnderFloor ? -2 : 89;

  const rawDistance = activePose ? activePose.distance : 12;
  const rawTilt = activePose ? activePose.tilt : -28;
  return {
    centerX: activePose ? activePose.centerX : 0,
    centerY: activePose ? activePose.centerY : 0,
    centerZ: activePose ? activePose.centerZ : 0,
    distance: Math.max(minDistance, Math.min(maxDistance, rawDistance)),
    pan: activePose ? activePose.pan : 35,
    tilt: Math.max(minTilt, Math.min(maxTilt, rawTilt)),
    minDistance,
    maxDistance,
    minTilt,
    maxTilt,
    ...(options?.lockCameraControls ? { lockControls: true } : {}),
  };
}

export function injectRuntimeCameraIntoSceneJson(
  rawSceneJson: string,
  runtimeCamera: RuntimeCameraConfig
): string {
  try {
    const parsed = JSON.parse(rawSceneJson) as SerializedScene;
    parsed.runtimeCamera = runtimeCamera;
    return JSON.stringify(parsed);
  } catch {
    return rawSceneJson;
  }
}

export class SceneWebPublishController {
  #deps: SceneWebPublishDeps;

  constructor(deps: SceneWebPublishDeps) {
    this.#deps = deps;
  }

  async #collectWebExportPayload(options?: PublishWebOptions): Promise<{
    sceneName: string;
    sceneJson: string;
    packedAssets: PackableProjectAsset[];
    standaloneBundleSource: string;
    logoBuffer: ArrayBuffer | null;
  }> {
    const rawSceneJson = this.#deps.exportSceneJson();
    const runtimeCamera = buildRuntimeCameraConfig(this.#deps.getCameraPose(), options);
    const sceneJson = injectRuntimeCameraIntoSceneJson(rawSceneJson, runtimeCamera);
    const assetIds = collectReferencedAssetIdsFromSceneJson(sceneJson);
    const packedAssets: PackableProjectAsset[] = [];

    for (let i = 0; i < assetIds.length; i += 1) {
      const exported = await this.#deps.exportAssetForPackage(assetIds[i]);
      if (exported) packedAssets.push(exported);
    }

    const baseUrl = import.meta.env.BASE_URL;
    let standaloneBundleSource = '';
    let logoBuffer: ArrayBuffer | null = null;
    await Promise.all([
      fetch(`${baseUrl}runtime/redgpu-standalone-bundle.js`, { cache: 'no-store' })
        .then(async (res) => {
          if (res.ok) standaloneBundleSource = await res.text();
        })
        .catch(() => {
          standaloneBundleSource = '// Build standalone runtime via `npm run build:runtime`\n';
        }),
      fetch(`${baseUrl}icons/logo-512.webp`)
        .then(async (res) => {
          if (!res.ok) return;
          const buf = await res.arrayBuffer();
          if (buf.byteLength > 0) logoBuffer = buf;
        })
        .catch(() => undefined),
    ]);

    return {
      sceneName: this.#deps.getSceneName(),
      sceneJson,
      packedAssets,
      standaloneBundleSource,
      logoBuffer,
    };
  }

  async exportStandaloneHtmlBlob(
    options?: PublishWebOptions
  ): Promise<{ blob: Blob; filename: string; assetCount: number }> {
    const payload = await this.#collectWebExportPayload(options);
    const logoDataUrl = payload.logoBuffer
      ? `data:image/webp;base64,${arrayBufferToBase64(payload.logoBuffer)}`
      : undefined;

    const blob = buildStandaloneHtmlBlob({
      sceneName: payload.sceneName,
      sceneJson: payload.sceneJson,
      assets: payload.packedAssets,
      standaloneBundleSource: payload.standaloneBundleSource,
      autoPlayAnimation: options?.autoPlayAnimation,
      logoDataUrl,
    });
    const filename = `${sanitizeSceneFilename(payload.sceneName)}.html`;
    return { blob, filename, assetCount: payload.packedAssets.length };
  }

  async exportStaticWebBundleZipBlob(
    options?: PublishWebOptions
  ): Promise<{ blob: Blob; filename: string; assetCount: number }> {
    const payload = await this.#collectWebExportPayload(options);
    const blob = await buildStaticWebBundleZipBlob({
      sceneName: payload.sceneName,
      sceneJson: payload.sceneJson,
      assets: payload.packedAssets,
      standaloneBundleSource: payload.standaloneBundleSource,
      autoPlayAnimation: options?.autoPlayAnimation,
      logoBuffer: payload.logoBuffer,
    });
    const filename = `${sanitizeSceneFilename(payload.sceneName)}-web.zip`;
    return { blob, filename, assetCount: payload.packedAssets.length };
  }
}
