// Development helper: drops PLACEHOLDER Firebase config files into the native projects so you can test
// accounts against the local Firebase emulator without a real Firebase project.
//
//   npm run dev:firebase-config     (never overwrites an existing file, so it can't clobber your real config)
//   npm run emulators               (in another terminal)
//   CQ_EMULATOR=1 npm run sync      then run the app
//
// The placeholder project is called "demo-cubequest"; build-web.js refuses to enable accounts for
// a demo-* project unless CQ_EMULATOR=1, so these files can never reach a real build by accident.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const targets = [
  ['scripts/firebase-dev/google-services.json', 'android/app/google-services.json'],
  ['scripts/firebase-dev/GoogleService-Info.plist', 'ios/App/App/GoogleService-Info.plist'],
];

for (const [from, to] of targets) {
  const dest = path.join(root, to);
  if (fs.existsSync(dest)) {
    console.log(`kept existing ${to}`);
    continue;
  }
  fs.copyFileSync(path.join(root, from), dest);
  console.log(`created ${to} (placeholder, emulator only)`);
}

console.log('\niOS: also drag ios/App/App/GoogleService-Info.plist into the App target in Xcode (tick "Add to targets: App").');
