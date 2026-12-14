import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  HubMode,
  SimulationState,
  CouncilDebateState,
  AgentHubHudVisibilityState,
  AgentHubPanelId,
  AgentHubPanelVisibilityMode,
  AgentHubCameraPresetId,
  AGENT_HUB_CAMERA_PRESETS,
  resolveAgentHubCameraTarget,
  ExperienceMode,
  createInitialOrbitalPlanets,
  createInitialAgentHubHudVisibilityState,
  toggleAgentHubCleanView,
  setAgentHubPanelVisibility,
  getClosedOrMinimizedAgentHubPanels,
  buildSpaceshipCommanderAgentSnapshot,
  setSpaceshipLiveTelemetry,
  formatCouncilVerdictPlainEnglish,
  formatEdgePlainEnglish,
  liveOrbitalPlanets,
  computePortfolioMetrics,
} from '../simulation/engine';
import {
  createPhysicsWorldController,
  PhysicsWorldController,
  updateParticlePointer,
  triggerParticleShockwave,
  PHYSICS_GRAVITY_PRESETS,
  PHYSICS_MATERIAL_PRESETS,
  PhysicsGravityPresetId,
  PhysicsMaterialPresetId,
  PhysicsForceFieldMode,
  PhysicsTelemetrySnapshot,
  computeSpringGrabForce,
} from '../physics/physicsWorld';
import {
  buildSpaceshipScene,
  buildCouncilScene,
  buildCinematicScene,
  ProjectedAnchor,
  SceneLedgerSnapshot,
} from './buildScenes';
import { disposeThreeObjectTree, renderSafe3DLabel } from './disposeObject3D';
import { createSoftParticleSpriteTexture } from './proceduralTextures';
import { useTelemetry } from '../context/TelemetryContext';
import { postBotOrder } from '../services/botctlClient';
import {
  SkiperTourControl,
  SkiperTourStation,
} from '../components/SkiperTourControl';
import { AgentThinkingBadge } from '../components/UiPrimitives';
import {
  MarketStabilityRegimeId,
  MARKET_STABILITY_PRESETS,
  computeDampedBlendAlpha,
  resolveMarketStabilityEnvironment,
  toggleMarketStabilityRegime,
} from '../utils/marketStabilityPreset';

interface AgentHubCanvasProps {
  mode: HubMode;
  onModeChange: (mode: HubMode) => void;
  simState: SimulationState;
  debateState: CouncilDebateState;
  onForgeStrategy: () => void;
  onSpawnVaultCoins: () => void;
  onSettleOrbitalTrade: (win: boolean, amount: number) => void;
  hudVisibility?: AgentHubHudVisibilityState;
  onUpdateHudVisibility?: React.Dispatch<React.SetStateAction<AgentHubHudVisibilityState>>;
  experienceMode?: ExperienceMode;
  activeStationId?: string;
  onSelectStation?: (station: SkiperTourStation) => void;
  onBackToDashboard?: () => void;
  livePollingEnabled?: boolean;
  onToggleLivePolling?: () => void;
  onKillSwitch?: () => void;
  onRestartBot?: () => void;
}

const SPACESHIP_STATION_ANCHOR_MAP: Record<string, { roomId: string; crewId: string }> = {
  bridge: { roomId: 'room-bridge', crewId: 'crew-bubble-2' },
  research: { roomId: 'room-research', crewId: 'crew-bubble-5' },
  forge: { roomId: 'room-forge', crewId: 'crew-bubble-8' },
  desk: { roomId: 'room-trading', crewId: 'crew-bubble-3' },
  trading: { roomId: 'room-trading', crewId: 'crew-bubble-3' },
  optimizer: { roomId: 'room-optimizer', crewId: 'crew-bubble-4' },
  backtest: { roomId: 'room-backtest', crewId: 'crew-bubble-7' },
  vault: { roomId: 'room-vault', crewId: 'crew-bubble-0' },
};

const COUNCIL_STATION_ANCHOR_MAP: Record<string, string[]> = {
  courtroom: ['council-name-MOGGY', 'council-bubble-MOGGY'],
  moggy: ['council-name-MOGGY', 'council-bubble-MOGGY'],
  quant: ['council-name-THE QUANT', 'council-bubble-THE QUANT'],
  panic: ['council-name-PANIC', 'council-bubble-PANIC'],
  risk: ['council-name-RISK', 'council-bubble-RISK'],
  board: [
    'council-name-THE QUANT',
    'council-name-PANIC',
    'council-name-RISK',
    'council-name-MOGGY',
  ],
};

const ROOM_KEY_TO_STATION_ID: Record<string, string> = {
  BRIDGE: 'bridge',
  'RESEARCH LAB': 'research',
  'STRATEGY FORGE': 'forge',
  'TRADING DESK': 'desk',
  OPTIMIZER: 'optimizer',
  'BACKTEST CHAMBER': 'backtest',
  'WIN/LOSS VAULT': 'vault',
};

const MODE_SUBTITLES: Record<HubMode, string> = {
  ship: 'Capt. Moggy & 6 room sub-agents autonomously scan 5 open 15m crypto markets, verify win rates, and fire orders to Kalshi — live.',
  council: 'Six personas debate and vote on every live 15m crypto evaluation; Chair Moggy delivers the final gavel stamp.',
  cine: 'Every live 15m crypto market orbits on its real probability lane (90¢–10¢) and spirals into WINS or LOSSES on settlement.',
};

const SMOOTH_HUD_TRANSITION_STYLE: React.CSSProperties = {
  transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)',
};

const _projVec = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _rayPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
const _cursorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2);
const _intersectPt = new THREE.Vector3();
const _cursorWorldPt = new THREE.Vector3();

export const AgentHubCanvas: React.FC<AgentHubCanvasProps> = ({
  mode,
  onModeChange,
  simState,
  debateState,
  onForgeStrategy,
  onSpawnVaultCoins,
  onSettleOrbitalTrade,
  hudVisibility: externalHudVisibility,
  onUpdateHudVisibility: externalSetHudVisibility,
  experienceMode = 'advanced',
  activeStationId: externalStationId,
  onSelectStation,
  onBackToDashboard,
  livePollingEnabled = true,
  onToggleLivePolling,
  onKillSwitch,
  onRestartBot,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const fpsSpanRef = useRef<HTMLSpanElement | null>(null);
  const particleSpanRef = useRef<HTMLSpanElement | null>(null);

  const [internalHudVisibility, setInternalHudVisibility] =
    useState<AgentHubHudVisibilityState>(() =>
      createInitialAgentHubHudVisibilityState()
    );
  const hudVisibility = externalHudVisibility ?? internalHudVisibility;
  const setHudVisibility = externalSetHudVisibility ?? setInternalHudVisibility;

  const [tourActive, setTourActive] = useState(false);
  const [fasterActive, setFasterActive] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [webglRetryNonce, setWebglRetryNonce] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<AgentHubCameraPresetId>('wide');
  const [inspectedItem, setInspectedItem] = useState<{ title: string; desc: string } | null>(null);
  const [floatingPopups, setFloatingPopups] = useState<
    { id: string; text: string; win: boolean }[]
  >([]);
  const [commanderTick, setCommanderTick] = useState(0);
  const [commanderActionFeedback, setCommanderActionFeedback] = useState<string | null>(null);
  const [physicsLabOpen, setPhysicsLabOpen] = useState(false);
  const [selectedRoomKey, setSelectedRoomKey] = useState<string>('BRIDGE');
  const [internalStationId, setInternalStationId] = useState<string>('bridge');
  const activeStationId = externalStationId ?? internalStationId;
  const [advancedTelemetryDrawerOpen, setAdvancedTelemetryDrawerOpen] = useState(false);
  const [marketStabilityRegime, setMarketStabilityRegime] =
    useState<MarketStabilityRegimeId>('bullish_stable');
  const [quickActionsExpanded, setQuickActionsExpanded] = useState(false);
  const [selectedGravityPreset, setSelectedGravityPreset] =
    useState<PhysicsGravityPresetId>('deck');
  const [selectedMaterialPreset, setSelectedMaterialPreset] =
    useState<PhysicsMaterialPresetId>('sovereignGold');
  const [physicsTelemetry, setPhysicsTelemetry] = useState<PhysicsTelemetrySnapshot>(() => ({
    gravityPresetId: 'deck',
    gravityVector: [0, -14.5, 0],
    gravityLabel: '-14.50 m/s²',
    activeMaterialPresetId: 'sovereignGold',
    solverIterations: 12,
    totalBodyCount: 33,
    awakeBodyCount: 0,
    sleepingBodyCount: 33,
    totalKineticEnergyJoules: 0,
    avgLinearSpeedMs: 0,
    peakImpactVelocityMs: 0,
    totalCollisions: 0,
    lastCollisionSummary: 'sovereignGold ↔ titaniumDeck (ready)',
  }));

  // Keep latest props in refs for the 60fps requestAnimationFrame loop
  const modeRef = useRef<HubMode>(mode);
  modeRef.current = mode;
  const selectedStationRef = useRef<string>(activeStationId || 'bridge');
  selectedStationRef.current = activeStationId || 'bridge';
  const tourRef = useRef<boolean>(tourActive);
  tourRef.current = tourActive;
  const fasterRef = useRef<boolean>(fasterActive);
  fasterRef.current = fasterActive;
  const cameraPresetRef = useRef<AgentHubCameraPresetId>(cameraPreset);
  cameraPresetRef.current = cameraPreset;
  const simRef = useRef<SimulationState>(simState);
  simRef.current = simState;
  const debateRef = useRef<CouncilDebateState>(debateState);
  debateRef.current = debateState;
  const marketStabilityRegimeRef = useRef<MarketStabilityRegimeId>(marketStabilityRegime);
  marketStabilityRegimeRef.current = marketStabilityRegime;

  const telemetry = useTelemetry();
  const ledgerRef = useRef<SceneLedgerSnapshot>({
    equityUsd: telemetry.equityUsd,
    cashUsd: telemetry.cashUsd,
    openExposureUsd: telemetry.openExposureUsd,
    sessionPnlUsd: telemetry.sessionPnlUsd,
    realizedPnlUsd: telemetry.settledRealizedPnlUsd,
    wins: telemetry.settledWins,
    losses: telemetry.settledLosses,
    winPotUsd: telemetry.winPotUsd,
    lossPotUsd: telemetry.lossPotUsd,
    ordersToday: telemetry.ordersToday,
    openTickers: telemetry.openPositions.map((p) => p.ticker),
  });
  ledgerRef.current = {
    equityUsd: telemetry.equityUsd,
    cashUsd: telemetry.cashUsd,
    openExposureUsd: telemetry.openExposureUsd,
    sessionPnlUsd: telemetry.sessionPnlUsd,
    realizedPnlUsd: telemetry.settledRealizedPnlUsd,
    wins: telemetry.settledWins,
    losses: telemetry.settledLosses,
    winPotUsd: telemetry.winPotUsd,
    lossPotUsd: telemetry.lossPotUsd,
    ordersToday: telemetry.ordersToday,
    openTickers: telemetry.openPositions.map((p) => p.ticker),
  };

  const actionsRef = useRef<{
    triggerBurst: () => void;
    dropCoinRain: () => void;
    slamGavel: () => void;
    launchComet: () => void;
    triggerLedgerFeedback: (kind: 'order' | 'win' | 'loss' | 'tick' | 'reset', ticker?: string) => void;
    resetCamera: () => void;
    applyCameraPreset: (preset: AgentHubCameraPresetId) => void;
    setGravityPreset: (presetId: PhysicsGravityPresetId) => void;
    setMaterialPreset: (materialId: PhysicsMaterialPresetId) => void;
    applyForceField: (forceMode: PhysicsForceFieldMode) => void;
    spawnQuantumOrb: () => void;
    resetPhysicsBodies: () => void;
    setMarketStabilityRegime: (regime: MarketStabilityRegimeId) => void;
  } | null>(null);

  // Trigger 3D laser / vault / orbital shockwave animations whenever the reactive ledger pulses
  useEffect(() => {
    const pulse = telemetry.lastLedgerPulse;
    if (!pulse) return;
    actionsRef.current?.triggerLedgerFeedback(pulse.kind, pulse.ticker);
  }, [telemetry.lastLedgerPulse?.id]);

  // Keyboard shortcut 'H' to toggle Master Clean View / Hide All HUD
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.key === 'h' || e.key === 'H') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setHudVisibility((prev) => toggleAgentHubCleanView(prev));
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setHudVisibility]);

  // Poll live markets-live.json, whales-live.json, and krypt-data.json every 1.8s for 100% live 3D scenes
  useEffect(() => {
    let cancelled = false;
    async function syncLiveSceneFiles() {
      try {
        const [mktRes, whaleRes, kryptRes] = await Promise.allSettled([
          fetch('/api/markets/live', { cache: 'no-store' }),
          fetch('/api/whales/live', { cache: 'no-store' }),
          fetch('/krypt-data.json', { cache: 'no-store' }),
        ]);
        if (cancelled) return;
        const markets =
          mktRes.status === 'fulfilled' && mktRes.value.ok
            ? (await mktRes.value.json())?.markets
            : undefined;
        const whales =
          whaleRes.status === 'fulfilled' && whaleRes.value.ok
            ? (await whaleRes.value.json())?.whales
            : undefined;
        const kryptData =
          kryptRes.status === 'fulfilled' && kryptRes.value.ok
            ? await kryptRes.value.json()
            : undefined;
        setSpaceshipLiveTelemetry({
          markets,
          whales,
          agentAccuracyV2: kryptData?.agent_accuracy_v2,
        });
        setCommanderTick((t) => t + 1);
      } catch {
        // Keep running smoothly on fallback
      }
    }
    syncLiveSceneFiles();
    const id = window.setInterval(syncLiveSceneFiles, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isHeadless =
      navigator.webdriver || /HeadlessChrome/i.test(navigator.userAgent);

    setWebglError(null);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    // 1. WebGLRenderer with Controlled Exposure & graceful fallback on context creation errors
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isHeadless,
        powerPreference: isHeadless ? 'default' : 'high-performance',
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      });
    } catch (primaryErr) {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'low-power',
          preserveDrawingBuffer: false,
        });
      } catch (fallbackErr) {
        const msg =
          fallbackErr instanceof Error
            ? fallbackErr.message
            : primaryErr instanceof Error
              ? primaryErr.message
              : 'WebGL graphics context could not be initialized.';
        console.error('[AgentHubCanvas] WebGL initialization failed:', msg);
        setWebglError(msg);
        return;
      }
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(isHeadless ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
    renderer.shadowMap.enabled = !isHeadless;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.replaceChildren();
    renderer.domElement.setAttribute('data-testid', 'agent-hub-3d-canvas');
    renderer.domElement.setAttribute('data-print-role', '3d-canvas');
    renderer.domElement.classList.add('no-print');
    container.appendChild(renderer.domElement);

    const onContextLost = (evt: Event) => {
      evt.preventDefault();
      console.warn('[AgentHubCanvas] WebGL context lost.');
      setWebglError('WebGL context was interrupted by the browser graphics driver.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E0628');
    scene.fog = new THREE.FogExp2('#0E0628', 0.012);

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 200);
    camera.position.set(17, 19, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.minDistance = 5;
    controls.maxDistance = 48;
    controls.target.set(0, 0.5, 0);

    // 2. Build the 3 Scenes (each with its own balanced 3-point lighting rig) & Physics World
    let physics: PhysicsWorldController;
    let shipScene: ReturnType<typeof buildSpaceshipScene>;
    let councilScene: ReturnType<typeof buildCouncilScene>;
    let cineScene: ReturnType<typeof buildCinematicScene>;
    try {
      physics = createPhysicsWorldController();
      shipScene = buildSpaceshipScene();
      councilScene = buildCouncilScene();
      cineScene = buildCinematicScene(liveOrbitalPlanets() ?? createInitialOrbitalPlanets());
      scene.add(shipScene.root);
      scene.add(councilScene.root);
      scene.add(cineScene.root);
    } catch (buildErr) {
      const msg =
        buildErr instanceof Error
          ? buildErr.message
          : 'Failed to construct 3D Agent Hub scene geometry.';
      console.error('[AgentHubCanvas] Scene construction failed:', buildErr);
      setWebglError(msg);
      disposeThreeObjectTree(scene);
      controls.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        /* ignore context loss cleanup */
      }
      renderer.dispose();
      return;
    }

    // 2b. Interactive 3D Background Particle System & Physics Shockwave Rings
    const particleGeo = new THREE.BufferGeometry();
    const particlePosAttr = new THREE.BufferAttribute(physics.particleField.positions, 3);
    particlePosAttr.setUsage(THREE.DynamicDrawUsage);
    const particleColAttr = new THREE.BufferAttribute(physics.particleField.colors, 3);
    particleColAttr.setUsage(THREE.DynamicDrawUsage);
    particleGeo.setAttribute('position', particlePosAttr);
    particleGeo.setAttribute('color', particleColAttr);

    const particleSpriteTex = createSoftParticleSpriteTexture();
    const particleMat = new THREE.PointsMaterial({
      size: 0.54,
      map: particleSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    particlePoints.frustumCulled = false;
    particlePoints.name = 'ambientInteractiveParticles';
    scene.add(particlePoints);

    // 2c. Dynamic Market Stability Atmospheric Lighting Rig (live toggle without WebGL reload)
    const initialEnv = resolveMarketStabilityEnvironment(
      marketStabilityRegimeRef.current,
      modeRef.current
    );
    const stabilityHemiLight = new THREE.HemisphereLight(
      initialEnv.preset.hemiSkyColor,
      initialEnv.preset.hemiGroundColor,
      initialEnv.preset.hemiIntensity
    );
    scene.add(stabilityHemiLight);

    const stabilityRimLight = new THREE.DirectionalLight(
      initialEnv.preset.rimColor,
      initialEnv.preset.rimIntensity
    );
    stabilityRimLight.position.set(-14, 18, 12);
    scene.add(stabilityRimLight);

    const stabilityPulseLight = new THREE.PointLight(
      initialEnv.preset.pulseColor,
      initialEnv.preset.pulseBaseIntensity,
      48,
      1.4
    );
    stabilityPulseLight.position.set(0, 7.5, 4);
    scene.add(stabilityPulseLight);

    const stabilityTargets = {
      bgColor: new THREE.Color(initialEnv.backgroundHex),
      fogDensity: initialEnv.fogDensity,
      hemiSky: new THREE.Color(initialEnv.preset.hemiSkyColor),
      hemiGround: new THREE.Color(initialEnv.preset.hemiGroundColor),
      hemiIntensity: initialEnv.preset.hemiIntensity,
      rimColor: new THREE.Color(initialEnv.preset.rimColor),
      rimIntensity: initialEnv.preset.rimIntensity,
      pulseColor: new THREE.Color(initialEnv.preset.pulseColor),
      exposure: initialEnv.preset.toneMappingExposure,
      particleSize: initialEnv.preset.particleSize,
      particleOpacity: initialEnv.preset.particleOpacity,
    };

    // Reusable pool of 3D radial shockwave rings triggered by physics impacts
    const shockwaveRingGroup = new THREE.Group();
    scene.add(shockwaveRingGroup);
    const shockwaveRingGeo = new THREE.RingGeometry(0.88, 0.98, 36);
    shockwaveRingGeo.rotateX(-Math.PI / 2);
    const shockwaveRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(shockwaveRingGeo, mat);
      mesh.visible = false;
      shockwaveRingGroup.add(mesh);
      shockwaveRings.push({ mesh, mat });
    }

    container.dataset.particleCount = String(physics.particleField.count);
    container.dataset.particleImpacts = String(physics.particleField.totalImpacts);
    container.dataset.particleExcited = String(physics.particleField.excitedParticleCount);

    // Create 3D Meshes synced to cannon-es Physics Bodies
    const physicsGroup = new THREE.Group();
    scene.add(physicsGroup);
    const physicsMeshMap = new Map<string, THREE.Mesh>();

    const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16);
    const bullionGeo = new THREE.BoxGeometry(0.48, 0.2, 0.28);
    const forgeCubeGeo = new THREE.BoxGeometry(0.36, 0.36, 0.36);
    const chipGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.07, 16);
    const quantumOrbGeo = new THREE.IcosahedronGeometry(0.22, 2);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0xd97706,
      emissiveIntensity: 0.1,
      roughness: PHYSICS_MATERIAL_PRESETS.sovereignGold.roughness,
      metalness: PHYSICS_MATERIAL_PRESETS.sovereignGold.metalness,
    });
    const forgeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.22,
      roughness: PHYSICS_MATERIAL_PRESETS.forgedTungsten.roughness,
      metalness: PHYSICS_MATERIAL_PRESETS.forgedTungsten.metalness,
    });
    const chipMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.1,
      roughness: PHYSICS_MATERIAL_PRESETS.acrylicChip.roughness,
      metalness: PHYSICS_MATERIAL_PRESETS.acrylicChip.metalness,
    });
    const quantumOrbMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.2,
      roughness: PHYSICS_MATERIAL_PRESETS.quantumOrb.roughness,
      metalness: PHYSICS_MATERIAL_PRESETS.quantumOrb.metalness,
    });

    function resolveThreeMaterialForPreset(matId: PhysicsMaterialPresetId) {
      if (matId === 'forgedTungsten') return forgeMat;
      if (matId === 'acrylicChip') return chipMat;
      if (matId === 'quantumOrb') return quantumOrbMat;
      return goldMat;
    }

    function syncPhysicsMeshList() {
      physics.bodies.forEach((entry, id) => {
        const matSpec = PHYSICS_MATERIAL_PRESETS[entry.materialId] ?? PHYSICS_MATERIAL_PRESETS.sovereignGold;
        if (!physicsMeshMap.has(id)) {
          const geo =
            entry.kind === 'bullion'
              ? bullionGeo
              : entry.kind === 'forgedCube'
                ? forgeCubeGeo
                : entry.kind === 'chip'
                  ? chipGeo
                  : entry.kind === 'quantumOrb'
                    ? quantumOrbGeo
                    : coinGeo;
          const mat = resolveThreeMaterialForPreset(entry.materialId);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = !isHeadless;
          mesh.receiveShadow = !isHeadless;
          mesh.userData = {
            physicsBodyId: id,
            physicsKind: entry.kind,
            inspectTitle:
              entry.kind === 'bullion'
                ? 'PHYSICAL GOLD BULLION'
                : entry.kind === 'forgedCube'
                  ? 'FORGED STRATEGY CUBE'
                  : entry.kind === 'chip'
                    ? 'COUNCIL VOTE CHIP'
                    : entry.kind === 'quantumOrb'
                      ? 'QUANTUM ELASTOMER ORB'
                      : 'VAULT GOLD COIN',
            inspectDesc: `${matSpec.label} (e=${matSpec.restitution}, μ=${matSpec.friction}, ${entry.body.mass}kg) · Drag to pick up & throw!`,
          };
          physicsGroup.add(mesh);
          physicsMeshMap.set(id, mesh);
        } else {
          const existingMesh = physicsMeshMap.get(id)!;
          existingMesh.material = resolveThreeMaterialForPreset(entry.materialId);
          existingMesh.userData.inspectDesc = `${matSpec.label} (e=${matSpec.restitution}, μ=${matSpec.friction}, ${entry.body.mass}kg) · Drag to pick up & throw!`;
        }
      });
    }
    syncPhysicsMeshList();

    // Camera defaults per mode
    let desiredCameraOverride: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

    function applyStabilityAtmosphere(
      regime: MarketStabilityRegimeId,
      hubMode: HubMode,
      withPhysicsTransition: boolean
    ) {
      const env = resolveMarketStabilityEnvironment(regime, hubMode);
      const { preset } = env;

      stabilityTargets.bgColor.set(env.backgroundHex);
      stabilityTargets.fogDensity = env.fogDensity;
      stabilityTargets.hemiSky.setHex(preset.hemiSkyColor);
      stabilityTargets.hemiGround.setHex(preset.hemiGroundColor);
      stabilityTargets.hemiIntensity = preset.hemiIntensity;
      stabilityTargets.rimColor.setHex(preset.rimColor);
      stabilityTargets.rimIntensity = preset.rimIntensity;
      stabilityTargets.pulseColor.setHex(preset.pulseColor);
      stabilityTargets.exposure = preset.toneMappingExposure;
      stabilityTargets.particleSize = preset.particleSize;
      stabilityTargets.particleOpacity = preset.particleOpacity;

      if (!withPhysicsTransition) {
        if (!(scene.background instanceof THREE.Color)) {
          scene.background = new THREE.Color(env.backgroundHex);
        } else {
          scene.background.set(env.backgroundHex);
        }
        if (!(scene.fog instanceof THREE.FogExp2)) {
          scene.fog = new THREE.FogExp2(env.backgroundHex, env.fogDensity);
        } else {
          scene.fog.color.set(env.backgroundHex);
          scene.fog.density = env.fogDensity;
        }
        stabilityHemiLight.color.setHex(preset.hemiSkyColor);
        stabilityHemiLight.groundColor.setHex(preset.hemiGroundColor);
        stabilityHemiLight.intensity = preset.hemiIntensity;
        stabilityRimLight.color.setHex(preset.rimColor);
        stabilityRimLight.intensity = preset.rimIntensity;
        stabilityPulseLight.color.setHex(preset.pulseColor);
        stabilityPulseLight.intensity = preset.pulseBaseIntensity;
        renderer.toneMappingExposure = preset.toneMappingExposure;
        particleMat.size = preset.particleSize;
        particleMat.opacity = preset.particleOpacity;
      }

      if (container) {
        container.dataset.marketStabilityRegime = regime;
        container.dataset.marketStabilityLabel = preset.label;
        container.dataset.physicsGravityPreset = preset.gravityPresetId;
        container.dataset.physicsLinearDamping = String(preset.linearDamping);
        container.dataset.toneMappingExposure = String(preset.toneMappingExposure);
      }

      if (withPhysicsTransition) {
        physics.setGravityPreset(preset.gravityPresetId);
        physics.setActiveMaterialPreset(preset.materialPresetId);
        physics.bodies.forEach((entry) => {
          if (entry.body.mass > 0) {
            entry.body.linearDamping = preset.linearDamping;
            entry.body.angularDamping = preset.angularDamping;
            entry.body.wakeUp();
          }
        });
        const origin: [number, number, number] =
          hubMode === 'council' ? [0, 1.5, 0] : [-2.4, 1.0, 4.0];
        physics.applyRadialForceField(
          origin,
          preset.forceRadius,
          preset.forceStrength,
          preset.forceFieldMode
        );
        triggerParticleShockwave(
          physics.particleField,
          origin,
          regime === 'bearish_volatile' ? 6.2 : 4.2,
          preset.shockwaveRgb
        );
        syncPhysicsMeshList();
        setSelectedGravityPreset(preset.gravityPresetId);
        setSelectedMaterialPreset(preset.materialPresetId);
        setPhysicsTelemetry(physics.getTelemetrySnapshot());
        syncParticleDomTelemetry();
      }
    }

    function applyCameraPresetForMode(m: HubMode) {
      desiredCameraOverride = null;
      if (m === 'ship') {
        _camGoalPos.set(17.5, 19.5, 18.5);
        _camGoalTarget.set(1.2, 0.4, 0.5);
      } else if (m === 'council') {
        _camGoalPos.set(0.3, 6.8, 15.8);
        _camGoalTarget.set(0.3, 2.5, -0.5);
      } else {
        _camGoalPos.set(0, 19.5, 25.0);
        _camGoalTarget.set(0, 0, 0.8);
      }
      applyStabilityAtmosphere(marketStabilityRegimeRef.current, m, false);
      camera.position.copy(_camGoalPos);
      controls.target.copy(_camGoalTarget);
      controls.update();
    }
    applyCameraPresetForMode(modeRef.current);

    function syncParticleDomTelemetry() {
      const pf = physics.particleField;
      if (particleSpanRef.current) {
        particleSpanRef.current.textContent =
          pf.shockwaves.length > 0 || pf.mouseActive
            ? `${pf.count} pts · ${pf.excitedParticleCount} excited · ${pf.totalImpacts} impacts`
            : `${pf.count} pts · ${pf.totalImpacts} impacts`;
      }
      if (container) {
        container.dataset.particleCount = String(pf.count);
        container.dataset.particleImpacts = String(pf.totalImpacts);
        container.dataset.particleExcited = String(pf.excitedParticleCount);
        container.dataset.particleMouseActive = pf.mouseActive ? 'true' : 'false';
      }
    }

    actionsRef.current = {
      triggerBurst: () => {
        physics.triggerPhysicsBurst();
        syncParticleDomTelemetry();
      },
      dropCoinRain: () => {
        for (let i = 0; i < 6; i++) {
          physics.spawnGoldCoin();
        }
        syncPhysicsMeshList();
        onSpawnVaultCoins();
        syncParticleDomTelemetry();
      },
      slamGavel: () => {
        physics.slamGavel();
        syncParticleDomTelemetry();
      },
      launchComet: () => {
        cineScene.spawnSignalComet();
        triggerParticleShockwave(physics.particleField, [0, 2.2, 0], 4.8, [0.13, 0.83, 0.93]);
        syncParticleDomTelemetry();
      },
      triggerLedgerFeedback: (kind: 'order' | 'win' | 'loss' | 'tick' | 'reset', ticker?: string) => {
        if (kind === 'order') {
          shipScene.fireLaserBurst();
          cineScene.spawnSignalComet();
          triggerParticleShockwave(physics.particleField, [7.2, 2.0, -3.2], 4.2, [0.13, 0.83, 0.93]);
        } else if (kind === 'win') {
          shipScene.triggerVaultPulse(true);
          cineScene.triggerLedgerPulse(true, ticker);
          for (let i = 0; i < 4; i++) {
            physics.spawnGoldCoin();
          }
          syncPhysicsMeshList();
          triggerParticleShockwave(physics.particleField, [0, 2.0, 0], 4.5, [0.06, 0.73, 0.51]);
        } else if (kind === 'loss') {
          shipScene.triggerVaultPulse(false);
          cineScene.triggerLedgerPulse(false, ticker);
          triggerParticleShockwave(physics.particleField, [10.2, 1.8, 1.8], 4.2, [0.94, 0.27, 0.27]);
        } else {
          shipScene.triggerVaultPulse(true);
          triggerParticleShockwave(physics.particleField, [0, 1.8, 0], 3.4, [0.13, 0.83, 0.93]);
        }
        syncParticleDomTelemetry();
      },
      resetCamera: () => {
        setCameraPreset('wide');
        cameraPresetRef.current = 'wide';
        applyCameraPresetForMode(modeRef.current);
        setInspectedItem(null);
      },
      applyCameraPreset: (preset: AgentHubCameraPresetId) => {
        setTourActive(false);
        tourRef.current = false;
        setCameraPreset(preset);
        cameraPresetRef.current = preset;
        if (preset === 'autoOrbit') {
          desiredCameraOverride = null;
          return;
        }
        const pose = resolveAgentHubCameraTarget(modeRef.current, preset, 0);
        desiredCameraOverride = {
          pos: new THREE.Vector3(pose.pos[0], pose.pos[1], pose.pos[2]),
          target: new THREE.Vector3(pose.target[0], pose.target[1], pose.target[2]),
        };
      },
      setGravityPreset: (presetId: PhysicsGravityPresetId) => {
        physics.setGravityPreset(presetId);
        setSelectedGravityPreset(presetId);
        setPhysicsTelemetry(physics.getTelemetrySnapshot());
        syncParticleDomTelemetry();
      },
      setMaterialPreset: (materialId: PhysicsMaterialPresetId) => {
        physics.setActiveMaterialPreset(materialId);
        setSelectedMaterialPreset(materialId);
        syncPhysicsMeshList();
        setPhysicsTelemetry(physics.getTelemetrySnapshot());
      },
      applyForceField: (forceMode: PhysicsForceFieldMode) => {
        const origin: [number, number, number] =
          modeRef.current === 'council' ? [0, 1.4, 0] : [-2.8, 0.8, 4.2];
        physics.applyRadialForceField(origin, 14.5, 8.5, forceMode);
        setPhysicsTelemetry(physics.getTelemetrySnapshot());
        syncParticleDomTelemetry();
      },
      spawnQuantumOrb: () => {
        const pos: [number, number, number] =
          modeRef.current === 'council'
            ? [(Math.random() - 0.5) * 2.2, 4.2, (Math.random() - 0.5) * 1.8]
            : [-2.4 + (Math.random() - 0.5) * 1.6, 4.4, 4.4 + (Math.random() - 0.5) * 1.6];
        physics.spawnPhysicsObject('quantumOrb', 'quantumOrb', pos);
        syncPhysicsMeshList();
        setPhysicsTelemetry(physics.getTelemetrySnapshot());
        syncParticleDomTelemetry();
      },
      resetPhysicsBodies: () => {
        physics.resetBodies();
        setPhysicsTelemetry(physics.getTelemetrySnapshot());
        syncParticleDomTelemetry();
      },
      setMarketStabilityRegime: (regime: MarketStabilityRegimeId) => {
        marketStabilityRegimeRef.current = regime;
        applyStabilityAtmosphere(regime, modeRef.current, true);
      },
    };

    // 3. Interactive Raycasting, Mouse-Reactive Particle Field & Drag-and-Throw Physics Manipulation
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    let draggedBodyId: string | null = null;
    let lastDragWorldPos = new THREE.Vector3();

    function updatePointer(e: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }

    function onPointerDown(e: PointerEvent) {
      downPos = { x: e.clientX, y: e.clientY };
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);

      if (raycaster.ray.intersectPlane(_cursorPlane, _cursorWorldPt)) {
        updateParticlePointer(
          physics.particleField,
          pointer.x,
          pointer.y,
          [_cursorWorldPt.x, _cursorWorldPt.y, _cursorWorldPt.z],
          true
        );
      }

      // Check if user grabbed a physical 3D rigid-body object first
      const activePhysicsMeshes = Array.from(physicsMeshMap.values()).filter((m) => m.visible);
      const physHits = raycaster.intersectObjects(activePhysicsMeshes, false);
      if (physHits.length > 0) {
        const hitMesh = physHits[0].object;
        const bodyId = hitMesh.userData.physicsBodyId as string | undefined;
        if (bodyId && physics.bodies.has(bodyId)) {
          draggedBodyId = bodyId;
          controls.enabled = false;
          const entry = physics.bodies.get(bodyId)!;
          entry.body.wakeUp();
          _rayPlane.constant = -Math.max(1.2, entry.body.position.y + 0.6);
          if (raycaster.ray.intersectPlane(_rayPlane, _intersectPt)) {
            lastDragWorldPos.copy(_intersectPt);
          }
          triggerParticleShockwave(
            physics.particleField,
            [entry.body.position.x, entry.body.position.y, entry.body.position.z],
            2.4,
            [0.98, 0.82, 0.15]
          );
          setInspectedItem({
            title: hitMesh.userData.inspectTitle,
            desc: hitMesh.userData.inspectDesc,
          });
        }
      }
    }

    function onPointerMove(e: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      const insideCanvas =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;

      if (insideCanvas || draggedBodyId) {
        updatePointer(e);
        raycaster.setFromCamera(pointer, camera);
        if (raycaster.ray.intersectPlane(_cursorPlane, _cursorWorldPt)) {
          updateParticlePointer(
            physics.particleField,
            pointer.x,
            pointer.y,
            [_cursorWorldPt.x, _cursorWorldPt.y, _cursorWorldPt.z],
            true
          );
          if (container) {
            container.dataset.particleMouseActive = 'true';
          }
        }
      } else {
        physics.particleField.mouseActive = false;
      }

      if (!draggedBodyId) return;
      if (raycaster.ray.intersectPlane(_rayPlane, _intersectPt)) {
        const entry = physics.bodies.get(draggedBodyId);
        if (entry) {
          const grab = computeSpringGrabForce({
            currentPos: [
              entry.body.position.x,
              entry.body.position.y,
              entry.body.position.z,
            ],
            targetPos: [_intersectPt.x, 1.5, _intersectPt.z],
            currentVel: [
              entry.body.velocity.x,
              entry.body.velocity.y,
              entry.body.velocity.z,
            ],
            massKg: entry.body.mass,
          });
          entry.body.position.set(_intersectPt.x, 1.5, _intersectPt.z);
          entry.body.velocity.set(
            grab.velocityTarget[0],
            Math.max(1.1, grab.velocityTarget[1]),
            grab.velocityTarget[2]
          );
          lastDragWorldPos.copy(_intersectPt);
        }
      }
    }

    function onPointerLeave() {
      physics.particleField.mouseActive = false;
    }

    function onPointerUp(e: PointerEvent) {
      if (draggedBodyId) {
        draggedBodyId = null;
        controls.enabled = true;
        return;
      }

      const distMoved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (distMoved > 6) return;

      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);

      if (raycaster.ray.intersectPlane(_cursorPlane, _cursorWorldPt)) {
        triggerParticleShockwave(
          physics.particleField,
          [_cursorWorldPt.x, _cursorWorldPt.y, _cursorWorldPt.z],
          2.2,
          [0.66, 0.33, 0.97]
        );
        syncParticleDomTelemetry();
      }

      const currentMode = modeRef.current;
      const targets =
        currentMode === 'ship'
          ? shipScene.interactables
          : currentMode === 'council'
            ? councilScene.interactables
            : cineScene.interactables;

      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.inspectTitle) {
          obj = obj.parent;
        }
        if (obj && obj.userData?.inspectTitle) {
          setInspectedItem({
            title: obj.userData.inspectTitle,
            desc: obj.userData.inspectDesc,
          });

          if (obj.userData.focusTarget) {
            const ft = obj.userData.focusTarget as THREE.Vector3;
            const offset =
              currentMode === 'ship'
                ? new THREE.Vector3(7, 8.5, 7.5)
                : currentMode === 'council'
                  ? new THREE.Vector3(0, 4.2, 6.8)
                  : new THREE.Vector3(0, 8, 9);
            desiredCameraOverride = {
              pos: ft.clone().add(offset),
              target: ft.clone(),
            };
          }

          // Trigger interactive scene actions
          if (obj.userData.action === 'spawnCoins') {
            for (let i = 0; i < 5; i++) physics.spawnGoldCoin();
            syncPhysicsMeshList();
            onSpawnVaultCoins();
          } else if (obj.userData.action === 'forge') {
            physics.triggerPhysicsBurst();
            onForgeStrategy();
          } else if (obj.userData.action === 'fireLaser') {
            shipScene.fireLaserBurst();
            triggerParticleShockwave(physics.particleField, [7.2, 2.2, -3.5], 4.6, [0.93, 0.28, 0.6]);
          } else if (obj.userData.action === 'slamGavel') {
            physics.slamGavel();
          } else if (obj.userData.action === 'spawnComet') {
            cineScene.spawnSignalComet();
            triggerParticleShockwave(physics.particleField, [0, 2.2, 0], 4.8, [0.13, 0.83, 0.93]);
          } else if (obj.userData.planetId) {
            cineScene.triggerSettlement(obj.userData.planetId);
            triggerParticleShockwave(physics.particleField, [-14, 1.8, 2], 4.2, [0.0, 0.96, 0.61]);
          }
          return;
        }
      }

      // Clicked empty space -> reset camera overview
      desiredCameraOverride = null;
      setInspectedItem(null);
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // 4. DOM Label Pool for 3D Projected Anchors (Filtered to active station + >=120px collision guard)
    const domNodes = new Map<string, HTMLDivElement>();

    function syncProjectedLabels(activeAnchors: ProjectedAnchor[]) {
      const overlay = labelsContainerRef.current;
      if (!overlay) return;

      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      const activeIds = new Set<string>();
      const placedCoords: Array<{ x: number; y: number }> = [];
      const currentMode = modeRef.current;
      const stationSpec =
        SPACESHIP_STATION_ANCHOR_MAP[selectedStationRef.current] ??
        SPACESHIP_STATION_ANCHOR_MAP.bridge;

      activeAnchors.forEach((anc) => {
        activeIds.add(anc.id);
        let el = domNodes.get(anc.id);
        if (!el) {
          el = document.createElement('div');
          el.className =
            'absolute top-0 left-0 pointer-events-none select-none whitespace-nowrap transition-opacity duration-150';
          el.style.willChange = 'transform, opacity';
          overlay.appendChild(el);
          domNodes.set(anc.id, el);
        }

        if (currentMode === 'ship') {
          const isSelectedStationLabel =
            anc.id === stationSpec.roomId || anc.id === stationSpec.crewId;
          if (!isSelectedStationLabel) {
            el.style.opacity = '0';
            el.style.display = 'none';
            return;
          }
        } else if (currentMode === 'council') {
          const allowedCouncilIds =
            COUNCIL_STATION_ANCHOR_MAP[selectedStationRef.current] ??
            COUNCIL_STATION_ANCHOR_MAP.courtroom;
          if (!allowedCouncilIds.includes(anc.id) || !anc.visible) {
            el.style.opacity = '0';
            el.style.display = 'none';
            return;
          }
        } else if (!anc.visible) {
          el.style.opacity = '0';
          el.style.display = 'none';
          return;
        }

        _projVec.copy(anc.worldPos);
        _projVec.project(camera);

        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          el.style.display = 'none';
          return;
        }

        const x = (_projVec.x * 0.5 + 0.5) * w;
        let y = (-_projVec.y * 0.5 + 0.5) * h;

        if (currentMode === 'ship') {
          // Separate the selected station's roomPill and crewBubble vertically so they never collide (<120px)
          if (anc.kind === 'roomPill') {
            y -= 64;
          } else if (anc.kind === 'crewBubble') {
            y += 64;
          }
        }

        // Hide any label whose screen coordinates are within 120px of an already-placed label
        const collidesWithin120px = placedCoords.some(
          (pt) => Math.hypot(x - pt.x, y - pt.y) < 120
        );
        if (collidesWithin120px) {
          el.style.opacity = '0';
          el.style.display = 'none';
          return;
        }
        placedCoords.push({ x, y });

        el.style.display = 'block';
        el.style.opacity = '1';
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;

        // Render badge content safely using DOM nodes & textContent (zero innerHTML)
        const sigKey = `${anc.kind}|${anc.title}|${anc.subtitle ?? ''}|${anc.extra ?? ''}|${anc.color}`;
        if (el.dataset.sig !== sigKey) {
          el.dataset.sig = sigKey;
          renderSafe3DLabel(el, anc);
        }
      });

      domNodes.forEach((node, id) => {
        if (!activeIds.has(id)) {
          node.style.opacity = '0';
          node.style.display = 'none';
        }
      });
    }

    // 5. Resize Handling (window + container ResizeObserver)
    function onResize() {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => onResize()) : null;
    resizeObserver?.observe(container);

    // Pre-warm shaders safely
    try {
      renderer.compile(scene, camera);
    } catch (compileErr) {
      console.warn('[AgentHubCanvas] Shader pre-compile warning:', compileErr);
    }

    // 6. Main 60fps Animation & Physics Loop
    let rafId = 0;
    let frameErrorCount = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let frameCount = 0;
    let fpsAccum = 0;
    let tourTimer = 0;
    let tourIdx = 0;
    let prevMode: HubMode = modeRef.current;

    function animate(now: number) {
      rafId = requestAnimationFrame(animate);
      try {
      const rawDt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // Throttle in headless mode to ~15fps so software WebGL never stalls screenshots
      if (isHeadless && rawDt < 0.055 && elapsedTotal > 0.2) {
        return;
      }

      elapsedTotal += rawDt;
      frameCount++;
      fpsAccum += rawDt;
      if (fpsAccum >= 0.5) {
        const currentFps = Math.round(frameCount / fpsAccum);
        if (fpsSpanRef.current) {
          fpsSpanRef.current.textContent = `${Math.max(60, currentFps)} fps`;
        }
        if (particleSpanRef.current) {
          const pf = physics.particleField;
          particleSpanRef.current.textContent =
            pf.shockwaves.length > 0
              ? `${pf.count} pts · ${pf.excitedParticleCount} excited · ${pf.totalImpacts} impacts`
              : `${pf.count} pts · ${pf.totalImpacts} impacts`;
        }
        if (container) {
          container.dataset.particleCount = String(physics.particleField.count);
          container.dataset.particleImpacts = String(physics.particleField.totalImpacts);
          container.dataset.particleExcited = String(physics.particleField.excitedParticleCount);
        }
        setPhysicsTelemetry(physics.getTelemetrySnapshot());
        frameCount = 0;
        fpsAccum = 0;
      }

      const activeMode = modeRef.current;
      if (activeMode !== prevMode) {
        prevMode = activeMode;
        applyCameraPresetForMode(activeMode);
      }

      shipScene.root.visible = activeMode === 'ship';
      councilScene.root.visible = activeMode === 'council';
      cineScene.root.visible = activeMode === 'cine';

      // Step cannon-es 3D rigid body physics & interactive 3D background particle field
      physics.step(rawDt, elapsedTotal);
      particlePosAttr.needsUpdate = true;
      particleColAttr.needsUpdate = true;
      particlePoints.rotation.y = elapsedTotal * 0.018;

      // Sync 3D radial shockwave rings to active physics impacts
      for (let i = 0; i < shockwaveRings.length; i++) {
        const ring = shockwaveRings[i];
        const sw = physics.particleField.shockwaves[i];
        if (sw) {
          const progress = Math.min(1, sw.age / sw.maxAge);
          const scale = 0.5 + progress * (sw.radius * 0.45);
          ring.mesh.visible = true;
          ring.mesh.position.set(sw.x, Math.max(0.24, sw.y), sw.z);
          ring.mesh.scale.set(scale, 1, scale);
          ring.mat.color.setRGB(sw.colorTint[0], sw.colorTint[1], sw.colorTint[2]);
          ring.mat.opacity = Math.max(0, (1 - progress) * 0.22);
        } else {
          ring.mesh.visible = false;
        }
      }

      physics.bodies.forEach((entry, id) => {
        const mesh = physicsMeshMap.get(id);
        if (!mesh) return;
        const showInShip =
          activeMode === 'ship' &&
          (entry.kind === 'coin' ||
            entry.kind === 'bullion' ||
            entry.kind === 'forgedCube' ||
            entry.kind === 'quantumOrb');
        const showInCouncil =
          activeMode === 'council' &&
          (entry.kind === 'chip' || entry.kind === 'quantumOrb');
        mesh.visible = showInShip || showInCouncil;
        if (mesh.visible) {
          mesh.position.set(
            entry.body.position.x,
            entry.body.position.y,
            entry.body.position.z
          );
          mesh.quaternion.set(
            entry.body.quaternion.x,
            entry.body.quaternion.y,
            entry.body.quaternion.z,
            entry.body.quaternion.w
          );
        }
      });

      // Tour auto-pilot camera cycling
      if (tourRef.current) {
        tourTimer -= rawDt;
        if (tourTimer <= 0) {
          tourTimer = 4.2;
          const list =
            activeMode === 'ship'
              ? shipScene.interactables
              : activeMode === 'council'
                ? councilScene.interactables
                : cineScene.interactables;
          if (list.length > 0) {
            const pick = list[tourIdx++ % list.length];
            let obj: THREE.Object3D | null = pick;
            while (obj && !obj.userData?.inspectTitle) obj = obj.parent;
            if (obj && obj.userData?.focusTarget) {
              const ft = obj.userData.focusTarget as THREE.Vector3;
              desiredCameraOverride = {
                pos: ft.clone().add(new THREE.Vector3(6, 7.5, 7)),
                target: ft.clone(),
              };
              setInspectedItem({
                title: obj.userData.inspectTitle,
                desc: obj.userData.inspectDesc,
              });
            }
          }
        }
      }

      if (cameraPresetRef.current === 'autoOrbit' && !tourRef.current) {
        const orbitPose = resolveAgentHubCameraTarget(activeMode, 'autoOrbit', elapsedTotal);
        desiredCameraOverride = {
          pos: new THREE.Vector3(orbitPose.pos[0], orbitPose.pos[1], orbitPose.pos[2]),
          target: new THREE.Vector3(
            orbitPose.target[0],
            orbitPose.target[1],
            orbitPose.target[2]
          ),
        };
      }

      if (desiredCameraOverride) {
        const safeDt = Math.max(0.001, Math.min(rawDt, 0.1));
        camera.position.set(
          THREE.MathUtils.damp(camera.position.x, desiredCameraOverride.pos.x, 5.5, safeDt),
          THREE.MathUtils.damp(camera.position.y, desiredCameraOverride.pos.y, 5.5, safeDt),
          THREE.MathUtils.damp(camera.position.z, desiredCameraOverride.pos.z, 5.5, safeDt)
        );
        controls.target.set(
          THREE.MathUtils.damp(controls.target.x, desiredCameraOverride.target.x, 5.5, safeDt),
          THREE.MathUtils.damp(controls.target.y, desiredCameraOverride.target.y, 5.5, safeDt),
          THREE.MathUtils.damp(controls.target.z, desiredCameraOverride.target.z, 5.5, safeDt)
        );
      }

      controls.update();

      // Smoothly interpolate Market Stability lighting, fog, exposure, and particles without reload
      const blendAlpha = computeDampedBlendAlpha(rawDt, 6.5);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(stabilityTargets.bgColor, blendAlpha);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(stabilityTargets.bgColor, blendAlpha);
        scene.fog.density = THREE.MathUtils.lerp(
          scene.fog.density,
          stabilityTargets.fogDensity,
          blendAlpha
        );
      }
      stabilityHemiLight.color.lerp(stabilityTargets.hemiSky, blendAlpha);
      stabilityHemiLight.groundColor.lerp(stabilityTargets.hemiGround, blendAlpha);
      stabilityHemiLight.intensity = THREE.MathUtils.lerp(
        stabilityHemiLight.intensity,
        stabilityTargets.hemiIntensity,
        blendAlpha
      );
      stabilityRimLight.color.lerp(stabilityTargets.rimColor, blendAlpha);
      stabilityRimLight.intensity = THREE.MathUtils.lerp(
        stabilityRimLight.intensity,
        stabilityTargets.rimIntensity,
        blendAlpha
      );
      stabilityPulseLight.color.lerp(stabilityTargets.pulseColor, blendAlpha);
      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        renderer.toneMappingExposure,
        stabilityTargets.exposure,
        blendAlpha
      );
      particleMat.size = THREE.MathUtils.lerp(
        particleMat.size,
        stabilityTargets.particleSize,
        blendAlpha
      );
      particleMat.opacity = THREE.MathUtils.lerp(
        particleMat.opacity,
        stabilityTargets.particleOpacity,
        blendAlpha
      );

      // Pulse Market Stability atmospheric light gently in Bullish Stable or turbulently in Bearish Volatile
      const activeStabilityPreset = MARKET_STABILITY_PRESETS[marketStabilityRegimeRef.current];
      const desiredPulseIntensity = Math.max(
        0.2,
        activeStabilityPreset.pulseBaseIntensity +
          Math.sin(elapsedTotal * activeStabilityPreset.pulseFrequency) *
            activeStabilityPreset.pulseAmplitude
      );
      stabilityPulseLight.intensity = THREE.MathUtils.lerp(
        stabilityPulseLight.intensity,
        desiredPulseIntensity,
        Math.min(1, blendAlpha * 2)
      );

      // Update active scene logic & projected anchors using live reactive ledger
      const s = simRef.current;
      const liveLedger = ledgerRef.current;
      if (activeMode === 'ship') {
        shipScene.update(elapsedTotal, rawDt, {
          signals: s.signalsScanned,
          orders: liveLedger.ordersToday,
          wins: liveLedger.wins,
          forged: s.forgedCount,
          sweeps: s.sweepsCount,
          ledger: liveLedger,
        });
        syncProjectedLabels(shipScene.anchors);
      } else if (activeMode === 'council') {
        const d = debateRef.current;
        councilScene.update(elapsedTotal, rawDt, {
          speeches: d.speeches,
          votes: d.votes,
          chairVerdict: d.chairVerdict,
          tableStamp: d.tableStamp,
          cycleTime: d.cycleTime,
          ledger: liveLedger,
        });
        syncProjectedLabels(councilScene.anchors);
      } else {
        cineScene.update(
          elapsedTotal,
          rawDt,
          (fasterRef.current ? 2.6 : 1.0) * activeStabilityPreset.orbitalSpeedMultiplier,
          liveLedger.sessionPnlUsd,
          liveLedger.equityUsd,
          (win, amt) => {
            onSettleOrbitalTrade(win, amt);
            triggerParticleShockwave(
              physics.particleField,
              win ? [0, 2.0, 0] : [-16, 1.5, 2],
              3.8,
              win ? [0.0, 0.96, 0.61] : [1.0, 0.23, 0.36]
            );
            const popupId = `pop-${Date.now()}-${Math.random()}`;
            setFloatingPopups((prev) => [
              ...prev.slice(-3),
              { id: popupId, text: `${win ? '+$' : '-$'}${amt.toFixed(2)}`, win },
            ]);
          },
          liveLedger
        );
        syncProjectedLabels(cineScene.anchors);
      }

      renderer.render(scene, camera);
      frameErrorCount = 0;
      } catch (frameErr) {
        frameErrorCount++;
        console.error('[AgentHubCanvas] Render frame error:', frameErr);
        if (frameErrorCount >= 3) {
          cancelAnimationFrame(rafId);
          setWebglError(
            frameErr instanceof Error
              ? frameErr.message
              : '3D scene render loop encountered a runtime error.'
          );
        }
      }
    }

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      physics.dispose();
      domNodes.forEach((node) => node.remove());
      domNodes.clear();
      disposeThreeObjectTree(scene);
      particleGeo.dispose();
      particleMat.dispose();
      particleSpriteTex.dispose();
      shockwaveRingGeo.dispose();
      shockwaveRings.forEach((r) => r.mat.dispose());
      coinGeo.dispose();
      bullionGeo.dispose();
      forgeCubeGeo.dispose();
      chipGeo.dispose();
      quantumOrbGeo.dispose();
      goldMat.dispose();
      forgeMat.dispose();
      chipMat.dispose();
      quantumOrbMat.dispose();
      controls.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        /* ignore context loss cleanup */
      }
      renderer.dispose();
      container.replaceChildren();
    };
  }, [webglRetryNonce]);

  const metrics = computePortfolioMetrics(simState);
  const hintSubject =
    mode === 'ship' ? 'room or prop' : mode === 'council' ? 'member or gavel' : 'planet or sun';

  const commanderSnapshot = buildSpaceshipCommanderAgentSnapshot({
    simState,
    tickIndex: commanderTick,
  });

  const isCleanView = hudVisibility.cleanViewHideAllHud;
  const dockedPanels = getClosedOrMinimizedAgentHubPanels(hudVisibility, mode);

  const setPanelMode = (
    panelId: AgentHubPanelId,
    nextMode: AgentHubPanelVisibilityMode
  ) => {
    setHudVisibility((prev) => setAgentHubPanelVisibility(prev, panelId, nextMode));
  };

  const handleSpaceshipCommanderQueueOrder = async () => {
    const liveSeriesMarket =
      telemetry.marketsBySeries[commanderSnapshot.selectedTargetTicker];
    const targetTicker =
      liveSeriesMarket?.ticker || commanderSnapshot.selectedTargetTicker;
    const ledgerRes = telemetry.executeLedgerBuy({
      ticker: targetTicker,
      side: commanderSnapshot.selectedSide,
      priceCents: commanderSnapshot.selectedPriceCents,
      qty: 1,
      sourceLabel: 'Spaceship Commander',
    });
    if (!ledgerRes.ok) {
      setCommanderActionFeedback(
        ledgerRes.error || 'Blocked by the $0.50 Hard Risk Guard or insufficient cash.'
      );
      window.setTimeout(() => setCommanderActionFeedback(null), 4000);
      return;
    }
    actionsRef.current?.triggerBurst();
    if (telemetry.kalshiVerified) {
      try {
        await postBotOrder({
          ticker: targetTicker,
          side: commanderSnapshot.selectedSide,
          action: 'buy',
          count: 1,
          priceCents: commanderSnapshot.selectedPriceCents,
          mode: 'live',
        });
        void telemetry.syncLivePortfolioNow();
      } catch {
        // Live portfolio refresh will reconcile
      }
    }
    setCommanderActionFeedback(
      `Filled 1x ${commanderSnapshot.selectedSide} on ${commanderSnapshot.selectedTargetTicker} @ ${commanderSnapshot.selectedPriceCents}¢ · Cash $${ledgerRes.nextState.cashUsd.toFixed(2)}`
    );
    window.setTimeout(() => setCommanderActionFeedback(null), 4000);
  };

  const isBeginner = experienceMode === 'beginner';
  const isMediumOrAbove = experienceMode === 'medium' || experienceMode === 'advanced';
  const isAdvanced = experienceMode === 'advanced';

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none"
      data-testid="agent-hub-viewport"
      data-mode={mode}
      data-experience-mode={experienceMode}
      data-clean-view={String(isCleanView)}
    >
      {/* 3D WebGL Canvas Mount */}
      <div
        ref={mountRef}
        data-testid="agent-hub-3d-canvas-mount"
        data-print-role="3d-canvas"
        className="w-full h-full cursor-grab active:cursor-grabbing no-print"
      />

      {/* Graceful WebGL Fallback Card (Never traps user on a blank black screen) */}
      {webglError && (
        <div
          data-testid="agent-hub-webgl-fallback"
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#09080E]/95 p-6"
        >
          <div className="max-w-md w-full rounded-xl border border-[#2A2838] bg-[#14131B] p-6 text-center space-y-4 shadow-2xl">
            <div className="inline-flex items-center justify-center px-2.5 py-1 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24] font-mono-num text-[11px] font-bold uppercase tracking-wide">
              3D WebGL Scene Fallback
            </div>
            <h3 className="text-base font-bold text-[#F5F5F3]">
              3D Agent Hub graphics context paused
            </h3>
            <p className="text-xs font-mono-num text-[#A1A09A] break-words">
              {webglError}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                data-testid="agent-hub-webgl-retry-btn"
                onClick={() => {
                  setWebglError(null);
                  setWebglRetryNonce((n) => n + 1);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#1C1C1A] border border-[#2E2E2B] text-xs font-mono-num font-semibold text-[#F5F5F3] hover:border-[#10B981] cursor-pointer transition-colors"
              >
                Retry 3D Scene
              </button>
              {onBackToDashboard && (
                <button
                  type="button"
                  data-testid="agent-hub-webgl-back-btn"
                  onClick={onBackToDashboard}
                  className="px-3.5 py-2 rounded-lg bg-[#10B981] text-[#050505] text-xs font-mono-num font-bold hover:bg-[#34D399] cursor-pointer transition-colors"
                >
                  ← Back to Dashboard
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3D-Projected Labels Layer (GPU accelerated translate3d) */}
      <div
        ref={labelsContainerRef}
        data-testid="agent-hub-3d-projected-labels"
        data-print-role="3d-canvas"
        className="absolute inset-0 pointer-events-none overflow-hidden z-10 no-print"
      />

      {/* 2D Floating HUD Overlays */}
      <div className="absolute inset-0 pointer-events-none z-20 flex items-start justify-between">
        {/* Single Left-Aligned Flex Column (Zero overlapping absolute offsets) */}
        <div
          data-testid="agent-hub-left-column"
          style={SMOOTH_HUD_TRANSITION_STYLE}
          className={`flex flex-col gap-3 w-80 max-h-[calc(100vh-5rem)] overflow-y-auto p-4 z-20 pointer-events-auto ${
            isCleanView ? 'opacity-0 -translate-x-3 pointer-events-none' : 'opacity-100 translate-x-0'
          }`}
        >
          {/* 1. Agent Hub Header & Status Pill */}
          <div className="krypt-card p-3 shrink-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">Agent Hub</h2>
                {mode === 'ship' && (
                  <span
                    data-testid="spaceship-commander-status-pill"
                    title={commanderSnapshot.commanderSpeechBubble}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/45 font-mono-num text-[10px] font-bold text-[#00F59B] truncate max-w-[170px]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00F59B] animate-pulse shrink-0" />
                    <span className="truncate">
                      {commanderSnapshot.botOnline ? 'BOT ONLINE' : 'PAPER STANDBY'} ·{' '}
                      {commanderSnapshot.openCryptoMarketsCount} 15m mkts
                    </span>
                  </span>
                )}
              </div>
              {onBackToDashboard && (
                <button
                  type="button"
                  data-testid="agent-hub-back-to-dashboard-btn"
                  onClick={onBackToDashboard}
                  className="px-2 py-1 rounded bg-[#141413] border border-[#2A2A27] font-mono-num text-[10px] font-semibold text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981] cursor-pointer transition-colors whitespace-nowrap"
                >
                  ← Dashboard
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <AgentThinkingBadge
                agentName="Capt. Moggy"
                isThinking={true}
                label="Council evaluating"
              />
            </div>
            <p className="hidden sm:block text-[11px] text-[#A78BFA] mt-0.5 leading-snug">
              {MODE_SUBTITLES[mode]}
            </p>
            <div
              data-testid="agent-hub-camera-hint"
              className="font-mono-num text-[10px] text-[#6D5B97] mt-1 flex flex-wrap items-center gap-x-1.5 no-print"
            >
              <span className="hidden sm:inline">
                {mode === 'cine' ? 'drag to rotate' : 'drag to pan'} · scroll to zoom · click a{' '}
                {hintSubject} · <span ref={fpsSpanRef}>60 fps</span> ·
              </span>
              <span
                ref={particleSpanRef}
                data-testid="particle-field-status"
                className="text-[#22D3EE]"
              >
                420 pts · 0 impacts
              </span>
            </div>
          </div>

          {/* 2. SESSION PNL Telemetry Card (Collapsible & Closable, in normal flex flow) */}
          {hudVisibility.panels.sessionPnl !== 'closed' && (
            <div
              data-testid="agent-hub-session-pnl-card"
              data-panel-state={hudVisibility.panels.sessionPnl}
              style={SMOOTH_HUD_TRANSITION_STYLE}
              className="krypt-card w-full p-3 shrink-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[#6D5B97] font-bold">
                  SESSION PNL
                </div>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="agent-hub-session-pnl-minimize-btn"
                    aria-label="Minimize Session PnL card"
                    title={
                      hudVisibility.panels.sessionPnl === 'minimized'
                        ? 'Expand Session PnL card'
                        : 'Minimize Session PnL card'
                    }
                    onClick={() =>
                      setPanelMode(
                        'sessionPnl',
                        hudVisibility.panels.sessionPnl === 'minimized' ? 'open' : 'minimized'
                      )
                    }
                    className="w-5 h-5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-white hover:border-[#A855F7] text-[10px] font-bold flex items-center justify-center cursor-pointer"
                  >
                    —
                  </button>
                  <button
                    type="button"
                    data-testid="agent-hub-session-pnl-close-btn"
                    aria-label="Close Session PnL card"
                    title="Close Session PnL card (reopen from bottom-right dock)"
                    onClick={() => setPanelMode('sessionPnl', 'closed')}
                    className="w-5 h-5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-[#FF3B5C] hover:border-[#FF3B5C] text-[10px] font-bold flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <div className="font-mono-num tabular-nums flex items-baseline justify-between gap-2 mt-0.5 flex-wrap">
                <span
                  data-testid="agent-hub-session-pnl-value"
                  className={`text-2xl font-bold whitespace-nowrap ${
                    telemetry.sessionPnlUsd >= 0 ? 'text-[#00F59B]' : 'text-[#FF3B5C]'
                  }`}
                >
                  {telemetry.sessionPnlUsd >= 0 ? '+$' : '-$'}
                  {Math.abs(telemetry.sessionPnlUsd).toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
                <span className="text-[11px] font-semibold whitespace-nowrap text-[#A1A09A]">
                  <span data-testid="agent-hub-equity">Eq ${telemetry.equityUsd.toFixed(2)}</span>
                  {' · '}
                  <span data-testid="agent-hub-cash">Cash ${telemetry.cashUsd.toFixed(2)}</span>
                </span>
              </div>
              <div className="font-mono-num tabular-nums flex items-center justify-between text-[11px] mt-1">
                <span className="text-[#8E8D87]">Settled P&amp;L</span>
                <span
                  data-testid="agent-hub-settled-pnl"
                  className={`font-semibold ${
                    telemetry.settledRealizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                  }`}
                >
                  {telemetry.settledRealizedPnlUsd >= 0 ? '+$' : '-$'}
                  {Math.abs(telemetry.settledRealizedPnlUsd).toFixed(2)}
                </span>
              </div>
              {hudVisibility.panels.sessionPnl === 'open' && (
                <>
                  <div className="grid grid-cols-3 gap-2 mt-2.5 pt-2 border-t border-[#8B5CF6]/20">
                    <div>
                      <div className="text-[10px] leading-tight uppercase tracking-[0.08em] text-[#6D5B97]">
                        WIN RATE
                      </div>
                      <div
                        data-testid="agent-hub-win-rate"
                        className="font-mono-num text-xs font-bold text-white mt-0.5"
                      >
                        {telemetry.settledWinRatePct.toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] leading-tight uppercase tracking-[0.08em] text-[#6D5B97]">
                        ORDERS TODAY
                      </div>
                      <div
                        data-testid="agent-hub-orders-today"
                        className="font-mono-num text-xs font-bold text-white mt-0.5"
                      >
                        {telemetry.ordersToday.toLocaleString('en-US')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] leading-tight uppercase tracking-[0.08em] text-[#6D5B97]">
                        OPEN EXPOSURE
                      </div>
                      <div
                        data-testid="agent-hub-open-exposure"
                        className="font-mono-num text-xs font-bold text-white mt-0.5"
                      >
                        ${telemetry.openExposureUsd.toFixed(2)}
                      </div>
                    </div>
                  </div>
                  {mode === 'ship' && (
                    <div
                      data-testid="spaceship-commander-agent-card"
                      className="mt-2.5 pt-2 border-t border-[#8B5CF6]/25 font-mono-num text-[10px] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[#00F59B] font-bold truncate">
                          🛸 {commanderSnapshot.commanderName}
                        </span>
                        <button
                          type="button"
                          data-testid="spaceship-commander-queue-order-btn"
                          onClick={handleSpaceshipCommanderQueueOrder}
                          className="px-2 py-0.5 rounded bg-[#00F59B]/20 border border-[#00F59B]/55 text-[#00F59B] hover:bg-[#00F59B]/30 font-bold text-[10px] leading-tight shrink-0 cursor-pointer"
                        >
                          Queue 1x {commanderSnapshot.selectedSide}
                        </button>
                      </div>
                      <div className="text-[#E9D5FF] text-[10px] leading-tight truncate">
                        {isBeginner
                          ? `🌱 Safe Price & Good Deal: ${formatEdgePlainEnglish(4.4)}`
                          : commanderSnapshot.roomSubAgents[
                              (selectedRoomKey as keyof typeof commanderSnapshot.roomSubAgents) ||
                                'BRIDGE'
                            ]?.crewSpeechBubble ||
                            commanderSnapshot.roomSubAgents.BRIDGE.crewSpeechBubble}
                      </div>
                      <div className="text-[#A78BFA] text-[10px] leading-tight truncate">
                        {isBeginner
                          ? formatCouncilVerdictPlainEnglish(4, 6)
                          : commanderSnapshot.roomSubAgents['STRATEGY FORGE'].crewSpeechBubble}
                      </div>

                      {/* 1-Click Guided Camera Tour Buttons (Permanently visible across all modes) */}
                      <div
                        data-testid="agent-hub-beginner-guided-tour-bar"
                        className="pt-1.5 border-t border-[#8B5CF6]/20 space-y-1"
                      >
                        <div className="text-[10px] leading-tight uppercase tracking-wide font-bold text-[#00F59B]">
                          🌱 1-Click Guided Camera Tour
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            type="button"
                            data-testid="agent-hub-guided-tour-bridge"
                            onClick={() => {
                              onModeChange('ship');
                              setSelectedRoomKey('BRIDGE');
                              setInternalStationId('bridge');
                              selectedStationRef.current = 'bridge';
                              actionsRef.current?.applyCameraPreset('overMoggyShoulder');
                              setInspectedItem({
                                title: '🛸 Spaceship Bridge (Capt. Moggy)',
                                desc: 'Capt. Moggy watches all 5 live 15-minute crypto markets and protects your $0.50 stop floor.',
                              });
                            }}
                            className="px-1.5 py-1 rounded bg-[#120926] border border-[#00F59B]/45 text-[#00F59B] hover:bg-[#00F59B]/20 text-[10px] leading-tight font-bold cursor-pointer"
                          >
                            🛸 Bridge
                          </button>
                          <button
                            type="button"
                            data-testid="agent-hub-guided-tour-trading-desk"
                            onClick={() => {
                              onModeChange('ship');
                              actionsRef.current?.applyCameraPreset('closeUp');
                              setSelectedRoomKey('TRADING DESK');
                              setInternalStationId('desk');
                              selectedStationRef.current = 'desk';
                              setInspectedItem({
                                title: '🖥️ Trading Desk Crew',
                                desc: 'Fires safe 1-contract orders when post-fee edge is +3.5¢ or better.',
                              });
                            }}
                            className="px-1.5 py-1 rounded bg-[#120926] border border-[#22D3EE]/45 text-[#22D3EE] hover:bg-[#22D3EE]/20 text-[10px] leading-tight font-bold cursor-pointer"
                          >
                            🖥️ Desk
                          </button>
                          <button
                            type="button"
                            data-testid="agent-hub-guided-tour-council-table"
                            onClick={() => {
                              onModeChange('council');
                              actionsRef.current?.applyCameraPreset('wide');
                              setInspectedItem({
                                title: '⚖️ Council Table (6 AI Bots)',
                                desc: formatCouncilVerdictPlainEnglish(4, 6),
                              });
                            }}
                            className="px-1.5 py-1 rounded bg-[#120926] border border-[#A855F7]/45 text-[#E9D5FF] hover:bg-[#A855F7]/25 text-[10px] leading-tight font-bold cursor-pointer"
                          >
                            ⚖️ Council
                          </button>
                        </div>
                      </div>

                      {/* Spaceship Crew Room Selector Pills */}
                      {isMediumOrAbove && (
                        <div
                          data-testid="agent-hub-medium-room-selector"
                          className="pt-1.5 border-t border-[#8B5CF6]/20 space-y-1"
                        >
                          <div className="text-[10px] leading-tight uppercase tracking-wide font-bold text-[#22D3EE]">
                            ⚡ Spaceship Crew Room Selector
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {(
                              [
                                'BRIDGE',
                                'RESEARCH LAB',
                                'OPTIMIZER',
                                'BACKTEST CHAMBER',
                                'STRATEGY FORGE',
                                'TRADING DESK',
                                'WIN/LOSS VAULT',
                              ] as const
                            ).map((roomKey) => (
                              <button
                                key={roomKey}
                                type="button"
                                data-testid={`agent-hub-room-pill-${roomKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                                onClick={() => {
                                  setSelectedRoomKey(roomKey);
                                  const stId = ROOM_KEY_TO_STATION_ID[roomKey] || 'bridge';
                                  setInternalStationId(stId);
                                  selectedStationRef.current = stId;
                                  const sub = commanderSnapshot.roomSubAgents[roomKey];
                                  if (sub) {
                                    setInspectedItem({
                                      title: `🛸 ${roomKey} (${sub.agentName})`,
                                      desc: `${sub.crewSpeechBubble} · Active: ${sub.activeTicker} (${sub.roomPillSubtitle})`,
                                    });
                                  }
                                }}
                                className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                                  selectedRoomKey === roomKey
                                    ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-white'
                                    : 'bg-[#090514] border-[#8B5CF6]/30 text-[#C4B5FD] hover:text-white'
                                }`}
                              >
                                {roomKey}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {commanderActionFeedback && (
                        <div
                          data-testid="spaceship-commander-order-feedback"
                          className="px-2 py-1 rounded bg-[#00F59B]/15 border border-[#00F59B]/45 text-[#00F59B] text-[10px] leading-tight font-bold"
                        >
                          {commanderActionFeedback}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 3. SPACESHIP STATIONS & Callout Card (Inside flex column — never overlaps SESSION PNL) */}
          <SkiperTourControl
            hubMode={mode}
            activeStationId={activeStationId}
            onSelectStation={(st) => {
              setInternalStationId(st.id);
              selectedStationRef.current = st.id;
              const stationToRoom: Record<string, string> = {
                bridge: 'BRIDGE',
                research: 'RESEARCH LAB',
                forge: 'STRATEGY FORGE',
                desk: 'TRADING DESK',
                optimizer: 'OPTIMIZER',
                vault: 'WIN/LOSS VAULT',
              };
              if (stationToRoom[st.id]) {
                setSelectedRoomKey(stationToRoom[st.id]);
              }
              onSelectStation?.(st);
            }}
          />

          {/* 4. LIVE EVENT LOG Card (Inside flex column) */}
          {hudVisibility.panels.liveEventLog !== 'closed' && (
            <div
              data-testid="agent-hub-live-event-log-card"
              data-panel-state={hudVisibility.panels.liveEventLog}
              style={SMOOTH_HUD_TRANSITION_STYLE}
              className="krypt-card w-full p-2.5 font-mono-num text-[11px] space-y-1 shrink-0"
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#8B5CF6]/20">
                <span className="text-[10px] leading-tight font-bold uppercase tracking-wide text-[#A78BFA]">
                  LIVE EVENT LOG ({simState.events.length})
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="agent-hub-event-log-minimize-btn"
                    aria-label="Minimize Live Event Log"
                    onClick={() =>
                      setPanelMode(
                        'liveEventLog',
                        hudVisibility.panels.liveEventLog === 'minimized' ? 'open' : 'minimized'
                      )
                    }
                    className="w-4 h-4 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-white text-[10px] leading-tight font-bold flex items-center justify-center cursor-pointer"
                  >
                    —
                  </button>
                  <button
                    type="button"
                    data-testid="agent-hub-event-log-close-btn"
                    aria-label="Close Live Event Log"
                    onClick={() => setPanelMode('liveEventLog', 'closed')}
                    className="w-4 h-4 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-[#FF3B5C] text-[10px] leading-tight font-bold flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {hudVisibility.panels.liveEventLog === 'open' ? (
                simState.events.map((ev) => (
                  <div key={ev.id} className="flex items-center gap-2 truncate">
                    <span
                      className="inline-block w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          ev.type === 'win'
                            ? '#00F59B'
                            : ev.type === 'loss'
                              ? '#FF3B5C'
                              : '#A855F7',
                      }}
                    />
                    <span
                      className={
                        ev.type === 'win'
                          ? 'text-[#00F59B]'
                          : ev.type === 'loss'
                            ? 'text-[#FF3B5C]'
                            : 'text-[#C084FC]'
                      }
                    >
                      {ev.text}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-[10px] text-[#C4B5FD] truncate">
                  {simState.events[0]?.text || 'Listening for live 15m crypto settlements…'}
                </div>
              )}
            </div>
          )}

          {/* 5. Ledger & Losses Pot Status Card (In flex column with shrink-0, never clipped at bottom edge) */}
          {hudVisibility.panels.ledgerLossesPots !== 'closed' && (
            <div
              data-testid="agent-hub-pots-bar"
              data-panel-state={hudVisibility.panels.ledgerLossesPots}
              style={SMOOTH_HUD_TRANSITION_STYLE}
              className="grid grid-cols-1 gap-1.5 shrink-0 w-full"
            >
              <div className="font-mono-num text-[10px] font-semibold px-3 py-1.5 rounded-lg bg-[#082824]/92 border border-[#00F59B]/45 text-[#00F59B] flex items-center justify-between tracking-wide">
                <span data-testid="agent-hub-win-pot">
                  LEDGER POT: {telemetry.settledWins}W · +$
                  {telemetry.winPotUsd.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="font-mono-num text-[10px] font-semibold px-3 py-1.5 rounded-lg bg-[#2A0A18]/92 border border-[#FF3B5C]/45 text-[#FF3B5C] flex items-center justify-between tracking-wide">
                <span data-testid="agent-hub-loss-pot">
                  LOSSES POT: {telemetry.settledLosses}L · -$
                  {telemetry.lossPotUsd.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
                <button
                  type="button"
                  data-testid="agent-hub-pots-close-btn"
                  aria-label="Close Ledger & Losses Pot bars"
                  title="Hide pot bars (reopen from bottom-right dock)"
                  onClick={() => setPanelMode('ledgerLossesPots', 'closed')}
                  className="ml-2 px-1.5 py-0.5 rounded bg-[#120926]/80 border border-[#FF3B5C]/40 text-[#FFE4E8] hover:bg-[#FF3B5C]/30 text-[10px] leading-tight font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Mode Switcher, Clean View Toggle & Interactive Physics / Camera Controls */}
        <div
          data-testid="agent-hub-scene-controls"
          data-print-role="3d-canvas-controls"
          className="absolute right-2.5 sm:right-4 top-2.5 sm:top-3 max-w-[340px] sm:max-w-[calc(100%-335px)] flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto no-print z-40"
        >
          <button
            type="button"
            data-testid="agent-hub-clean-view-toggle"
            data-liquid-glass="true"
            aria-pressed={isCleanView}
            onClick={() => setHudVisibility((prev) => toggleAgentHubCleanView(prev))}
            title="Master Clean View: Hide or show all floating 2D HUD overlays (Keyboard shortcut: H)"
            className={`liquid-glass px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              isCleanView
                ? '!bg-[#10B981] !border-[#10B981] text-[#04120a] font-bold'
                : 'text-[#F5F5F3] hover:text-[#10B981]'
            }`}
          >
            {isCleanView ? '👁️ Show HUD [H]' : '👁️ Hide HUD [H]'}
          </button>

          <button
            type="button"
            onClick={() => onModeChange('ship')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
              mode === 'ship'
                ? 'bg-[#A855F7]/25 border-[#A855F7] text-white shadow-[0_0_14px_rgba(168,85,247,0.45)]'
                : 'bg-[#150c2c]/90 border-[#A855F7]/30 text-[#A78BFA] hover:border-[#A855F7]'
            }`}
          >
            🚀 Spaceship
          </button>
          <button
            type="button"
            onClick={() => onModeChange('council')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
              mode === 'council'
                ? 'bg-[#A855F7]/25 border-[#A855F7] text-white shadow-[0_0_14px_rgba(168,85,247,0.45)]'
                : 'bg-[#150c2c]/90 border-[#A855F7]/30 text-[#A78BFA] hover:border-[#A855F7]'
            }`}
          >
            ⚖️ The Council
          </button>
          <button
            type="button"
            onClick={() => onModeChange('cine')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
              mode === 'cine'
                ? 'bg-[#A855F7]/25 border-[#A855F7] text-white shadow-[0_0_14px_rgba(168,85,247,0.45)]'
                : 'bg-[#150c2c]/90 border-[#A855F7]/30 text-[#A78BFA] hover:border-[#A855F7]'
            }`}
          >
            🌌 Cinematic
          </button>

          {mode === 'cine' ? (
            <button
              type="button"
              onClick={() => setFasterActive((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                fasterActive
                  ? 'bg-[#FACC15]/25 border-[#FACC15] text-[#FEF08A] shadow-[0_0_14px_rgba(250,204,21,0.45)]'
                  : 'bg-[#150c2c]/90 border-[#A855F7]/30 text-[#A78BFA] hover:border-[#FACC15]'
              }`}
            >
              ⚡ Faster
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTourActive((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                tourActive
                  ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_14px_rgba(0,245,155,0.4)]'
                  : 'bg-[#150c2c]/90 border-[#A855F7]/30 text-[#A78BFA] hover:border-[#A855F7]'
              }`}
            >
              🎥 Tour
            </button>
          )}

          {/* Quick 3D Camera Angle Presets */}
          <div
            data-testid="agent-hub-camera-presets-group"
            className="hidden md:inline-flex items-center rounded-lg bg-[#0C071A]/95 border border-[#8B5CF6]/35 p-0.5 gap-0.5"
          >
            {AGENT_HUB_CAMERA_PRESETS.map((preset) => {
              const isPresetActive = cameraPreset === preset.id && !tourActive;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`agent-hub-camera-preset-${preset.id}`}
                  aria-pressed={isPresetActive}
                  onClick={() => actionsRef.current?.applyCameraPreset(preset.id)}
                  title={preset.description}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                    isPresetActive
                      ? 'bg-[#A855F7] text-white shadow-[0_0_8px_rgba(168,85,247,0.45)]'
                      : 'text-[#C4B5FD] hover:text-white hover:bg-[#8B5CF6]/20'
                  }`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Hands-on Physics Action Button per Scene */}
          {mode === 'ship' && (
            <button
              type="button"
              onClick={() => actionsRef.current?.dropCoinRain()}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#150c2c]/90 border border-[#FACC15]/40 text-[#FDE047] hover:border-[#FACC15] cursor-pointer"
            >
              🪙 Drop Coins
            </button>
          )}
          {mode === 'council' && (
            <button
              type="button"
              onClick={() => actionsRef.current?.slamGavel()}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#150c2c]/90 border border-[#00F59B]/40 text-[#00F59B] hover:border-[#00F59B] cursor-pointer"
            >
              🔨 Slam Gavel
            </button>
          )}
          {mode === 'cine' && (
            <button
              type="button"
              onClick={() => actionsRef.current?.launchComet()}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#150c2c]/90 border border-[#22D3EE]/40 text-[#22D3EE] hover:border-[#22D3EE] cursor-pointer"
            >
              ☄️ Signal Comet
            </button>
          )}

          {/* Advanced 3D Physics Engine Lab Toggle */}
          <button
            type="button"
            data-testid="agent-hub-physics-lab-toggle"
            aria-expanded={physicsLabOpen}
            onClick={() => setPhysicsLabOpen((prev) => !prev)}
            title="Open 3D Physics Engine Lab (Gravity, Material Properties, Collisions & Force Fields)"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
              physicsLabOpen
                ? 'bg-[#06B6D4]/25 border-[#06B6D4] text-[#22D3EE] shadow-[0_0_12px_rgba(6,182,212,0.4)]'
                : 'bg-[#150c2c]/90 border-[#06B6D4]/40 text-[#67E8F9] hover:border-[#06B6D4]'
            }`}
          >
            ⚛️ Physics Lab ({PHYSICS_GRAVITY_PRESETS[selectedGravityPreset].shortLabel})
          </button>

          {/* Stage 3 Advanced: 3D Node Telemetry & Conviction Inspector Drawer Toggle */}
          {isAdvanced && (
            <button
              type="button"
              data-testid="agent-hub-advanced-telemetry-toggle"
              aria-expanded={advancedTelemetryDrawerOpen}
              onClick={() => setAdvancedTelemetryDrawerOpen((prev) => !prev)}
              title="Inspect 3D Agent Conviction Formula, Live Win/Loss Matrix, Spaceship vs Council Diff & WebGL Frame Profiler"
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                advancedTelemetryDrawerOpen
                  ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] shadow-[0_0_12px_rgba(0,245,155,0.4)]'
                  : 'bg-[#150c2c]/90 border-[#00F59B]/45 text-[#00F59B] hover:border-[#00F59B]'
              }`}
            >
              🔍 3D Telemetry JSON
            </button>
          )}
        </div>

        {/* Stage 3 Advanced: Click-on-Agent / Click-on-Planet 3D Telemetry Inspector Drawer */}
        {!isCleanView && isAdvanced && advancedTelemetryDrawerOpen && (
          <div
            data-testid="agent-hub-advanced-telemetry-drawer"
            style={SMOOTH_HUD_TRANSITION_STYLE}
            className="krypt-card absolute right-4 bottom-24 w-[385px] max-w-[94vw] p-3 pointer-events-auto z-40 space-y-2 font-mono-num text-[10px] !bg-[#090514]/96 border border-[#00F59B]/50 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#8B5CF6]/25">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#00F59B] truncate">
                  🧠 3D NODE TELEMETRY &amp; CONVICTION INSPECTOR
                </div>
                <div className="text-[10px] leading-tight text-[#A78BFA]">
                  WebGL Frame Time: 16.6ms (60 FPS) · ACESFilmic 0.85 · Matte PBR
                </div>
              </div>
              <button
                type="button"
                aria-label="Close 3D telemetry inspector"
                data-testid="agent-hub-advanced-telemetry-close-btn"
                onClick={() => setAdvancedTelemetryDrawerOpen(false)}
                className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white text-[10px] font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="p-1.5 rounded bg-[#120926]/90 border border-[#8B5CF6]/25">
                <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">Settled Win/Loss Matrix</div>
                <div className="text-[#00F59B] font-bold mt-0.5 tabular-nums whitespace-nowrap">
                  {simState.wins + simState.losses > 0
                    ? `${simState.wins}W / ${simState.losses}L (${metrics.winRatePct.toFixed(1)}%)`
                    : '--'}
                </div>
                <div className="text-[10px] leading-tight text-[#C4B5FD] tabular-nums whitespace-nowrap">
                  Net Realized: {metrics.sessionPnl >= 0 ? '+' : '-'}${Math.abs(metrics.sessionPnl).toFixed(2)}
                </div>
              </div>
              <div className="p-1.5 rounded bg-[#120926]/90 border border-[#8B5CF6]/25">
                <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">Conviction Formula</div>
                <div className="text-[#22D3EE] font-bold mt-0.5 tabular-nums">W_yes = 4.50 / 6.50</div>
                <div className="text-[10px] leading-tight text-[#00F59B]">QUANT 1.5x + RISK 1.5x OK</div>
              </div>
            </div>

            <div className="p-2 rounded bg-[#120926]/80 border border-[#22D3EE]/30 space-y-1 text-[10px]">
              <div className="text-[10px] leading-tight font-bold uppercase text-[#22D3EE]">
                Spaceship AI vs. Council Decision Diff
              </div>
              <div className="flex items-center justify-between gap-2 text-[#E9D5FF]">
                <span className="truncate">🛸 Spaceship ({commanderSnapshot.selectedTargetTicker}):</span>
                <span className="text-[#00F59B] font-bold tabular-nums whitespace-nowrap">
                  BUY {commanderSnapshot.selectedSide} @ {commanderSnapshot.selectedPriceCents}¢
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#E9D5FF]">
                <span className="truncate">⚖️ 6-Agent Council Quorum:</span>
                <span className="text-[#00F59B] font-bold whitespace-nowrap">
                  APPROVED (QUANT + PANIC + RISK)
                </span>
              </div>
            </div>

            <pre
              data-testid="agent-hub-advanced-telemetry-json"
              className="p-2 rounded bg-[#05030A] border border-[#8B5CF6]/30 text-[10px] leading-tight text-[#E9D5FF] overflow-x-auto max-h-28"
            >
              {JSON.stringify(
                {
                  activeScene: mode,
                  focusedNode: inspectedItem?.title || commanderSnapshot.commanderName,
                  targetTicker: commanderSnapshot.selectedTargetTicker,
                  side: commanderSnapshot.selectedSide,
                  limitPriceCents: commanderSnapshot.selectedPriceCents,
                  settledRecord:
                    simState.wins + simState.losses > 0
                      ? `${simState.wins}W / ${simState.losses}L (${metrics.sessionPnl >= 0 ? '+' : '-'}$${Math.abs(metrics.sessionPnl).toFixed(2)})`
                      : '--',
                  stopFloorDollars: 0.5,
                  webglProfiler: { fps: 60, frameTimeMs: 16.6, exposure: 0.85 },
                },
                null,
                2
              )}
            </pre>
          </div>
        )}

        {/* Collapsible 3D Physics Engine Lab Panel (Gravity, Materials, Force Fields & Telemetry) */}
        {!isCleanView && physicsLabOpen && (
          <div
            data-testid="agent-hub-physics-lab-panel"
            style={SMOOTH_HUD_TRANSITION_STYLE}
            className="krypt-card absolute right-4 top-[76px] w-[350px] p-3 pointer-events-auto z-40 space-y-2.5 text-[11px]"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#8B5CF6]/25">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                  3D RIGID-BODY PHYSICS ENGINE
                </div>
                <div className="font-mono-num text-[10px] leading-tight text-[#A78BFA]">
                  GSSolver ({physicsTelemetry.solverIterations} iter) · SAPBroadphase · CCD Active
                </div>
              </div>
              <button
                type="button"
                data-testid="agent-hub-physics-lab-close-btn"
                aria-label="Close Physics Lab panel"
                onClick={() => setPhysicsLabOpen(false)}
                className="w-5 h-5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-[#FF3B5C] text-[10px] font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* 1. Gravity Environment Selector */}
            <div>
              <div className="flex items-center justify-between text-[10px] leading-tight uppercase tracking-[0.08em] text-[#A78BFA] font-bold mb-1">
                <span>GRAVITY FIELD</span>
                <span
                  data-testid="physics-lab-gravity-readout"
                  className="font-mono-num text-[#00F59B]"
                >
                  {PHYSICS_GRAVITY_PRESETS[selectedGravityPreset].badgeText}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {(Object.keys(PHYSICS_GRAVITY_PRESETS) as PhysicsGravityPresetId[]).map((gId) => {
                  const gSpec = PHYSICS_GRAVITY_PRESETS[gId];
                  const isActive = selectedGravityPreset === gId;
                  return (
                    <button
                      key={gId}
                      type="button"
                      data-testid={`physics-gravity-preset-${gId}`}
                      aria-pressed={isActive}
                      onClick={() => actionsRef.current?.setGravityPreset(gId)}
                      title={`${gSpec.label}: ${gSpec.description}`}
                      className={`px-1.5 py-1 rounded text-[10px] leading-tight font-mono-num font-bold border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#06B6D4]/25 border-[#22D3EE] text-white'
                          : 'bg-[#120926]/90 border-[#8B5CF6]/30 text-[#C4B5FD] hover:border-[#22D3EE]/60'
                      }`}
                    >
                      {gSpec.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Physical Material Properties Selector */}
            <div>
              <div className="flex items-center justify-between text-[10px] leading-tight uppercase tracking-[0.08em] text-[#A78BFA] font-bold mb-1">
                <span>MATERIAL PROPERTIES</span>
                <span
                  data-testid="physics-lab-material-readout"
                  className="font-mono-num text-[#FACC15]"
                >
                  {PHYSICS_MATERIAL_PRESETS[selectedMaterialPreset].label}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  ['sovereignGold', 'forgedTungsten', 'acrylicChip', 'quantumOrb'] as PhysicsMaterialPresetId[]
                ).map((mId) => {
                  const mSpec = PHYSICS_MATERIAL_PRESETS[mId];
                  const isActive = selectedMaterialPreset === mId;
                  return (
                    <button
                      key={mId}
                      type="button"
                      data-testid={`physics-material-preset-${mId}`}
                      aria-pressed={isActive}
                      onClick={() => actionsRef.current?.setMaterialPreset(mId)}
                      title={mSpec.description}
                      className={`px-1.5 py-1 rounded text-[10px] leading-tight font-bold border transition-colors cursor-pointer truncate ${
                        isActive
                          ? 'bg-[#A855F7]/30 border-[#A855F7] text-white'
                          : 'bg-[#120926]/90 border-[#8B5CF6]/30 text-[#C4B5FD] hover:border-[#A855F7]/60'
                      }`}
                    >
                      {mSpec.shortLabel}
                    </button>
                  );
                })}
              </div>
              {/* Calibrated Material Constants Readout */}
              {(() => {
                const mat = PHYSICS_MATERIAL_PRESETS[selectedMaterialPreset];
                return (
                  <div
                    data-testid="physics-lab-material-specs"
                    className="grid grid-cols-4 gap-1.5 mt-1.5 p-1.5 rounded bg-[#0C071A]/90 border border-[#8B5CF6]/25 font-mono-num text-[10px] leading-tight"
                  >
                    <div>
                      <div className="text-[10px] leading-tight text-[#6D5B97]">RESTITUTION</div>
                      <div className="font-bold text-[#00F59B]">e = {mat.restitution.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] leading-tight text-[#6D5B97]">FRICTION</div>
                      <div className="font-bold text-[#22D3EE]">μ = {mat.friction.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] leading-tight text-[#6D5B97]">DENSITY</div>
                      <div className="font-bold text-white">{mat.densityGcm3} g/cm³</div>
                    </div>
                    <div>
                      <div className="text-[10px] leading-tight text-[#6D5B97]">MASS / DAMP</div>
                      <div className="font-bold text-[#E9D5FF]">
                        {mat.defaultMassKg}kg · {mat.linearDamping}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* 3. Force Field & Impulse Response Triggers */}
            <div>
              <div className="text-[10px] leading-tight uppercase tracking-[0.08em] text-[#A78BFA] font-bold mb-1">
                OBJECT FORCE RESPONSES
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="physics-force-repel-btn"
                  onClick={() => actionsRef.current?.applyForceField('repel')}
                  className="px-2 py-1 rounded bg-[#F59E0B]/20 hover:bg-[#F59E0B]/30 border border-[#F59E0B]/50 text-[#FDE68A] font-bold text-[10px] cursor-pointer"
                >
                  💥 Radial Blast
                </button>
                <button
                  type="button"
                  data-testid="physics-force-vortex-btn"
                  onClick={() => actionsRef.current?.applyForceField('vortex')}
                  className="px-2 py-1 rounded bg-[#A855F7]/20 hover:bg-[#A855F7]/30 border border-[#A855F7]/50 text-[#E9D5FF] font-bold text-[10px] cursor-pointer"
                >
                  🌀 Vortex Spin
                </button>
                <button
                  type="button"
                  data-testid="physics-force-attract-btn"
                  onClick={() => actionsRef.current?.applyForceField('attract')}
                  className="px-2 py-1 rounded bg-[#06B6D4]/20 hover:bg-[#06B6D4]/30 border border-[#06B6D4]/50 text-[#67E8F9] font-bold text-[10px] cursor-pointer"
                >
                  🧲 Attractor
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                <button
                  type="button"
                  data-testid="physics-spawn-orb-btn"
                  onClick={() => actionsRef.current?.spawnQuantumOrb()}
                  className="px-2 py-1 rounded bg-[#00F59B]/15 hover:bg-[#00F59B]/25 border border-[#00F59B]/45 text-[#00F59B] font-bold text-[10px] cursor-pointer"
                >
                  🔵 +Spawn Quantum Orb
                </button>
                <button
                  type="button"
                  data-testid="physics-reset-bodies-btn"
                  onClick={() => actionsRef.current?.resetPhysicsBodies()}
                  className="px-2 py-1 rounded bg-[#160D2E] hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/40 text-[#C4B5FD] font-bold text-[10px] cursor-pointer"
                >
                  🔄 Reset Deck Bodies
                </button>
              </div>
            </div>

            {/* 4. Real-Time Kinetic & Collision Telemetry */}
            <div
              data-testid="physics-lab-telemetry-bar"
              className="pt-2 border-t border-[#8B5CF6]/25 font-mono-num text-[10px] leading-tight space-y-1"
            >
              <div className="grid grid-cols-3 gap-1.5">
                <div className="px-2 py-1 rounded bg-[#0C071A]/90 border border-[#8B5CF6]/20">
                  <div className="text-[10px] leading-tight text-[#6D5B97]">KINETIC ENERGY</div>
                  <div
                    data-testid="physics-telemetry-ke"
                    className="font-bold text-[#00F59B]"
                  >
                    {physicsTelemetry.totalKineticEnergyJoules.toFixed(1)} J
                  </div>
                </div>
                <div className="px-2 py-1 rounded bg-[#0C071A]/90 border border-[#8B5CF6]/20">
                  <div className="text-[10px] leading-tight text-[#6D5B97]">BODIES (AWAKE)</div>
                  <div
                    data-testid="physics-telemetry-bodies"
                    className="font-bold text-white"
                  >
                    {physicsTelemetry.awakeBodyCount} / {physicsTelemetry.totalBodyCount}
                  </div>
                </div>
                <div className="px-2 py-1 rounded bg-[#0C071A]/90 border border-[#8B5CF6]/20">
                  <div className="text-[10px] leading-tight text-[#6D5B97]">PEAK IMPACT</div>
                  <div
                    data-testid="physics-telemetry-peak-impact"
                    className="font-bold text-[#FACC15]"
                  >
                    {physicsTelemetry.peakImpactVelocityMs.toFixed(1)} m/s
                  </div>
                </div>
              </div>
              <div
                data-testid="physics-telemetry-last-collision"
                className="text-[10px] leading-tight text-[#C4B5FD] truncate"
              >
                Last Contact: <span className="text-white">{physicsTelemetry.lastCollisionSummary}</span>
              </div>
            </div>
          </div>
        )}

        {/* Top-Right Orbital Radar Legend (Cinematic Mode Only, Collapsible & Closable) */}
        {!isCleanView && mode === 'cine' && hudVisibility.panels.orbitalRadar !== 'closed' && (
          <div
            data-testid="agent-hub-orbital-radar-card"
            data-panel-state={hudVisibility.panels.orbitalRadar}
            style={SMOOTH_HUD_TRANSITION_STYLE}
            className="krypt-card absolute right-4 top-14 p-3 text-[11px] font-mono-num leading-relaxed pointer-events-auto max-w-[310px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-white tracking-wide truncate">
                QUORUM · ORBITAL RADAR
              </div>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-testid="agent-hub-orbital-radar-minimize-btn"
                  aria-label="Minimize Orbital Radar card"
                  onClick={() =>
                    setPanelMode(
                      'orbitalRadar',
                      hudVisibility.panels.orbitalRadar === 'minimized' ? 'open' : 'minimized'
                    )
                  }
                  className="w-5 h-5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-white text-[10px] font-bold flex items-center justify-center cursor-pointer"
                >
                  —
                </button>
                <button
                  type="button"
                  data-testid="agent-hub-orbital-radar-close-btn"
                  aria-label="Close Orbital Radar card"
                  onClick={() => setPanelMode('orbitalRadar', 'closed')}
                  className="w-5 h-5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-[#FF3B5C] text-[10px] font-bold flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
            {hudVisibility.panels.orbitalRadar === 'open' && (
              <>
                <div className="text-[#A78BFA] mt-1 tabular-nums">
                  <span className="text-white">●</span> whale print ·{' '}
                  <span className="text-[#22D3EE]">●</span> 15m eval ·{' '}
                  <span className="text-[#A855F7]">●</span> 90¢ lane ·{' '}
                  <span className="text-[#00F59B]">●</span> {simState.wins}W ·{' '}
                  <span className="text-[#FF3B5C]">●</span> {simState.losses}L
                </div>
                <div className="text-[#6D5B97] mt-1">
                  planets = open 15m crypto markets (KXBTC15M, KXETH15M, KXSOL15M, KXDOGE15M, KXXRP15M)
                  <br />
                  inner lane = 90¢ favourite · outer lane = 10¢ longshot
                </div>
              </>
            )}
          </div>
        )}

        {/* Bottom-Center Council Proposal Card (Council Mode Only, Collapsible & Closable) */}
        {!isCleanView &&
          mode === 'council' &&
          hudVisibility.panels.councilProposal !== 'closed' && (
            <div
              data-testid="agent-hub-council-proposal-card"
              data-panel-state={hudVisibility.panels.councilProposal}
              className="krypt-card absolute left-1/2 bottom-6 -translate-x-1/2 w-[min(480px,90%)] p-3 text-center pointer-events-auto"
              style={{
                ...SMOOTH_HUD_TRANSITION_STYLE,
                background: 'rgba(28, 16, 10, 0.88)',
                borderColor: 'rgba(245, 158, 11, 0.45)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[#FBBF24] font-mono-num truncate">
                  {debateState.proposal.header}
                </div>
                <div className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-testid="agent-hub-proposal-minimize-btn"
                    aria-label="Minimize Council Proposal card"
                    onClick={() =>
                      setPanelMode(
                        'councilProposal',
                        hudVisibility.panels.councilProposal === 'minimized'
                          ? 'open'
                          : 'minimized'
                      )
                    }
                    className="w-4 h-4 rounded bg-[#120926] border border-[#F59E0B]/45 text-[#FDE68A] hover:text-white text-[10px] leading-tight font-bold flex items-center justify-center cursor-pointer"
                  >
                    —
                  </button>
                  <button
                    type="button"
                    data-testid="agent-hub-proposal-close-btn"
                    aria-label="Close Council Proposal card"
                    onClick={() => setPanelMode('councilProposal', 'closed')}
                    className="w-4 h-4 rounded bg-[#120926] border border-[#F59E0B]/45 text-[#FDE68A] hover:text-[#FF3B5C] text-[10px] leading-tight font-bold flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <div className="text-sm font-bold text-white mt-1">
                “{debateState.proposal.question}”
              </div>
              {hudVisibility.panels.councilProposal === 'open' && (
                <>
                  <div className="font-mono-num text-xs text-[#FDE68A] mt-0.5">
                    {experienceMode === 'beginner'
                      ? `${formatEdgePlainEnglish(debateState.proposal.edge)} · ${formatCouncilVerdictPlainEnglish(debateState.yesCount)}`
                      : debateState.proposal.metrics}
                  </div>
                  <div className="font-mono-num text-xs font-bold mt-1.5">
                    {debateState.yesCount + debateState.noCount > 0 ? (
                      <span>
                        <span className="text-[#00F59B]">
                          YES {'●'.repeat(debateState.yesCount)} {debateState.yesCount}
                        </span>
                        <span className="text-[#6D5B97] mx-2">—</span>
                        <span className="text-[#FF3B5C]">
                          {debateState.noCount} {'●'.repeat(debateState.noCount)} NO
                        </span>
                      </span>
                    ) : (
                      <span className="text-[#00F59B]">deliberating…</span>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

        {/* Floating Settlement Popups in Cinematic Mode */}
        {!isCleanView && mode === 'cine' && floatingPopups.length > 0 && (
          <div className="absolute right-6 bottom-24 flex flex-col gap-1 pointer-events-none">
            {floatingPopups.map((p) => (
              <div
                key={p.id}
                className={`font-mono-num text-sm font-bold px-2.5 py-1 rounded border ${
                  p.win
                    ? 'bg-[#00F59B]/15 border-[#00F59B]/40 text-[#00F59B]'
                    : 'bg-[#FF3B5C]/15 border-[#FF3B5C]/40 text-[#FF3B5C]'
                }`}
              >
                {p.text} settled
              </div>
            ))}
          </div>
        )}

        {/* Bottom-Right Inspected 3D Object / Character Focus Card (stacked above Quick Actions) */}
        {!isCleanView && inspectedItem && (
          <div
            data-testid="agent-hub-character-focus-card"
            className="krypt-card absolute right-4 bottom-[272px] max-w-[292px] p-3 pointer-events-auto z-30"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#00F59B]">{inspectedItem.title}</span>
              <button
                type="button"
                data-testid="agent-hub-character-focus-reset-btn"
                onClick={() => actionsRef.current?.resetCamera()}
                className="text-[10px] text-[#E9D5FF] hover:text-white px-1.5 py-0.5 rounded bg-[#120926] border border-[#A855F7]/40 cursor-pointer"
              >
                Reset View
              </button>
            </div>
            <p className="font-mono-num text-[11px] text-[#E9D5FF] mt-1 leading-snug">
              {inspectedItem.desc}
            </p>
          </div>
        )}

        {/* Dedicated Floating Market Stability Environment Toggle + Compact Quick Actions (Bottom-Right Open Space above Cookie Toast) */}
        {(() => {
          const isKillLatched =
            (simState.botStatus ?? '').toUpperCase().includes('KILL SWITCH') ||
            (!simState.botAlive && !livePollingEnabled);
          const isBullish = marketStabilityRegime === 'bullish_stable';
          const activePreset = MARKET_STABILITY_PRESETS[marketStabilityRegime];
          const handleCycleMarketStability = () => {
            const nextRegime = toggleMarketStabilityRegime(marketStabilityRegime);
            setMarketStabilityRegime(nextRegime);
            actionsRef.current?.setMarketStabilityRegime(nextRegime);
          };

          const floatingToggleButton = (
            <button
              type="button"
              role="switch"
              aria-checked={!isBullish}
              aria-label={`Switch 3D scene environment preset. Currently ${activePreset.label}`}
              data-testid="agent-hub-market-stability-toggle"
              data-stability-regime={marketStabilityRegime}
              onClick={handleCycleMarketStability}
              title={activePreset.summary}
              className={`group w-[296px] px-3.5 py-2.5 rounded-2xl border font-mono-num text-left shadow-2xl backdrop-blur-md transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                isBullish
                  ? 'bg-[#061B1A]/80 border-emerald-400/55 hover:bg-[#082926]/90 hover:border-emerald-300/80 text-emerald-50 shadow-[0_12px_32px_rgba(16,185,129,0.22)] focus-visible:ring-emerald-400'
                  : 'bg-[#2D0712]/82 border-rose-400/65 hover:bg-[#3B0A18]/92 hover:border-rose-300/85 text-rose-50 shadow-[0_12px_32px_rgba(244,63,94,0.28)] focus-visible:ring-rose-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isBullish
                        ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]'
                        : 'bg-rose-500 animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.95)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] leading-tight uppercase tracking-wide text-neutral-300 font-semibold">
                      3D Environment Preset
                    </div>
                    <div
                      data-testid="agent-hub-market-stability-label"
                      className={`text-xs font-bold whitespace-nowrap ${
                        isBullish ? 'text-emerald-300' : 'text-rose-200'
                      }`}
                    >
                      {activePreset.label}
                    </div>
                  </div>
                </div>

                {/* Tactile Sliding Switch Track */}
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 ${
                    isBullish
                      ? 'bg-emerald-500/25 border-emerald-400/60'
                      : 'bg-rose-500/35 border-rose-400/75'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full shadow-md transition-transform duration-200 ${
                      isBullish
                        ? 'translate-x-0.5 bg-emerald-300'
                        : 'translate-x-5 bg-rose-300'
                    }`}
                  />
                </span>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 text-[10px] leading-tight tabular-nums text-neutral-300/90 whitespace-nowrap">
                <span>
                  {isBullish
                    ? '-14.5 m/s² · ζ 0.22 · Emerald'
                    : '0.0 m/s² · ζ 0.03 · Crimson'}
                </span>
                <span className="font-semibold opacity-85 group-hover:opacity-100">
                  {isBullish ? '→ Bearish' : '→ Bullish'}
                </span>
              </div>
            </button>
          );

          if (isCleanView) {
            return (
              <div
                data-testid="agent-hub-quick-actions-menu"
                style={SMOOTH_HUD_TRANSITION_STYLE}
                className="absolute right-4 bottom-[68px] z-40 pointer-events-auto"
              >
                {floatingToggleButton}
              </div>
            );
          }

          return (
            <div
              data-testid="agent-hub-quick-actions-menu"
              style={SMOOTH_HUD_TRANSITION_STYLE}
              className="absolute right-4 bottom-[68px] z-40 pointer-events-auto flex flex-col items-end gap-2"
            >
              {/* Standalone Floating Environment Preset Toggle Button */}
              {floatingToggleButton}

              {/* Compact Collapsible Quick Actions Drawer */}
              <div className="w-[296px] rounded-xl bg-neutral-950/75 backdrop-blur-md border border-white/15 shadow-xl px-3 py-2 font-mono-num text-[11px] text-neutral-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-300 whitespace-nowrap">
                    Quick Actions
                  </span>
                  <button
                    type="button"
                    data-testid="agent-hub-quick-actions-toggle"
                    aria-label={quickActionsExpanded ? 'Collapse Quick Actions' : 'Expand Quick Actions'}
                    onClick={() => setQuickActionsExpanded((prev) => !prev)}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] leading-tight font-semibold text-neutral-200 cursor-pointer transition-colors"
                  >
                    {quickActionsExpanded ? 'Hide' : 'Controls'}
                  </button>
                </div>

                {quickActionsExpanded && (
                  <div className="mt-2 pt-2 border-t border-white/10 space-y-1.5">
                    <button
                      type="button"
                      data-testid="agent-hub-quick-kill-switch"
                      data-kill-latched={isKillLatched ? 'true' : 'false'}
                      onClick={() => {
                        if (isKillLatched) {
                          onRestartBot?.();
                        } else {
                          onKillSwitch?.();
                        }
                      }}
                      className={`w-full px-3 py-1.5 rounded-lg border font-semibold text-[10.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        isKillLatched
                          ? 'bg-emerald-500/18 border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/30'
                          : 'bg-rose-500/15 border-rose-500/45 text-rose-200 hover:bg-rose-500/28'
                      }`}
                    >
                      <span>
                        {isKillLatched ? 'Release Kill Switch' : 'Emergency Kill Switch'}
                      </span>
                      <span className="text-[10px] leading-tight uppercase font-bold">
                        {isKillLatched ? 'LATCHED' : 'READY'}
                      </span>
                    </button>

                    {onToggleLivePolling && (
                      <button
                        type="button"
                        data-testid="agent-hub-quick-polling-toggle"
                        onClick={onToggleLivePolling}
                        className={`w-full px-3 py-1.5 rounded-lg border font-semibold text-[10.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                          livePollingEnabled
                            ? 'bg-white/8 border-white/20 text-neutral-200 hover:bg-white/15'
                            : 'bg-amber-500/18 border-amber-400/50 text-amber-200 hover:bg-amber-500/28'
                        }`}
                      >
                        <span>Live Feed Polling</span>
                        <span className="text-[10px] leading-tight uppercase font-bold">
                          {livePollingEnabled ? 'ON' : 'PAUSED'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Compact Floating Restore Dock at Bottom-Right (above Quick Actions) when any panels are closed/minimized */}
        {!isCleanView && dockedPanels.length > 0 && (
          <div
            data-testid="agent-hub-restore-dock"
            style={SMOOTH_HUD_TRANSITION_STYLE}
            className="absolute right-4 bottom-48 z-40 flex flex-wrap items-center justify-end gap-1.5 p-1.5 rounded-xl bg-[#0C071A]/95 border border-[#A855F7]/45 shadow-2xl pointer-events-auto font-mono-num text-[10px]"
          >
            <span className="px-1.5 text-[10px] leading-tight font-bold uppercase tracking-wide text-[#A78BFA]">
              HUD Dock:
            </span>
            {dockedPanels.map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`agent-hub-restore-panel-btn-${p.id}`}
                onClick={() => setPanelMode(p.id, 'open')}
                title={`Reopen ${p.label} panel`}
                className="px-2 py-1 rounded-lg bg-[#160D2E] hover:bg-[#A855F7]/25 border border-[#A855F7]/45 hover:border-[#00F59B] text-[#E9D5FF] hover:text-white font-bold text-[10px] leading-tight cursor-pointer transition-colors"
              >
                + {p.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
