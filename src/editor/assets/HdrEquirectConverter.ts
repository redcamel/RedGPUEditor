export interface ParsedHdrImage {
  width: number;
  height: number;
  data: Float32Array;
}

const INV_TWO_PI = 1 / (Math.PI * 2);
const INV_PI = 1 / Math.PI;
const INV_GAMMA = 1 / 2.2;

function tonemapToByte(linearVal: number): number {
  const mapped = linearVal / (1 + Math.max(0, linearVal));
  const gamma = Math.pow(mapped, INV_GAMMA);
  const clamped = gamma < 0 ? 0 : gamma > 1 ? 1 : gamma;
  return Math.round(clamped * 255);
}

function decodeScanline(
  bytes: Uint8Array,
  offsetRef: { pos: number },
  width: number,
  scanline: Uint8Array
): boolean {
  const start = offsetRef.pos;
  if (width >= 8 && width <= 0x7fff && start + 4 <= bytes.length) {
    const b0 = bytes[start];
    const b1 = bytes[start + 1];
    const b2 = bytes[start + 2];
    const b3 = bytes[start + 3];
    if (b0 === 2 && b1 === 2 && ((b2 << 8) | b3) === width) {
      let pos = start + 4;
      for (let channel = 0; channel < 4; channel += 1) {
        let col = 0;
        const channelOffset = channel * width;
        while (col < width) {
          if (pos >= bytes.length) return false;
          const count = bytes[pos++];
          if (count > 128) {
            const runLen = count - 128;
            if (col + runLen > width || pos >= bytes.length) return false;
            const runVal = bytes[pos++];
            for (let k = 0; k < runLen; k += 1) {
              scanline[channelOffset + col + k] = runVal;
            }
            col += runLen;
          } else {
            if (count === 0 || col + count > width || pos + count > bytes.length) return false;
            for (let k = 0; k < count; k += 1) {
              scanline[channelOffset + col + k] = bytes[pos++];
            }
            col += count;
          }
        }
      }
      offsetRef.pos = pos;
      return true;
    }
  }

  // Uncompressed RGBE scanline fallback
  if (start + width * 4 > bytes.length) return false;
  for (let col = 0; col < width; col += 1) {
    const base = start + col * 4;
    scanline[col] = bytes[base];
    scanline[width + col] = bytes[base + 1];
    scanline[width * 2 + col] = bytes[base + 2];
    scanline[width * 3 + col] = bytes[base + 3];
  }
  offsetRef.pos = start + width * 4;
  return true;
}

export function parseRadianceHdr(buffer: ArrayBuffer): ParsedHdrImage | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 16) return null;

  const headerLimit = Math.min(bytes.length, 2048);
  let headerText = '';
  for (let i = 0; i < headerLimit; i += 1) {
    headerText += String.fromCharCode(bytes[i]);
  }
  if (!headerText.startsWith('#?RADIANCE') && !headerText.startsWith('#?RGBE')) {
    return null;
  }

  const dimMatch = headerText.match(/\r?\n-Y\s+(\d+)\s+\+X\s+(\d+)\r?\n/);
  if (!dimMatch || dimMatch.index === undefined) return null;

  const height = Number(dimMatch[1]);
  const width = Number(dimMatch[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  if (width > 8192 || height > 4096) return null;

  const dataOffset = dimMatch.index + dimMatch[0].length;
  const data = new Float32Array(width * height * 3);
  const scanline = new Uint8Array(width * 4);
  const offsetRef = { pos: dataOffset };

  for (let y = 0; y < height; y += 1) {
    if (!decodeScanline(bytes, offsetRef, width, scanline)) {
      return null;
    }
    const rowOffset = y * width * 3;
    for (let x = 0; x < width; x += 1) {
      const exp = scanline[width * 3 + x];
      const factor = exp > 0 ? Math.pow(2, exp - 136) : 0;
      const dst = rowOffset + x * 3;
      data[dst] = scanline[x] * factor;
      data[dst + 1] = scanline[width + x] * factor;
      data[dst + 2] = scanline[width * 2 + x] * factor;
    }
  }

  return { width, height, data };
}

export function renderHdrPreviewDataUrl(
  buffer: ArrayBuffer,
  previewW: number = 768,
  previewH: number = 384
): string | null {
  if (typeof document === 'undefined') return null;
  const parsed = parseRadianceHdr(buffer);
  if (!parsed) return null;

  const canvas = document.createElement('canvas');
  canvas.width = previewW;
  canvas.height = previewH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imgData = ctx.createImageData(previewW, previewH);
  const out = imgData.data;
  const { width, height, data } = parsed;
  const maxY = height - 1;

  for (let py = 0; py < previewH; py += 1) {
    const fy = ((py + 0.5) / previewH) * height - 0.5;
    const y0 = fy < 0 ? 0 : fy > maxY ? maxY : Math.floor(fy);
    const y1 = y0 < maxY ? y0 + 1 : maxY;
    const wy = fy - y0;
    const ty = wy < 0 ? 0 : wy > 1 ? 1 : wy;
    const ity = 1 - ty;
    const row0 = y0 * width;
    const row1 = y1 * width;

    for (let px = 0; px < previewW; px += 1) {
      const fx = ((px + 0.5) / previewW) * width - 0.5;
      const x0Raw = Math.floor(fx);
      const wx = fx - x0Raw;
      const tx = wx < 0 ? 0 : wx > 1 ? 1 : wx;
      const itx = 1 - tx;
      // Horizontal wrap across equirectangular seam
      const x0 = ((x0Raw % width) + width) % width;
      const x1 = (x0 + 1) % width;

      const i00 = (row0 + x0) * 3;
      const i10 = (row0 + x1) * 3;
      const i01 = (row1 + x0) * 3;
      const i11 = (row1 + x1) * 3;

      const w00 = itx * ity;
      const w10 = tx * ity;
      const w01 = itx * ty;
      const w11 = tx * ty;

      const r = data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11;
      const g =
        data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11;
      const b =
        data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11;

      const dst = (py * previewW + px) * 4;
      out[dst] = tonemapToByte(r);
      out[dst + 1] = tonemapToByte(g);
      out[dst + 2] = tonemapToByte(b);
      out[dst + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const url = canvas.toDataURL('image/jpeg', 0.88);
  canvas.width = 0;
  canvas.height = 0;
  return url;
}

function getCubeDirection(faceIndex: number, u: number, v: number, out: [number, number, number]): void {
  if (faceIndex === 0) {
    out[0] = 1;
    out[1] = -v;
    out[2] = -u;
  } else if (faceIndex === 1) {
    out[0] = -1;
    out[1] = -v;
    out[2] = u;
  } else if (faceIndex === 2) {
    out[0] = u;
    out[1] = 1;
    out[2] = v;
  } else if (faceIndex === 3) {
    out[0] = u;
    out[1] = -1;
    out[2] = -v;
  } else if (faceIndex === 4) {
    out[0] = u;
    out[1] = -v;
    out[2] = 1;
  } else {
    out[0] = -u;
    out[1] = -v;
    out[2] = -1;
  }
}

export function convertHdrToCubeFaceUrls(
  buffer: ArrayBuffer,
  faceSize: number = 128
): [string, string, string, string, string, string] | null {
  if (typeof document === 'undefined') return null;
  const parsed = parseRadianceHdr(buffer);
  if (!parsed) return null;

  const canvas = document.createElement('canvas');
  canvas.width = faceSize;
  canvas.height = faceSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imgData = ctx.createImageData(faceSize, faceSize);
  const out = imgData.data;
  const dir: [number, number, number] = [0, 0, 0];
  const { width, height, data } = parsed;
  const urls: string[] = [];

  for (let face = 0; face < 6; face += 1) {
    for (let y = 0; y < faceSize; y += 1) {
      const vNdc = ((y + 0.5) / faceSize) * 2 - 1;
      for (let x = 0; x < faceSize; x += 1) {
        const uNdc = ((x + 0.5) / faceSize) * 2 - 1;
        getCubeDirection(face, uNdc, vNdc, dir);
        const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
        const dx = dir[0] / len;
        const dy = dir[1] / len;
        const dz = dir[2] / len;

        const eqU = Math.atan2(dz, dx) * INV_TWO_PI + 0.5;
        const eqV = Math.acos(dy < -1 ? -1 : dy > 1 ? 1 : dy) * INV_PI;
        const sx = Math.min(width - 1, Math.max(0, Math.floor(eqU * width)));
        const sy = Math.min(height - 1, Math.max(0, Math.floor(eqV * height)));
        const src = (sy * width + sx) * 3;
        const dst = (y * faceSize + x) * 4;

        out[dst] = tonemapToByte(data[src]);
        out[dst + 1] = tonemapToByte(data[src + 1]);
        out[dst + 2] = tonemapToByte(data[src + 2]);
        out[dst + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    urls.push(canvas.toDataURL('image/png'));
  }

  canvas.width = 0;
  canvas.height = 0;
  return urls as [string, string, string, string, string, string];
}
