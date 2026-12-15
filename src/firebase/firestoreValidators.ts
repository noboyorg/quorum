// Pure Firestore validation & sanitization helpers (zero CDN imports so Node tests run cleanly)

export const FIRESTORE_BLUEPRINT_LIMITS = {
  ID_MAX_LENGTH: 128,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
  DISPLAY_NAME_MIN_LENGTH: 1,
  DISPLAY_NAME_MAX_LENGTH: 64,
  SNAPSHOT_LABEL_MIN_LENGTH: 1,
  SNAPSHOT_LABEL_MAX_LENGTH: 80,
  SLA_MIN_MS: 250,
  SLA_MAX_MS: 2500,
  BALANCE_MIN_USD: -1000000,
  BALANCE_MAX_USD: 10000000,
  WIN_RATE_MIN_PCT: 0,
  WIN_RATE_MAX_PCT: 100,
  ALLOWED_THEMES: ['dark', 'light'] as const,
  ALLOWED_SNAPSHOT_STATUSES: ['active', 'pinned', 'archived'] as const,
} as const;

export interface OperatorProfileValidatorInput {
  uid: string;
  displayName: string;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  whaleAlertsEnabled: boolean;
  slaTargetMs: number;
  themeMode: 'dark' | 'light';
}

export interface PortfolioSnapshotValidatorInput {
  operatorId: string;
  label: string;
  balance: number;
  sessionPnl: number;
  winRatePct: number;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  status?: 'active' | 'pinned' | 'archived';
}

export function isValidFirestoreId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH &&
    FIRESTORE_BLUEPRINT_LIMITS.ID_REGEX.test(id)
  );
}

export function sanitizeOperatorProfileInput(
  input: OperatorProfileValidatorInput
): OperatorProfileValidatorInput {
  const cleanUid = input.uid.trim().slice(0, FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH);
  const rawName = (input.displayName || 'QUORUM Operator').trim();
  const cleanName =
    rawName.slice(0, FIRESTORE_BLUEPRINT_LIMITS.DISPLAY_NAME_MAX_LENGTH) || 'QUORUM Operator';
  const clampedSla = Math.max(
    FIRESTORE_BLUEPRINT_LIMITS.SLA_MIN_MS,
    Math.min(FIRESTORE_BLUEPRINT_LIMITS.SLA_MAX_MS, Math.round(Number(input.slaTargetMs) || 700))
  );
  const cleanTheme: 'dark' | 'light' = input.themeMode === 'light' ? 'light' : 'dark';

  return {
    uid: cleanUid,
    displayName: cleanName,
    councilEnabled: Boolean(input.councilEnabled),
    autoTradeEnabled: Boolean(input.autoTradeEnabled),
    whaleAlertsEnabled: Boolean(input.whaleAlertsEnabled),
    slaTargetMs: clampedSla,
    themeMode: cleanTheme,
  };
}

export function sanitizePortfolioSnapshotInput(
  input: PortfolioSnapshotValidatorInput
): Required<PortfolioSnapshotValidatorInput> {
  const cleanOperatorId = input.operatorId
    .trim()
    .slice(0, FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH);
  const rawLabel = (input.label || 'Kalshi Live Snapshot').trim();
  const cleanLabel =
    rawLabel.slice(0, FIRESTORE_BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LENGTH) ||
    'Kalshi Live Snapshot';
  const clampNum = (v: number, min: number, max: number) =>
    Number(Math.max(min, Math.min(max, Number.isFinite(v) ? v : 0)).toFixed(2));
  const status =
    input.status === 'pinned' || input.status === 'archived' ? input.status : 'active';

  return {
    operatorId: cleanOperatorId,
    label: cleanLabel,
    balance: clampNum(
      input.balance,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MIN_USD,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MAX_USD
    ),
    sessionPnl: clampNum(
      input.sessionPnl,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MIN_USD,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MAX_USD
    ),
    winRatePct: clampNum(
      input.winRatePct,
      FIRESTORE_BLUEPRINT_LIMITS.WIN_RATE_MIN_PCT,
      FIRESTORE_BLUEPRINT_LIMITS.WIN_RATE_MAX_PCT
    ),
    councilEnabled: Boolean(input.councilEnabled),
    autoTradeEnabled: Boolean(input.autoTradeEnabled),
    status,
  };
}
