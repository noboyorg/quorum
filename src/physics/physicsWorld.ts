import * as CANNON from 'cannon-es';

export type PhysicsObjectKind =
  | 'coin'
  | 'bullion'
  | 'anvil'
  | 'forgedCube'
  | 'gavel'
  | 'chip'
  | 'quantumOrb';

export type PhysicsMaterialPresetId =
  | 'sovereignGold'
  | 'forgedTungsten'
  | 'acrylicChip'
  | 'titaniumDeck'
  | 'quantumOrb';

export type PhysicsGravityPresetId =
  | 'earth'
  | 'deck'
  | 'lunar'
  | 'zeroG'
  | 'hyperG';

export type PhysicsForceFieldMode = 'repel' | 'attract' | 'vortex';

export interface PhysicsMaterialPresetSpec {
  id: PhysicsMaterialPresetId;
  label: string;
  shortLabel: string;
  densityGcm3: number;
  defaultMassKg: number;
  friction: number;
  restitution: number;
  linearDamping: number;
  angularDamping: number;
  contactStiffness: number;
  contactRelaxation: number;
  colorHex: string;
  emissiveHex: string;
  roughness: number;
  metalness: number;
  description: string;
}

export interface PhysicsGravityPresetSpec {
  id: PhysicsGravityPresetId;
  label: string;
  shortLabel: string;
  gravityVector: [number, number, number];
  badgeText: string;
  description: string;
}

export interface PhysicsContactPairSpec {
  materialA: PhysicsMaterialPresetId;
  materialB: PhysicsMaterialPresetId;
  friction: number;
  restitution: number;
  contactEquationStiffness: number;
  contactEquationRelaxation: number;
}

export interface PhysicsForceResponseResult {
  bodyId: string;
  distanceMeters: number;
  impulseVector: [number, number, number];
  impulseMagnitudeNs: number;
  torqueVector: [number, number, number];
  postVelocityMagnitudeMs: number;
}

export interface PhysicsTelemetrySnapshot {
  gravityPresetId: PhysicsGravityPresetId;
  gravityVector: [number, number, number];
  gravityLabel: string;
  activeMaterialPresetId: PhysicsMaterialPresetId;
  solverIterations: number;
  totalBodyCount: number;
  awakeBodyCount: number;
  sleepingBodyCount: number;
  totalKineticEnergyJoules: number;
  avgLinearSpeedMs: number;
  peakImpactVelocityMs: number;
  totalCollisions: number;
  lastCollisionSummary: string;
}

export const PHYSICS_MATERIAL_PRESETS: Record<
  PhysicsMaterialPresetId,
  PhysicsMaterialPresetSpec
> = {
  sovereignGold: {
    id: 'sovereignGold',
    label: 'Sovereign 24K Gold',
    shortLabel: '24K Gold',
    densityGcm3: 19.32,
    defaultMassKg: 1.45,
    friction: 0.28,
    restitution: 0.48,
    linearDamping: 0.12,
    angularDamping: 0.16,
    contactStiffness: 1.2e8,
    contactRelaxation: 3.2,
    colorHex: '#EAB308',
    emissiveHex: '#D97706',
    roughness: 0.42,
    metalness: 0.35,
    description: 'High-density bullion & vault coins with crisp metallic ring and moderate rebound.',
  },
  forgedTungsten: {
    id: 'forgedTungsten',
    label: 'Forged Tungsten Carbide',
    shortLabel: 'Tungsten',
    densityGcm3: 19.25,
    defaultMassKg: 3.4,
    friction: 0.52,
    restitution: 0.22,
    linearDamping: 0.2,
    angularDamping: 0.26,
    contactStiffness: 2.5e8,
    contactRelaxation: 4.0,
    colorHex: '#F97316',
    emissiveHex: '#EA580C',
    roughness: 0.62,
    metalness: 0.25,
    description: 'Heavy Strategy Forge cubes with high inertia, high surface grip, and low-rebound thud.',
  },
  acrylicChip: {
    id: 'acrylicChip',
    label: 'Casino Acrylic Composite',
    shortLabel: 'Acrylic Chip',
    densityGcm3: 1.18,
    defaultMassKg: 0.65,
    friction: 0.18,
    restitution: 0.66,
    linearDamping: 0.08,
    angularDamping: 0.12,
    contactStiffness: 8.5e7,
    contactRelaxation: 2.8,
    colorHex: '#10B981',
    emissiveHex: '#059669',
    roughness: 0.5,
    metalness: 0.1,
    description: 'Lightweight Council vote chips with low sliding friction and lively table bounce.',
  },
  titaniumDeck: {
    id: 'titaniumDeck',
    label: 'Structural Titanium Deck',
    shortLabel: 'Titanium',
    densityGcm3: 4.51,
    defaultMassKg: 0,
    friction: 0.38,
    restitution: 0.36,
    linearDamping: 0.1,
    angularDamping: 0.1,
    contactStiffness: 1.8e8,
    contactRelaxation: 3.0,
    colorHex: '#64748B',
    emissiveHex: '#1E293B',
    roughness: 0.68,
    metalness: 0.22,
    description: 'Rigid spacecraft hull plating and courtroom floor boundary surfaces.',
  },
  quantumOrb: {
    id: 'quantumOrb',
    label: 'Quantum Elastomer Core',
    shortLabel: 'Quantum Orb',
    densityGcm3: 2.4,
    defaultMassKg: 0.9,
    friction: 0.12,
    restitution: 0.84,
    linearDamping: 0.04,
    angularDamping: 0.06,
    contactStiffness: 9.5e7,
    contactRelaxation: 2.4,
    colorHex: '#06B6D4',
    emissiveHex: '#0891B2',
    roughness: 0.32,
    metalness: 0.18,
    description: 'High-elasticity kinetic calibration sphere engineered for multi-surface ricochets.',
  },
};

export const PHYSICS_GRAVITY_PRESETS: Record<
  PhysicsGravityPresetId,
  PhysicsGravityPresetSpec
> = {
  earth: {
    id: 'earth',
    label: 'Earth Standard (1.0G)',
    shortLabel: 'Earth 1G',
    gravityVector: [0, -9.81, 0],
    badgeText: '-9.81 m/s²',
    description: 'Standard terrestrial gravitational acceleration.',
  },
  deck: {
    id: 'deck',
    label: 'Artificial Deck (1.48G)',
    shortLabel: 'Deck 1.5G',
    gravityVector: [0, -14.5, 0],
    badgeText: '-14.50 m/s²',
    description: 'Snappy spacecraft artificial deck gravity for crisp coin and gavel drops.',
  },
  lunar: {
    id: 'lunar',
    label: 'Lunar Low-G (0.16G)',
    shortLabel: 'Lunar 0.16G',
    gravityVector: [0, -1.62, 0],
    badgeText: '-1.62 m/s²',
    description: 'Slow-motion parabolic arcs and extended hang-time on every impulse.',
  },
  zeroG: {
    id: 'zeroG',
    label: 'Orbital Microgravity (0G)',
    shortLabel: 'Zero-G',
    gravityVector: [0, 0, 0],
    badgeText: '0.00 m/s²',
    description: 'Weightless free-floating rigid bodies governed purely by momentum and collisions.',
  },
  hyperG: {
    id: 'hyperG',
    label: 'Jovian Hyper-G (2.53G)',
    shortLabel: 'Hyper 2.5G',
    gravityVector: [0, -24.8, 0],
    badgeText: '-24.80 m/s²',
    description: 'Extreme gravitational load with high-energy floor impacts and rapid settling.',
  },
};

export function resolveContactMaterialSpec(
  matA: PhysicsMaterialPresetId,
  matB: PhysicsMaterialPresetId
): PhysicsContactPairSpec {
  const specA = PHYSICS_MATERIAL_PRESETS[matA] ?? PHYSICS_MATERIAL_PRESETS.sovereignGold;
  const specB = PHYSICS_MATERIAL_PRESETS[matB] ?? PHYSICS_MATERIAL_PRESETS.titaniumDeck;

  // Geometric mean for friction, weighted root-mean-square for restitution so high-bounce orbs stay lively
  const combinedFriction = Number(
    Math.max(0.05, Math.min(0.95, Math.sqrt(specA.friction * specB.friction))).toFixed(3)
  );
  const maxRest = Math.max(specA.restitution, specB.restitution);
  const minRest = Math.min(specA.restitution, specB.restitution);
  const combinedRestitution = Number(
    Math.max(0.05, Math.min(0.92, maxRest * 0.68 + minRest * 0.32)).toFixed(3)
  );
  const contactEquationStiffness = Math.round(
    (specA.contactStiffness + specB.contactStiffness) * 0.5
  );
  const contactEquationRelaxation = Number(
    ((specA.contactRelaxation + specB.contactRelaxation) * 0.5).toFixed(2)
  );

  return {
    materialA: specA.id,
    materialB: specB.id,
    friction: combinedFriction,
    restitution: combinedRestitution,
    contactEquationStiffness,
    contactEquationRelaxation,
  };
}

export function computeForceFieldImpulseOnBody(params: {
  bodyPosition: [number, number, number];
  bodyMassKg: number;
  origin: [number, number, number];
  radiusMeters: number;
  strength: number;
  mode: PhysicsForceFieldMode;
}): {
  withinRadius: boolean;
  distanceMeters: number;
  impulse: [number, number, number];
  torque: [number, number, number];
  impulseMagnitudeNs: number;
} {
  const radius = Math.max(0.5, params.radiusMeters);
  const dx = params.bodyPosition[0] - params.origin[0];
  const dy = params.bodyPosition[1] - params.origin[1];
  const dz = params.bodyPosition[2] - params.origin[2];
  const distSq = dx * dx + dy * dy + dz * dz;

  if (distSq > radius * radius || params.bodyMassKg <= 0) {
    return {
      withinRadius: false,
      distanceMeters: Number(Math.sqrt(distSq).toFixed(3)),
      impulse: [0, 0, 0],
      torque: [0, 0, 0],
      impulseMagnitudeNs: 0,
    };
  }

  const dist = Math.sqrt(distSq) + 1e-4;
  const falloff = Math.pow(Math.max(0, 1 - dist / radius), 1.25);
  const massScale = Math.pow(Math.max(0.25, params.bodyMassKg), 0.72);
  const baseMag = Math.max(0.2, Math.min(45, params.strength)) * falloff * massScale;

  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;

  let ix = 0;
  let iy = 0;
  let iz = 0;
  let tx = 0;
  let ty = 0;
  let tz = 0;

  if (params.mode === 'repel') {
    ix = nx * baseMag * 1.35;
    iy = Math.max(0.35, ny + 0.55) * baseMag * 1.15;
    iz = nz * baseMag * 1.35;
    tx = -nz * baseMag * 0.45;
    ty = (nx - nz) * baseMag * 0.3;
    tz = nx * baseMag * 0.45;
  } else if (params.mode === 'attract') {
    ix = -nx * baseMag * 1.1;
    iy = Math.max(0.18, -ny * 0.5 + 0.32) * baseMag * 0.75;
    iz = -nz * baseMag * 1.1;
    tx = nz * baseMag * 0.25;
    ty = baseMag * 0.2;
    tz = -nx * baseMag * 0.25;
  } else {
    // Vortex: tangential swirl around Y axis + inward centripetal pull + upward lift
    const tangX = -nz;
    const tangZ = nx;
    ix = (tangX * 1.25 - nx * 0.55) * baseMag;
    iy = (0.48 + falloff * 0.35) * baseMag * 0.85;
    iz = (tangZ * 1.25 - nz * 0.55) * baseMag;
    tx = tangZ * baseMag * 0.4;
    ty = baseMag * 0.85;
    tz = -tangX * baseMag * 0.4;
  }

  const mag = Math.hypot(ix, iy, iz);
  return {
    withinRadius: true,
    distanceMeters: Number(dist.toFixed(3)),
    impulse: [Number(ix.toFixed(4)), Number(iy.toFixed(4)), Number(iz.toFixed(4))],
    torque: [Number(tx.toFixed(4)), Number(ty.toFixed(4)), Number(tz.toFixed(4))],
    impulseMagnitudeNs: Number(mag.toFixed(4)),
  };
}

export function computeSpringGrabForce(params: {
  currentPos: [number, number, number];
  targetPos: [number, number, number];
  currentVel: [number, number, number];
  massKg: number;
  stiffness?: number;
  damping?: number;
}): {
  velocityTarget: [number, number, number];
  springForceNewtons: [number, number, number];
} {
  const k = params.stiffness ?? 26;
  const c = params.damping ?? 4.2;
  const mass = Math.max(0.25, params.massKg);
  const dx = params.targetPos[0] - params.currentPos[0];
  const dy = params.targetPos[1] - params.currentPos[1];
  const dz = params.targetPos[2] - params.currentPos[2];

  const fx = (dx * k - params.currentVel[0] * c) * mass;
  const fy = (dy * k - params.currentVel[1] * c) * mass;
  const fz = (dz * k - params.currentVel[2] * c) * mass;

  // Inverse-inertia responsive velocity target so heavier objects feel weightier
  const responsiveness = Math.max(0.45, Math.min(1.35, 1.3 / Math.pow(mass, 0.32)));
  const maxSpeed = 24 * responsiveness;
  const rawVx = dx * 18 * responsiveness;
  const rawVy = dy * 14 * responsiveness;
  const rawVz = dz * 18 * responsiveness;
  const speed = Math.hypot(rawVx, rawVy, rawVz);
  const clampScale = speed > maxSpeed ? maxSpeed / speed : 1;

  return {
    velocityTarget: [
      Number((rawVx * clampScale).toFixed(3)),
      Number((rawVy * clampScale).toFixed(3)),
      Number((rawVz * clampScale).toFixed(3)),
    ],
    springForceNewtons: [
      Number(fx.toFixed(2)),
      Number(fy.toFixed(2)),
      Number(fz.toFixed(2)),
    ],
  };
}

export interface PhysicsBodyEntry {
  id: string;
  kind: PhysicsObjectKind;
  materialId: PhysicsMaterialPresetId;
  body: CANNON.Body;
  initialPosition: [number, number, number];
  lastImpactVelocityMs: number;
}

export interface ParticleShockwave {
  x: number;
  y: number;
  z: number;
  strength: number;
  radius: number;
  colorTint: [number, number, number];
  age: number;
  maxAge: number;
}

export interface AmbientParticleFieldState {
  count: number;
  positions: Float32Array;
  homePositions: Float32Array;
  velocities: Float32Array;
  colors: Float32Array;
  baseColors: Float32Array;
  phases: Float32Array;
  shockwaves: ParticleShockwave[];
  mouseWorld: [number, number, number];
  mouseNDC: [number, number];
  mouseActive: boolean;
  lastImpactEnergy: number;
  totalImpacts: number;
  excitedParticleCount: number;
}

export interface ParticleStepStats {
  activeShockwaves: number;
  avgSpeed: number;
  excitedCount: number;
}

const PALETTE_RGB: [number, number, number][] = [
  [0.66, 0.33, 0.97], // Cyber Violet (#A855F7)
  [0.13, 0.83, 0.93], // Electric Cyan (#22D3EE)
  [0.0, 0.96, 0.61],  // Neon Emerald (#00F59B)
  [0.51, 0.55, 0.97], // Soft Indigo (#818CF8)
  [0.98, 0.8, 0.08],  // Sovereign Gold (#FACC15)
];

export function createAmbientParticleField(count = 420): AmbientParticleFieldState {
  const positions = new Float32Array(count * 3);
  const homePositions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const baseColors = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const band = i % 3;
    const angle = (i / count) * Math.PI * 2 * 7 + nextRand() * 0.8;
    const radius =
      band === 0
        ? 6.5 + nextRand() * 9.5
        : band === 1
          ? 14.0 + nextRand() * 11.0
          : 22.0 + nextRand() * 12.0;
    const height =
      band === 0
        ? 0.4 + nextRand() * 7.5
        : band === 1
          ? -2.0 + nextRand() * 13.0
          : -5.0 + nextRand() * 18.0;

    const hx = Math.cos(angle) * radius;
    const hy = height;
    const hz = Math.sin(angle) * radius;

    positions[i3] = hx;
    positions[i3 + 1] = hy;
    positions[i3 + 2] = hz;

    homePositions[i3] = hx;
    homePositions[i3 + 1] = hy;
    homePositions[i3 + 2] = hz;

    velocities[i3] = 0;
    velocities[i3 + 1] = 0;
    velocities[i3 + 2] = 0;

    const swatch = PALETTE_RGB[i % PALETTE_RGB.length];
    const lum = 0.55 + (i % 5) * 0.08;
    baseColors[i3] = Math.min(1, swatch[0] * lum);
    baseColors[i3 + 1] = Math.min(1, swatch[1] * lum);
    baseColors[i3 + 2] = Math.min(1, swatch[2] * lum);

    colors[i3] = baseColors[i3];
    colors[i3 + 1] = baseColors[i3 + 1];
    colors[i3 + 2] = baseColors[i3 + 2];

    phases[i] = nextRand() * Math.PI * 2;
  }

  return {
    count,
    positions,
    homePositions,
    velocities,
    colors,
    baseColors,
    phases,
    shockwaves: [],
    mouseWorld: [0, 1.5, 0],
    mouseNDC: [0, 0],
    mouseActive: false,
    lastImpactEnergy: 0,
    totalImpacts: 0,
    excitedParticleCount: 0,
  };
}

export function updateParticlePointer(
  field: AmbientParticleFieldState,
  ndcX: number,
  ndcY: number,
  worldPos: [number, number, number],
  active = true
): void {
  field.mouseNDC[0] = Math.max(-1, Math.min(1, ndcX));
  field.mouseNDC[1] = Math.max(-1, Math.min(1, ndcY));
  field.mouseWorld[0] = worldPos[0];
  field.mouseWorld[1] = worldPos[1];
  field.mouseWorld[2] = worldPos[2];
  field.mouseActive = active;
}

export function triggerParticleShockwave(
  field: AmbientParticleFieldState,
  origin: [number, number, number],
  strength = 3.2,
  colorTint: [number, number, number] = [0.98, 0.82, 0.15]
): void {
  const clampedStrength = Math.max(0.4, Math.min(12.0, strength));
  const radius = Math.min(22.0, 6.5 + clampedStrength * 1.65);

  if (field.shockwaves.length >= 8) {
    field.shockwaves.shift();
  }

  field.shockwaves.push({
    x: origin[0],
    y: origin[1],
    z: origin[2],
    strength: clampedStrength,
    radius,
    colorTint,
    age: 0,
    maxAge: 0.95,
  });

  field.lastImpactEnergy = Number(
    Math.min(100, field.lastImpactEnergy * 0.4 + clampedStrength * 14.5).toFixed(1)
  );
  field.totalImpacts += 1;

  const { count, positions, velocities, colors } = field;
  const [ox, oy, oz] = origin;
  let excited = 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const dx = positions[i3] - ox;
    const dy = positions[i3 + 1] - oy;
    const dz = positions[i3 + 2] - oz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq) + 0.001;
      const falloff = Math.pow(1 - dist / radius, 1.35);
      const impulse = clampedStrength * 2.1 * falloff;
      velocities[i3] += (dx / dist) * impulse;
      velocities[i3 + 1] += (Math.abs(dy / dist) * 0.65 + 0.35) * impulse;
      velocities[i3 + 2] += (dz / dist) * impulse;

      const blend = Math.min(0.9, falloff * 0.85);
      colors[i3] = Math.min(1, colors[i3] * (1 - blend) + colorTint[0] * blend);
      colors[i3 + 1] = Math.min(1, colors[i3 + 1] * (1 - blend) + colorTint[1] * blend);
      colors[i3 + 2] = Math.min(1, colors[i3 + 2] * (1 - blend) + colorTint[2] * blend);
      excited++;
    }
  }
  field.excitedParticleCount = Math.max(field.excitedParticleCount, excited);
}

export function stepAmbientParticleField(
  field: AmbientParticleFieldState,
  dt: number,
  elapsedTime = 0
): ParticleStepStats {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  const {
    count,
    positions,
    homePositions,
    velocities,
    colors,
    baseColors,
    phases,
    shockwaves,
    mouseWorld,
    mouseNDC,
    mouseActive,
  } = field;

  for (let s = shockwaves.length - 1; s >= 0; s--) {
    shockwaves[s].age += clampedDt;
    if (shockwaves[s].age >= shockwaves[s].maxAge) {
      shockwaves.splice(s, 1);
    }
  }

  field.lastImpactEnergy = Number((field.lastImpactEnergy * Math.exp(-2.2 * clampedDt)).toFixed(2));

  const damp = Math.exp(-2.8 * clampedDt);
  const colorRelax = 1 - Math.exp(-3.2 * clampedDt);
  const mouseRadius = 9.5;
  const mouseRadiusSq = mouseRadius * mouseRadius;
  const [mx, my, mz] = mouseWorld;
  const parallaxX = mouseActive ? mouseNDC[0] * 0.85 : 0;
  const parallaxZ = mouseActive ? -mouseNDC[1] * 0.85 : 0;

  let speedSum = 0;
  let excitedCount = 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const phase = phases[i];

    const driftX = Math.sin(elapsedTime * 0.55 + phase) * 0.42 + parallaxX;
    const driftY = Math.cos(elapsedTime * 0.7 + phase * 1.3) * 0.28;
    const driftZ = Math.cos(elapsedTime * 0.5 + phase * 0.7) * 0.42 + parallaxZ;

    const targetX = homePositions[i3] + driftX;
    const targetY = homePositions[i3 + 1] + driftY;
    const targetZ = homePositions[i3 + 2] + driftZ;

    const px = positions[i3];
    const py = positions[i3 + 1];
    const pz = positions[i3 + 2];

    let vx = velocities[i3] + (targetX - px) * 2.1 * clampedDt;
    let vy = velocities[i3 + 1] + (targetY - py) * 2.1 * clampedDt;
    let vz = velocities[i3 + 2] + (targetZ - pz) * 2.1 * clampedDt;

    if (mouseActive) {
      const mdx = px - mx;
      const mdy = (py - my) * 0.55;
      const mdz = pz - mz;
      const mDistSq = mdx * mdx + mdy * mdy + mdz * mdz;
      if (mDistSq < mouseRadiusSq) {
        const mDist = Math.sqrt(mDistSq) + 0.001;
        const influence = Math.pow(1 - mDist / mouseRadius, 1.5);
        const push = 14.5 * influence * clampedDt;
        const swirl = 9.0 * influence * clampedDt;

        vx += (mdx / mDist) * push - (mdz / mDist) * swirl;
        vy += 2.2 * influence * clampedDt;
        vz += (mdz / mDist) * push + (mdx / mDist) * swirl;

        const cBlend = Math.min(0.65, influence * 0.55);
        colors[i3] = Math.min(1, colors[i3] + (0.25 - colors[i3]) * cBlend);
        colors[i3 + 1] = Math.min(1, colors[i3 + 1] + (0.92 - colors[i3 + 1]) * cBlend);
        colors[i3 + 2] = Math.min(1, colors[i3 + 2] + (1.0 - colors[i3 + 2]) * cBlend);
        excitedCount++;
      }
    }

    for (let s = 0; s < shockwaves.length; s++) {
      const sw = shockwaves[s];
      const progress = sw.age / sw.maxAge;
      const shellRadius = progress * sw.radius;
      const sdx = px - sw.x;
      const sdy = py - sw.y;
      const sdz = pz - sw.z;
      const sDist = Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz) + 0.001;
      const bandDist = Math.abs(sDist - shellRadius);
      const shellThickness = 2.6;
      if (bandDist < shellThickness) {
        const waveFactor = (1 - bandDist / shellThickness) * (1 - progress);
        const waveImpulse = sw.strength * 5.2 * waveFactor * clampedDt;
        vx += (sdx / sDist) * waveImpulse;
        vy += (Math.abs(sdy / sDist) * 0.5 + 0.25) * waveImpulse;
        vz += (sdz / sDist) * waveImpulse;

        const tintBlend = Math.min(0.75, waveFactor * 0.65);
        colors[i3] = Math.min(1, colors[i3] + (sw.colorTint[0] - colors[i3]) * tintBlend);
        colors[i3 + 1] = Math.min(1, colors[i3 + 1] + (sw.colorTint[1] - colors[i3 + 1]) * tintBlend);
        colors[i3 + 2] = Math.min(1, colors[i3 + 2] + (sw.colorTint[2] - colors[i3 + 2]) * tintBlend);
        excitedCount++;
      }
    }

    vx *= damp;
    vy *= damp;
    vz *= damp;

    positions[i3] = px + vx * clampedDt;
    positions[i3 + 1] = py + vy * clampedDt;
    positions[i3 + 2] = pz + vz * clampedDt;

    velocities[i3] = vx;
    velocities[i3 + 1] = vy;
    velocities[i3 + 2] = vz;

    colors[i3] += (baseColors[i3] - colors[i3]) * colorRelax;
    colors[i3 + 1] += (baseColors[i3 + 1] - colors[i3 + 1]) * colorRelax;
    colors[i3 + 2] += (baseColors[i3 + 2] - colors[i3 + 2]) * colorRelax;

    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    speedSum += speed;
    if (speed > 0.45) {
      excitedCount++;
    }
  }

  field.excitedParticleCount = excitedCount;

  return {
    activeShockwaves: shockwaves.length,
    avgSpeed: Number((speedSum / Math.max(1, count)).toFixed(4)),
    excitedCount,
  };
}

export interface PhysicsWorldController {
  world: CANNON.World;
  bodies: Map<string, PhysicsBodyEntry>;
  staticObstacles: CANNON.Body[];
  particleField: AmbientParticleFieldState;
  step: (dt: number, elapsedTime?: number) => void;
  spawnGoldCoin: (pos?: [number, number, number]) => PhysicsBodyEntry;
  spawnPhysicsObject: (
    kind: PhysicsObjectKind,
    materialId?: PhysicsMaterialPresetId,
    pos?: [number, number, number]
  ) => PhysicsBodyEntry;
  triggerPhysicsBurst: () => void;
  applyRadialForceField: (
    origin: [number, number, number],
    radiusMeters: number,
    strength: number,
    mode: PhysicsForceFieldMode
  ) => PhysicsForceResponseResult[];
  setGravityPreset: (presetId: PhysicsGravityPresetId) => PhysicsGravityPresetSpec;
  setGravityVector: (vec: [number, number, number]) => void;
  setActiveMaterialPreset: (materialId: PhysicsMaterialPresetId) => PhysicsMaterialPresetSpec;
  getTelemetrySnapshot: () => PhysicsTelemetrySnapshot;
  slamGavel: () => void;
  applyImpulseToBody: (id: string, impulse: [number, number, number]) => boolean;
  resetBodies: () => void;
  removeBody: (id: string) => boolean;
  dispose: () => void;
}

export function createPhysicsWorldController(): PhysicsWorldController {
  const world = new CANNON.World();
  let currentGravityPresetId: PhysicsGravityPresetId = 'deck';
  let activeMaterialPresetId: PhysicsMaterialPresetId = 'sovereignGold';

  const initialGravity = PHYSICS_GRAVITY_PRESETS[currentGravityPresetId].gravityVector;
  world.gravity.set(initialGravity[0], initialGravity[1], initialGravity[2]);
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;

  // Configure Gauss-Seidel constraint solver for high-stability stacking & rebounds
  const solver = new CANNON.GSSolver();
  solver.iterations = 12;
  solver.tolerance = 0.0001;
  world.solver = solver;

  const particleField = createAmbientParticleField(420);

  // Build Cannon Materials for every preset
  const cannonMaterials: Record<PhysicsMaterialPresetId, CANNON.Material> = {
    sovereignGold: new CANNON.Material('sovereignGold'),
    forgedTungsten: new CANNON.Material('forgedTungsten'),
    acrylicChip: new CANNON.Material('acrylicChip'),
    titaniumDeck: new CANNON.Material('titaniumDeck'),
    quantumOrb: new CANNON.Material('quantumOrb'),
  };

  // Register full pairwise ContactMaterial table
  const presetIds = Object.keys(cannonMaterials) as PhysicsMaterialPresetId[];
  for (let i = 0; i < presetIds.length; i++) {
    for (let j = i; j < presetIds.length; j++) {
      const idA = presetIds[i];
      const idB = presetIds[j];
      const pairSpec = resolveContactMaterialSpec(idA, idB);
      const contactMat = new CANNON.ContactMaterial(
        cannonMaterials[idA],
        cannonMaterials[idB],
        {
          friction: pairSpec.friction,
          restitution: pairSpec.restitution,
          contactEquationStiffness: pairSpec.contactEquationStiffness,
          contactEquationRelaxation: pairSpec.contactEquationRelaxation,
        }
      );
      world.addContactMaterial(contactMat);
    }
  }

  world.defaultContactMaterial.friction = 0.36;
  world.defaultContactMaterial.restitution = 0.42;

  const staticObstacles: CANNON.Body[] = [];

  // 1. Primary Titanium Deck / Floor plane at y = 0.2
  const groundBody = new CANNON.Body({
    mass: 0,
    material: cannonMaterials.titaniumDeck,
    shape: new CANNON.Plane(),
  });
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  groundBody.position.set(0, 0.2, 0);
  world.addBody(groundBody);
  staticObstacles.push(groundBody);

  // 2. Static environmental obstacle colliders (Strategy Forge Anvil Pedestal, Vault Door Sill, Council Table Rim)
  function addStaticBoxObstacle(
    halfExtents: [number, number, number],
    pos: [number, number, number]
  ) {
    const b = new CANNON.Body({
      mass: 0,
      material: cannonMaterials.titaniumDeck,
      shape: new CANNON.Box(
        new CANNON.Vec3(halfExtents[0], halfExtents[1], halfExtents[2])
      ),
    });
    b.position.set(pos[0], pos[1], pos[2]);
    world.addBody(b);
    staticObstacles.push(b);
  }

  // Strategy Forge Anvil base collider
  addStaticBoxObstacle([0.55, 0.22, 0.45], [-7.0, 0.42, 1.9]);
  // Vault Door threshold step collider
  addStaticBoxObstacle([1.15, 0.14, 0.35], [-1.5, 0.34, 6.45]);
  // Council Table central bumper plinth
  addStaticBoxObstacle([0.65, 0.18, 0.65], [0, 0.38, 0]);

  const bodies = new Map<string, PhysicsBodyEntry>();
  const collideListeners = new Map<
    CANNON.Body,
    (event: {
      body?: CANNON.Body;
      contact?: { getImpactVelocityAlongNormal?: () => number };
    }) => void
  >();

  let coinCounter = 0;
  let simulationReadyForImpact = false;
  let simClockSec = 0;
  let totalCollisions = 0;
  let peakImpactVelocityMs = 0;
  let lastCollisionSummary = 'sovereignGold ↔ titaniumDeck (ready)';
  const bodyLastImpactTime = new Map<string, number>();

  function colorTintForKind(
    kind: PhysicsObjectKind,
    materialId?: PhysicsMaterialPresetId
  ): [number, number, number] {
    if (materialId === 'quantumOrb' || kind === 'quantumOrb') {
      return [0.02, 0.71, 0.83]; // Cyan Telemetry (#06B6D4)
    }
    if (materialId === 'forgedTungsten' || kind === 'forgedCube') {
      return [0.98, 0.45, 0.09]; // Forge Orange
    }
    if (materialId === 'acrylicChip' || kind === 'chip') {
      return [0.0, 0.96, 0.61]; // Council Emerald
    }
    return [0.98, 0.82, 0.15]; // Vault Gold
  }

  function defaultMaterialForKind(kind: PhysicsObjectKind): PhysicsMaterialPresetId {
    if (kind === 'forgedCube' || kind === 'anvil') return 'forgedTungsten';
    if (kind === 'chip' || kind === 'gavel') return 'acrylicChip';
    if (kind === 'quantumOrb') return 'quantumOrb';
    return 'sovereignGold';
  }

  function createShapeForKind(kind: PhysicsObjectKind): CANNON.Shape {
    switch (kind) {
      case 'bullion':
        return new CANNON.Box(new CANNON.Vec3(0.24, 0.1, 0.14));
      case 'forgedCube':
      case 'anvil':
        return new CANNON.Box(new CANNON.Vec3(0.18, 0.18, 0.18));
      case 'chip':
      case 'gavel':
        return new CANNON.Cylinder(0.24, 0.24, 0.07, 12);
      case 'quantumOrb':
        return new CANNON.Sphere(0.22);
      case 'coin':
      default:
        return new CANNON.Cylinder(0.22, 0.22, 0.08, 12);
    }
  }

  function addEntry(
    id: string,
    kind: PhysicsObjectKind,
    shape: CANNON.Shape,
    mass: number,
    pos: [number, number, number],
    explicitMaterialId?: PhysicsMaterialPresetId
  ): PhysicsBodyEntry {
    const materialId = explicitMaterialId ?? defaultMaterialForKind(kind);
    const matSpec = PHYSICS_MATERIAL_PRESETS[materialId];

    const body = new CANNON.Body({
      mass,
      material: cannonMaterials[materialId],
      shape,
      linearDamping: matSpec.linearDamping,
      angularDamping: matSpec.angularDamping,
      sleepSpeedLimit: 0.08,
      sleepTimeLimit: 0.9,
    });
    body.position.set(pos[0], pos[1], pos[2]);
    body.quaternion.setFromEuler(
      (Math.random() - 0.5) * 0.3,
      Math.random() * Math.PI,
      (Math.random() - 0.5) * 0.3
    );

    const entry: PhysicsBodyEntry = {
      id,
      kind,
      materialId,
      body,
      initialPosition: [...pos],
      lastImpactVelocityMs: 0,
    };

    const handleCollide = (event: {
      body?: CANNON.Body;
      contact?: { getImpactVelocityAlongNormal?: () => number };
    }) => {
      if (!simulationReadyForImpact || simClockSec < 0.8) return;
      const lastTime = bodyLastImpactTime.get(id) ?? -10;
      if (simClockSec - lastTime < 0.35) return;

      const impactVel =
        typeof event?.contact?.getImpactVelocityAlongNormal === 'function'
          ? Math.abs(event.contact.getImpactVelocityAlongNormal())
          : body.velocity.length();

      if (impactVel > 1.8) {
        totalCollisions += 1;
        entry.lastImpactVelocityMs = Number(impactVel.toFixed(2));
        if (impactVel > peakImpactVelocityMs) {
          peakImpactVelocityMs = Number(impactVel.toFixed(2));
        }
        const otherMatName = event?.body?.material?.name || 'titaniumDeck';
        lastCollisionSummary = `${materialId} ↔ ${otherMatName} (${impactVel.toFixed(1)} m/s)`;
      }

      if (impactVel > 2.5 && particleField.shockwaves.length < 4) {
        bodyLastImpactTime.set(id, simClockSec);
        triggerParticleShockwave(
          particleField,
          [body.position.x, body.position.y, body.position.z],
          Math.min(5.5, impactVel * 0.55),
          colorTintForKind(kind, materialId)
        );
      }
    };

    collideListeners.set(body, handleCollide);
    body.addEventListener('collide', handleCollide);

    world.addBody(body);
    bodies.set(id, entry);
    return entry;
  }

  // Initial physical Gold Coins & Bullion bars in front of the Vault Door (Spaceship mode)
  const vaultCenter: [number, number, number] = [-1.5, 0.2, 5.2];
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const r = 0.25 + (i % 3) * 0.28;
    const x = vaultCenter[0] + Math.cos(angle) * r;
    const y = 0.45 + Math.floor(i / 5) * 0.28;
    const z = vaultCenter[2] + Math.sin(angle) * r;
    const kind: PhysicsObjectKind = i % 4 === 0 ? 'bullion' : 'coin';
    addEntry(
      `vault-coin-${coinCounter++}`,
      kind,
      createShapeForKind(kind),
      PHYSICS_MATERIAL_PRESETS.sovereignGold.defaultMassKg,
      [x, y, z],
      'sovereignGold'
    );
  }

  // Strategy Forge physical glowing tungsten cubes near the anvil
  for (let i = 0; i < 4; i++) {
    addEntry(
      `forge-cube-${i}`,
      'forgedCube',
      createShapeForKind('forgedCube'),
      PHYSICS_MATERIAL_PRESETS.forgedTungsten.defaultMassKg,
      [-7.2 + (i % 2) * 0.45, 0.72 + i * 0.35, 1.8 + Math.floor(i / 2) * 0.45],
      'forgedTungsten'
    );
  }

  // High-elasticity Quantum Calibration Orbs on Spaceship Deck
  for (let i = 0; i < 3; i++) {
    addEntry(
      `quantum-orb-${i}`,
      'quantumOrb',
      createShapeForKind('quantumOrb'),
      PHYSICS_MATERIAL_PRESETS.quantumOrb.defaultMassKg,
      [-3.8 + i * 0.65, 1.2 + i * 0.35, 3.8],
      'quantumOrb'
    );
  }

  // Council Table physical chips
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addEntry(
      `council-chip-${i}`,
      'chip',
      createShapeForKind('chip'),
      PHYSICS_MATERIAL_PRESETS.acrylicChip.defaultMassKg,
      [Math.cos(a) * 2.4, 2.1 + (i % 2) * 0.2, Math.sin(a) * 1.6],
      'acrylicChip'
    );
  }

  simulationReadyForImpact = true;

  function spawnPhysicsObject(
    kind: PhysicsObjectKind,
    materialId?: PhysicsMaterialPresetId,
    pos?: [number, number, number]
  ): PhysicsBodyEntry {
    const chosenMaterial = materialId ?? activeMaterialPresetId ?? defaultMaterialForKind(kind);
    const matSpec = PHYSICS_MATERIAL_PRESETS[chosenMaterial];
    const targetPos: [number, number, number] = pos ?? [
      vaultCenter[0] + (Math.random() - 0.5) * 1.4,
      3.6 + Math.random() * 1.4,
      vaultCenter[2] + (Math.random() - 0.5) * 1.4,
    ];
    const entry = addEntry(
      `phys-${kind}-${coinCounter++}`,
      kind,
      createShapeForKind(kind),
      Math.max(0.35, matSpec.defaultMassKg),
      targetPos,
      chosenMaterial
    );
    entry.body.wakeUp();
    entry.body.velocity.set(
      (Math.random() - 0.5) * 2.6,
      -1.8,
      (Math.random() - 0.5) * 2.6
    );
    entry.body.angularVelocity.set(
      (Math.random() - 0.5) * 7,
      (Math.random() - 0.5) * 7,
      (Math.random() - 0.5) * 7
    );
    triggerParticleShockwave(
      particleField,
      targetPos,
      2.9,
      colorTintForKind(kind, chosenMaterial)
    );
    return entry;
  }

  function spawnGoldCoin(pos?: [number, number, number]): PhysicsBodyEntry {
    const isBullion = coinCounter % 4 === 0;
    return spawnPhysicsObject(isBullion ? 'bullion' : 'coin', activeMaterialPresetId, pos);
  }

  function applyRadialForceField(
    origin: [number, number, number],
    radiusMeters: number,
    strength: number,
    mode: PhysicsForceFieldMode
  ): PhysicsForceResponseResult[] {
    const results: PhysicsForceResponseResult[] = [];
    bodies.forEach((entry) => {
      const calc = computeForceFieldImpulseOnBody({
        bodyPosition: [
          entry.body.position.x,
          entry.body.position.y,
          entry.body.position.z,
        ],
        bodyMassKg: entry.body.mass,
        origin,
        radiusMeters,
        strength,
        mode,
      });
      if (!calc.withinRadius) return;

      entry.body.wakeUp();
      entry.body.applyImpulse(
        new CANNON.Vec3(calc.impulse[0], calc.impulse[1], calc.impulse[2])
      );
      entry.body.angularVelocity.set(
        entry.body.angularVelocity.x + calc.torque[0],
        entry.body.angularVelocity.y + calc.torque[1],
        entry.body.angularVelocity.z + calc.torque[2]
      );

      const postSpeed = Number(entry.body.velocity.length().toFixed(3));
      results.push({
        bodyId: entry.id,
        distanceMeters: calc.distanceMeters,
        impulseVector: calc.impulse,
        impulseMagnitudeNs: calc.impulseMagnitudeNs,
        torqueVector: calc.torque,
        postVelocityMagnitudeMs: postSpeed,
      });
    });

    const waveColor: [number, number, number] =
      mode === 'vortex'
        ? [0.66, 0.33, 0.97]
        : mode === 'attract'
          ? [0.02, 0.71, 0.83]
          : [0.98, 0.82, 0.15];
    triggerParticleShockwave(particleField, origin, Math.min(7.5, strength * 0.7), waveColor);
    return results;
  }

  function triggerPhysicsBurst() {
    applyRadialForceField([-1.5, 0.5, 5.2], 14.0, 7.8, 'repel');
    applyRadialForceField([-7.0, 0.6, 2.0], 10.0, 8.2, 'repel');
  }

  function setGravityPreset(presetId: PhysicsGravityPresetId): PhysicsGravityPresetSpec {
    const spec = PHYSICS_GRAVITY_PRESETS[presetId] ?? PHYSICS_GRAVITY_PRESETS.deck;
    currentGravityPresetId = spec.id;
    world.gravity.set(spec.gravityVector[0], spec.gravityVector[1], spec.gravityVector[2]);
    bodies.forEach((entry) => {
      entry.body.wakeUp();
      if (spec.id === 'zeroG') {
        // Give gently floating upward drift when entering microgravity
        entry.body.velocity.y += 1.25 + (Math.random() - 0.2) * 0.8;
        entry.body.angularVelocity.set(
          (Math.random() - 0.5) * 2.4,
          (Math.random() - 0.5) * 2.4,
          (Math.random() - 0.5) * 2.4
        );
      }
    });
    return spec;
  }

  function setGravityVector(vec: [number, number, number]) {
    world.gravity.set(vec[0], vec[1], vec[2]);
    bodies.forEach((entry) => entry.body.wakeUp());
  }

  function setActiveMaterialPreset(
    materialId: PhysicsMaterialPresetId
  ): PhysicsMaterialPresetSpec {
    const spec =
      PHYSICS_MATERIAL_PRESETS[materialId] ?? PHYSICS_MATERIAL_PRESETS.sovereignGold;
    activeMaterialPresetId = spec.id;
    // Update existing dynamic bodies' material & damping so user immediately feels the material shift
    bodies.forEach((entry) => {
      entry.materialId = spec.id;
      entry.body.material = cannonMaterials[spec.id];
      entry.body.linearDamping = spec.linearDamping;
      entry.body.angularDamping = spec.angularDamping;
      entry.body.wakeUp();
    });
    return spec;
  }

  function getTelemetrySnapshot(): PhysicsTelemetrySnapshot {
    let awakeCount = 0;
    let sleepingCount = 0;
    let totalKe = 0;
    let speedSum = 0;

    bodies.forEach((entry) => {
      const v2 = entry.body.velocity.lengthSquared();
      const w2 = entry.body.angularVelocity.lengthSquared();
      const speed = Math.sqrt(v2);
      speedSum += speed;
      // Translational + rotational kinetic energy (J)
      totalKe += 0.5 * entry.body.mass * v2 + 0.1 * entry.body.mass * w2;
      if (entry.body.sleepState === CANNON.Body.SLEEPING || speed < 0.05) {
        sleepingCount++;
      } else {
        awakeCount++;
      }
    });

    const gSpec = PHYSICS_GRAVITY_PRESETS[currentGravityPresetId];
    return {
      gravityPresetId: currentGravityPresetId,
      gravityVector: [world.gravity.x, world.gravity.y, world.gravity.z],
      gravityLabel: gSpec.badgeText,
      activeMaterialPresetId,
      solverIterations: solver.iterations,
      totalBodyCount: bodies.size,
      awakeBodyCount: awakeCount,
      sleepingBodyCount: sleepingCount,
      totalKineticEnergyJoules: Number(totalKe.toFixed(2)),
      avgLinearSpeedMs: Number((speedSum / Math.max(1, bodies.size)).toFixed(3)),
      peakImpactVelocityMs,
      totalCollisions,
      lastCollisionSummary,
    };
  }

  function slamGavel() {
    bodies.forEach((entry) => {
      if (entry.kind === 'chip') {
        entry.body.wakeUp();
        entry.body.applyImpulse(
          new CANNON.Vec3(
            (Math.random() - 0.5) * 2.5,
            3.2 + Math.random() * 2.4,
            (Math.random() - 0.5) * 2.5
          )
        );
      }
    });
    triggerParticleShockwave(particleField, [0, 1.8, 0], 5.4, [0.0, 0.96, 0.61]);
  }

  function applyImpulseToBody(id: string, impulse: [number, number, number]): boolean {
    const entry = bodies.get(id);
    if (!entry) return false;
    entry.body.wakeUp();
    entry.body.applyImpulse(new CANNON.Vec3(impulse[0], impulse[1], impulse[2]));
    const mag = Math.hypot(impulse[0], impulse[1], impulse[2]);
    if (mag > 0.5) {
      triggerParticleShockwave(
        particleField,
        [entry.body.position.x, entry.body.position.y, entry.body.position.z],
        Math.min(6.0, mag * 0.45),
        colorTintForKind(entry.kind, entry.materialId)
      );
    }
    return true;
  }

  function resetBodies() {
    bodies.forEach((entry) => {
      entry.body.position.set(
        entry.initialPosition[0],
        entry.initialPosition[1] + 0.5,
        entry.initialPosition[2]
      );
      entry.body.velocity.set(0, 0, 0);
      entry.body.angularVelocity.set(0, 0, 0);
      entry.body.wakeUp();
    });
  }

  function step(dt: number, elapsedTime = 0) {
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    simClockSec += clampedDt;
    world.step(1 / 60, clampedDt, 4);

    // Keep dynamic bodies gently constrained within deck bounds so none fall into infinity
    bodies.forEach((entry) => {
      const matSpec =
        PHYSICS_MATERIAL_PRESETS[entry.materialId] ?? PHYSICS_MATERIAL_PRESETS.sovereignGold;

      if (entry.body.position.y < 0.24) {
        const downSpeed = Math.abs(entry.body.velocity.y);
        const lastTime = bodyLastImpactTime.get(entry.id) ?? -10;
        if (downSpeed > 1.8) {
          totalCollisions += 1;
          entry.lastImpactVelocityMs = Number(downSpeed.toFixed(2));
          if (downSpeed > peakImpactVelocityMs) {
            peakImpactVelocityMs = Number(downSpeed.toFixed(2));
          }
          lastCollisionSummary = `${entry.materialId} ↔ titaniumDeck (${downSpeed.toFixed(1)} m/s)`;
        }
        if (
          simClockSec > 0.8 &&
          downSpeed > 2.6 &&
          simClockSec - lastTime > 0.45 &&
          particleField.shockwaves.length < 4
        ) {
          bodyLastImpactTime.set(entry.id, simClockSec);
          triggerParticleShockwave(
            particleField,
            [entry.body.position.x, 0.25, entry.body.position.z],
            Math.min(4.8, downSpeed * 0.45),
            colorTintForKind(entry.kind, entry.materialId)
          );
        }
        entry.body.position.y = 0.24;
        if (entry.body.velocity.y < 0) {
          entry.body.velocity.y *= -matSpec.restitution;
        }
      }

      // Ceiling containment in Zero-G or high-impulse blasts
      if (entry.body.position.y > 11.5) {
        entry.body.position.y = 11.5;
        if (entry.body.velocity.y > 0) {
          entry.body.velocity.y *= -matSpec.restitution;
        }
      }

      // Deck perimeter containment walls (elastic wall rebound before hard reset)
      if (Math.abs(entry.body.position.x) > 12.5) {
        entry.body.position.x = Math.sign(entry.body.position.x) * 12.4;
        entry.body.velocity.x *= -matSpec.restitution;
      }
      if (Math.abs(entry.body.position.z) > 12.5) {
        entry.body.position.z = Math.sign(entry.body.position.z) * 12.4;
        entry.body.velocity.z *= -matSpec.restitution;
      }
    });

    stepAmbientParticleField(particleField, clampedDt, elapsedTime);
  }

  function removeBody(id: string): boolean {
    const entry = bodies.get(id);
    if (!entry) return false;
    const listener = collideListeners.get(entry.body);
    if (listener) {
      entry.body.removeEventListener('collide', listener);
      collideListeners.delete(entry.body);
    }
    world.removeBody(entry.body);
    bodies.delete(id);
    bodyLastImpactTime.delete(id);
    return true;
  }

  function dispose() {
    simulationReadyForImpact = false;
    bodies.forEach((entry) => {
      const listener = collideListeners.get(entry.body);
      if (listener) {
        entry.body.removeEventListener('collide', listener);
      }
      world.removeBody(entry.body);
    });
    collideListeners.clear();
    bodies.clear();
    bodyLastImpactTime.clear();
    staticObstacles.forEach((obstacle) => {
      world.removeBody(obstacle);
    });
    staticObstacles.length = 0;
  }

  return {
    world,
    bodies,
    staticObstacles,
    particleField,
    step,
    spawnGoldCoin,
    spawnPhysicsObject,
    triggerPhysicsBurst,
    applyRadialForceField,
    setGravityPreset,
    setGravityVector,
    setActiveMaterialPreset,
    getTelemetrySnapshot,
    slamGavel,
    applyImpulseToBody,
    resetBodies,
    removeBody,
    dispose,
  };
}
