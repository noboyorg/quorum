import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  QUORUM_ANDROID_APP_CONFIG,
  detectMobileInstallPlatform,
  resolveAndroidBottomNavTabs,
  resolveAndroidInstallButtonCopy,
  resolveOfflineBannerState,
  shouldHideInstallTrigger,
} from './androidPwaSupport';
import {
  buildAndroidProjectZipFromDirectory,
  buildZipBuffer,
  computeCrc32,
} from '../../server/androidProjectZip';

test('detectMobileInstallPlatform classifies Android native shell, standalone PWA, Android Chrome prompt, iOS, and desktop accurately', () => {
  assert.equal(
    detectMobileInstallPlatform({
      userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 QuorumAndroid/3.4.0',
      isStandalone: false,
      hasDeferredPrompt: false,
    }),
    'android-native-shell'
  );
  assert.equal(
    detectMobileInstallPlatform({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0',
      isStandalone: true,
      hasDeferredPrompt: false,
    }),
    'installed-standalone'
  );
  assert.equal(
    detectMobileInstallPlatform({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0',
      isStandalone: false,
      hasDeferredPrompt: true,
    }),
    'android-native-prompt'
  );
  assert.equal(
    detectMobileInstallPlatform({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1',
      isStandalone: false,
      hasDeferredPrompt: false,
    }),
    'ios-safari-guide'
  );
  assert.equal(
    detectMobileInstallPlatform({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0',
      isStandalone: false,
      hasDeferredPrompt: false,
    }),
    'desktop-android-hub'
  );
});

test('shouldHideInstallTrigger suppresses install prompts when already installed or inside native Android shell', () => {
  assert.equal(shouldHideInstallTrigger('installed-standalone'), true);
  assert.equal(shouldHideInstallTrigger('android-native-shell'), true);
  assert.equal(shouldHideInstallTrigger('android-native-prompt'), false);
  assert.equal(shouldHideInstallTrigger('desktop-android-hub'), false);
});

test('resolveAndroidInstallButtonCopy returns crisp download labels', () => {
  assert.deepEqual(resolveAndroidInstallButtonCopy('android-native-prompt'), {
    label: 'Install Android App',
    badge: '1-TAP',
  });
  assert.deepEqual(resolveAndroidInstallButtonCopy('desktop-android-hub'), {
    label: 'Download Android App',
    badge: 'ZIP',
  });
});

test('resolveAndroidBottomNavTabs returns 5 mode-appropriate mobile tabs ending in More drawer trigger', () => {
  for (const mode of ['beginner', 'medium', 'advanced'] as const) {
    const tabs = resolveAndroidBottomNavTabs(mode);
    assert.equal(tabs.length, 5);
    assert.equal(tabs[0].view, 'Dashboard');
    assert.equal(tabs[4].view, '__MENU__');
  }
});

test('resolveOfflineBannerState toggles cleanly between online and offline states', () => {
  assert.equal(resolveOfflineBannerState(true).visible, false);
  assert.equal(resolveOfflineBannerState(false).visible, true);
});

test('Android ZIP packager produces valid PKZIP archive with expected CRC-32 and confined project files', () => {
  assert.equal(computeCrc32(Buffer.from('123456789', 'utf8')), 0xcbf43926);

  const synthetic = buildZipBuffer([
    { name: 'hello.txt', data: Buffer.from('QUORUM', 'utf8') },
  ]);
  // PKZIP local file header signature 0x04034b50
  assert.equal(synthetic.readUInt32LE(0), 0x04034b50);

  const { buffer, fileCount } = buildAndroidProjectZipFromDirectory(
    path.resolve(process.cwd(), 'android'),
    'quorum-android'
  );
  assert.ok(fileCount >= 20, `Expected >=20 Android files, got ${fileCount}`);
  assert.equal(buffer.readUInt32LE(0), 0x04034b50);

  const staticZipPath = path.resolve(
    process.cwd(),
    'public',
    'downloads',
    QUORUM_ANDROID_APP_CONFIG.zipDownloadFilename
  );
  assert.ok(fs.existsSync(staticZipPath), 'Prebuilt Android ZIP missing in public/downloads/');
  assert.ok(fs.statSync(staticZipPath).size > 5000);
});
