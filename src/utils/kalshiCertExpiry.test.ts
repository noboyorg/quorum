import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS,
  KALSHI_CERT_WARNING_WINDOW_DAYS,
  addDaysToUtcDateString,
  buildCertBadgeGlowPulseConfig,
  computeCertCountdownProgress,
  evaluateKalshiCertExpiry,
  extractCertExpiryFromPem,
  formatCertCountdownTimer,
  formatUtcDateInput,
  hasX509CertificatePemBlock,
  inspectPemCertificateExpiry,
  parseCertExpiryDate,
} from './kalshiCertExpiry';

function encodeDerLen(len: number): number[] {
  if (len < 128) return [len];
  if (len < 256) return [0x81, len];
  return [0x82, (len >> 8) & 0xff, len & 0xff];
}

function derTlv(tag: number, content: number[]): number[] {
  return [tag, ...encodeDerLen(content.length), ...content];
}

function asciiBytes(str: string): number[] {
  return Array.from(str).map((ch) => ch.charCodeAt(0));
}

/**
 * Builds a minimal valid DER-encoded X.509 v3 certificate structure containing
 * the specified notBefore and notAfter ASN.1 time encodings for parser testing.
 */
function buildSyntheticX509CertPem(params: {
  notBeforeTag: 0x17 | 0x18;
  notBeforeStr: string;
  notAfterTag: 0x17 | 0x18;
  notAfterStr: string;
}): string {
  const version = derTlv(0xa0, derTlv(0x02, [0x02])); // v3
  const serial = derTlv(0x02, [0x01]);
  const sigAlg = derTlv(0x30, [0x05, 0x00]);
  const issuer = derTlv(0x30, []);
  const validity = derTlv(0x30, [
    ...derTlv(params.notBeforeTag, asciiBytes(params.notBeforeStr)),
    ...derTlv(params.notAfterTag, asciiBytes(params.notAfterStr)),
  ]);
  const subject = derTlv(0x30, []);
  const tbs = derTlv(0x30, [
    ...version,
    ...serial,
    ...sigAlg,
    ...issuer,
    ...validity,
    ...subject,
  ]);
  const cert = derTlv(0x30, [...tbs, ...sigAlg, ...derTlv(0x03, [0x00])]);
  const b64 = Buffer.from(cert).toString('base64');
  return `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----`;
}

test('evaluateKalshiCertExpiry triggers 7-day warning badge at exact 7-day boundary and clears beyond 7 days', () => {
  const now = new Date('2026-12-09T12:00:00.000Z');
  assert.equal(KALSHI_CERT_WARNING_WINDOW_DAYS, 7);

  // Exactly 7 days remaining -> expiring_soon warning badge active
  const exact7d = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-16T12:00:00.000Z',
    now,
  });
  assert.equal(exact7d.severity, 'expiring_soon');
  assert.equal(exact7d.showWarningBadge, true);
  assert.equal(exact7d.daysRemaining, 7);
  assert.equal(exact7d.badgeLabel, 'RSA-PSS Cert Expires in 7d');

  // 7 days + 1 second remaining -> valid, no warning badge
  const justOver7d = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-16T12:00:01.000Z',
    now,
  });
  assert.equal(justOver7d.severity, 'valid');
  assert.equal(justOver7d.showWarningBadge, false);

  // 5 days remaining -> expiring_soon
  const fiveDays = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-14T12:00:00.000Z',
    now,
  });
  assert.equal(fiveDays.severity, 'expiring_soon');
  assert.equal(fiveDays.showWarningBadge, true);
  assert.equal(fiveDays.badgeLabel, 'RSA-PSS Cert Expires in 5d');

  // Under 24h remaining -> displays hours and triggers urgent <3d amber pulse
  const twelveHours = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-10T00:00:00.000Z',
    now,
  });
  assert.equal(twelveHours.severity, 'expiring_soon');
  assert.equal(twelveHours.showWarningBadge, true);
  assert.equal(twelveHours.shouldPulseAmberGlow, true);
  assert.equal(twelveHours.badgeLabel, 'RSA-PSS Cert Expires in 12h');
});

test('shouldPulseAmberGlow activates strictly when fewer than 3 days remain and respects reduced motion', () => {
  const now = new Date('2026-12-09T12:00:00.000Z');
  assert.equal(KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS, 3);

  // Exactly 3 days remaining -> warning badge shown, no urgent <3d pulse yet
  const exact3d = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-12T12:00:00.000Z',
    now,
  });
  assert.equal(exact3d.showWarningBadge, true);
  assert.equal(exact3d.shouldPulseAmberGlow, false);

  // 2d 23h 59m 59s remaining -> strictly fewer than 3 days -> amber pulse active
  const justUnder3d = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-12T11:59:59.000Z',
    now,
  });
  assert.equal(justUnder3d.severity, 'expiring_soon');
  assert.equal(justUnder3d.showWarningBadge, true);
  assert.equal(justUnder3d.shouldPulseAmberGlow, true);

  // 2 days remaining -> amber pulse active
  const twoDays = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-11T12:00:00.000Z',
    now,
  });
  assert.equal(twoDays.shouldPulseAmberGlow, true);

  // 5 days remaining -> steady amber warning without pulse
  const fiveDays = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-14T12:00:00.000Z',
    now,
  });
  assert.equal(fiveDays.showWarningBadge, true);
  assert.equal(fiveDays.shouldPulseAmberGlow, false);

  // Expired -> crimson alert, not amber pulse
  const expired = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-08T12:00:00.000Z',
    now,
  });
  assert.equal(expired.shouldPulseAmberGlow, false);

  // Motion config verifies infinite pulsation when urgent & full motion, disabled under reduced motion
  const pulsingCfg = buildCertBadgeGlowPulseConfig(true, false);
  assert.equal(pulsingCfg.active, true);
  assert.equal(pulsingCfg.transition.repeat, Infinity);
  assert.ok(Array.isArray(pulsingCfg.animate.opacity));
  assert.ok(Array.isArray(pulsingCfg.animate.scale));

  const reducedCfg = buildCertBadgeGlowPulseConfig(true, true);
  assert.equal(reducedCfg.active, false);
  assert.equal(reducedCfg.transition.repeat, undefined);

  const idleCfg = buildCertBadgeGlowPulseConfig(false, false);
  assert.equal(idleCfg.active, false);
});

test('evaluateKalshiCertExpiry flags expired certificates and handles unset or invalid inputs gracefully', () => {
  const now = new Date('2026-12-09T12:00:00.000Z');

  const justExpired = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-09T11:00:00.000Z',
    now,
  });
  assert.equal(justExpired.severity, 'expired');
  assert.equal(justExpired.showWarningBadge, true);
  assert.equal(justExpired.badgeLabel, 'RSA-PSS Cert Expired');

  const expired3dAgo = evaluateKalshiCertExpiry({
    expiresAt: '2026-12-06T12:00:00.000Z',
    now,
  });
  assert.equal(expired3dAgo.severity, 'expired');
  assert.equal(expired3dAgo.showWarningBadge, true);
  assert.equal(expired3dAgo.badgeLabel, 'RSA-PSS Cert Expired 3d ago');

  const unset = evaluateKalshiCertExpiry({ expiresAt: null, now });
  assert.equal(unset.severity, 'unset');
  assert.equal(unset.showWarningBadge, false);

  const malformed = evaluateKalshiCertExpiry({ expiresAt: 'not-a-date', now });
  assert.equal(malformed.severity, 'unset');
  assert.equal(malformed.showWarningBadge, false);
});

test('parseCertExpiryDate and date string helpers handle YYYY-MM-DD and +90d rotation cleanly', () => {
  const base = new Date('2026-12-09T12:00:00.000Z');
  assert.equal(formatUtcDateInput(base), '2026-12-09');
  assert.equal(addDaysToUtcDateString(5, base), '2026-12-14');
  assert.equal(addDaysToUtcDateString(90, base), '2027-03-09');

  const parsed = parseCertExpiryDate('2026-12-14');
  assert.ok(parsed);
  assert.equal(parsed.toISOString(), '2026-12-14T23:59:59.999Z');
  assert.equal(parseCertExpiryDate('2026-02-30'), null);
});

test('extractCertExpiryFromPem extracts X.509 UTCTime, GeneralizedTime, and metadata header dates', () => {
  const utcCertPem = buildSyntheticX509CertPem({
    notBeforeTag: 0x17,
    notBeforeStr: '260101000000Z',
    notAfterTag: 0x17,
    notAfterStr: '261215235959Z',
  });
  assert.equal(extractCertExpiryFromPem(utcCertPem), '2026-12-15T23:59:59.000Z');

  const genCertPem = buildSyntheticX509CertPem({
    notBeforeTag: 0x18,
    notBeforeStr: '20260101000000Z',
    notAfterTag: 0x18,
    notAfterStr: '20510615120000Z',
  });
  assert.equal(extractCertExpiryFromPem(genCertPem), '2051-06-15T12:00:00.000Z');

  const metaCommentPem = [
    '# Kalshi RSA-PSS Key',
    '# Expires: 2026-12-14',
    '-----BEGIN PRIVATE KEY-----',
    'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC=',
    '-----END PRIVATE KEY-----',
  ].join('\n');
  assert.equal(extractCertExpiryFromPem(metaCommentPem), '2026-12-14T23:59:59.999Z');

  const plainKeyPem = [
    '-----BEGIN PRIVATE KEY-----',
    'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC=',
    '-----END PRIVATE KEY-----',
  ].join('\n');
  assert.equal(extractCertExpiryFromPem(plainKeyPem), null);
});

test('inspectPemCertificateExpiry guards standard Kalshi PKCS#1/PKCS#8 RSA keys and evaluates >30d, <3d pulsing, and expired X.509 certs', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');

  // (a1) Standard Kalshi PKCS#1 RSA private key (no X.509 certificate block)
  const pkcs1Key = [
    '-----BEGIN RSA PRIVATE KEY-----',
    'MIIEowIBAAKCAQEAn0fakeStandardKalshiPkcs1RsaKeyMaterialOnlyNoCert0123456789',
    '-----END RSA PRIVATE KEY-----',
  ].join('\n');
  assert.equal(hasX509CertificatePemBlock(pkcs1Key), false);
  const pkcs1Res = inspectPemCertificateExpiry(pkcs1Key, { now });
  assert.equal(pkcs1Res.hasCertificateExpiry, false);
  assert.equal(pkcs1Res.status, 'rsa_key_no_expiry');
  assert.equal(pkcs1Res.expiresAtIso, null);
  assert.equal(pkcs1Res.validTo, null);
  assert.equal(pkcs1Res.evaluation.showWarningBadge, false);
  assert.equal(pkcs1Res.evaluation.shouldPulseAmberGlow, false);

  // (a2) Standard Kalshi PKCS#8 RSA private key (no X.509 certificate block)
  const pkcs8Key = [
    '-----BEGIN PRIVATE KEY-----',
    'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCN0fakePkcs8RsaKeyOnly',
    '-----END PRIVATE KEY-----',
  ].join('\n');
  assert.equal(hasX509CertificatePemBlock(pkcs8Key), false);
  const pkcs8Res = inspectPemCertificateExpiry(pkcs8Key, { now });
  assert.equal(pkcs8Res.hasCertificateExpiry, false);
  assert.equal(pkcs8Res.status, 'rsa_key_no_expiry');
  assert.equal(pkcs8Res.expiresAtIso, null);
  assert.equal(pkcs8Res.evaluation.showWarningBadge, false);
  assert.equal(pkcs8Res.evaluation.shouldPulseAmberGlow, false);

  // (b) Valid X.509 cert > 30d (45 days remaining: Jan 24, 2027)
  const validCert45d = buildSyntheticX509CertPem({
    notBeforeTag: 0x17,
    notBeforeStr: '260101000000Z',
    notAfterTag: 0x17,
    notAfterStr: '270124120000Z',
  });
  assert.equal(hasX509CertificatePemBlock(validCert45d), true);
  const validRes = inspectPemCertificateExpiry(validCert45d, { now });
  assert.equal(validRes.hasCertificateExpiry, true);
  assert.equal(validRes.status, 'valid');
  assert.equal(validRes.validTo, '2027-01-24T12:00:00.000Z');
  assert.equal(validRes.evaluation.showWarningBadge, false);
  assert.equal(validRes.evaluation.shouldPulseAmberGlow, false);
  assert.ok((validRes.evaluation.daysRemaining ?? 0) > 30);

  // (c) X.509 cert < 3d (2 days remaining: Dec 12, 2026) -> triggers pulsating amber glow
  const urgentCert2d = buildSyntheticX509CertPem({
    notBeforeTag: 0x17,
    notBeforeStr: '260101000000Z',
    notAfterTag: 0x17,
    notAfterStr: '261212100000Z',
  });
  const urgentRes = inspectPemCertificateExpiry(urgentCert2d, { now });
  assert.equal(urgentRes.hasCertificateExpiry, true);
  assert.equal(urgentRes.status, 'expiring_soon');
  assert.equal(urgentRes.evaluation.showWarningBadge, true);
  assert.equal(urgentRes.evaluation.shouldPulseAmberGlow, true);

  // (d) Expired X.509 cert (Dec 05, 2026)
  const expiredCert = buildSyntheticX509CertPem({
    notBeforeTag: 0x17,
    notBeforeStr: '260101000000Z',
    notAfterTag: 0x17,
    notAfterStr: '261205120000Z',
  });
  const expiredRes = inspectPemCertificateExpiry(expiredCert, { now });
  assert.equal(expiredRes.hasCertificateExpiry, true);
  assert.equal(expiredRes.status, 'expired');
  assert.equal(expiredRes.evaluation.showWarningBadge, true);
  assert.equal(expiredRes.evaluation.shouldPulseAmberGlow, false);

  // Corrupt certificate block never throws or produces Invalid Date
  const corruptCert = '-----BEGIN CERTIFICATE-----\nNOT_VALID_DER_BYTES\n-----END CERTIFICATE-----';
  const corruptRes = inspectPemCertificateExpiry(corruptCert, { now });
  assert.equal(corruptRes.hasCertificateExpiry, false);
  assert.equal(corruptRes.status, 'invalid_certificate');
  assert.equal(corruptRes.expiresAtIso, null);
  assert.equal(corruptRes.evaluation.showWarningBadge, false);
});

test('computeCertCountdownProgress and formatCertCountdownTimer compute exact 7-day window ratios and urgent states', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');

  // 7 days remaining -> 100% remaining, not urgent
  const eval7d = evaluateKalshiCertExpiry({ expiresAt: '2026-12-17T12:00:00.000Z', now });
  const prog7d = computeCertCountdownProgress(eval7d, now.getTime());
  assert.equal(prog7d.remainingPct, 100);
  assert.equal(prog7d.elapsedPct, 0);
  assert.equal(prog7d.isUrgent, false);
  assert.equal(prog7d.isExpired, false);
  assert.equal(prog7d.liveTimerLabel, '7d 00h 00m 00s');

  // 2d 03h 15m 08s remaining -> urgent (<3d), ~30.5% remaining
  const evalUrgent = evaluateKalshiCertExpiry({ expiresAt: '2026-12-12T15:15:08.000Z', now });
  const progUrgent = computeCertCountdownProgress(evalUrgent, now.getTime());
  assert.equal(progUrgent.isUrgent, true);
  assert.equal(progUrgent.days, 2);
  assert.equal(progUrgent.hours, 3);
  assert.equal(progUrgent.minutes, 15);
  assert.equal(progUrgent.seconds, 8);
  assert.equal(progUrgent.liveTimerLabel, '2d 03h 15m 08s');
  assert.ok(progUrgent.remainingPct > 28 && progUrgent.remainingPct < 33);

  // Sub-24h formatting drops day prefix cleanly
  assert.equal(formatCertCountdownTimer(14 * 3600 * 1000 + 8 * 60 * 1000 + 42 * 1000), '14h 08m 42s');

  // Expired -> 0% remaining, overdue label
  const evalExpired = evaluateKalshiCertExpiry({ expiresAt: '2026-12-09T12:00:00.000Z', now });
  const progExpired = computeCertCountdownProgress(evalExpired, now.getTime());
  assert.equal(progExpired.remainingPct, 0);
  assert.equal(progExpired.isExpired, true);
  assert.equal(progExpired.isUrgent, false);
  assert.equal(progExpired.liveTimerLabel, '00h 00m 00s · EXPIRED');
});

