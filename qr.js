// A text as a QR code (ISO/IEC 18004): bytes, medium error correction, the
// smallest size that holds it, up to the 412 bytes of version 15. The same
// maker as the program's own QrCode.cs. window.qr(text) gives a picture.
(() => {
  "use strict";

  // For medium correction, by version from 1.
  const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24], BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10];

  /** The bytes a version holds, data and correction together: what its fixed patterns leave free. */
  function rawBytes(version) {
    let modules = (16 * version + 128) * version + 64;
    if (version >= 2) {
      const marks = (version / 7 | 0) + 2;
      modules -= (25 * marks - 10) * marks - 55;
      if (version >= 7) modules -= 36;
    }
    return modules >> 3;
  }

  /** The modules, [row][column], 1 for a dark one; null when the text is too long. */
  function encode(text) {
    for (let version = 1; version <= BLOCKS.length; version++) {
      const room = rawBytes(version) - ECC[version - 1] * BLOCKS[version - 1], lengthBits = version < 10 ? 8 : 16;
      if (4 + lengthBits + 8 * text.length <= 8 * room) return place(version, withCorrection(version, pack(text, lengthBits, room)));
    }
    return null;
  }

  /** Byte mode, the length, the text, and the standard's own filling up to the room there is. */
  function pack(text, lengthBits, room) {
    const bits = [], add = (value, count) => { for (let i = count - 1; i >= 0; i--) bits.push(value >> i & 1); };
    add(0b0100, 4); add(text.length, lengthBits);
    for (const b of text) add(b, 8);
    add(0, Math.min(4, 8 * room - bits.length)); add(0, (8 - bits.length % 8) % 8);
    for (let filler = 0xEC; bits.length < 8 * room; filler ^= 0xEC ^ 0x11) add(filler, 8);
    const data = new Uint8Array(room);
    bits.forEach((bit, i) => { if (bit) data[i >> 3] |= 0x80 >> i % 8; });
    return data;
  }

  /** Cuts the data into blocks, adds each one's Reed-Solomon bytes and weaves the blocks together. */
  function withCorrection(version, data) {
    const blocks = BLOCKS[version - 1], ecc = ECC[version - 1], raw = rawBytes(version);
    const short = blocks - raw % blocks, shortData = Math.floor(raw / blocks) - ecc, by = divisor(ecc), parts = [];
    for (let i = 0, at = 0; i < blocks; i++) {
      const part = data.slice(at, at + shortData + (i < short ? 0 : 1));
      at += part.length;
      parts.push([part, remainder(part, by)]);
    }
    const woven = [];
    for (let i = 0; i <= shortData; i++) for (const [part] of parts) if (i < part.length) woven.push(part[i]);
    for (let i = 0; i < ecc; i++) for (const [, check] of parts) woven.push(check[i]);
    return woven;
  }
  function multiply(a, b) {
    let product = 0;
    for (let i = 7; i >= 0; i--) { product = product << 1 ^ (product >> 7) * 0x11D; product ^= (b >> i & 1) * a; }
    return product & 255;
  }
  function divisor(degree) {
    const result = new Uint8Array(degree);
    result[degree - 1] = 1;
    for (let i = 0, root = 1; i < degree; i++, root = multiply(root, 2))
      for (let j = 0; j < degree; j++) result[j] = multiply(result[j], root) ^ (j + 1 < degree ? result[j + 1] : 0);
    return result;
  }
  function remainder(data, by) {
    const result = new Uint8Array(by.length);
    for (const b of data) {
      const factor = b ^ result[0];
      result.copyWithin(0, 1); result[result.length - 1] = 0;
      for (let i = 0; i < result.length; i++) result[i] ^= multiply(by[i], factor);
    }
    return result;
  }

  function place(version, bytes) {
    const size = 17 + 4 * version, dark = Array.from({ length: size }, () => new Uint8Array(size)), taken = Array.from({ length: size }, () => new Uint8Array(size));
    const set = (x, y, on) => { dark[y][x] = on ? 1 : 0; taken[y][x] = 1; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++)
        if (cx + dx >= 0 && cx + dx < size && cy + dy >= 0 && cy + dy < size) set(cx + dx, cy + dy, ![2, 4].includes(Math.max(Math.abs(dx), Math.abs(dy))));

    const marks = version === 1 ? 0 : (version / 7 | 0) + 2, step = marks < 2 ? 0 : Math.floor((version * 4 + marks * 2 + 1) / (marks * 2 - 2)) * 2;
    const mark = (i) => i === 0 ? 6 : size - 7 - (marks - 1 - i) * step;
    for (let i = 0; i < marks; i++) for (let j = 0; j < marks; j++) {
      // The three corners have their big squares there.
      if (i === 0 && j === 0 || i === 0 && j === marks - 1 || i === marks - 1 && j === 0) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(mark(i) + dx, mark(j) + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    if (version >= 7) {
      let rest = version;
      for (let i = 0; i < 12; i++) rest = rest << 1 ^ (rest >> 11) * 0x1F25;
      const bits = version << 12 | rest;
      for (let i = 0; i < 18; i++) { const on = bits >> i & 1, a = size - 11 + i % 3, b = i / 3 | 0; set(a, b, on); set(b, a, on); }
    }

    // The mask's number and the correction level, 00 for medium, twice over.
    function format(mask) {
      let rest = mask;
      for (let i = 0; i < 10; i++) rest = rest << 1 ^ (rest >> 9) * 0x537;
      const bits = (mask << 10 | rest) ^ 0x5412;
      for (let i = 0; i < 15; i++) {
        const on = bits >> i & 1;
        if (i < 8) { set(8, i < 6 ? i : i + 1, on); set(size - 1 - i, 8, on); }
        else { set(i === 8 ? 7 : 14 - i, 8, on); set(8, size - 15 + i, on); }
      }
      set(8, size - 8, 1);
    }
    format(0);

    // Up and down in pairs of columns from the right, stepping over the upright dotted line.
    let next = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let along = 0; along < size; along++) for (let x = right; x >= right - 1; x--) {
        const y = (right + 1 & 2) === 0 ? size - 1 - along : along;
        if (taken[y][x] || next >= 8 * bytes.length) continue;
        dark[y][x] = bytes[next >> 3] >> 7 - next % 8 & 1;
        next++;
      }
    }
    const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y >> 1)) % 2,
      (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
    const put = (mask) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!taken[y][x] && MASKS[mask](x, y) === 0) dark[y][x] ^= 1; };

    // The mask that reads best; masking twice is as good as not at all.
    let best = 0, least = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      format(mask); put(mask);
      const marksAgainst = penalty(dark, size);
      put(mask);
      if (marksAgainst < least) { least = marksAgainst; best = mask; }
    }
    format(best); put(best);
    return dark;
  }

  /** The standard's marks against a code: long runs, 2 by 2 squares, what looks like a corner square, and too much of one shade. */
  function penalty(dark, size) {
    let total = 0, count = 0;
    for (let a = 0; a < size; a++) for (const upright of [false, true]) {
      const at = (b) => upright ? dark[b][a] : dark[a][b];
      let run = 1, window = 0;
      for (let b = 1; b <= size; b++) {
        if (b < size && at(b) === at(b - 1)) { run++; continue; }
        if (run >= 5) total += run - 2;
        run = 1;
      }
      for (let b = 0; b < size; b++) {
        window = (window << 1 | at(b)) & 0x7FF;
        if (b >= 10 && (window === 0b10111010000 || window === 0b00001011101)) total += 40;
      }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      count += dark[y][x];
      if (x && y && dark[y][x] === dark[y - 1][x] && dark[y][x] === dark[y][x - 1] && dark[y][x] === dark[y - 1][x - 1]) total += 3;
    }
    return total + Math.floor(Math.abs(20 * count - 10 * size * size) / (size * size)) * 10;
  }

  window.qr = (text) => {
    const dark = encode(new TextEncoder().encode(text));
    if (!dark) return null;
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path"), side = dark.length + 8;
    svg.setAttribute("viewBox", `0 0 ${side} ${side}`); svg.setAttribute("class", "qr"); svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", dark.flatMap((row, y) => [...row].map((on, x) => on ? `M${x + 4} ${y + 4}h1v1h-1z` : "")).join(""));
    svg.append(path);
    svg.modules = dark;
    return svg;
  };
})();
