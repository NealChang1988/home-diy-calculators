import zlib from "node:zlib";

const FONT = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "01010", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "01010", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
};

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

export function encodePng(width, height, background, paint) {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const start = y * stride;
    raw[start] = 0;
    for (let x = 0; x < width; x += 1) {
      const i = start + 1 + x * 3;
      raw[i] = background[0];
      raw[i + 1] = background[1];
      raw[i + 2] = background[2];
    }
  }
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = y * stride + 1 + x * 3;
    raw[i] = color[0];
    raw[i + 1] = color[1];
    raw[i + 2] = color[2];
  };
  paint(set);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function rect(set, x, y, w, h, color) {
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) set(xx, yy, color);
  }
}

function text(set, phrase, x, y, scale, color) {
  let cursor = x;
  for (const ch of phrase) {
    const glyph = FONT[ch] || FONT[" "];
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        if (glyph[row][col] !== "1") continue;
        rect(set, cursor + col * scale, y + row * scale, scale, scale, color);
      }
    }
    cursor += 6 * scale;
  }
}

const PAPER = [246, 241, 232];
const INK = [36, 28, 24];
const CLAY = [140, 58, 47];
const CARD = [255, 253, 248];

function wrap(phrase, maxChars) {
  const words = phrase.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function cleanLabel(phrase) {
  return String(phrase || "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/[0-9]/g, "")
    .replace(/[^A-Z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sketch(set, index) {
  const kind = index % 4;
  if (kind === 0) {
    for (let i = 0; i < 4; i += 1) rect(set, 120, 150 + i * 48, 150, 28, i % 2 ? CLAY : INK);
  } else if (kind === 1) {
    rect(set, 120, 170, 160, 110, CLAY);
    rect(set, 140, 190, 120, 70, CARD);
  } else if (kind === 2) {
    rect(set, 130, 160, 28, 140, CLAY);
    rect(set, 190, 160, 28, 140, CLAY);
    rect(set, 250, 160, 28, 140, CLAY);
  } else {
    rect(set, 120, 180, 170, 90, INK);
    rect(set, 140, 200, 130, 50, CARD);
  }
}

export function ogPng(name, subtitle = "", index = 0) {
  const lines = wrap(cleanLabel(name), 16);
  const about = wrap(cleanLabel(subtitle), 28);
  return encodePng(1200, 630, PAPER, (set) => {
    rect(set, 48, 48, 1104, 534, CARD);
    rect(set, 48, 48, 28, 534, CLAY);
    sketch(set, index);
    text(set, "HOME DIY", 360, 90, 5, CLAY);
    lines.forEach((line, i) => text(set, line, 360, 160 + i * 70, 6, INK));
    about.forEach((line, i) => text(set, line, 360, 400 + i * 42, 4, CLAY));
  });
}

export function iconPng(size) {
  return encodePng(size, size, CLAY, (set) => {
    const u = size / 32;
    rect(set, 4 * u, 6 * u, 10 * u, 8 * u, PAPER);
    rect(set, 16 * u, 6 * u, 12 * u, 8 * u, CARD);
    rect(set, 4 * u, 16 * u, 24 * u, 8 * u, INK);
  });
}

export const faviconSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="6" fill="#8c3a2f"/>
  <rect x="4" y="6" width="10" height="8" rx="1" fill="#f6f1e8"/>
  <rect x="16" y="6" width="12" height="8" rx="1" fill="#fffdf8"/>
  <rect x="4" y="16" width="24" height="8" rx="1" fill="#241c18"/>
</svg>
`;
