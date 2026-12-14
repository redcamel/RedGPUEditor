const LFH_SIGNATURE = 0x04034b50;
const CD_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const ZIP_VERSION_NEEDED = 20;
const ZIP_VERSION_MADE_BY = 20;
const ZIP_FLAG_UTF8 = 0x0800;
const ZIP_METHOD_STORE = 0;

const textEncoder = new TextEncoder();

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let bit = 0; bit < 8; bit += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export interface ZipStoreEntry {
  path: string;
  data: Uint8Array | ArrayBuffer;
  crc32?: number;
}

export function computeCrc32(data: Uint8Array | ArrayBuffer): number {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function isZipMagicBytes(data: Uint8Array | ArrayBuffer): boolean {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength < 4) return false;
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function toDosTimeDate(timestampMs: number): { dosTime: number; dosDate: number } {
  const date = new Date(timestampMs);
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

export function packZipStoreBlob(
  entries: ZipStoreEntry[],
  timestampMs: number = Date.now()
): Blob {
  const { dosTime, dosDate } = toDosTimeDate(timestampMs);
  const parts: BlobPart[] = [];
  const centralHeaders: Uint8Array<ArrayBuffer>[] = [];
  let localOffset = 0;
  let centralDirSize = 0;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const normalizedPath = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBytes = textEncoder.encode(normalizedPath);
    const dataView =
      entry.data instanceof Uint8Array
        ? new Uint8Array(entry.data.buffer as ArrayBuffer, entry.data.byteOffset, entry.data.byteLength)
        : new Uint8Array(entry.data);
    const size = dataView.byteLength;
    const crc = entry.crc32 !== undefined ? entry.crc32 >>> 0 : computeCrc32(dataView);

    const lfh = new Uint8Array(30 + nameBytes.byteLength);
    const lfhView = new DataView(lfh.buffer);
    lfhView.setUint32(0, LFH_SIGNATURE, true);
    lfhView.setUint16(4, ZIP_VERSION_NEEDED, true);
    lfhView.setUint16(6, ZIP_FLAG_UTF8, true);
    lfhView.setUint16(8, ZIP_METHOD_STORE, true);
    lfhView.setUint16(10, dosTime, true);
    lfhView.setUint16(12, dosDate, true);
    lfhView.setUint32(14, crc, true);
    lfhView.setUint32(18, size, true);
    lfhView.setUint32(22, size, true);
    lfhView.setUint16(26, nameBytes.byteLength, true);
    lfhView.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    parts.push(lfh, dataView);

    const cdh = new Uint8Array(46 + nameBytes.byteLength);
    const cdhView = new DataView(cdh.buffer);
    cdhView.setUint32(0, CD_SIGNATURE, true);
    cdhView.setUint16(4, ZIP_VERSION_MADE_BY, true);
    cdhView.setUint16(6, ZIP_VERSION_NEEDED, true);
    cdhView.setUint16(8, ZIP_FLAG_UTF8, true);
    cdhView.setUint16(10, ZIP_METHOD_STORE, true);
    cdhView.setUint16(12, dosTime, true);
    cdhView.setUint16(14, dosDate, true);
    cdhView.setUint32(16, crc, true);
    cdhView.setUint32(20, size, true);
    cdhView.setUint32(24, size, true);
    cdhView.setUint16(28, nameBytes.byteLength, true);
    cdhView.setUint16(30, 0, true);
    cdhView.setUint16(32, 0, true);
    cdhView.setUint16(34, 0, true);
    cdhView.setUint16(36, 0, true);
    cdhView.setUint32(38, 0, true);
    cdhView.setUint32(42, localOffset, true);
    cdh.set(nameBytes, 46);

    centralHeaders.push(cdh);
    centralDirSize += cdh.byteLength;
    localOffset += lfh.byteLength + size;
  }

  for (let i = 0; i < centralHeaders.length; i += 1) {
    parts.push(centralHeaders[i]);
  }

  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, EOCD_SIGNATURE, true);
  eocdView.setUint16(4, 0, true);
  eocdView.setUint16(6, 0, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, centralDirSize, true);
  eocdView.setUint32(16, localOffset, true);
  eocdView.setUint16(20, 0, true);
  parts.push(eocd);

  return new Blob(parts, { type: 'application/octet-stream' });
}
