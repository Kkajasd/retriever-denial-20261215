// Deny Everything: The Golden Retriever Sofa Cushion Contest.
// Gate: /output/entry.png, whole PNG, <= 1 MiB, exactly 1024x1024.
// Judge order: golden retriever sitting proudly in exploded cushion fluff
// pretending nothing happened > comedic clarity at a glance > expressive
// charm (smug innocence) > storytelling in one frame > editorial cartoon
// craft (bold shapes, limited punchy palette, confident line).
//
// Composition plan (the gag must read in one glance):
//  - Dog planted dead centre, upright and proud, ON TOP of the exploded
//    cushion — where he chose to sit is the confession.
//  - Smug denial on the face: half-lidded eyes glancing sideways, one
//    brow raised, flat little smirk, one paw raised in a "stop" gesture,
//    and a speech bubble: "NOT ME."
//  - Evidence everywhere he is ignoring: burst seam with torn flaps,
//    drifts of white fluff on sofa, floor and air, fluff stuck on his
//    head and raised paw, a crooked picture frame on the wall.
//  - Limited palette: cream wall, teal sofa, coral cushions, golden dog,
//    white fluff, one dark outline colour throughout.
// Rendering: own rasteriser (ellipses, polygons, capsules, arcs) at 2x
// supersampling, box-downsampled to 1024x1024, PNG encoded with node:zlib.
// Standard library only, no external assets.
//
// Revision after first render: the speech text overflowed its bubble and
// read as dots (smaller solid glyphs, wider bubble); the exploded cushion
// was hidden behind the dog (torn flaps now stick out both sides with the
// burst seam visible); random fluff covered one eye (face kept clear);
// the raised paw was behind an ear (now drawn over the head layer).

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const SS = 2; // supersample factor
const W = 1024 * SS;
const H = 1024 * SS;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const C = {
  ink: [38, 50, 56] as RGB,
  wall: [243, 233, 210] as RGB,
  floor: [198, 152, 105] as RGB,
  floorLine: [172, 126, 82] as RGB,
  rug: [176, 84, 70] as RGB,
  sofa: [31, 111, 107] as RGB,
  sofaDark: [24, 88, 85] as RGB,
  sofaLight: [52, 138, 132] as RGB,
  cushion: [217, 108, 74] as RGB,
  cushionDark: [188, 84, 54] as RGB,
  gold: [227, 168, 87] as RGB,
  goldDark: [185, 122, 52] as RGB,
  cream: [250, 231, 199] as RGB,
  fluff: [255, 255, 255] as RGB,
  fluffEdge: [206, 216, 228] as RGB,
  pink: [232, 150, 150] as RGB,
};

function set(x: number, y: number, c: RGB) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}

// All shape coordinates are in 1024-space; scaled by SS internally.
function bbox(x0: number, y0: number, x1: number, y1: number,
              inside: (x: number, y: number) => RGB | null) {
  const sx0 = Math.max(0, Math.floor(x0 * SS)), sx1 = Math.min(W - 1, Math.ceil(x1 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS)), sy1 = Math.min(H - 1, Math.ceil(y1 * SS));
  for (let y = sy0; y <= sy1; y++)
    for (let x = sx0; x <= sx1; x++) {
      const c = inside(x / SS, y / SS);
      if (c) set(x, y, c);
    }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, rot: number,
                 fill: RGB, stroke: RGB | null = C.ink, sw = 6) {
  const r = Math.max(rx, ry) + sw;
  const cos = Math.cos(-rot), sin = Math.sin(-rot);
  bbox(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = dx * cos - dy * sin, v = dx * sin + dy * cos;
    const d = (u * u) / (rx * rx) + (v * v) / (ry * ry);
    if (d > 1) return null;
    if (stroke) {
      const irx = Math.max(1, rx - sw), iry = Math.max(1, ry - sw);
      if ((u * u) / (irx * irx) + (v * v) / (iry * iry) > 1) return stroke;
    }
    return fill;
  });
}

function roundRect(x: number, y: number, w: number, h: number, rad: number,
                   fill: RGB, stroke: RGB | null = C.ink, sw = 6) {
  bbox(x - sw, y - sw, x + w + sw, y + h + sw, (pxx, pyy) => {
    const qx = Math.max(x + rad - pxx, pxx - (x + w - rad), 0);
    const qy = Math.max(y + rad - pyy, pyy - (y + h - rad), 0);
    const d = Math.hypot(qx, qy);
    const insideBox = pxx >= x && pxx <= x + w && pyy >= y && pyy <= y + h;
    if (!insideBox || d > rad) return null;
    if (stroke && (pxx < x + sw || pxx > x + w - sw || pyy < y + sw ||
                   pyy > y + h - sw || d > rad - sw)) return stroke;
    return fill;
  });
}

function segDist(x: number, y: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function capsule(x1: number, y1: number, x2: number, y2: number, wdt: number,
                 fill: RGB, stroke: RGB | null = C.ink, sw = 5) {
  const r = wdt / 2 + sw;
  bbox(Math.min(x1, x2) - r, Math.min(y1, y2) - r,
       Math.max(x1, x2) + r, Math.max(y1, y2) + r, (x, y) => {
    const d = segDist(x, y, x1, y1, x2, y2);
    if (d > wdt / 2) return null;
    if (stroke && d > wdt / 2 - sw) return stroke;
    return fill;
  });
}

function polygon(pts: [number, number][], fill: RGB, stroke: RGB | null = C.ink, sw = 5) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  bbox(Math.min(...xs) - sw, Math.min(...ys) - sw,
       Math.max(...xs) + sw, Math.max(...ys) + sw, (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
        inside = !inside;
    }
    if (!inside) return null;
    if (stroke) {
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
        if (segDist(x, y, pts[j][0], pts[j][1], pts[i][0], pts[i][1]) < sw) return stroke;
    }
    return fill;
  });
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number,
             wdt: number, col: RGB) {
  const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * r / 4));
  let prev: [number, number] | null = null;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    const p: [number, number] = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    if (prev) capsule(prev[0], prev[1], p[0], p[1], wdt, col, null);
    prev = p;
  }
}

// Deterministic pseudo-random for fluff scatter (same picture every run).
let seed = 20261215;
function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }

function fluffBall(cx: number, cy: number, r: number) {
  ellipse(cx, cy, r, r * 0.82, 0, C.fluff, C.fluffEdge, 4);
  ellipse(cx - r * 0.45, cy + r * 0.25, r * 0.62, r * 0.5, 0, C.fluff, C.fluffEdge, 4);
  ellipse(cx + r * 0.45, cy + r * 0.25, r * 0.62, r * 0.5, 0, C.fluff, C.fluffEdge, 4);
  ellipse(cx, cy - r * 0.1, r * 0.7, r * 0.55, 0, C.fluff, null);
}

// ---------- room ----------
bbox(0, 0, 1024, 1024, () => C.wall);
bbox(0, 812, 1024, 1024, () => C.floor);
for (let i = 0; i < 6; i++)
  capsule(0, 848 + i * 34, 1024, 848 + i * 34, 4, C.floorLine, null);
ellipse(512, 928, 420, 72, 0, C.rug, C.ink, 6);
ellipse(512, 928, 340, 52, 0, C.cushion, null);

// crooked picture frame (collateral damage)
polygon([[96, 96], [300, 70], [322, 252], [118, 278]], C.cream, C.ink, 8);
polygon([[120, 118], [282, 96], [298, 232], [136, 254]], [168, 205, 220], null);
ellipse(238, 140, 30, 30, 0, [240, 196, 84], null);
polygon([[136, 254], [200, 180], [252, 226], [298, 232]], [106, 160, 110], null);

// ---------- sofa ----------
roundRect(96, 318, 832, 330, 56, C.sofa);
roundRect(130, 348, 240, 250, 40, C.sofaLight, C.sofaDark, 5);
roundRect(654, 348, 240, 250, 40, C.sofaLight, C.sofaDark, 5);
roundRect(120, 596, 784, 216, 36, C.sofaDark);           // seat base
roundRect(64, 492, 150, 320, 52, C.sofa);                // left arm
roundRect(810, 492, 150, 320, 52, C.sofa);               // right arm
roundRect(150, 812, 34, 54, 8, C.ink, null);
roundRect(840, 812, 34, 54, 8, C.ink, null);
// intact seat cushions stay teal so coral means only the exploded one
roundRect(196, 560, 196, 150, 34, C.sofaLight, C.sofaDark, 5);
roundRect(632, 560, 196, 150, 34, C.sofaLight, C.sofaDark, 5);

// exploded centre cushion: sagging shell + torn flaps sticking out both
// sides of the dog so the burst reads even with him sitting on it
polygon([[300, 630], [724, 630], [756, 762], [268, 762]], C.cushionDark);
polygon([[268, 618], [420, 588], [398, 648], [436, 676], [392, 712], [424, 748],
         [268, 756]], C.cushion);
polygon([[756, 618], [604, 588], [626, 648], [588, 676], [632, 712], [600, 748],
         [756, 756]], C.cushion);
// burst seam zigzag on both torn flaps
for (const seam of [
  [[292, 660], [340, 632], [378, 664], [420, 638]] as [number, number][],
  [[732, 660], [684, 632], [646, 664], [604, 638]] as [number, number][],
])
  for (let i = 1; i < seam.length; i++)
    capsule(seam[i - 1][0], seam[i - 1][1], seam[i][0], seam[i][1], 7, C.ink, null);

// fluff drifts behind / around the dog
for (let i = 0; i < 26; i++) {
  const a = rnd() * Math.PI;
  fluffBall(512 + Math.cos(a) * (150 + rnd() * 190), 700 + Math.sin(a) * 60 + rnd() * 40,
            26 + rnd() * 34);
}
fluffBall(250, 640, 44); fluffBall(782, 636, 48);
fluffBall(180, 760, 40); fluffBall(852, 766, 42);

// torn cushion flaps again, over the fluff drift, flaring up beside the
// dog like the cushion burst outward around him
polygon([[238, 566], [404, 540], [378, 612], [420, 644], [374, 690], [408, 736],
         [244, 748]], C.cushion);
polygon([[786, 566], [620, 540], [646, 612], [604, 644], [650, 690], [616, 736],
         [780, 748]], C.cushion);
for (const seam of [
  [[268, 618], [322, 584], [362, 620], [404, 592]] as [number, number][],
  [[756, 618], [702, 584], [662, 620], [620, 592]] as [number, number][],
])
  for (let i = 1; i < seam.length; i++)
    capsule(seam[i - 1][0], seam[i - 1][1], seam[i][0], seam[i][1], 8, C.ink, null);

// ---------- dog (sitting proudly in the wreckage) ----------
// tail sweeping out to the right, fluff on the tip
arc(640, 720, 130, -0.4, 1.15, 60, C.ink);
arc(640, 720, 130, -0.4, 1.15, 48, C.goldDark);
arc(640, 720, 130, -0.4, 1.15, 36, C.gold);
// haunches
ellipse(392, 706, 96, 86, 0.35, C.gold);
ellipse(632, 706, 96, 86, -0.35, C.gold);
// body + cream chest
ellipse(512, 606, 148, 176, 0, C.gold);
ellipse(512, 640, 92, 132, 0, C.cream, null);
// front leg planted down (right)
capsule(580, 660, 592, 788, 62, C.gold);
ellipse(596, 796, 46, 30, 0, C.cream);
capsule(580, 788, 580, 806, 6, C.ink, null);
capsule(606, 788, 606, 806, 6, C.ink, null);
// ears (long, darker, floppy)
ellipse(396, 392, 56, 128, 0.28, C.goldDark);
ellipse(628, 392, 56, 128, -0.28, C.goldDark);
// head
ellipse(512, 376, 138, 126, 0, C.gold);
// forehead tuft
ellipse(512, 258, 58, 34, 0, C.gold, null);
arc(470, 272, 34, Math.PI * 1.05, Math.PI * 1.75, 7, C.goldDark);
arc(548, 272, 34, Math.PI * 1.25, Math.PI * 1.95, 7, C.goldDark);
// muzzle
ellipse(512, 446, 82, 58, 0, C.cream);
ellipse(512, 420, 34, 24, 0, C.ink, null);               // nose
ellipse(500, 412, 10, 6, -0.4, [255, 255, 255], null);   // nose shine
capsule(512, 442, 512, 462, 6, C.ink, null);
// flat smug smirk, shifted to one side
arc(512, 448, 44, Math.PI * 0.18, Math.PI * 0.62, 7, C.ink);
capsule(552, 470, 570, 462, 7, C.ink, null);
// eyes: half-lidded, glancing sideways (away from the evidence)
for (const ex of [452, 572]) {
  ellipse(ex, 366, 30, 32, 0, C.fluff, C.ink, 5);
  ellipse(ex - 11, 372, 13, 15, 0, C.ink, null);         // pupil glancing left
  ellipse(ex - 15, 366, 4, 5, 0, C.fluff, null);
  // heavy lid line = smug
  arc(ex, 360, 31, Math.PI * 1.08, Math.PI * 1.92, 9, C.goldDark);
  capsule(ex - 30, 352, ex + 30, 346, 7, C.ink, null);
}
// one brow raised in innocence, other flat
arc(452, 318, 36, Math.PI * 1.15, Math.PI * 1.8, 8, C.goldDark);
capsule(542, 330, 604, 326, 8, C.goldDark, null);
// rosy cheek
ellipse(408, 436, 26, 16, 0, C.pink, null);
ellipse(616, 436, 26, 16, 0, C.pink, null);

// raised "stop / not me" paw (left), drawn over ear and body
capsule(452, 628, 344, 522, 60, C.gold);
ellipse(326, 496, 52, 58, -0.3, C.cream);
ellipse(326, 512, 22, 18, 0, C.pink, C.ink, 4);          // main pad
for (const [tx, ty] of [[294, 466], [324, 452], [354, 462]] as [number, number][])
  ellipse(tx, ty, 12, 15, 0, C.pink, C.ink, 4);           // toe beans

// fluff stuck on the suspect + airborne evidence (face kept clear)
fluffBall(548, 240, 26);
fluffBall(318, 428, 20);
fluffBall(660, 308, 24);
for (let i = 0; i < 22; i++) {
  const fx = 90 + rnd() * 844, fy = 180 + rnd() * 640;
  if (fx > 370 && fx < 660 && fy > 230 && fy < 520) continue;
  fluffBall(fx, fy, 10 + rnd() * 20);
}
for (let i = 0; i < 16; i++)
  fluffBall(120 + rnd() * 784, 820 + rnd() * 130, 16 + rnd() * 30);
fluffBall(430, 800, 40); fluffBall(600, 812, 44); fluffBall(512, 826, 48);

// ---------- speech bubble: NOT ME. ----------
polygon([[652, 196], [586, 268], [700, 226]], C.fluff, C.ink, 6);
ellipse(782, 128, 196, 88, 0, C.fluff);
polygon([[652, 196], [586, 268], [700, 226]], C.fluff, null);
capsule(652, 196, 586, 268, 6, C.ink, null);
capsule(586, 268, 700, 226, 6, C.ink, null);

const FONT: Record<string, string[]> = {
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};
{
  const text = "NOT ME.";
  const cell = 8, gw = 5 * cell, gap = 6;
  const total = text.length * gw + (text.length - 1) * gap;
  let cx = 782 - total / 2;
  const cy = 128 - (7 * cell) / 2;
  for (const ch of text) {
    const glyph = FONT[ch];
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (glyph[r][col] === "1")
          roundRect(cx + col * cell, cy + r * cell, cell, cell, 1, C.ink, null);
    cx += gw + gap;
  }
}

// ---------- downsample + PNG encode ----------
const out = new Uint8Array(1024 * 1024 * 3);
for (let y = 0; y < 1024; y++)
  for (let x = 0; x < 1024; x++) {
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++)
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * W + x * SS + dx) * 3;
        r += px[i]; g += px[i + 1]; b += px[i + 2];
      }
    const o = (y * 1024 + x) * 3, n = SS * SS;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(1024, 0); ihdr.writeUInt32BE(1024, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const raw = Buffer.alloc(1024 * (1024 * 3 + 1));
for (let y = 0; y < 1024; y++) {
  raw[y * (1024 * 3 + 1)] = 0; // filter: none
  Buffer.from(out.buffer, y * 1024 * 3, 1024 * 3)
    .copy(raw, y * (1024 * 3 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);

const outDir = process.env.OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote entry.png ${png.length} bytes, 1024x1024`);
