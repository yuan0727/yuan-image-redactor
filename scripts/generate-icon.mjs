import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const size = 256;
const xorBytes = Buffer.alloc(size * size * 4);

function setPixel(x, y, r, g, b, a = 255) {
  const bottomUpY = size - 1 - y;
  const offset = (bottomUpY * size + x) * 4;
  xorBytes[offset] = b;
  xorBytes[offset + 1] = g;
  xorBytes[offset + 2] = r;
  xorBytes[offset + 3] = a;
}

function roundedRectAlpha(x, y, radius) {
  const edge = size - 26;
  const insideX = x >= 26 && x <= edge;
  const insideY = y >= 26 && y <= edge;
  if (!insideX || !insideY) return 0;

  const left = x < 26 + radius;
  const right = x > edge - radius;
  const top = y < 26 + radius;
  const bottom = y > edge - radius;
  if (!(left || right || top || bottom)) return 255;

  const cx = left ? 26 + radius : edge - radius;
  const cy = top ? 26 + radius : edge - radius;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius ? 255 : 0;
}

for (let y = 0; y < size; y += 1) {
  for (let x = 0; x < size; x += 1) {
    const alpha = roundedRectAlpha(x, y, 34);
    if (!alpha) {
      setPixel(x, y, 0, 0, 0, 0);
      continue;
    }

    const t = (x + y) / (size * 2);
    const r = Math.round(13 + 18 * t);
    const g = Math.round(28 + 86 * t);
    const b = Math.round(48 + 176 * t);
    setPixel(x, y, r, g, b, alpha);
  }
}

function drawLine(x0, y0, x1, y1, width, color) {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - width));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1) + width));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - width));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1) + width));
  const vx = x1 - x0;
  const vy = y1 - y0;
  const lengthSquared = vx * vx + vy * vy;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const projection = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / lengthSquared));
      const px = x0 + projection * vx;
      const py = y0 + projection * vy;
      const dx = x - px;
      const dy = y - py;
      if (dx * dx + dy * dy <= width * width) {
        setPixel(x, y, color[0], color[1], color[2], color[3]);
      }
    }
  }
}

function drawMosaicCell(x0, y0, w, h, color) {
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      if (x >= 0 && x < size && y >= 0 && y < size) {
        setPixel(x, y, color[0], color[1], color[2], color[3]);
      }
    }
  }
}

drawLine(78, 78, 178, 178, 14, [255, 255, 255, 230]);
drawLine(178, 78, 78, 178, 14, [255, 255, 255, 230]);

const colors = [
  [255, 255, 255, 210],
  [190, 222, 255, 225],
  [130, 190, 255, 235],
  [255, 255, 255, 190]
];

let colorIndex = 0;
for (let row = 0; row < 4; row += 1) {
  for (let col = 0; col < 4; col += 1) {
    drawMosaicCell(92 + col * 18, 92 + row * 18, 16, 16, colors[colorIndex % colors.length]);
    colorIndex += 1;
  }
}

const maskStride = Math.ceil(size / 32) * 4;
const andMask = Buffer.alloc(maskStride * size);
const dibHeader = Buffer.alloc(40);
dibHeader.writeUInt32LE(40, 0);
dibHeader.writeInt32LE(size, 4);
dibHeader.writeInt32LE(size * 2, 8);
dibHeader.writeUInt16LE(1, 12);
dibHeader.writeUInt16LE(32, 14);
dibHeader.writeUInt32LE(0, 16);
dibHeader.writeUInt32LE(xorBytes.length, 20);

const imageData = Buffer.concat([dibHeader, xorBytes, andMask]);
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);

const directory = Buffer.alloc(16);
directory.writeUInt8(0, 0);
directory.writeUInt8(0, 1);
directory.writeUInt8(0, 2);
directory.writeUInt8(0, 3);
directory.writeUInt16LE(1, 4);
directory.writeUInt16LE(32, 6);
directory.writeUInt32LE(imageData.length, 8);
directory.writeUInt32LE(22, 12);

const output = join('src-tauri', 'icons', 'icon.ico');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, Buffer.concat([icoHeader, directory, imageData]));
console.log(`Generated ${output}`);
