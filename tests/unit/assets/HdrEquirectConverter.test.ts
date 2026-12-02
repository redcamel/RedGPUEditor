import { describe, expect, it } from 'vitest';
import {
  convertHdrToCubeFaceUrls,
  parseRadianceHdr,
} from '../../../src/editor/assets/HdrEquirectConverter';

function createUncompressedHdr(width: number, height: number): ArrayBuffer {
  const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`;
  const headerBytes = new TextEncoder().encode(header);
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    pixels[i * 4] = 128;
    pixels[i * 4 + 1] = 192;
    pixels[i * 4 + 2] = 64;
    pixels[i * 4 + 3] = 128; // factor = 2^(128 - 136) = 2^-8 = 1/256 -> ~0.5, 0.75, 0.25
  }
  const out = new Uint8Array(headerBytes.length + pixels.length);
  out.set(headerBytes, 0);
  out.set(pixels, headerBytes.length);
  return out.buffer;
}

function createRleHdr(width: number, height: number): ArrayBuffer {
  const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`;
  const headerBytes = new TextEncoder().encode(header);
  const chunks: number[] = Array.from(headerBytes);

  for (let y = 0; y < height; y += 1) {
    // New-style RLE scanline indicator: [2, 2, w_hi, w_lo]
    chunks.push(2, 2, (width >> 8) & 0xff, width & 0xff);
    // 4 channels, each encoded as single run of length width (128 + width)
    const vals = [128, 192, 64, 128];
    for (let ch = 0; ch < 4; ch += 1) {
      chunks.push(128 + width, vals[ch]);
    }
  }

  return new Uint8Array(chunks).buffer;
}

describe('HdrEquirectConverter', () => {
  it('parses uncompressed Radiance RGBE HDR buffers into linear RGB floats', () => {
    const parsed = parseRadianceHdr(createUncompressedHdr(4, 2));
    expect(parsed).not.toBeNull();
    expect(parsed?.width).toBe(4);
    expect(parsed?.height).toBe(2);
    expect(parsed?.data).toHaveLength(4 * 2 * 3);
    expect(parsed?.data[0]).toBeCloseTo(0.5, 3);
    expect(parsed?.data[1]).toBeCloseTo(0.75, 3);
    expect(parsed?.data[2]).toBeCloseTo(0.25, 3);
  });

  it('parses RLE-compressed Radiance RGBE HDR scanlines accurately', () => {
    const parsed = parseRadianceHdr(createRleHdr(16, 4));
    expect(parsed).not.toBeNull();
    expect(parsed?.width).toBe(16);
    expect(parsed?.height).toBe(4);
    expect(parsed?.data[0]).toBeCloseTo(0.5, 3);
    expect(parsed?.data[1]).toBeCloseTo(0.75, 3);
    expect(parsed?.data[2]).toBeCloseTo(0.25, 3);
  });

  it('returns null safely on invalid HDR buffers or non-DOM Node cube face conversion', () => {
    expect(parseRadianceHdr(new Uint8Array([1, 2, 3]).buffer)).toBeNull();
    expect(convertHdrToCubeFaceUrls(createUncompressedHdr(4, 2))).toBeNull();
  });
});
