export type ExperienceMode = 'beginner' | 'medium' | 'advanced';
export type TradingEnvironment = 'paper' | 'demo' | 'production';
export type SubscriptionTier = 'free' | 'pro' | 'quant' | 'desk';
export type BillingInterval = 'month' | 'year';
export type ActiveSeriesId = 'KXBTC15M' | 'KXETH15M' | 'KXSOL15M' | 'KXDOGE15M' | 'KXXRP15M';
export type ContractSide = 'YES' | 'NO';

export interface KalshiContract15M {
  series: ActiveSeriesId;
  ticker: string;                 // Dynamically generated current 15m window (NEVER 26OCT21/23/24)
  assetName: 'Bitcoin' | 'Ethereum' | 'Solana' | 'Dogecoin' | 'XRP';
  spotPrice: number;              // Real/synced spot USD price
  strikePrice: number;            // Active 15m strike price
  yesAskCents: number;            // Integer strictly clamped 1..99
  noAskCents: number;             // Integer strictly clamped 1..99 (yesAsk + noAsk >= 100)
  spreadCents: number;            // Integer >= 0
  pModelYesPct: number;           // 1.0..99.0
  recommendedSide: ContractSide;
  entryPriceCents: number;        // 1..99
  feeCentsPerContract: number;    // ceil(0.07 * p * (1 - p) * 100)
  netEdgeCents: number;           // (pModelSidePct - entryPriceCents) - feeCentsPerContract
  inPriceBand: boolean;           // entryPriceCents >= 25 && entryPriceCents <= 68
  qualified: boolean;             // inPriceBand && netEdgeCents >= 3.5 && spreadCents <= 3
  councilYesVotes: number;        // 0..6
  councilNoVotes: number;         // 0..6
  weightedScore: number;          // 0.0..6.5
  windowClosesAtIso: string;
  updatedAtMs: number;
}

export interface OpenPosition {
  id: string;
  ticker: string;
  series: ActiveSeriesId;
  side: ContractSide;
  quantity: number;               // Integer >= 1
  entryPriceCents: number;        // 1..99
  entryFeeDollars: number;
  costBasisDollars: number;       // (entryPriceCents / 100) * quantity + entryFeeDollars
  currentMarkCents: number;       // 1..99 (mean-reverting in Paper; live bid/mid in Demo/Prod)
  markValueDollars: number;       // (currentMarkCents / 100) * quantity
  unrealizedPnlDollars: number;   // markValueDollars - costBasisDollars
  environment: TradingEnvironment;
  openedAtIso: string;
}

export interface SettledTrade {
  id: string;
  ticker: string;
  series: ActiveSeriesId;
  side: ContractSide;
  quantity: number;
  entryPriceCents: number;        // 1..99
  feeDollars: number;
  outcome: 'WIN' | 'LOSS' | 'EARLY_TP';
  exitPriceCents: number;         // 100 on WIN, 0 on LOSS, 82..99 on EARLY_TP
  realizedPnlDollars: number;     // Strictly from shared calcBinarySettlementPnl()
  settledAtIso: string;
  strategyName: string;
  category: 'CRYPTO_15M' | 'WHALE_COPY' | 'MACRO';
}

export interface PortfolioLedgerState {
  environment: TradingEnvironment;
  cashDollars: number;            // Never < 0
  positionsBasisDollars: number;  // Sum of open positions costBasis
  positionsMarkDollars: number;   // Sum of open positions markValue
  equityDollars: number;          // Invariant: round2(cashDollars + positionsMarkDollars)
  hardFloorDollars: number;       // Canonical 0.50
  floorBufferDollars: number;     // Math.max(0, round2(equityDollars - hardFloorDollars))
  settledPnlDollars: number;      // Sum of settled trades realizedPnlDollars
  wins: number;
  losses: number;
  winRatePct: number;             // wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0
  openPositions: OpenPosition[];
  settledHistory: SettledTrade[];
  killSwitchActive: boolean;
  paused: boolean;
  lastSyncedAtIso: string;
}

export interface UserEntitlementDoc {
  uid: string;
  email: string;
  tier: SubscriptionTier;
  billingInterval: BillingInterval | null;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'none';
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEndIso: string | null;
  monthlyAiCreditsRemaining: number;
  topUpAiCreditsRemaining: number;
  voiceSpendTodayUsd: number;     // Hard fuse: 1.00 USD/day
  voiceSpendResetDateUtc: string; // YYYY-MM-DD
  isOwner: boolean;
  updatedAtIso: string;
}

export interface CertificateParseResult {
  hasCertificateExpiry: boolean;
  status: 'rsa_key_no_expiry' | 'valid' | 'expiring_soon' | 'expired' | 'invalid';
  validToIso?: string;
  daysRemaining?: number;
  shouldPulseAmber: boolean;      // True ONLY when status === 'expiring_soon' && daysRemaining < 3
}
