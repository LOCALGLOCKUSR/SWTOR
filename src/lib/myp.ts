import { open } from "node:fs/promises";
import zlib, { inflateSync } from "node:zlib";

const zstdDecompressSync = (
  zlib as typeof zlib & { zstdDecompressSync?: (payload: Buffer) => Buffer }
).zstdDecompressSync;

const MYP_MAGIC = 0x50594d;
const ENTRY_SIZE = 34;

export type MypEntry = {
  hash: bigint;
  dataOffset: number;
  compressedSize: number;
  decompressedSize: number;
  compression: number;
  version: number;
};

export async function readMypIndex(file: string): Promise<Map<bigint, MypEntry>> {
  const handle = await open(/* turbopackIgnore: true */ file, "r");
  try {
    const header = Buffer.alloc(28);
    await handle.read(header, 0, 28, 0);
    if (header.readUInt32LE(0) !== MYP_MAGIC) throw new Error("Archive TOR invalide");
    const version = header.readUInt32LE(4);
    let tableOffset = Number(header.readBigUInt64LE(12));
    const entries = new Map<bigint, MypEntry>();

    while (tableOffset > 0) {
      const tableHeader = Buffer.alloc(12);
      await handle.read(tableHeader, 0, 12, tableOffset);
      const capacity = tableHeader.readInt32LE(0);
      const nextTable = Number(tableHeader.readBigUInt64LE(4));
      const table = Buffer.alloc(capacity * ENTRY_SIZE);
      await handle.read(table, 0, table.length, tableOffset + 12);

      for (let index = 0; index < capacity; index += 1) {
        const base = index * ENTRY_SIZE;
        const offset = Number(table.readBigUInt64LE(base));
        if (!offset) continue;
        const headerSize = table.readUInt32LE(base + 8);
        const compressedSize = table.readUInt32LE(base + 12);
        const decompressedSize = table.readUInt32LE(base + 16);
        const hash = table.readBigUInt64LE(base + 20);
        const compression = table.readUInt16LE(base + 32);
        entries.set(hash, {
          hash,
          dataOffset: offset + headerSize,
          compressedSize: compression === 0 ? decompressedSize : compressedSize,
          decompressedSize,
          compression,
          version,
        });
      }
      tableOffset = nextTable;
    }
    return entries;
  } finally {
    await handle.close();
  }
}

export async function readMypFile(file: string, entry: MypEntry): Promise<Buffer> {
  const handle = await open(/* turbopackIgnore: true */ file, "r");
  try {
    const payload = Buffer.alloc(entry.compressedSize);
    await handle.read(payload, 0, payload.length, entry.dataOffset);
    if (entry.compression === 0) return payload;
    const zstd = payload.length >= 4 && payload[0] === 0x28 && payload[1] === 0xb5 && payload[2] === 0x2f && payload[3] === 0xfd;
    if (zstd || entry.version >= 6) {
      if (zstd) {
        if (!zstdDecompressSync) throw new Error("Cette version de Node ne lit pas les archives zstd");
        return zstdDecompressSync(payload);
      }
    }
    return inflateSync(payload);
  } finally {
    await handle.close();
  }
}
