import type { StoredAssetBlob, StoredAssetMeta } from '../assets/AssetBlobStore';
import { extractZipBuffer } from '../assets/ZipArchiveExtractor';
import { packZipStoreBlob, type ZipStoreEntry } from '../assets/ZipArchivePacker';

export const REDGPU_PACKAGE_VERSION = '1.0.0';
const PACKAGE_MANIFEST_PATH = 'manifest.json';
const PACKAGE_SCENE_PATH = 'scene.redgpu.json';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

export interface RedgpuPackageAssetEntry extends StoredAssetMeta {
  path: string;
}

export interface RedgpuPackageManifest {
  packageVersion: string;
  sceneFile: string;
  createdAt: number;
  assets: RedgpuPackageAssetEntry[];
}

export interface PackableProjectAsset extends StoredAssetBlob {
  crc32?: number;
}

export interface UnpackedRedgpuProject {
  sceneJson: string;
  assets: StoredAssetBlob[];
  warnings: string[];
}

function sanitizeZipAssetFileName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : 'asset.bin';
}

export function packRedgpuProjectPackage(
  sceneJson: string,
  assets: PackableProjectAsset[]
): Blob {
  const createdAt = Date.now();
  const manifestAssets: RedgpuPackageAssetEntry[] = [];
  const zipEntries: ZipStoreEntry[] = [];

  const sceneBytes = textEncoder.encode(sceneJson);

  for (let i = 0; i < assets.length; i += 1) {
    const asset = assets[i];
    const safeName = sanitizeZipAssetFileName(asset.name);
    const entryPath = `assets/${asset.assetId}_${safeName}`;
    manifestAssets.push({
      assetId: asset.assetId,
      path: entryPath,
      kind: asset.kind,
      name: asset.name,
      extension: asset.extension,
      ...(asset.runtimeExtension ? { runtimeExtension: asset.runtimeExtension } : {}),
      mimeType: asset.mimeType,
      byteLength: asset.buffer.byteLength,
      contentKey: asset.contentKey,
      thumbnailDataUrl: asset.thumbnailDataUrl,
      ...(typeof asset.thumbnailVersion === 'number'
        ? { thumbnailVersion: asset.thumbnailVersion }
        : {}),
      ...(Array.isArray(asset.compressionBadges) && asset.compressionBadges.length > 0
        ? { compressionBadges: [...asset.compressionBadges] }
        : {}),
      ...(asset.folderId !== undefined ? { folderId: asset.folderId } : {}),
      createdAt: asset.createdAt,
    });
    zipEntries.push({
      path: entryPath,
      data: asset.buffer,
      ...(asset.crc32 !== undefined ? { crc32: asset.crc32 } : {}),
    });
  }

  const manifest: RedgpuPackageManifest = {
    packageVersion: REDGPU_PACKAGE_VERSION,
    sceneFile: PACKAGE_SCENE_PATH,
    createdAt,
    assets: manifestAssets,
  };
  const manifestBytes = textEncoder.encode(JSON.stringify(manifest, null, 2));

  const orderedEntries: ZipStoreEntry[] = [
    { path: PACKAGE_MANIFEST_PATH, data: manifestBytes },
    { path: PACKAGE_SCENE_PATH, data: sceneBytes },
    ...zipEntries,
  ];

  return packZipStoreBlob(orderedEntries, createdAt);
}

export async function unpackRedgpuProjectPackage(
  buffer: ArrayBuffer,
  packageName: string = 'project.redgpu'
): Promise<UnpackedRedgpuProject> {
  const { files, warnings } = await extractZipBuffer(packageName, buffer);
  const byPath = new Map<string, ArrayBuffer>();
  for (let i = 0; i < files.length; i += 1) {
    const item = files[i];
    const key = (item.relativePath ?? item.name).replace(/\\/g, '/').replace(/^\/+/, '');
    byPath.set(key, item.buffer);
  }

  let manifest: RedgpuPackageManifest | null = null;
  const manifestBuf = byPath.get(PACKAGE_MANIFEST_PATH);
  if (manifestBuf) {
    try {
      const parsed = JSON.parse(textDecoder.decode(manifestBuf)) as Partial<RedgpuPackageManifest>;
      if (parsed && typeof parsed === 'object') {
        manifest = {
          packageVersion:
            typeof parsed.packageVersion === 'string'
              ? parsed.packageVersion
              : REDGPU_PACKAGE_VERSION,
          sceneFile:
            typeof parsed.sceneFile === 'string' && parsed.sceneFile.length > 0
              ? parsed.sceneFile
              : PACKAGE_SCENE_PATH,
          createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
          assets: Array.isArray(parsed.assets) ? parsed.assets : [],
        };
      }
    } catch {
      warnings.push(`Invalid manifest.json in "${packageName}".`);
    }
  }

  const scenePath = manifest?.sceneFile ?? PACKAGE_SCENE_PATH;
  const sceneBuf = byPath.get(scenePath);
  if (!sceneBuf) {
    throw new Error(`Missing "${scenePath}" inside "${packageName}".`);
  }
  const sceneJson = textDecoder.decode(sceneBuf);

  const restoredAssets: StoredAssetBlob[] = [];
  const assetList = manifest?.assets ?? [];
  for (let i = 0; i < assetList.length; i += 1) {
    const meta = assetList[i];
    if (!meta || typeof meta.assetId !== 'string' || typeof meta.path !== 'string') {
      continue;
    }
    const assetBuf = byPath.get(meta.path);
    if (!assetBuf) {
      warnings.push(`Missing packaged asset "${meta.path}" in "${packageName}".`);
      continue;
    }
    restoredAssets.push({
      assetId: meta.assetId,
      kind: meta.kind,
      name: meta.name,
      extension: meta.extension,
      ...(meta.runtimeExtension ? { runtimeExtension: meta.runtimeExtension } : {}),
      mimeType: meta.mimeType || 'application/octet-stream',
      byteLength: assetBuf.byteLength,
      contentKey: meta.contentKey,
      thumbnailDataUrl: meta.thumbnailDataUrl ?? null,
      ...(typeof meta.thumbnailVersion === 'number'
        ? { thumbnailVersion: meta.thumbnailVersion }
        : {}),
      ...(Array.isArray(meta.compressionBadges) && meta.compressionBadges.length > 0
        ? { compressionBadges: [...meta.compressionBadges] }
        : {}),
      ...(meta.folderId !== undefined ? { folderId: meta.folderId } : {}),
      createdAt: typeof meta.createdAt === 'number' ? meta.createdAt : Date.now(),
      buffer: assetBuf,
    });
  }

  return {
    sceneJson,
    assets: restoredAssets,
    warnings,
  };
}
