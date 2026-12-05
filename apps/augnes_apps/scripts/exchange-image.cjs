// Shared with the private browser client as plain source. A filename or MIME
// type can offer the control; only the verified original can provide an image.
const originalPngByteLimit = 6 * 1024 * 1024;
const originalPngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const originalPngCrcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

function canPreviewOriginalPng(file) {
  if (!Number.isSafeInteger(file?.bytes) || file.bytes <= 0 || file.bytes > originalPngByteLimit) return false;
  const type = (file.media_type ?? '').toLowerCase();
  return type === 'image/png' || ((!type || type === 'application/octet-stream') && /\.png$/i.test(file.name));
}

function originalPngDimensions(bytes, inflate) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 57 || bytes.length > originalPngByteLimit ||
      !originalPngSignature.every((value, index) => bytes[index] === value)) return null;
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (data.getUint32(8) !== 13 || data.getUint32(12) !== 0x49484452) return null; // IHDR
  const width = data.getUint32(16), height = data.getUint32(20);
  const depth = bytes[24], color = bytes[25], interlace = bytes[28];
  const depths = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
  if (!width || !height || width > 8192 || height > 8192 || width * height > 8_388_608 ||
      !depths[color]?.includes(depth) || bytes[26] !== 0 || bytes[27] !== 0 || interlace > 1) return null;

  let firstIdat = -1, afterIdat = -1, compressedSize = 0, palette = false;
  for (let p = 8; p + 12 <= bytes.length;) {
    const length = data.getUint32(p), end = p + 8 + length;
    if (end + 4 > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    if (!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)) return null;
    let crc = 0xffffffff;
    for (let i = p + 4; i < end; i++) crc = (crc >>> 8) ^ originalPngCrcTable[(crc ^ bytes[i]) & 255];
    if (((~crc) >>> 0) !== data.getUint32(end)) return null;
    if (type === 'IDAT') {
      if ((afterIdat !== -1 && afterIdat !== p) || (color === 3 && !palette)) return null;
      if (firstIdat === -1) firstIdat = p;
      compressedSize += length;
      afterIdat = end + 4;
    } else if (type === 'PLTE') {
      if (palette || firstIdat !== -1 || color === 0 || color === 4 ||
          !length || length % 3 || length > 3 * (color === 3 ? 2 ** depth : 256)) return null;
      palette = true;
    } else if (type === 'IEND') {
      if (length || !compressedSize || end + 4 !== bytes.length) return null;
      // The browser decodes via createImageBitmap. The MCP adapter supplies a
      // bounded inflater here so damaged raster data never becomes model input.
      if (inflate) {
        const compressed = new Uint8Array(compressedSize);
        for (let chunk = firstIdat, at = 0; chunk < afterIdat;) {
          const size = data.getUint32(chunk);
          compressed.set(bytes.subarray(chunk + 8, chunk + 8 + size), at);
          chunk += 12 + size;
          at += size;
        }
        const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
        const passes = interlace ? [[0,0,8,8], [4,0,8,8], [0,4,4,8], [2,0,4,4], [0,2,2,4], [1,0,2,2], [0,1,1,2]] : [[0,0,1,1]];
        let expected = 0;
        const rows = [];
        for (const [x, y, dx, dy] of passes) {
          if (x >= width || y >= height) continue;
          const stride = 1 + Math.ceil(Math.ceil((width - x) / dx) * depth * channels[color] / 8);
          const count = Math.ceil((height - y) / dy);
          rows.push({ stride, count });
          expected += stride * count;
        }
        const raster = inflate(compressed, expected);
        if (raster?.length !== expected) return null;
        let offset = 0;
        for (const { stride, count } of rows) {
          for (let row = 0; row < count; row++, offset += stride) if (raster[offset] > 4) return null;
        }
      }
      return { width, height };
    } else if (p !== 8 && (/^[A-Z]/.test(type) || ['acTL', 'fcTL', 'fdAT'].includes(type))) {
      return null;
    }
    p = end + 4;
  }
  return null;
}

if (typeof module !== 'undefined') module.exports = { canPreviewOriginalPng, originalPngDimensions };
