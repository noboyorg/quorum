import type { CouncilPersonaSlaPulseSeverity } from './councilPersonaSlaPulse';

export interface CouncilOrderFlowWebGLShaderState {
  active: boolean;
  animated: boolean;
  thresholdOps: number;
  ordersPerSec: number;
  excessOps: number;
  overdriveIntensity: number;
  bloomStrength: number;
  bloomRadiusPx: number;
  bloomThreshold: number;
  chromaticAberration: number;
  chromaticPulseHz: number;
  shimmerSpeed: number;
  sparkCount: number;
  seed: number;
  primaryColorRgb: readonly [number, number, number];
  secondaryColorRgb: readonly [number, number, number];
  accentColorRgb: readonly [number, number, number];
  badgeTag: string;
}

export const COUNCIL_WEBGL_BURST_SHADER_SPEC = {
  thresholdOps: 100,
  excessCeilingOps: 60,
  minBloomStrength: 0.72,
  maxBloomStrength: 2.35,
  minBloomRadiusPx: 10,
  maxBloomRadiusPx: 26,
  minBloomThreshold: 0.24,
  maxBloomThreshold: 0.42,
  minChromaticAberration: 0.011,
  maxChromaticAberration: 0.038,
  minChromaticPulseHz: 2.2,
  maxChromaticPulseHz: 5.8,
  minShimmerSpeed: 1.15,
  maxShimmerSpeed: 2.85,
  sparkCount: 16,
} as const;

const INACTIVE_WEBGL_SHADER_STATE: CouncilOrderFlowWebGLShaderState = {
  active: false,
  animated: false,
  thresholdOps: COUNCIL_WEBGL_BURST_SHADER_SPEC.thresholdOps,
  ordersPerSec: 0,
  excessOps: 0,
  overdriveIntensity: 0,
  bloomStrength: 0,
  bloomRadiusPx: 0,
  bloomThreshold: 1,
  chromaticAberration: 0,
  chromaticPulseHz: 0,
  shimmerSpeed: 0,
  sparkCount: 0,
  seed: 0,
  primaryColorRgb: [0, 0.96, 0.61],
  secondaryColorRgb: [0, 0.9, 1],
  accentColorRgb: [1, 0.18, 0.59],
  badgeTag: '',
};

/**
 * Pure deterministic evaluator for >100 ops WebGL bloom & chromatic aberration
 * shader uniforms on a Council 3D HUD persona pill.
 */
export function evaluateCouncilOrderFlowWebGLShader(params: {
  personaId: string;
  enabled: boolean;
  ordersPerSec: number;
  burstIntensity?: number;
  velocitySpreadRatio?: number;
  slaSeverity?: CouncilPersonaSlaPulseSeverity;
  prefersReducedMotion?: boolean;
}): CouncilOrderFlowWebGLShaderState {
  const thresholdOps = COUNCIL_WEBGL_BURST_SHADER_SPEC.thresholdOps;
  const safeOps = Math.max(0, Math.round(Number(params.ordersPerSec) || 0));

  if (!params.enabled || safeOps <= thresholdOps) {
    return {
      ...INACTIVE_WEBGL_SHADER_STATE,
      ordersPerSec: safeOps,
    };
  }

  const excessOps = safeOps - thresholdOps;
  const normalizedExcess = Math.min(
    1,
    excessOps / COUNCIL_WEBGL_BURST_SHADER_SPEC.excessCeilingOps
  );
  const overdriveIntensity = Number(
    Math.max(0.28, Math.min(1, 0.28 + 0.72 * Math.pow(normalizedExcess, 0.72))).toFixed(3)
  );

  const velocityBoost = Math.min(
    0.18,
    Math.max(0, ((Number(params.velocitySpreadRatio) || 1.5) - 1.2) * 0.05)
  );

  const bloomStrength = Number(
    (
      COUNCIL_WEBGL_BURST_SHADER_SPEC.minBloomStrength +
      overdriveIntensity *
        (COUNCIL_WEBGL_BURST_SHADER_SPEC.maxBloomStrength -
          COUNCIL_WEBGL_BURST_SHADER_SPEC.minBloomStrength)
    ).toFixed(3)
  );

  const bloomRadiusPx = Number(
    (
      COUNCIL_WEBGL_BURST_SHADER_SPEC.minBloomRadiusPx +
      overdriveIntensity *
        (COUNCIL_WEBGL_BURST_SHADER_SPEC.maxBloomRadiusPx -
          COUNCIL_WEBGL_BURST_SHADER_SPEC.minBloomRadiusPx)
    ).toFixed(1)
  );

  const bloomThreshold = Number(
    (
      COUNCIL_WEBGL_BURST_SHADER_SPEC.maxBloomThreshold -
      overdriveIntensity *
        (COUNCIL_WEBGL_BURST_SHADER_SPEC.maxBloomThreshold -
          COUNCIL_WEBGL_BURST_SHADER_SPEC.minBloomThreshold)
    ).toFixed(3)
  );

  const chromaticAberration = Number(
    Math.min(
      0.044,
      COUNCIL_WEBGL_BURST_SHADER_SPEC.minChromaticAberration +
        (overdriveIntensity + velocityBoost) *
          (COUNCIL_WEBGL_BURST_SHADER_SPEC.maxChromaticAberration -
            COUNCIL_WEBGL_BURST_SHADER_SPEC.minChromaticAberration)
    ).toFixed(4)
  );

  const chromaticPulseHz = Number(
    (
      COUNCIL_WEBGL_BURST_SHADER_SPEC.minChromaticPulseHz +
      overdriveIntensity *
        (COUNCIL_WEBGL_BURST_SHADER_SPEC.maxChromaticPulseHz -
          COUNCIL_WEBGL_BURST_SHADER_SPEC.minChromaticPulseHz)
    ).toFixed(2)
  );

  const shimmerSpeed = Number(
    (
      COUNCIL_WEBGL_BURST_SHADER_SPEC.minShimmerSpeed +
      overdriveIntensity *
        (COUNCIL_WEBGL_BURST_SHADER_SPEC.maxShimmerSpeed -
          COUNCIL_WEBGL_BURST_SHADER_SPEC.minShimmerSpeed)
    ).toFixed(2)
  );

  const seed =
    (Array.from(String(params.personaId || 'P')).reduce(
      (acc, ch, idx) => acc + ch.charCodeAt(0) * (idx * 29 + 13),
      71
    ) %
      997) /
    997;

  const palette: {
    primary: readonly [number, number, number];
    secondary: readonly [number, number, number];
    accent: readonly [number, number, number];
  } =
    params.slaSeverity === 'critical'
      ? {
          primary: [1.0, 0.18, 0.39], // Neon Crimson
          secondary: [1.0, 0.0, 0.66], // Electric Magenta
          accent: [1.0, 0.9, 0.0], // Solar Gold
        }
      : params.slaSeverity === 'warning'
        ? {
            primary: [1.0, 0.72, 0.0], // Amber Gold
            secondary: [0.0, 0.9, 1.0], // Laser Cyan
            accent: [1.0, 0.18, 0.59], // Neon Magenta
          }
        : {
            primary: [0.0, 0.96, 0.61], // Electric Emerald
            secondary: [0.0, 0.9, 1.0], // Laser Cyan
            accent: [1.0, 0.18, 0.59], // Neon Magenta
          };

  return {
    active: true,
    animated: !Boolean(params.prefersReducedMotion),
    thresholdOps,
    ordersPerSec: safeOps,
    excessOps,
    overdriveIntensity,
    bloomStrength,
    bloomRadiusPx,
    bloomThreshold,
    chromaticAberration,
    chromaticPulseHz,
    shimmerSpeed,
    sparkCount: COUNCIL_WEBGL_BURST_SHADER_SPEC.sparkCount,
    seed: Number(seed.toFixed(4)),
    primaryColorRgb: palette.primary,
    secondaryColorRgb: palette.secondary,
    accentColorRgb: palette.accent,
    badgeTag: 'GL',
  };
}

/**
 * Full-quad vertex shader for the Council HUD pill >100 ops WebGL bloom &
 * chromatic aberration particle burst overlay.
 */
export const ORDER_FLOW_BURST_VERTEX_SHADER = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/**
 * Fragment shader implementing:
 * 1) Rounded-rectangle pill perimeter SDF keeping interior text crystal clear.
 * 2) Multi-lobe dynamic WebGL Bloom (tight core + wide exponential halo + conic energy sweep).
 * 3) True radial RGB Chromatic Aberration (prism split of R/G/B along outward burst vectors).
 * 4) 16 procedural high-velocity GPU particle burst streaks with prismatic bloom trails.
 */
export const ORDER_FLOW_BURST_FRAGMENT_SHADER = `
precision highp float;

varying vec2 vUv;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uInsetRatio;
uniform float uOverdrive;
uniform float uBloomStrength;
uniform float uBloomRadius;
uniform float uBloomThreshold;
uniform float uChromaticAberration;
uniform float uChromaticPulseHz;
uniform float uShimmerSpeed;
uniform float uSeed;
uniform vec3 uPrimaryColor;
uniform vec3 uSecondaryColor;
uniform vec3 uAccentColor;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

// Signed distance to a rounded box centered at origin with half-size b and corner radius r
float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Evaluates combined perimeter bloom energy + 16 procedural radial GPU burst sparks at sample point p
vec3 sampleBurstField(vec2 p, vec2 halfBox, float cornerR, float t, float aspect) {
  float d = sdRoundedBox(p, halfBox, cornerR);

  // Soft mask keeping interior pill content crisp & unobstructed while glowing strongly along edge and outside
  float outerMask = smoothstep(-0.022, 0.004, d);
  float absD = abs(d);

  // Dynamic multi-lobe WebGL bloom envelope around perimeter
  float radiusNorm = max(0.02, uBloomRadius * 0.0038);
  float tightRim = exp(-absD / (radiusNorm * 0.24));
  float midBloom = exp(-max(0.0, d) / (radiusNorm * 0.95)) * outerMask;
  float wideHalo = exp(-max(0.0, d) / (radiusNorm * 2.25)) * outerMask * 0.52;

  // Rotating conic energy wave along the border perimeter
  float angle = atan(p.y, p.x);
  float sweep = 0.5 + 0.5 * sin(angle * 3.0 - t * uShimmerSpeed * 3.4 + uSeed * 6.2831);
  float sweep2 = 0.5 + 0.5 * cos(angle * 5.0 + t * uShimmerSpeed * 2.1 - uSeed * 4.0);

  vec3 borderCol = mix(uPrimaryColor, uSecondaryColor, sweep);
  borderCol = mix(borderCol, uAccentColor, sweep2 * 0.45);

  // Soft bloom threshold knee for HDR-style bright highlights
  float bloomEnergy = (tightRim * 1.15 + midBloom * 0.78 + wideHalo) * uBloomStrength;
  float hdrLift = max(0.0, bloomEnergy - uBloomThreshold) * 0.65;
  vec3 field = borderCol * (bloomEnergy + hdrLift) * outerMask;

  // 16 procedural GPU burst sparks radiating outward from all 4 perimeter edges
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 17.31 + uSeed * 41.7);
    float h2 = hash11(fi * 31.17 + uSeed * 19.3);
    float h3 = hash11(fi * 53.71 + uSeed * 7.9);

    float edgeIdx = mod(fi, 4.0);
    float edgePos = (h1 * 1.72 - 0.86);
    float speed = (0.72 + h2 * 1.35) * uShimmerSpeed;
    float life = fract(t * speed * 0.55 + h3);

    // Ballistic drag curve: quick launch, graceful slowdown
    float travel = (1.0 - pow(1.0 - life, 2.2)) * (0.045 + uOverdrive * 0.068) * (0.65 + h2 * 0.75);
    float tangent = (h3 - 0.5) * 0.06 * life;

    vec2 origin;
    vec2 dir;
    if (edgeIdx < 0.5) {
      origin = vec2(edgePos * halfBox.x, halfBox.y);
      dir = vec2(tangent, travel);
    } else if (edgeIdx < 1.5) {
      origin = vec2(halfBox.x, edgePos * halfBox.y);
      dir = vec2(travel, tangent);
    } else if (edgeIdx < 2.5) {
      origin = vec2(edgePos * halfBox.x, -halfBox.y);
      dir = vec2(tangent, -travel);
    } else {
      origin = vec2(-halfBox.x, edgePos * halfBox.y);
      dir = vec2(-travel, tangent);
    }

    vec2 sparkPos = origin + dir;
    vec2 diff = p - sparkPos;
    diff.x *= aspect;
    float dist = length(diff);

    float fade = sin(life * 3.14159265) * (1.0 - life * 0.35);
    float sparkCore = exp(-dist * (95.0 - uOverdrive * 22.0));
    float sparkBloom = exp(-dist * (26.0 - uOverdrive * 6.0)) * 0.62;

    vec3 sparkCol = mix(
      mix(uPrimaryColor, uSecondaryColor, h1),
      uAccentColor,
      step(0.58, h2)
    );
    field += sparkCol * (sparkCore * 1.5 + sparkBloom * uBloomStrength * 0.55) * fade * outerMask;
  }

  return field;
}

void main() {
  vec2 aspectVec = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
  vec2 centered = (vUv - 0.5) * 2.0;
  vec2 halfBox = vec2(1.0) - uInsetRatio * 2.0;
  float cornerR = 0.065;

  // Radial dispersion direction & dynamic chromatic aberration pulse
  vec2 radialDir = centered / max(0.08, length(centered));
  float radialWeight = smoothstep(0.25, 1.05, length(centered));
  float caPulse = 1.0 + 0.32 * sin(uTime * uChromaticPulseHz * 6.2831 + atan(centered.y, centered.x) * 2.0);
  vec2 caShift = radialDir * uChromaticAberration * radialWeight * caPulse;

  // Chromatic Aberration RGB spectral channel split
  vec3 sampleR = sampleBurstField(centered - caShift * 1.15, halfBox, cornerR, uTime, aspectVec.x);
  vec3 sampleG = sampleBurstField(centered, halfBox, cornerR, uTime, aspectVec.x);
  vec3 sampleB = sampleBurstField(centered + caShift * 1.15, halfBox, cornerR, uTime, aspectVec.x);

  vec3 color = vec3(sampleR.r, sampleG.g, sampleB.b);

  // Subtle prismatic fringe boost where R and B diverge for crisp chromatic aberration legibility
  float chromaDelta = abs(sampleR.r - sampleB.b);
  color += vec3(0.42, 0.06, 0.55) * chromaDelta * 0.45 * uOverdrive;

  // Filmic soft-clip tone curve so bloom stays luminous without harsh clipping
  color = color / (vec3(1.0) + color * 0.42);

  float luma = max(color.r, max(color.g, color.b));
  float alpha = clamp(luma * 1.15, 0.0, 0.92);

  // Discard near-zero interior pixels cleanly
  if (alpha < 0.012) {
    discard;
  }

  gl_FragColor = vec4(color, alpha);
}
`;
