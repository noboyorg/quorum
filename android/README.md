# QUORUM for Android (`com.quorum.terminal`)

Native Kotlin Android Studio project for **QUORUM – Autonomous Kalshi 15m Quant Terminal** (`https://quorums.ai.studio/`).

## Quick Start (Build APK or Play Store AAB)

1. Unzip `quorum-android-v3.4.0.zip`.
2. Open the extracted `quorum-android/` folder in **Android Studio** (Ladybug or newer, JDK 17, Android SDK 35).
3. Click **Run** to install directly on a connected Android phone or emulator, OR build from terminal:

```bash
# Build Debug APK
./gradlew assembleDebug

# Build Play Store Release Bundle (.aab)
./gradlew bundleRelease
```

## Included Features
- **Android 8.0 – Android 15 (API 26–35)** with Material 3 dark theme (`#0D0D0C`) and Android 12+ SplashScreen.
- **Hardware-Accelerated WebGL & Audio** for 3D Council, Spaceship, and Planets rooms.
- **Native Runtime Microphone Bridge** (`RECORD_AUDIO`) scoped strictly to `quorums.ai.studio` for Gemini 4 Live Voice.
- **Native Android Haptics** (`window.QuorumAndroid.triggerHaptic`) and home-screen shortcuts.
- **Chrome Custom Tabs** handoff for external Stripe Checkout, OAuth, and Kalshi referral links.
- **Verified App Links** paired with `https://quorums.ai.studio/.well-known/assetlinks.json`.
