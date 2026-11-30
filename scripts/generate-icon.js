// Generates the source artwork in assets/ (app icon + splash screen) using sharp.
// `npm run assets` then runs @capacitor/assets to produce every iOS/Android size from these.
// To change the look, edit COLORS / FACES below and re-run `npm run assets`.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const out = path.resolve(__dirname, '..', 'assets');
fs.mkdirSync(out, { recursive: true });

// Colours of the game's "Classic" theme (view.js) and its night-sky background (style.css).
const COLORS = {
  W: '#f6f7fb',
  Y: '#ffd21f',
  R: '#ee3a43',
  B: '#2f7cf6',
  O: '#ff8a1f',
  G: '#1fbf6a',
  body: '#10131f',
  background: '#0a0e1f',
  glow: '#323a86',
};

// A scrambled-looking 3x3 for each visible face (rows top->bottom, columns left->right).
const FACES = {
  top: ['WGW', 'OWB', 'YWR'],
  left: ['GGR', 'WGY', 'GBG'],
  right: ['RYR', 'ORB', 'RWR'],
};

const COS30 = Math.sqrt(3) / 2;
const SIN30 = 0.5;

/** Isometric cube with edge length 3 "cells", centred on (cx, cy); `unit` = pixels per cell. */
function cubeSvg(cx, cy, unit) {
  // x runs down-right, y runs down-left, z runs up. The cube's centre (1.5,1.5,1.5) maps to (cx, cy).
  const project = (x, y, z) => [
    cx + (x - y) * COS30 * unit,
    cy + ((x + y - 3) * SIN30 - (z - 1.5)) * unit,
  ];
  const points = (corners) => corners.map((c) => project(...c).map((n) => n.toFixed(2)).join(',')).join(' ');

  const gap = 0.1; // inset of each sticker inside its cell
  const rounding = unit * 0.07; // stroke-based corner rounding

  const polygon = (corners, fill) =>
    `<polygon points="${points(corners)}" fill="${fill}" stroke="${fill}" stroke-width="${rounding}" stroke-linejoin="round"/>`;

  // Black plastic body = the cube's hexagonal silhouette.
  let svg = polygon(
    [[0, 0, 3], [3, 0, 3], [3, 0, 0], [3, 3, 0], [0, 3, 0], [0, 3, 3]],
    COLORS.body,
  ).replace(`stroke-width="${rounding}"`, `stroke-width="${unit * 0.12}"`);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const lo = (n) => n + gap;
      const hi = (n) => n + 1 - gap;
      const zTop = 3 - row - gap;
      const zBottom = 3 - row - 1 + gap;

      // Top face (z = 3): columns along x, rows along y.
      svg += polygon(
        [[lo(col), lo(row), 3], [hi(col), lo(row), 3], [hi(col), hi(row), 3], [lo(col), hi(row), 3]],
        COLORS[FACES.top[row][col]],
      );
      // Front-left face (y = 3): columns along x, rows going down in z.
      svg += polygon(
        [[lo(col), 3, zTop], [hi(col), 3, zTop], [hi(col), 3, zBottom], [lo(col), 3, zBottom]],
        COLORS[FACES.left[row][col]],
      );
      // Front-right face (x = 3): columns run from near (y = 3) to far (y = 0).
      const yNear = 3 - col - gap;
      const yFar = 3 - col - 1 + gap;
      svg += polygon(
        [[3, yFar, zTop], [3, yNear, zTop], [3, yNear, zBottom], [3, yFar, zBottom]],
        COLORS[FACES.right[row][col]],
      );
    }
  }
  return svg;
}

async function render(name, size, content) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${content}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(out, name));
  console.log('generated assets/' + name);
}

(async () => {
  const background = (size) =>
    `<defs><radialGradient id="bg" cx="50%" cy="46%" r="62%">` +
    `<stop offset="0" stop-color="${COLORS.glow}"/><stop offset="1" stop-color="${COLORS.background}"/></radialGradient></defs>` +
    `<rect width="${size}" height="${size}" fill="url(#bg)"/>`;
  // The cube is 6 cells tall; `fraction` is how much of the canvas that height should fill.
  const cube = (size, fraction) => cubeSvg(size / 2, size / 2, (size * fraction) / 6);

  // iOS + legacy Android icon: full-bleed, no transparency (App Store requirement).
  await render('icon-only.png', 1024, background(1024) + cube(1024, 0.66));
  // Android adaptive icon: the foreground must stay inside the central 66% safe zone.
  await render('icon-foreground.png', 1024, cube(1024, 0.46));
  await render('icon-background.png', 1024, background(1024));
  // Splash: logo kept small and centred so it survives any aspect-ratio crop.
  await render('splash.png', 2732, background(2732) + cube(2732, 0.2));
})();
