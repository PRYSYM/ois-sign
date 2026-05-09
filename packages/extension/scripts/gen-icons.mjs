// Generate placeholder PNG icons for the extension.
// Solid teal background with a simple cross-mark hint of "signed". Replace
// with real artwork before submitting to the Chrome Web Store.
//
//   node packages/extension/scripts/gen-icons.mjs

import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, crc32 } from "node:zlib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, "../icons");
mkdirSync(OUT, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  const png = makePng(size);
  writeFileSync(resolve(OUT, `icon-${size}.png`), png);
  console.log("wrote", `icon-${size}.png`, "(", size, "x", size, ")");
}

// ───────────────────── minimal RGBA PNG encoder ─────────────────────────────

function makePng(size) {
  // RGBA pixel buffer
  const px = Buffer.alloc(size * size * 4);
  // Background: deep teal
  const bg = [16, 92, 102, 255];
  // Foreground (mark): warm white
  const fg = [255, 245, 230, 255];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let c = bg;
      // Simple "checkmark + dot" silhouette to hint at "signed".
      const cx = size / 2,
        cy = size / 2,
        r = size * 0.22;
      // Small filled circle in centre.
      if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) c = fg;
      // Ring around it.
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      const ringO = (size * 0.42) ** 2,
        ringI = (size * 0.34) ** 2;
      if (d2 < ringO && d2 > ringI) c = fg;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = c[3];
    }
  }

  // Apply filter byte 0 (None) per scanline.
  const filtered = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    filtered[y * (size * 4 + 1)] = 0;
    px.copy(filtered, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = deflateSync(filtered);

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
