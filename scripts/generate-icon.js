// Generates assets/icon.png — a 256x256 Claude-style starburst on transparent
// background, using only Node built-ins (zlib for PNG compression).
// Usage: node scripts/generate-icon.js [outputDir]
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const W = 256, H = 256;
const pixels = Buffer.alloc(W * H * 4);
const cx = W / 2, cy = H / 2;

const OUTER = 118, INNER = 9, CENTER_R = 24, RAY_HALF = 7.5;
const [R, G, B, A] = [217, 119, 87, 255]; // #d97757

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = x - cx, dy = y - cy;
    const r = Math.hypot(dx, dy);
    let hit = false;
    if (r <= CENTER_R) {
      hit = true;
    } else if (r >= INNER && r <= OUTER) {
      let deg = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
      const center = Math.round(deg / 30) * 30;
      let diff = Math.abs(deg - center);
      if (diff > 180) diff = 360 - diff;
      if (diff <= RAY_HALF) hit = true;
    }
    if (hit) {
      const i = (y * W + x) * 4;
      pixels[i] = R; pixels[i + 1] = G; pixels[i + 2] = B; pixels[i + 3] = A;
    }
  }
}

// ---- PNG encoding ----
let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c;
    }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) {
  const rowStart = y * (W * 4 + 1);
  raw[rowStart] = 0; // filter: none
  pixels.copy(raw, rowStart + 1, y * W * 4, (y + 1) * W * 4);
}
const idat = zlib.deflateSync(raw);

const sig = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // color type: RGBA
ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

const png = Buffer.concat([
  sig,
  chunk('IHDR', ihdr),
  chunk('IDAT', idat),
  chunk('IEND', Buffer.alloc(0)),
]);

const outDir = path.join(process.argv[2] || process.cwd(), 'assets');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'icon.png');
fs.writeFileSync(outFile, png);
console.log('written', outFile, png.length, 'bytes');
