const MIME_TO_EXTENSION: Record<string, string> = Object.freeze({
  'model/gltf-binary': 'glb',
  'model/gltf+json': 'gltf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/ktx2': 'ktx2',
  'image/vnd.radiance': 'hdr',
});

export function extractFileExtension(nameOrPath?: string, mimeType?: string): string {
  if (nameOrPath) {
    const clean = nameOrPath.split('?')[0].split('#')[0];
    const slashIdx = clean.lastIndexOf('/');
    const fileName = slashIdx >= 0 ? clean.slice(slashIdx + 1) : clean;
    const dotIdx = fileName.lastIndexOf('.');
    if (dotIdx >= 0 && dotIdx < fileName.length - 1) {
      return fileName.slice(dotIdx + 1).toLowerCase();
    }
  }
  if (mimeType) {
    const normalized = mimeType.split(';')[0].trim().toLowerCase();
    if (MIME_TO_EXTENSION[normalized]) {
      return MIME_TO_EXTENSION[normalized];
    }
  }
  return '';
}

export function detectGltfBinaryExtension(bytes: Uint8Array): 'glb' | '' {
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x67 && // 'g'
    bytes[1] === 0x6c && // 'l'
    bytes[2] === 0x54 && // 'T'
    bytes[3] === 0x46 // 'F'
  ) {
    return 'glb';
  }
  return '';
}

export function dataUrlToBlob(
  dataUrl: string
): { blob: Blob; mimeType: string; bytes: Uint8Array; buffer: ArrayBuffer } | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const isBase64 = header.includes(';base64');
  const mimeType = header.split(';')[0].trim() || 'application/octet-stream';

  if (isBase64) {
    const binary = atob(payload);
    const buffer = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([buffer], { type: mimeType }), mimeType, bytes, buffer };
  }

  const decoded = decodeURIComponent(payload);
  const encoded = new TextEncoder().encode(decoded);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const bytes = new Uint8Array(buffer);
  bytes.set(encoded);
  return { blob: new Blob([buffer], { type: mimeType }), mimeType, bytes, buffer };
}

export function tagUrlWithExtension(url: string, ext: string): string {
  if (!ext) return url;
  const slashIdx = url.lastIndexOf('/');
  const tail = slashIdx >= 0 ? url.slice(slashIdx + 1) : url;
  const dotIdx = tail.lastIndexOf('.');
  const currentExt = dotIdx >= 0 ? tail.slice(dotIdx + 1).toLowerCase() : '';
  if (currentExt === ext) return url;
  return `${url}#.${ext}`;
}

export function sanitizeRuntimeAssetName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f\s]+/g, '_')
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : 'asset.bin';
}

export function ensureGltfExtensionUrl(url: string, modelName?: string): string {
  const slashIdx = url.lastIndexOf('/');
  const tail = slashIdx >= 0 ? url.slice(slashIdx + 1) : url;
  const dotIdx = tail.lastIndexOf('.');
  const currentExt = dotIdx >= 0 ? tail.slice(dotIdx + 1).toLowerCase() : '';
  if (currentExt === 'glb' || currentExt === 'gltf') {
    return url;
  }
  const lowerName = (modelName ?? '').toLowerCase();
  const fallbackExt = lowerName.endsWith('.gltf') ? 'gltf' : 'glb';
  return `${url}#.${fallbackExt}`;
}
