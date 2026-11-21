# Cube Quest — mobile (iOS & Android)

This branch (`mobile-version`) wraps the web game in native iOS and Android apps using
[Capacitor](https://capacitorjs.com). The game code (`index.html`, `main.js`, `style.css`) is the
same code as the web version; `main` is untouched.

```
index.html  main.js  style.css   the game (web)
mobile.js   mobile.css           native glue: back button, pause timer in background, safe areas
scripts/build-web.js             copies the game into www/ (what the apps bundle)
scripts/generate-icon.js         draws the app icon + splash artwork into assets/
capacitor.config.json            app id, name, splash/system-bar settings
ios/   android/                  the native projects (open these in Xcode / Android Studio)
```

The game is fully offline (three.js is bundled, no network, no permissions requested).

## Requirements

- Node 22+ (`npm install` once)
- **iOS:** macOS + a current Xcode (built and tested here with Xcode 27.2; minimum iOS 15) and an Apple Developer account for the App Store
- **Android:** Android Studio, and Java 21 or newer (Capacitor 8 needs it; Android Studio's bundled JDK works). Min Android 7.0 (API 24)

## Everyday workflow

```bash
npm install
npm run ios        # copies the game into the native project and opens Xcode
npm run android    # same, opens Android Studio
npm run sync       # only copy the latest game code into both native projects
```

After editing `index.html` / `main.js` / `style.css` / `mobile.*`, run `npm run sync` and press Run
in Xcode / Android Studio. `npm run serve` previews the game in a desktop browser at
http://localhost:8080.

## Before the FIRST store upload — set your app identity

The app id **cannot be changed after you publish**. It is currently the placeholder
`com.cubequest.game`. Pick yours (reverse-domain, e.g. `com.yourname.cubequest`) and change it in:

1. `capacitor.config.json` → `appId`
2. `android/app/build.gradle` → `namespace` and `applicationId`, and move
   `android/app/src/main/java/com/cubequest/game/` to match the new package (+ the `package` line in `MainActivity.java`)
3. Xcode → target **App** → *Signing & Capabilities* → Bundle Identifier

Then `npm run sync`. The display name is "Cube Quest" (`capacitor.config.json`, `android/app/src/main/res/values/strings.xml`, `ios/App/App/Info.plist`).

## Icon and splash

`npm run assets` regenerates every icon/splash size for both platforms from the artwork drawn in
`scripts/generate-icon.js`. To use your own artwork instead, replace the PNGs in `assets/`
(`icon-only.png` 1024², `icon-foreground.png`, `icon-background.png`, `splash.png` 2732²) and run
`npx capacitor-assets generate --ios --android`.

## Release: Google Play (Android)

1. Create a signing key **once** and back it up somewhere safe (if you lose it you cannot update the app):
   ```bash
   keytool -genkeypair -v -keystore ~/cubequest-release.jks -alias cubequest \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Create `android/keystore.properties` (git-ignored):
   ```
   storeFile=/Users/you/cubequest-release.jks
   storePassword=...
   keyAlias=cubequest
   keyPassword=...
   ```
3. Build the bundle:
   ```bash
   npm run sync
   cd android
   JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew bundleRelease
   ```
   Upload `android/app/build/outputs/bundle/release/app-release.aab` in Play Console.
   (Opting in to Play App Signing, which Google asks for, is recommended.)
4. For every update, increase `versionCode` (and `versionName`) in `android/app/build.gradle`.

Target API is 36, which satisfies Google Play's current requirement.

## Release: App Store (iOS)

1. `npm run ios`, select the **App** target → *Signing & Capabilities* → choose your Team.
2. Set **Version** / **Build** (General tab); increase Build for every upload.
3. Choose *Any iOS Device (arm64)* → **Product ▸ Archive** → **Distribute App ▸ App Store Connect**.
4. Finish the listing in App Store Connect (screenshots, description, age rating, privacy).

`ITSAppUsesNonExemptEncryption` is already set to `false` (the game uses no encryption), so
there is no export-compliance question on each upload.

## Store listing checklist

- **Privacy policy URL** — required by both stores even for apps that collect nothing. The game
  collects no data and uses no network; state is stored only on the device (`localStorage`).
  Declare "no data collected" in Play's Data safety form and App Store privacy labels.
- Screenshots (phone + tablet sizes), short/long description, age-rating questionnaire.
- Avoid the trademarked word "Rubik's" in the name/description.
- Check you have the right to publish the game code and assets. three.js is MIT; the embedded
  Bungee font is SIL OFL — keep their notices if you redistribute.

## Notes on changes to the game code (vs. `main`)

- `main.js`: `window.gameVersion` → `window.version`. The storage code read an undefined variable, so
  saved games and preferences were wiped on every second launch.
- `main.js`: `Tween` re-applies final values after a slow frame. Previously a long frame could leave a
  button/text at a negative opacity (invisible) — it happened on a slow emulator and would on low-end phones.
- `main.js`: added `Game.pause()/resume()` (stop the timer while the app is in the background) and
  `Game.back()` (Android back button navigates menus; exits only from the main menu).
- `mobile.js` keeps the WebGL canvas in sync with its container (safe-area insets arrive after launch).
