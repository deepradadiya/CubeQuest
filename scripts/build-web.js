// Copies the web game into www/ (the folder Capacitor packages into the native apps).
// three.js is taken from node_modules so the app works fully offline (no CDN).
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'www');

const files = [
  ['index.html', 'index.html'],
  ['main.js', 'main.js'],
  ['mobile.js', 'mobile.js'],
  ['style.css', 'style.css'],
  ['mobile.css', 'mobile.css'],
  ['node_modules/three/build/three.min.js', 'three.min.js'],
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const [from, to] of files) {
  const src = path.join(root, from);
  if (!fs.existsSync(src)) {
    console.error(`build-web: missing ${from} (did you run "npm install"?)`);
    process.exit(1);
  }
  fs.copyFileSync(src, path.join(out, to));
}

console.log(`build-web: copied ${files.length} files to www/`);
