import { deflateSync } from "node:zlib";

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length, 0);
  header.write(type, 4, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([header.subarray(4), data])), 0);
  return Buffer.concat([header, data, crc]);
}

export function encodePng(width: number, height: number, rgba: Buffer): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function rgb565(value: number): [number, number, number] {
  return [((value >> 11) & 31) * 255 / 31, ((value >> 5) & 63) * 255 / 63, (value & 31) * 255 / 31];
}

function decodeDxt(data: Buffer, width: number, height: number, format: "dxt1" | "dxt3" | "dxt5"): Buffer {
  const rgba = Buffer.alloc(width * height * 4);
  const blockSize = format === "dxt1" ? 8 : 16;
  let offset = 0;
  for (let by = 0; by < height; by += 4) {
    for (let bx = 0; bx < width; bx += 4) {
      let alpha = [255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255];
      let colorOffset = offset;
      if (format === "dxt5") {
        const a0 = data[offset];
        const a1 = data[offset + 1];
        const table = [a0, a1, 0, 0, 0, 0, 0, 0];
        if (a0 > a1) {
          for (let i = 1; i <= 6; i += 1) table[i + 1] = Math.round(((7 - i) * a0 + i * a1) / 7);
        } else {
          for (let i = 1; i <= 4; i += 1) table[i + 1] = Math.round(((5 - i) * a0 + i * a1) / 5);
          table[6] = 0;
          table[7] = 255;
        }
        let bits = 0;
        for (let i = 0; i < 6; i += 1) bits += data[offset + 2 + i] * 2 ** (8 * i);
        alpha = Array.from({ length: 16 }, (_, i) => table[Math.floor(bits / 2 ** (3 * i)) & 7]);
        colorOffset = offset + 8;
      } else if (format === "dxt3") {
        alpha = Array.from({ length: 16 }, (_, i) => {
          const packed = data[offset + Math.floor(i / 2)];
          const nibble = i % 2 === 0 ? packed & 0x0f : packed >> 4;
          return nibble * 17;
        });
        colorOffset = offset + 8;
      }
      const c0 = data.readUInt16LE(colorOffset);
      const c1 = data.readUInt16LE(colorOffset + 2);
      const colors = [rgb565(c0), rgb565(c1), [0, 0, 0], [0, 0, 0]] as [number, number, number][];
      if (format !== "dxt1" || c0 > c1) {
        colors[2] = colors[0].map((value, i) => (2 * value + colors[1][i]) / 3) as [number, number, number];
        colors[3] = colors[0].map((value, i) => (value + 2 * colors[1][i]) / 3) as [number, number, number];
      } else {
        colors[2] = colors[0].map((value, i) => (value + colors[1][i]) / 2) as [number, number, number];
        colors[3] = [0, 0, 0];
      }
      const indices = data.readUInt32LE(colorOffset + 4);
      for (let py = 0; py < 4; py += 1) {
        for (let px = 0; px < 4; px += 1) {
          const x = bx + px;
          const y = by + py;
          if (x >= width || y >= height) continue;
          const pixel = py * 4 + px;
          const color = colors[(indices >> (pixel * 2)) & 3];
          const dest = (y * width + x) * 4;
          rgba[dest] = color[0];
          rgba[dest + 1] = color[1];
          rgba[dest + 2] = color[2];
          rgba[dest + 3] = format === "dxt1" ? (c0 <= c1 && ((indices >> (pixel * 2)) & 3) === 3 ? 0 : 255) : alpha[pixel];
        }
      }
      offset += blockSize;
    }
  }
  return rgba;
}

export type DdsImage = { width: number; height: number; rgba: Buffer };

function dx10Format(dxgi: number): "dxt1" | "dxt3" | "dxt5" | null {
  if (dxgi === 70 || dxgi === 71 || dxgi === 72) return "dxt1";
  if (dxgi === 73 || dxgi === 74 || dxgi === 75) return "dxt3";
  if (dxgi === 76 || dxgi === 77 || dxgi === 78) return "dxt5";
  return null;
}

export function ddsToRgba(dds: Buffer): DdsImage {
  if (dds.subarray(0, 4).toString("ascii") !== "DDS ") throw new Error("Fichier DDS invalide");
  const height = dds.readUInt32LE(12);
  const width = dds.readUInt32LE(16);
  const fourCC = dds.subarray(84, 88).toString("ascii");
  const rgbBitCount = dds.readUInt32LE(88);
  let format: "dxt1" | "dxt3" | "dxt5" | null = null;
  let dataOffset = 128;
  if (fourCC === "DXT1") format = "dxt1";
  else if (fourCC === "DXT3") format = "dxt3";
  else if (fourCC === "DXT5") format = "dxt5";
  else if (fourCC === "DX10") {
    format = dx10Format(dds.readUInt32LE(128));
    dataOffset = 148;
  }
  const data = dds.subarray(dataOffset);
  if (format) return { width, height, rgba: decodeDxt(data, width, height, format) };
  if ((fourCC === "\0\0\0\0" || fourCC.trim() === "") && rgbBitCount === 32) {
    const rgba = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      rgba[i * 4] = data[i * 4 + 2];
      rgba[i * 4 + 1] = data[i * 4 + 1];
      rgba[i * 4 + 2] = data[i * 4];
      rgba[i * 4 + 3] = data[i * 4 + 3];
    }
    return { width, height, rgba };
  }
  throw new Error(`Format DDS non pris en charge: ${fourCC || rgbBitCount}`);
}

export function ddsToPng(dds: Buffer): Buffer {
  const image = ddsToRgba(dds);
  return encodePng(image.width, image.height, image.rgba);
}

export function blendRgba(background: DdsImage, foreground: DdsImage): DdsImage | null {
  if (background.width !== foreground.width || background.height !== foreground.height) return null;
  const rgba = Buffer.alloc(background.rgba.length);
  for (let i = 0; i < background.rgba.length; i += 4) {
    const alpha = foreground.rgba[i + 3] / 255;
    rgba[i] = Math.round(foreground.rgba[i] * alpha + background.rgba[i] * (1 - alpha));
    rgba[i + 1] = Math.round(foreground.rgba[i + 1] * alpha + background.rgba[i + 1] * (1 - alpha));
    rgba[i + 2] = Math.round(foreground.rgba[i + 2] * alpha + background.rgba[i + 2] * (1 - alpha));
    rgba[i + 3] = Math.round(foreground.rgba[i + 3] + background.rgba[i + 3] * (1 - alpha));
  }
  return { width: background.width, height: background.height, rgba };
}
