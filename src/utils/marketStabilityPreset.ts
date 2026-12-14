import type { HubMode } from '../simulation/engine';
import type {
  PhysicsForceFieldMode,
  PhysicsGravityPresetId,
  PhysicsMaterialPresetId,
} from '../physics/physicsWorld';

export type MarketStabilityRegimeId = 'bullish_stable' | 'bearish_volatile';

export interface MarketStabilityPresetSpec {
  id: MarketStabilityRegimeId;
  label: 'Bullish Stable' | 'Bearish Volatile';
  shortBadge: string;
  summary: string;
  gravityPresetId: PhysicsGravityPresetId;
  materialPresetId: PhysicsMaterialPresetId;
  linearDamping: number;
  angularDamping: number;
  toneMappingExposure: number;
  forceFieldMode: PhysicsForceFieldMode;
  forceStrength: number;
  forceRadius: number;
  orbitalSpeedMultiplier: number;
  particleSize: number;
  particleOpacity: number;
  shockwaveRgb: [number, number, number];
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  pulseColor: number;
  pulseBaseIntensity: number;
  pulseFrequency: number;
  pulseAmplitude: number;
  bgByMode: Record<HubMode, string>;
  fogDensityByMode: Record<HubMode, number>;
}

export const MARKET_STABILITY_PRESETS: Record<
  MarketStabilityRegimeId,
  MarketStabilityPresetSpec
> = {
  bullish_stable: {
    id: 'bullish_stable',
    label: 'Bullish Stable',
    shortBadge: 'BULLISH STABLE',
    summary: 'Calm emerald deck gravity (-14.5 m/s²), high damping & steady laminar spread flow.',
    gravityPresetId: 'deck',
    materialPresetId: 'sovereignGold',
    linearDamping: 0.22,
    angularDamping: 0.26,
    toneMappingExposure: 0.88,
    forceFieldMode: 'attract',
    forceStrength: 7.5,
    forceRadius: 14.0,
    orbitalSpeedMultiplier: 0.9,
    particleSize: 0.52,
    particleOpacity: 0.8,
    shockwaveRgb: [0.0, 0.96, 0.61],
    hemiSkyColor: 0x34d399,
    hemiGroundColor: 0x064e3b,
    hemiIntensity: 0.55,
    rimColor: 0x10b981,
    rimIntensity: 0.65,
    pulseColor: 0x22d3ee,
    pulseBaseIntensity: 0.95,
    pulseFrequency: 1.4,
    pulseAmplitude: 0.18,
    bgByMode: {
      ship: '#061B1A',
      council: '#0B1A16',
      cine: '#041214',
    },
    fogDensityByMode: {
      ship: 0.01,
      council: 0.011,
      cine: 0.009,
    },
  },
  bearish_volatile: {
    id: 'bearish_volatile',
    label: 'Bearish Volatile',
    shortBadge: 'BEARISH VOLATILE',
    summary: 'Zero-G crimson turbulence (0.0 m/s²), ultra-low damping & high-energy vortex shockwaves.',
    gravityPresetId: 'zeroG',
    materialPresetId: 'quantumOrb',
    linearDamping: 0.03,
    angularDamping: 0.05,
    toneMappingExposure: 1.04,
    forceFieldMode: 'vortex',
    forceStrength: 15.0,
    forceRadius: 16.5,
    orbitalSpeedMultiplier: 1.85,
    particleSize: 0.72,
    particleOpacity: 0.95,
    shockwaveRgb: [1.0, 0.23, 0.36],
    hemiSkyColor: 0xff3b5c,
    hemiGroundColor: 0x5c0b16,
    hemiIntensity: 1.35,
    rimColor: 0xff6b2b,
    rimIntensity: 1.65,
    pulseColor: 0xff2a55,
    pulseBaseIntensity: 3.1,
    pulseFrequency: 6.5,
    pulseAmplitude: 1.25,
    bgByMode: {
      ship: '#2D0712',
      council: '#300A0C',
      cine: '#22050E',
    },
    fogDensityByMode: {
      ship: 0.019,
      council: 0.02,
      cine: 0.017,
    },
  },
};

export function toggleMarketStabilityRegime(
  current: MarketStabilityRegimeId
): MarketStabilityRegimeId {
  return current === 'bullish_stable' ? 'bearish_volatile' : 'bullish_stable';
}

export interface ResolvedMarketStabilityEnvironment {
  preset: MarketStabilityPresetSpec;
  backgroundHex: string;
  fogDensity: number;
}

export function resolveMarketStabilityEnvironment(
  regime: MarketStabilityRegimeId,
  hubMode: HubMode
): ResolvedMarketStabilityEnvironment {
  const preset = MARKET_STABILITY_PRESETS[regime];
  return {
    preset,
    backgroundHex: preset.bgByMode[hubMode],
    fogDensity: preset.fogDensityByMode[hubMode],
  };
}

/**
 * Frame-rate independent exponential smoothing factor in [0, 1] used to morph
 * 3D lighting, fog density, and background color smoothly without WebGL reloads.
 */
export function computeDampedBlendAlpha(dtSeconds: number, lambda = 6.5): number {
  const clampedDt = Math.max(0, Math.min(dtSeconds, 0.1));
  return 1 - Math.exp(-Math.max(0.1, lambda) * clampedDt);
}

