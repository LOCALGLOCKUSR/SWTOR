/** Bob Jenkins lookup3 hashlittle2. SWTOR stores (pc << 32) | pb. */

function rot(value: number, shift: number): number {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

function mix(a: number, b: number, c: number): [number, number, number] {
  a = (a - c) >>> 0; a ^= rot(c, 4); c = (c + b) >>> 0;
  b = (b - a) >>> 0; b ^= rot(a, 6); a = (a + c) >>> 0;
  c = (c - b) >>> 0; c ^= rot(b, 8); b = (b + a) >>> 0;
  a = (a - c) >>> 0; a ^= rot(c, 16); c = (c + b) >>> 0;
  b = (b - a) >>> 0; b ^= rot(a, 19); a = (a + c) >>> 0;
  c = (c - b) >>> 0; c ^= rot(b, 4); b = (b + a) >>> 0;
  return [a, b, c];
}

function final(a: number, b: number, c: number): [number, number, number] {
  c ^= b; c = (c - rot(b, 14)) >>> 0;
  a ^= c; a = (a - rot(c, 11)) >>> 0;
  b ^= a; b = (b - rot(a, 25)) >>> 0;
  c ^= b; c = (c - rot(b, 16)) >>> 0;
  a ^= c; a = (a - rot(c, 4)) >>> 0;
  b ^= a; b = (b - rot(a, 14)) >>> 0;
  c ^= b; c = (c - rot(b, 24)) >>> 0;
  return [a, b, c];
}

export function hashlittle2(input: string, pc = 0, pb = 0): [number, number] {
  const data = Buffer.from(input, "utf8");
  const length = data.length;
  let a = (0xdeadbeef + length + pc) >>> 0;
  let b = a;
  let c = (a + pb) >>> 0;
  let offset = 0;

  while (length - offset > 12) {
    a = (a + data.readUInt32LE(offset)) >>> 0;
    b = (b + data.readUInt32LE(offset + 4)) >>> 0;
    c = (c + data.readUInt32LE(offset + 8)) >>> 0;
    [a, b, c] = mix(a, b, c);
    offset += 12;
  }

  const tail = data.subarray(offset);
  switch (tail.length) {
    case 12: c = (c + tail.readUInt32LE(8)) >>> 0; b = (b + tail.readUInt32LE(4)) >>> 0; a = (a + tail.readUInt32LE(0)) >>> 0; break;
    case 11: c = (c + (tail[10] << 16)) >>> 0;
    case 10: c = (c + (tail[9] << 8)) >>> 0;
    case 9: c = (c + tail[8]) >>> 0;
    case 8: b = (b + tail.readUInt32LE(4)) >>> 0; a = (a + tail.readUInt32LE(0)) >>> 0; break;
    case 7: b = (b + (tail[6] << 16)) >>> 0;
    case 6: b = (b + (tail[5] << 8)) >>> 0;
    case 5: b = (b + tail[4]) >>> 0;
    case 4: a = (a + tail.readUInt32LE(0)) >>> 0; break;
    case 3: a = (a + (tail[2] << 16)) >>> 0;
    case 2: a = (a + (tail[1] << 8)) >>> 0;
    case 1: a = (a + tail[0]) >>> 0; break;
    case 0: return [c >>> 0, b >>> 0];
  }

  [a, b, c] = final(a, b, c);
  return [c >>> 0, b >>> 0];
}

export function swtorPathHash(resourcePath: string): bigint {
  // SWTOR stores these names in lowercase with forward slashes. The archive key
  // is (primary << 32) | secondary, and lookup3 returns secondary first.
  const normalized = resourcePath.replace(/\\/g, "/").toLowerCase();
  const [secondary, primary] = hashlittle2(normalized);
  return (BigInt(primary) << BigInt(32)) | BigInt(secondary);
}
