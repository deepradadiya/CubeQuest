# Cube Quest — mobile (iOS & Android)

This branch (`mobile-version`) is the iOS and Android game, built with [Capacitor](https://capacitorjs.com):
an original cube engine, **guest play, accounts (email or phone), player levels, a daily challenge and streaks**.
`main` is untouched (it still holds the old web version).

```
index.html  style.css            page + all styles
cube.js                          cube model: exact integer state, moves, scrambles, solved check (pure logic, unit-tested)
view.js                          3D renderer (three.js): rounded pieces, turn animation, screen <-> cube mapping
game.js                          game controller: touch controls, timer, undo, saved games, stats, settings
profile.js                       player rules: XP / levels, daily scramble, streaks (pure logic, unit-tested)
cloud.js                         accounts + cloud save (Firebase Auth / Firestore via Capacitor plugins)
app.js                           player controller: profile, guest <-> account merge, sync
ui.js                            screens: home, play, result card, profile / sign-in / stats / settings / licenses
mobile.js                        native glue: Android back button, pause the clock in the background, splash
firestore.rules  firebase.json   Firebase security rules + local emulator config
scripts/                         build-web.js, generate-icon.js, dev-firebase-config.js, firebase-dev/ (placeholders)
tests/                           unit tests for cube.js and profile.js (npm test)
capacitor.config.json            app id, name, splash, plugin settings
ios/   android/                  the native projects (open these in Xcode / Android Studio)
```

## Requirements

- Node 22+ (`npm install` once)
- **iOS:** macOS + a current Xcode (built here with Xcode 27.2; minimum iOS 15) and an Apple Developer account
- **Android:** Android Studio, Java 21 or newer. Min Android 7.0 (API 24), target API 36.
  The Gradle wrapper is pinned to **9.1.0** (the Capacitor default, 8.14, cannot run on Java 25, which newer
  Android Studio versions bundle). If you ever reset it, Gradle fails with "Unsupported class file major version 69".

## Everyday workflow

```bash
npm install
npm test           # unit tests: cube engine + level / streak / daily rules
npm run serve      # quick look in a desktop browser at http://localhost:8080 (guest only)
npm run ios        # copies the game into the native project and opens Xcode
npm run android    # same, opens Android Studio
npm run sync       # only copy the latest code into both native projects (also regenerates ios/.../symlinks)
```

## How the game works

- **Controls:** swipe across the cube to turn a row or column (it follows your finger and snaps to the nearest quarter
  turn; a quick flick completes a short swipe). Swipe outside the cube to rotate the whole cube (not counted as a move).
  Undo, new puzzle, and a clock that starts with your first turn and stops in the background.
- **Sizes:** 2x2 to 5x5, each with its own saved game, plus a separate save for the daily challenge.
- **Settings:** turn speed and four colour themes (`THEMES` in `view.js`). Stats per size: best, average of 5 / 12.
- **Engine:** `cube.js` stores each piece as one of the 24 cube rotations with integer coordinates, so the state is exact
  and can never drift; `npm test` checks it with classic identities (e.g. `R U` has order 105).
- **Battery:** the 3D view only draws while something moves.

## How the player systems work

| | |
|---|---|
| **Guest** | Everything works with no account. Progress is stored on the device. |
| **XP per solve** | 2x2 = 10, 3x3 = 25, 4x4 = 60, 5x5 = 120 |
| **Daily challenge** | One 3x3 puzzle per calendar day, the same for everyone (25-move scramble generated from the date, no server needed). Completing it gives **100 XP**, plus **+10 XP for each streak day after the first** (capped at +90). It always runs as a 3x3, then your own cube size comes back. |
| **Streak** | Consecutive days with the daily done. It stays alive until the end of today. Finishing a puzzle just after midnight still counts for the day it was started. |
| **Level** | Level L needs `50 x (L-1) x L` total XP: 100, 300, 600, 1000 ... Titles: Novice, Twister (5), Cuber (10), Speedcuber (15), Master (25), Legend (40). |
| **Accounts** | Email + password, or phone number + SMS code. On first sign-in the guest's progress is **added** to the account (once). Signing out wipes the account's data from the device. |
| **Cloud save** | Firestore `users/<uid>`. Two devices on one account merge by taking the higher XP and the union of daily records (never double counts). |
| **Account deletion** | In-app (Profile > Delete account): removes the cloud save and the Firebase account. Required by Apple and Google. |

Change the numbers in `profile.js` (they are constants at the top) and `npm test` tells you what you broke.
Days use the device's local date, so a player can cheat a streak by changing the phone clock. There are no
leaderboards, so nothing is at stake; add server-side validation before you add any.

## Turn on accounts (Firebase)

Until you do this, the app runs as a **guest-only** game (the Profile sheet says sign-in isn't available).
Nothing else needs changing.

1. [Firebase console](https://console.firebase.google.com) > create a project.
2. **Authentication > Sign-in method:** enable **Email/Password** and **Phone**.
3. **Firestore Database:** create it (production mode), then deploy the rules in this repo:
   `npx firebase-tools login && npx firebase-tools deploy --only firestore:rules --project <your-project-id>`
4. **Android:** add an Android app with your package name, download `google-services.json` into `android/app/`.
   For phone sign-in also add your **SHA-1 and SHA-256** fingerprints (debug key, release key, and the Play App
   Signing key once you have it). Get them with `cd android && ./gradlew signingReport`.
5. **iOS:** add an iOS app with your bundle id, download `GoogleService-Info.plist`, and **drag it into the App target in
   Xcode** ("Add to targets: App"). For phone sign-in on iOS you must also:
   - Xcode > App target > Info > **URL Types** > add a URL Scheme equal to `REVERSED_CLIENT_ID` from that plist.
     **This is mandatory:** without it Firebase's phone sign-in crashes the app. The build detects a missing scheme and
     switches phone sign-in off (email keeps working) with a warning, so this can't ship broken by accident.
   - Add the *Push Notifications* capability and upload an APNs auth key under Firebase > Project settings > Cloud
     Messaging (Firebase uses silent push to verify real devices; see Firebase's "Phone Auth on iOS" guide).
6. `npm run sync`, build, and run on a real device. SMS delivery costs money beyond Firebase's free quota (check current
   pricing; it may require the Blaze plan).

The app id / bundle id in Firebase must match the ones in the app (see "Before the first store upload").

### Test accounts without a Firebase project (local emulator)

```bash
npm run dev:firebase-config          # drops PLACEHOLDER config files (project "demo-cubequest"); never overwrites real ones
npm run emulators                    # Auth + Firestore on localhost (needs Java 21+, downloads on first run;
                                     # if your default `java` is older, set JAVA_HOME to Android Studio's bundled JDK first)
CQ_EMULATOR=1 npm run sync           # points the app at the emulator (Android emulator: 10.0.2.2, iOS simulator: localhost)
```

On iOS also drag the placeholder plist into the App target. The emulator "sends" SMS codes through
`http://127.0.0.1:9099/emulator/v1/projects/demo-cubequest/verificationCodes`. **Never ship an emulator build:**
`build-web.js` ignores any `demo-*` project unless `CQ_EMULATOR=1`, and prints a warning.

## Before the FIRST store upload: set your app identity

The app id **cannot be changed after you publish**. It is currently the placeholder `com.cubequest.game`.
Pick yours (reverse-domain, e.g. `com.yourname.cubequest`) and change it in:

1. `capacitor.config.json` > `appId`
2. `android/app/build.gradle` > `namespace` and `applicationId`, and move
   `android/app/src/main/java/com/cubequest/game/` to match (+ the `package` line in `MainActivity.java`)
3. Xcode > target **App** > Signing & Capabilities > Bundle Identifier
4. The Firebase apps (step 4 and 5 above) must use the same ids.

Then `npm run sync`. Display name is "Cube Quest" (`capacitor.config.json`, `android/app/src/main/res/values/strings.xml`,
`ios/App/App/Info.plist`).

## Icon and splash

`npm run assets` regenerates every icon/splash size from `scripts/generate-icon.js`. To use your own artwork, replace the
PNGs in `assets/` (`icon-only.png` 1024², `icon-foreground.png`, `icon-background.png`, `splash.png` 2732²) and run
`npx capacitor-assets generate --ios --android`.

## Release: Google Play (Android)

1. Create a signing key **once** and back it up (if you lose it you cannot update the app):
   ```bash
   keytool -genkeypair -v -keystore ~/cubequest-release.jks -alias cubequest -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Create `android/keystore.properties` (git-ignored): `storeFile`, `storePassword`, `keyAlias`, `keyPassword`.
3. Build the bundle (use Android Studio's JDK):
   ```bash
   npm run sync && cd android && ./gradlew bundleRelease
   ```
   Upload `android/app/build/outputs/bundle/release/app-release.aab`. Increase `versionCode` for every update.

## Release: App Store (iOS)

1. `npm run ios`, target **App** > Signing & Capabilities > choose your Team (the Keychain entitlement is already in place).
2. Set **Version** / **Build** (increase Build for every upload).
3. *Any iOS Device (arm64)* > **Product > Archive** > **Distribute App > App Store Connect**.

## Store checklist

- **Privacy policy URL** (required by both stores). It must now say the app can collect: **email address or phone number,
  a user id, and gameplay progress (XP, streak, solve times)** for accounts, stored in Google Firebase, used only to keep your
  progress; guests send nothing. Declare the same in Play's **Data safety** form and Apple's **privacy labels**.
- **Account deletion:** Apple needs it in the app (done). Google Play also asks for a **web page or email** where a player can
  request deletion; add that URL in Play Console.
- Sign in with Apple is *not* required (you only offer email and phone). It becomes required if you add Google/Facebook login.
- Screenshots, descriptions, age rating. Avoid the trademarked word "Rubik's".

## Code ownership and licenses

All game code on this branch (engine, controls, screens, styles, icon artwork) was written for Cube Quest; nothing from
the original web version is used. The app uses the system font (no font files). Third-party code is open source and
credited in the app (Settings > Open-source licenses): three.js and Capacitor (MIT), Capacitor Firebase plugins and
Firebase SDKs (Apache 2.0), Material Design icons (Apache 2.0). If you add a library, add it to that screen (`ui.js`).
