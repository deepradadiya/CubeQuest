// Copies the web game into www/ (the folder Capacitor packages into the native apps).
// three.js is taken from node_modules so the app works fully offline (no CDN).
//
// Also writes www/config.js telling the app which platforms have Firebase set up (the Firebase config
// files exist). With no config the accounts feature is switched off and the game runs as guest-only.
//
//   CQ_EMULATOR=1 npm run sync   -> point Firebase at the local emulator suite (development/testing only)
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'www');

const files = [
  ['index.html', 'index.html'],
  ['main.js', 'main.js'],
  ['profile.js', 'profile.js'],
  ['cloud.js', 'cloud.js'],
  ['app.js', 'app.js'],
  ['ui.js', 'ui.js'],
  ['mobile.js', 'mobile.js'],
  ['style.css', 'style.css'],
  ['mobile.css', 'mobile.css'],
  ['ui.css', 'ui.css'],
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

const emulator = !!process.env.CQ_EMULATOR;

// Reads the Firebase project id out of a config file (null if the file is missing).
function firebaseProject(file, pattern) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) return null;
  const match = fs.readFileSync(full, 'utf8').match(pattern);
  return match ? match[1] : 'unknown';
}

const projects = {
  android: firebaseProject('android/app/google-services.json', /"project_id"\s*:\s*"([^"]+)"/),
  ios: firebaseProject('ios/App/App/GoogleService-Info.plist', /<key>PROJECT_ID<\/key>\s*<string>([^<]+)<\/string>/),
};

const firebase = {};
for (const platform of ['android', 'ios']) {
  const project = projects[platform];
  firebase[platform] = project !== null;
  // A placeholder "demo-*" project (scripts/firebase-dev) only exists for the local emulator.
  // Never let one reach a real build: switch accounts off instead.
  if (project !== null && /^demo-/.test(project) && !emulator) {
    firebase[platform] = false;
    console.warn(`build-web: WARNING ${platform} has the placeholder Firebase project "${project}": accounts are switched OFF in this build. Replace it with your real config (see README).`);
  }
}

// Firebase's iOS phone sign-in CRASHES THE APP (it force-unwraps the app's URL types) unless the
// reCAPTCHA callback URL scheme is registered in Info.plist. So only enable phone sign-in on iOS when it is.
function iosPhoneReady() {
  const read = file => { try { return fs.readFileSync(path.join(root, file), 'utf8'); } catch (e) { return ''; } };
  const google = read('ios/App/App/GoogleService-Info.plist');
  const info = read('ios/App/App/Info.plist');
  const value = key => (google.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]+)</string>`)) || [])[1];

  const reversedClientId = value('REVERSED_CLIENT_ID');
  const appId = value('GOOGLE_APP_ID');
  const accepted = [reversedClientId, appId && 'app-' + appId.replace(/:/g, '-')].filter(Boolean);

  const schemes = [];
  for (const block of info.matchAll(/<key>CFBundleURLSchemes<\/key>\s*<array>([\s\S]*?)<\/array>/g)) {
    for (const scheme of block[1].matchAll(/<string>([^<]+)<\/string>/g)) schemes.push(scheme[1]);
  }
  return accepted.some(scheme => schemes.includes(scheme));
}

const phone = {
  android: firebase.android,
  ios: firebase.ios && iosPhoneReady(),
};

if (firebase.ios && !phone.ios) {
  console.warn('build-web: WARNING iOS phone sign-in is switched OFF (email still works): the reCAPTCHA URL scheme is not registered. In Xcode: App target > Info > URL Types, add a URL Scheme equal to REVERSED_CLIENT_ID from GoogleService-Info.plist (see README).');
}

const config = {
  firebase,
  phone,
  emulator: emulator
    ? { host: { android: '10.0.2.2', ios: '127.0.0.1', default: '127.0.0.1' }, authPort: 9099, firestorePort: 8080 }
    : null,
};

fs.writeFileSync(path.join(out, 'config.js'), `window.CQ_CONFIG = ${JSON.stringify(config)};\n`);

console.log(
  `build-web: copied ${files.length} files to www/ | accounts: ios=${config.firebase.ios} android=${config.firebase.android}` +
  (config.emulator ? ' | EMULATOR MODE (development only, do not ship)' : '')
);
