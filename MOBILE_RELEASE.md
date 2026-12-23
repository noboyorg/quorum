# QUORUM Mobile Release Guide (Android First, Then iOS)

Step-by-step instructions to ship **QUORUM v3.4** **Google Play Store first** (`.aab`, primary release path), followed by the **Apple App Store** (`.ipa`, Step 2).

> **Package / Bundle ID Alignment — All Aligned to `com.quorum.terminal`**
>
> All repository configs are now aligned to **`com.quorum.terminal`**:
> - `android/app/build.gradle.kts` (`applicationId = "com.quorum.terminal"`, `namespace = "com.quorum.terminal"`, `compileSdk = 35`, `minSdk = 26`, `targetSdk = 35`, `versionCode = 30400`, `versionName = "3.4.0"`)
> - `capacitor.config.ts` (`appId: 'com.quorum.terminal'`, `appName: 'QUORUM'`, `webDir: 'dist'`)
> - `public/manifest.json` (`related_applications`)
> - `public/.well-known/assetlinks.json`
>
> **Reminders before upload:**
> - Google Play permanently locks an app's `applicationId` (`com.quorum.terminal`) after the first upload.
> - Replace the placeholder all-zero SHA-256 fingerprint in `public/.well-known/assetlinks.json` with your **Google Play App Signing** SHA-256 after enabling Play App Signing in Play Console.
> - Do **not** run `npx cap add android` while the standalone Kotlin `android/` directory is still in place unless you move/back it up first.

---

## 0. Pre-Release Web Build & Verification

Run from the repository root before syncing either mobile platform:

```bash
npm ci
npm run lint
npm test
npm run build
```

Verify before packaging:
- `dist/` is freshly built and contains `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, and `manifest.json`.
- `vite.config.ts` strips `console`/`debugger` and comments in production (`esbuild: { drop: ['console', 'debugger'], legalComments: 'none' }`), sets `sourcemap: false`, and keeps `/api/*` as **`NetworkOnly`** in Workbox.
- `capacitor.config.ts` does **not** set a temporary `server.url` pointing at `localhost` or a dev LAN IP.
- Never bundle API keys, Kalshi RSA-PSS private keys, or Stripe secrets into `dist/`.

---

## 1. Step 1 (Primary) — Google Play Store (`com.quorum.terminal`)

End-to-end Play-Store-first rollout sequence:
1. Export / open the standalone Google AI Studio Kotlin project (`android/`).
2. Generate your upload keystore, configure release signing, and build a signed `.aab`.
3. Upload `app-release.aab` to **Google Play Console** (Internal testing → Production) and copy the Play App Signing SHA-256 into `public/.well-known/assetlinks.json`.
4. Once the listing is live, set `VITE_PLAY_STORE_URL="https://play.google.com/store/apps/details?id=com.quorum.terminal"` in your production environment.
5. **Republish `quorums.ai.studio`** so the web app's **Download App** modal opens the live Play Store listing directly on Android.

### Prerequisites
- **JDK 17** (`java -version`)
- **Android Studio** (Ladybug or newer) with **Android SDK 35** and Build-Tools installed
- **Google Play Console** developer account

### Path A (Primary) — Standalone Google AI Studio Kotlin Android Project (`android/`)

The repo already includes a ready-to-build Kotlin Android Studio project (`android/README.md`) with `applicationId = "com.quorum.terminal"` targeting `https://quorums.ai.studio/` with Material 3 dark theme, Android 12+ SplashScreen, WebGL/audio hardware acceleration, Chrome Custom Tabs for Stripe/OAuth, scoped `RECORD_AUDIO` mic bridge for Gemini Live Voice, haptics, and App Links:

```bash
cd android

# Debug APK for device/emulator testing (macOS/Linux)
./gradlew assembleDebug

# Debug APK (Windows PowerShell)
.\gradlew.bat assembleDebug
```

### Path B (Optional) — Capacitor Bundled Build (`com.quorum.terminal`)

If you later want to ship bundled `dist/` web assets with Capacitor instead of the standalone Kotlin WebView wrapper, back up/move the existing `android/` folder first:

```bash
# 1. Preserve the existing standalone Kotlin WebView wrapper
mv android android-native-wrapper

# 2. Install Capacitor core, CLI, and Android platform
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli

# 3. Build web bundle and scaffold Capacitor Android project from capacitor.config.ts
npm run build
npx cap add android
npx cap sync android
```

Optional plugins matching `capacitor.config.ts`:

```bash
npm install @capacitor/splash-screen @capacitor/status-bar
npx cap sync android
```

*(Note: when shipping bundled assets offline, ensure API requests target your HTTPS production backend base URL and CORS is configured — `/api/*` relative paths only resolve against a server origin unless proxied or configured with `VITE_*` API origin.)*

### Generate & Protect Your Upload Keystore

Create a release upload keystore **once** and store it outside the repository (never commit `.jks`/`.keystore` files or passwords):

```bash
keytool -genkeypair -v \
  -keystore ~/keystores/quorum-upload.keystore \
  -alias quorum-upload \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Extract the SHA-256 fingerprint for `public/.well-known/assetlinks.json`:

```bash
keytool -list -v \
  -keystore ~/keystores/quorum-upload.keystore \
  -alias quorum-upload | grep SHA256
```

> **Action required before launch:** `public/.well-known/assetlinks.json` currently contains a placeholder all-zero SHA-256 fingerprint. Replace it with your **Google Play App Signing** SHA-256 fingerprint (Play Console → Setup → App integrity → App signing key certificate) once enrolled so Android App Links auto-verify.

### Configure Release Signing in Gradle

Create an untracked `android/keystore.properties` (keep it in `.gitignore`):

```properties
storeFile=/absolute/path/to/quorum-upload.keystore
storePassword=REPLACE_WITH_STORE_PASSWORD
keyAlias=quorum-upload
keyPassword=REPLACE_WITH_KEY_PASSWORD
```

Load it in `android/app/build.gradle.kts` (or sign via Android Studio → **Build → Generate Signed App Bundle / APK**):

```kotlin
import java.util.Properties

val keystoreProperties = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use(::load)
}

android {
    signingConfigs {
        create("release") {
            if (keystoreProperties.isNotEmpty()) {
                storeFile = file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
        }
    }
}
```

### Build the Signed `.aab`

```bash
# From repo root, after any web change (Capacitor path only):
npm run build && npx cap sync android

# Build signed Play Store App Bundle (macOS/Linux)
cd android
./gradlew bundleRelease

# Build signed Play Store App Bundle (Windows PowerShell)
cd android
.\gradlew.bat bundleRelease
```

Output artifact:
- `android/app/build/outputs/bundle/release/app-release.aab`

Quick verification:

```bash
jarsigner -verify -verbose -certs android/app/build/outputs/bundle/release/app-release.aab
```

### Google Play Console Checklist
- Increment `versionCode` (currently `30400`) and `versionName` (`3.4.0`) for every upload.
- Upload `app-release.aab` to **Internal testing** first, then promote to Closed/Open/Production.
- Enable **Play App Signing** and copy the Play App Signing SHA-256 into `public/.well-known/assetlinks.json`.
- Complete **App content** forms: Privacy Policy URL, Data Safety (auth/email/audio/non-custodial broker connection), Financial Features declaration (paper simulator + user-connected third-party exchange API), and Content Rating.
- Set `VITE_PLAY_STORE_URL` (e.g. `https://play.google.com/store/apps/details?id=com.quorum.terminal`) in your production environment once the listing is live, then **republish `quorums.ai.studio`** so the app's **Download App** modal opens Google Play directly on Android.

---

## 2. Step 2 — Apple App Store (`.ipa`, iOS)

### Prerequisites
- **macOS** with **Xcode 16+** and Command Line Tools (`xcode-select --install`)
- **CocoaPods** (`brew install cocoapods` or `sudo gem install cocoapods`)
- Active **Apple Developer Program** membership ($99/year)

### Scaffold & Sync Capacitor iOS

```bash
# 1. Install Capacitor core, CLI, and iOS platform (if not already installed)
npm install @capacitor/core @capacitor/ios
npm install -D @capacitor/cli

# Optional plugins matching capacitor.config.ts
npm install @capacitor/splash-screen @capacitor/status-bar

# 2. Build production web assets and create ios/ project (first time only)
npm run build
npx cap add ios

# 3. Sync dist/ and config into Xcode project (run after every web build)
npx cap sync ios

# 4. Open workspace in Xcode
npx cap open ios
```

### Configure Signing, Capabilities & Icons in Xcode
1. Select the **App** target → **Signing & Capabilities**.
2. Check **Automatically manage signing**, choose your **Team**, and verify **Bundle Identifier** is `com.quorum.terminal` (must match `capacitor.config.ts`).
3. Verify **Display Name** is `QUORUM`, **Version** is `3.4.0`, and **Build** increments on every upload.
4. Set App Icon (`AppIcon` asset catalog, 1024×1024 opaque PNG with no alpha) and dark launch background (`#050807`).
5. In `ios/App/App/Info.plist`:
   - Add `NSMicrophoneUsageDescription` if Gemini Live Voice is enabled.
   - Confirm `ITSAppUsesNonExemptEncryption` (`false` if only standard HTTPS/TLS is used).

### Archive & Upload `.ipa` via Xcode GUI
1. Select target device **Any iOS Device (arm64)**.
2. Click **Product → Archive**.
3. When **Organizer** opens, select the archive → **Distribute App**.
4. Choose **App Store Connect → Upload** (or **Custom → Release Testing / Export** to save a local `.ipa`).
5. Keep **Manage Version and Build Number** and **Upload your app's symbols** enabled, then upload.

### CLI Archive & Export Alternative (CI / Automation)

```bash
xcodebuild -workspace ios/App/App.xcworkspace \
  -scheme App \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath build/QUORUM.xcarchive \
  archive

xcodebuild -exportArchive \
  -archivePath build/QUORUM.xcarchive \
  -exportPath build/ipa \
  -exportOptionsPlist ios/ExportOptions.plist
```

*(Create `ios/ExportOptions.plist` with `<key>method</key><string>app-store-connect</string>` and your `<key>teamID</key>`.)*

Output artifact:
- `build/ipa/App.ipa`

### App Store Connect Checklist
- Wait for build processing, then distribute via **TestFlight** to verify `100dvh` safe areas, Dynamic Island/home indicator insets, WebGL 3D Council performance, and keyboard avoidance on a physical iPhone.
- Complete **App Privacy** nutrition labels and link your live Privacy Policy / Terms URLs.
- Include clear **App Review Notes**: explain Paper Simulator works with zero account, Live Trading connects only to the user's own Kalshi API credentials signed server-side, and clarify subscription billing flow (Guideline 3.1.1 compliance if external checkout exists).
- Set `VITE_APP_STORE_URL` in your production web build once the App Store listing is approved so the **Download App** modal opens the App Store directly on iOS.
