import * as THREE from 'three';
import {
  COUNCIL_MEMBERS,
  ORBITAL_CATEGORIES,
  OrbitalPlanet,
  SpaceshipSubAgentRoomId,
  buildSpaceshipCommanderAgentSnapshot,
  computeArticulatedCharacterPose,
  computeProbabilityLaneRadius,
  getLatestSpaceshipLiveMarkets,
  getLatestWhoCalledItAccuracy,
} from '../simulation/engine';
import {
  createCrtMonitorTexture,
  createWhoCalledItTexture,
  updateWhoCalledItTexture,
  createCouncilPlaqueTexture,
  createRiskStripeTexture,
  createTableFeltTexture,
  createTableStampTexture,
  createOrderBookWallTexture,
} from './proceduralTextures';

export interface ProjectedAnchor {
  id: string;
  kind:
    | 'roomPill'
    | 'crewBubble'
    | 'exchangePill'
    | 'councilName'
    | 'councilBubble'
    | 'councilVote'
    | 'planetLabel'
    | 'sunLabel'
    | 'vortexLabel'
    | 'categoryLabel'
    | 'laneLabel'
    | 'popupLabel';
  worldPos: THREE.Vector3;
  title: string;
  subtitle?: string;
  color: string;
  visible: boolean;
  extra?: string;
}

export interface CrewActor {
  id: string;
  group: THREE.Group;
  roleColor: string;
  position: THREE.Vector3;
  target: THREE.Vector3;
  waitTimer: number;
  speechText: string;
  speechUntil: number;
  assignedRoom: SpaceshipSubAgentRoomId;
  stationaryRole?: 'vaultCelebrator' | 'bridgeCaptain' | 'deskTrader';
}

export interface LaserProjectile {
  mesh: THREE.Mesh;
  progress: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  color: string;
}

export interface SceneLedgerSnapshot {
  equityUsd: number;
  cashUsd: number;
  openExposureUsd: number;
  sessionPnlUsd: number;
  realizedPnlUsd: number;
  wins: number;
  losses: number;
  winPotUsd: number;
  lossPotUsd: number;
  ordersToday: number;
  openTickers: string[];
}

export interface SpaceshipSceneRefs {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  anchors: ProjectedAnchor[];
  crew: CrewActor[];
  turbines: THREE.Object3D[];
  kalshiStation: THREE.Group;
  vaultWheel: THREE.Group;
  forgeLight: THREE.PointLight;
  vaultLight: THREE.PointLight;
  lasers: LaserProjectile[];
  fireLaserBurst: () => void;
  triggerVaultPulse: (win: boolean) => void;
  update: (
    t: number,
    dt: number,
    stats: {
      signals: number;
      orders: number;
      wins: number;
      forged: number;
      sweeps: number;
      ledger?: SceneLedgerSnapshot;
    }
  ) => void;
}

export interface CouncilMemberRig {
  id: string;
  group: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  paddleGroup: THREE.Group;
  yesMesh: THREE.Object3D;
  noMesh: THREE.Object3D;
  baseY: number;
}

export interface CouncilSceneRefs {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  anchors: ProjectedAnchor[];
  memberRigs: Map<string, CouncilMemberRig>;
  moggyGroup: THREE.Group;
  gavelPivot: THREE.Group;
  holoGlobe: THREE.Group;
  stampMesh: THREE.Mesh;
  approvedStampTex: THREE.CanvasTexture;
  rejectedStampTex: THREE.CanvasTexture;
  update: (
    t: number,
    dt: number,
    debate: {
      speeches: Record<string, string>;
      votes: Record<string, boolean | null>;
      chairVerdict: string;
      tableStamp: string;
      cycleTime: number;
      ledger?: SceneLedgerSnapshot;
    }
  ) => void;
}

export interface PlanetMeshEntry {
  data: OrbitalPlanet;
  group: THREE.Group;
  mesh: THREE.Mesh;
  trailLine: THREE.Line;
  trailPositions: Float32Array;
  anchor: ProjectedAnchor;
}

export interface CometEntry {
  mesh: THREE.Group;
  angle: number;
  progress: number;
  speed: number;
  targetPlanetIdx: number;
}

export interface ShockwaveEntry {
  mesh: THREE.Mesh;
  progress: number;
}

export interface CinematicSceneRefs {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  anchors: ProjectedAnchor[];
  planetEntries: PlanetMeshEntry[];
  winsVortex: THREE.Group;
  lossesVortex: THREE.Group;
  sunCore: THREE.Mesh;
  radarBeam: THREE.Group;
  spawnSignalComet: () => void;
  triggerSettlement: (planetId?: string) => void;
  triggerLedgerPulse: (win: boolean, ticker?: string) => void;
  update: (
    t: number,
    dt: number,
    speedMultiplier: number,
    sessionPnl: number,
    balance: number,
    onSettle: (win: boolean, amount: number) => void,
    ledger?: SceneLedgerSnapshot
  ) => void;
}

function createMatteMaterial(
  color: THREE.ColorRepresentation,
  roughness = 0.75,
  metalness = 0.05
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
}

function createChibiCrewMesh(
  suitColor: string,
  hatType: 'hardhat' | 'visor' | 'headset' | 'goggles' | 'captain'
): THREE.Group {
  const g = new THREE.Group();

  // Contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.32, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.02;
  g.add(shadow);

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.28, 10);
  const bootMat = createMatteMaterial(0x1e1b4b, 0.8);
  const leftLeg = new THREE.Mesh(legGeo, bootMat);
  leftLeg.position.set(-0.11, 0.14, 0);
  const rightLeg = new THREE.Mesh(legGeo, bootMat);
  rightLeg.position.set(0.11, 0.14, 0);
  g.add(leftLeg, rightLeg);

  // Torso suit (matte clay/toy material)
  const torsoGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.52, 16);
  const suitMat = createMatteMaterial(suitColor, 0.75, 0.05);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.y = 0.5;
  torso.castShadow = true;
  torso.receiveShadow = true;
  g.add(torso);

  // Backpack module
  const packGeo = new THREE.BoxGeometry(0.28, 0.34, 0.16);
  const pack = new THREE.Mesh(packGeo, suitMat);
  pack.position.set(0, 0.52, -0.2);
  g.add(pack);

  // Articulated Shoulder Pivots + Spherical Hands
  const handGeo = new THREE.SphereGeometry(0.09, 12, 12);
  const skinMat = createMatteMaterial(hatType === 'captain' ? 0x56e328 : 0xfde047, 0.75, 0.05);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.26, 0.62, 0);
  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.position.set(-0.04, -0.14, 0.08);
  leftArmPivot.add(leftHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.26, 0.62, 0);
  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.position.set(0.04, -0.14, 0.08);
  rightArmPivot.add(rightHand);
  g.add(leftArmPivot, rightArmPivot);

  // Articulated Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.94, 0);
  const headGeo = new THREE.SphereGeometry(0.24, 20, 20);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.castShadow = true;
  headPivot.add(head);

  // Eyes (crisp dark pupils)
  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const eyeMat = createMatteMaterial(0x090514, 0.6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.08, 0.02, 0.21);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.08, 0.02, 0.21);
  headPivot.add(eyeL, eyeR);
  g.add(headPivot);

  g.userData.headPivot = headPivot;
  g.userData.leftArmPivot = leftArmPivot;
  g.userData.rightArmPivot = rightArmPivot;
  g.userData.torsoMesh = torso;

  // Hat / Visor (all matte)
  if (hatType === 'hardhat') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      createMatteMaterial(0xfacc15, 0.75, 0.05)
    );
    dome.position.y = 0.98;
    g.add(dome);
  } else if (hatType === 'visor') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.1, 0.16),
      createMatteMaterial(0x10b981, 0.75, 0.05)
    );
    visor.position.set(0, 0.96, 0.16);
    g.add(visor);
  } else if (hatType === 'captain') {
    const earGeo = new THREE.ConeGeometry(0.09, 0.24, 4);
    const earL = new THREE.Mesh(earGeo, skinMat);
    earL.position.set(-0.16, 1.18, 0);
    earL.rotation.z = 0.25;
    const earR = new THREE.Mesh(earGeo, skinMat);
    earR.position.set(0.16, 1.18, 0);
    earR.rotation.z = -0.25;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.1, 12),
      createMatteMaterial(0x3b0764, 0.75, 0.05)
    );
    cap.position.set(0, 1.18, 0.04);
    g.add(earL, earR, cap);
  } else {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.03, 8, 20, Math.PI),
      createMatteMaterial(0xec4899, 0.75, 0.05)
    );
    band.position.y = 0.95;
    g.add(band);
  }

  return g;
}

function createDeskWithMonitor(screenColor: number, dual = false): THREE.Group {
  const g = new THREE.Group();
  const deskMat = createMatteMaterial(0xf1effb, 0.85, 0.05);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.75), deskMat);
  top.position.y = 0.55;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const legGeo = new THREE.BoxGeometry(0.1, 0.55, 0.65);
  const legL = new THREE.Mesh(legGeo, deskMat);
  legL.position.set(-0.6, 0.275, 0);
  const legR = new THREE.Mesh(legGeo, deskMat);
  legR.position.set(0.6, 0.275, 0);
  g.add(legL, legR);

  const monMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: screenColor,
    emissiveIntensity: 0.2,
    roughness: 0.75,
    metalness: 0.05,
  });

  if (dual) {
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.06), monMat);
    m1.position.set(-0.3, 0.82, -0.15);
    m1.rotation.y = 0.15;
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.06), monMat);
    m2.position.set(0.3, 0.82, -0.15);
    m2.rotation.y = -0.15;
    g.add(m1, m2);
  } else {
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.06), monMat);
    m1.position.set(0, 0.82, -0.15);
    g.add(m1);
  }
  return g;
}

export function buildSpaceshipScene(): SpaceshipSceneRefs {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const anchors: ProjectedAnchor[] = [];
  const turbines: THREE.Object3D[] = [];
  const lasers: LaserProjectile[] = [];

  // Dedicated Balanced Spaceship Lighting
  const ambLight = new THREE.AmbientLight(0xe0e7ff, 0.45);
  root.add(ambLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 0.75);
  dirLight.position.set(15, 25, 15);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  const d = 16;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 60;
  dirLight.shadow.bias = -0.0005;
  root.add(dirLight);

  // 1. Starfield & Foreground Smooth Pastel-Purple Planet Sphere
  const starGeo = new THREE.BufferGeometry();
  const starPositions = new Float32Array(1200 * 3);
  for (let i = 0; i < 1200; i++) {
    starPositions[i * 3] = (Math.random() - 0.5) * 90;
    starPositions[i * 3 + 1] = -8 + (Math.random() - 0.5) * 35;
    starPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xc4b5fd,
    size: 0.16,
    transparent: true,
    opacity: 0.75,
  });
  root.add(new THREE.Points(starGeo, starMat));

  // Foreground Pastel Purple Planet in bottom-right foreground
  const fgPlanet = new THREE.Mesh(
    new THREE.SphereGeometry(3.8, 32, 32),
    new THREE.MeshStandardMaterial({
      color: 0x9333ea,
      emissive: 0x3b0764,
      emissiveIntensity: 0.12,
      roughness: 0.8,
      metalness: 0.05,
    })
  );
  fgPlanet.position.set(8.2, -2.2, 8.8);
  root.add(fgPlanet);

  // 2. Kalshi Exchange Station (upper-right distance: emerald sphere inside white wireframe geodesic cage + concentric green rings)
  const kalshiStation = new THREE.Group();
  kalshiStation.position.set(9.2, 2.0, -4.2);
  const kalshiCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 24, 24),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.35,
      roughness: 0.65,
      metalness: 0.05,
    })
  );
  kalshiStation.add(kalshiCore);

  const kalshiWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.72, 2),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    })
  );
  kalshiStation.add(kalshiWire);

  const kalshiRing1 = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.055, 12, 48),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.4,
      roughness: 0.5,
    })
  );
  kalshiRing1.rotation.x = Math.PI / 2.3;
  const kalshiRing2 = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.04, 12, 48),
    new THREE.MeshStandardMaterial({
      color: 0x00f59b,
      emissive: 0x00f59b,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    })
  );
  kalshiRing2.rotation.x = Math.PI / 2.3;
  kalshiStation.add(kalshiRing1, kalshiRing2);

  kalshiStation.userData = {
    inspectTitle: 'KALSHI EXCHANGE',
    inspectDesc: 'Live prediction market order router · orders out & fills back',
    focusTarget: new THREE.Vector3(9.2, 2.0, -4.2),
  };
  interactables.push(kalshiCore);
  root.add(kalshiStation);

  anchors.push({
    id: 'exchange-pill',
    kind: 'exchangePill',
    worldPos: new THREE.Vector3(9.2, 4.1, -4.2),
    title: 'KALSHI EXCHANGE',
    color: '#00F59B',
    visible: true,
  });

  // 3. Spaceship Cutaway Deck & 7 Rooms (#A5A1C8 floors, #E2DDF8 walls, #7E78A8 outer hull base)
  const roomDefs = [
    { id: 'optimizer', title: '⚙️ OPTIMIZER', sub: 'idling · 1 sweeps', color: '#22D3EE', x: -1.5, z: -6.2, w: 6.2, d: 3.6 },
    { id: 'research', title: '🔬 RESEARCH LAB', sub: '4,302 signals', color: '#A855F7', x: 1.2, z: -2.0, w: 6.4, d: 4.2 },
    { id: 'backtest', title: '🧪 BACKTEST CHAMBER', sub: 'warming up', color: '#10B981', x: -5.8, z: -1.8, w: 5.4, d: 4.0 },
    { id: 'forge', title: '🔥 STRATEGY FORGE', sub: '1 forged', color: '#FB923C', x: -5.8, z: 2.6, w: 5.4, d: 4.2 },
    { id: 'trading', title: '📈 TRADING DESK', sub: '85,843 orders', color: '#EC4899', x: 4.8, z: 1.8, w: 5.6, d: 4.4 },
    { id: 'vault', title: '💰 WIN/LOSS VAULT', sub: '55,061 wins', color: '#00F59B', x: -1.2, z: 5.0, w: 5.8, d: 4.2 },
    { id: 'bridge', title: '🚀 BRIDGE', sub: 'CAPT. MOGGY', color: '#C084FC', x: 4.8, z: 6.2, w: 4.8, d: 3.8 },
  ];

  const floorMat = createMatteMaterial(0xa5a1c8, 0.85, 0.05);
  const outerHullMat = createMatteMaterial(0x7e78a8, 0.85, 0.05);
  const corridorTileMat = createMatteMaterial(0x8884b0, 0.85, 0.05);
  const wallMat = createMatteMaterial(0xe2ddf8, 0.85, 0.05);

  const trimCyanMat = new THREE.MeshStandardMaterial({
    color: 0x00f0ff,
    emissive: 0x00f0ff,
    emissiveIntensity: 0.75,
    roughness: 0.5,
  });
  const trimGreenMat = new THREE.MeshStandardMaterial({
    color: 0x00f59b,
    emissive: 0x00f59b,
    emissiveIntensity: 0.75,
    roughness: 0.5,
  });

  roomDefs.forEach((rm, idx) => {
    const roomGroup = new THREE.Group();
    roomGroup.position.set(rm.x, 0, rm.z);

    // Stepped darker lavender outer hull rim (#7E78A8)
    const hullBase = new THREE.Mesh(
      new THREE.BoxGeometry(rm.w + 0.28, 0.24, rm.d + 0.28),
      outerHullMat
    );
    hullBase.position.y = -0.14;
    roomGroup.add(hullBase);

    // Matte Floor Slab (#A5A1C8)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(rm.w, 0.36, rm.d), floorMat);
    slab.receiveShadow = true;
    slab.userData = {
      inspectTitle: rm.title,
      inspectDesc: `Station active · ${rm.sub} · Click props inside to interact`,
      focusTarget: new THREE.Vector3(rm.x, 0.8, rm.z),
      roomId: rm.id,
    };
    interactables.push(slab);
    roomGroup.add(slab);

    // Central corridor spine tile
    const spineTile = new THREE.Mesh(
      new THREE.BoxGeometry(rm.w * 0.35, 0.37, rm.d * 0.35),
      corridorTileMat
    );
    spineTile.receiveShadow = true;
    roomGroup.add(spineTile);

    // Thin glowing cyan/green neon trim line along bottom edge
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(rm.w + 0.34, 0.06, rm.d + 0.34),
      idx % 2 === 0 ? trimCyanMat : trimGreenMat
    );
    trim.position.y = -0.25;
    roomGroup.add(trim);

    // Cutaway Low Partition Walls (#E2DDF8, height 1.2, thickness 0.16) + doorway pillars (height 1.5)
    const wallH = 1.2;
    const wallT = 0.16;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(rm.w, wallH, wallT), wallMat);
    backWall.position.set(0, wallH / 2 + 0.18, -rm.d / 2 + wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    roomGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, rm.d * 0.62), wallMat);
    leftWall.position.set(-rm.w / 2 + wallT / 2, wallH / 2 + 0.18, -rm.d * 0.16);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    roomGroup.add(leftWall);

    // Taller vertical square doorway pillars (height 1.5)
    const pillarGeo = new THREE.BoxGeometry(0.24, 1.5, 0.24);
    const pillar1 = new THREE.Mesh(pillarGeo, wallMat);
    pillar1.position.set(-rm.w / 2 + 0.12, 0.93, rm.d * 0.18);
    const pillar2 = new THREE.Mesh(pillarGeo, wallMat);
    pillar2.position.set(rm.w / 2 - 0.12, 0.93, -rm.d / 2 + 0.12);
    roomGroup.add(pillar1, pillar2);

    root.add(roomGroup);

    anchors.push({
      id: `room-${rm.id}`,
      kind: 'roomPill',
      worldPos:
        rm.id === 'forge'
          ? new THREE.Vector3(rm.x + 0.9, 1.75, rm.z + 1.1)
          : new THREE.Vector3(rm.x, 2.35, rm.z - rm.d * 0.35),
      title: rm.title,
      subtitle: rm.sub,
      color: rm.color,
      visible: true,
    });
  });

  // Pointed triangular bow nose extension for Bridge
  const bowConeGeo = new THREE.ConeGeometry(2.7, 2.8, 3);
  bowConeGeo.rotateX(Math.PI / 2);
  bowConeGeo.rotateY(Math.PI / 4);
  const bowNose = new THREE.Mesh(bowConeGeo, floorMat);
  bowNose.position.set(6.8, 0.0, 7.8);
  bowNose.scale.set(1, 0.22, 1);
  root.add(bowNose);

  // 4. Specific Room 3D Procedural Props
  // Room 1: OPTIMIZER (-1.5, 0, -6.2) -> 2 large circular cyan turbine fans + vertical cyan cylinder column made of 3 stacked rings + white desk
  for (let i = 0; i < 2; i++) {
    const turbineGroup = new THREE.Group();
    turbineGroup.position.set(-3.2 + i * 1.4, 1.05, -7.8);
    const housing = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.1, 12, 24),
      createMatteMaterial(0x06b6d4, 0.7)
    );
    turbineGroup.add(housing);

    const blades = new THREE.Group();
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.12, 0.04),
        createMatteMaterial(0x67e8f9, 0.65)
      );
      blade.rotation.z = (b / 6) * Math.PI;
      blades.add(blade);
    }
    turbineGroup.add(blades);
    turbines.push(blades);
    root.add(turbineGroup);
  }

  // Vertical glowing cyan cylinder column made of 3 stacked rings
  const cyanColumnGroup = new THREE.Group();
  cyanColumnGroup.position.set(0.6, 0.2, -7.2);
  const cyanTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.5, 20),
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.25,
      roughness: 0.4,
      transparent: true,
      opacity: 0.8,
    })
  );
  cyanTank.position.y = 0.75;
  cyanColumnGroup.add(cyanTank);
  for (let r = 0; r < 3; r++) {
    const stackRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.055, 10, 24),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.45,
        roughness: 0.4,
      })
    );
    stackRing.rotation.x = Math.PI / 2;
    stackRing.position.y = 0.35 + r * 0.42;
    cyanColumnGroup.add(stackRing);
  }
  root.add(cyanColumnGroup);

  const optDesk = createDeskWithMonitor(0x22d3ee);
  optDesk.position.set(-1.5, 0.2, -5.5);
  root.add(optDesk);

  // Room 2: RESEARCH LAB (1.2, 0, -2.0) -> White tilted parabolic satellite dish + dark wall monitor with purple bars + 2 white desks
  const dishGroup = new THREE.Group();
  dishGroup.position.set(-0.6, 0.2, -2.6);
  const dishPedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.35, 0.8, 16),
    createMatteMaterial(0x64748b, 0.8)
  );
  dishPedestal.position.y = 0.4;
  dishGroup.add(dishPedestal);

  const dishBowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.75,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  dishBowl.position.y = 1.05;
  dishBowl.rotation.x = Math.PI * 0.72;
  dishBowl.rotation.z = -0.3;
  dishGroup.add(dishBowl);
  root.add(dishGroup);

  const resWallMon = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.85, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x9333ea,
      emissiveIntensity: 0.25,
      roughness: 0.7,
    })
  );
  resWallMon.position.set(1.5, 1.05, -3.9);
  root.add(resWallMon);

  const resDesk1 = createDeskWithMonitor(0xa855f7, true);
  resDesk1.position.set(2.2, 0.2, -2.8);
  const resDesk2 = createDeskWithMonitor(0xc084fc);
  resDesk2.position.set(2.2, 0.2, -1.1);
  root.add(resDesk1, resDesk2);

  // Room 3: BACKTEST CHAMBER (-5.8, 0, -1.8) -> Bright cyan circular floor pad (#00F0FF) + translucent cyan holographic glass wall + tall white server block with 2 green fans
  const holoPad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.12, 24),
    new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0891b2,
      emissiveIntensity: 0.35,
      roughness: 0.55,
    })
  );
  holoPad.position.set(-5.2, 0.26, -1.8);
  root.add(holoPad);

  const holoScreen = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 1.4, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.38,
      roughness: 0.5,
    })
  );
  holoScreen.position.set(-6.5, 1.1, -2.4);
  holoScreen.rotation.y = 0.4;
  root.add(holoScreen);

  const serverGroup = new THREE.Group();
  serverGroup.position.set(-7.6, 0.2, -1.5);
  const serverCabinet = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 1.85, 0.92),
    createMatteMaterial(0xf1f5f9, 0.8, 0.05)
  );
  serverCabinet.position.y = 0.925;
  serverCabinet.castShadow = true;
  serverGroup.add(serverCabinet);
  for (let f = 0; f < 2; f++) {
    const fanRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.04, 10, 20),
      createMatteMaterial(0x10b981, 0.65)
    );
    fanRing.rotation.y = Math.PI / 2;
    fanRing.position.set(0.48, 0.65 + f * 0.6, 0);
    serverGroup.add(fanRing);
  }
  root.add(serverGroup);

  // Room 4: STRATEGY FORGE (-5.8, 0, 2.6) -> Terracotta/bronze 3D brick furnace (#9A3412) + tapered chimney + fire + anvil + 2 small tan wooden worktables
  const furnaceGroup = new THREE.Group();
  furnaceGroup.position.set(-7.4, 0.2, 1.5);
  const furnaceBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.5, 1.3),
    createMatteMaterial(0x9a3412, 0.8, 0.1)
  );
  furnaceBody.position.y = 0.75;
  furnaceBody.castShadow = true;
  furnaceGroup.add(furnaceBody);

  const chimney = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.42, 1.2, 16),
    createMatteMaterial(0x431407, 0.8, 0.1)
  );
  chimney.position.set(0, 1.9, 0);
  furnaceGroup.add(chimney);

  const fireCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf97316,
      emissiveIntensity: 0.65,
      roughness: 0.5,
    })
  );
  fireCore.position.set(0.35, 0.55, 0.35);
  furnaceGroup.add(fireCore);
  root.add(furnaceGroup);

  // Capped local forge light (intensity 0.45, distance 3.5)
  const forgeLight = new THREE.PointLight(0xf97316, 0.45, 3.5);
  forgeLight.position.set(-6.5, 1.4, 2.2);
  root.add(forgeLight);

  // Dark Iron 3D Anvil
  const anvilGroup = new THREE.Group();
  anvilGroup.position.set(-5.2, 0.2, 2.8);
  const anvilBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.35, 0.5),
    createMatteMaterial(0x78350f, 0.85)
  );
  anvilBase.position.y = 0.175;
  const anvilTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.3, 0.42),
    createMatteMaterial(0x27272a, 0.65, 0.25)
  );
  anvilTop.position.y = 0.5;
  anvilGroup.add(anvilBase, anvilTop);
  anvilTop.userData = {
    inspectTitle: 'STRATEGY FORGE ANVIL',
    inspectDesc: 'Click to forge a new high-Sharpe strategy cube with physics impulse',
    focusTarget: new THREE.Vector3(-5.2, 0.8, 2.8),
    action: 'forge',
  };
  interactables.push(anvilTop);
  root.add(anvilGroup);

  // Two small tan wooden worktables in Strategy Forge
  const tanWoodMat = createMatteMaterial(0xc8a27e, 0.85, 0.05);
  [-6.8, -4.4].forEach((tx, idx) => {
    const wt = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.6), tanWoodMat);
    wt.position.set(tx, 0.42, 3.6 - idx * 0.4);
    wt.castShadow = true;
    root.add(wt);
  });

  // Room 5: TRADING DESK (4.8, 0, 1.8) -> 2 white desks with monitors, golden yellow ring portal next to dark order-book screen, magenta conical cannon nozzle
  const trDesk1 = createDeskWithMonitor(0xec4899, true);
  trDesk1.position.set(4.2, 0.2, 1.2);
  const trDesk2 = createDeskWithMonitor(0x00f59b, true);
  trDesk2.position.set(5.4, 0.2, 2.7);
  root.add(trDesk1, trDesk2);

  const orderWallScreen = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.95, 0.08),
    new THREE.MeshBasicMaterial({ map: createOrderBookWallTexture() })
  );
  orderWallScreen.position.set(4.5, 1.15, -0.25);
  root.add(orderWallScreen);

  // Golden yellow ring portal mounted on inner wall next to order-book screen
  const goldenPortal = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.065, 12, 28),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    })
  );
  goldenPortal.position.set(2.9, 1.1, -0.2);
  root.add(goldenPortal);

  // Magenta conical cannon nozzle firing toward Kalshi Exchange
  const cannonGroup = new THREE.Group();
  cannonGroup.position.set(7.2, 0.9, 0.8);
  cannonGroup.lookAt(9.2, 2.0, -4.2);
  const cannonBarrel = new THREE.Mesh(
    new THREE.ConeGeometry(0.44, 1.25, 18, 1, true),
    createMatteMaterial(0xbe185d, 0.7, 0.15)
  );
  cannonBarrel.rotation.x = Math.PI / 2;
  const cannonRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.07, 12, 24),
    new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xec4899,
      emissiveIntensity: 0.45,
      roughness: 0.5,
    })
  );
  cannonRim.position.z = 0.55;
  cannonGroup.add(cannonBarrel, cannonRim);
  cannonBarrel.userData = {
    inspectTitle: 'KALSHI ORDER CANNON',
    inspectDesc: 'Fires low-latency limit orders to Kalshi Exchange · Click to fire salvo',
    focusTarget: new THREE.Vector3(7.6, 0.9, 1.2),
    action: 'fireLaser',
  };
  interactables.push(cannonBarrel);
  root.add(cannonGroup);

  // Room 6: WIN/LOSS VAULT (-1.2, 0, 5.0) -> Thick Square Vault Door with Bright Neon-Green Bar & Golden 8-Spoke Star Wheel
  const vaultDoorGroup = new THREE.Group();
  vaultDoorGroup.position.set(-0.2, 1.35, 3.8);
  const vaultFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.2, 0.42),
    createMatteMaterial(0x64748b, 0.75, 0.15)
  );
  vaultFrame.castShadow = true;
  vaultDoorGroup.add(vaultFrame);

  const vaultStatusStrip = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.16, 0.46),
    new THREE.MeshStandardMaterial({
      color: 0x00f59b,
      emissive: 0x10b981,
      emissiveIntensity: 0.45,
      roughness: 0.6,
    })
  );
  vaultStatusStrip.position.y = 0.9;
  vaultDoorGroup.add(vaultStatusStrip);

  // Raised circular vault face
  const vaultFaceDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 0.12, 28),
    createMatteMaterial(0x475569, 0.7, 0.15)
  );
  vaultFaceDisc.rotation.x = Math.PI / 2;
  vaultFaceDisc.position.set(0, -0.05, 0.22);
  vaultDoorGroup.add(vaultFaceDisc);

  const vaultWheel = new THREE.Group();
  vaultWheel.position.set(0, -0.05, 0.3);
  const wheelMat = createMatteMaterial(0xeab308, 0.6, 0.2);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16), wheelMat);
  wheelHub.rotation.x = Math.PI / 2;
  vaultWheel.add(wheelHub);

  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 12, 24), wheelMat);
  vaultWheel.add(wheelRing);

  for (let s = 0; s < 8; s++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.08), wheelMat);
    spoke.rotation.z = (s / 8) * Math.PI;
    vaultWheel.add(spoke);
  }
  vaultDoorGroup.add(vaultWheel);
  vaultFrame.userData = {
    inspectTitle: 'WIN/LOSS VAULT DOOR',
    inspectDesc: '55,061 settled wins locked · Click to dispense physical 3D gold coins!',
    focusTarget: new THREE.Vector3(-0.8, 1.0, 4.8),
    action: 'spawnCoins',
  };
  interactables.push(vaultFrame);
  root.add(vaultDoorGroup);

  // Flying golden profit orb periodically entering the vault door
  const vaultOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.6,
      roughness: 0.4,
    })
  );
  vaultOrb.position.set(-1.2, 1.3, 6.2);
  root.add(vaultOrb);

  // Capped local vault light (intensity 0.45, distance 3.5)
  const vaultLight = new THREE.PointLight(0xfacc15, 0.45, 3.5);
  vaultLight.position.set(-1.2, 1.5, 5.2);
  root.add(vaultLight);

  const vaultDesk = createDeskWithMonitor(0xff3b5c);
  vaultDesk.position.set(-2.9, 0.2, 5.4);
  root.add(vaultDesk);

  // Room 7: BRIDGE (4.8, 0, 6.2) -> Command Console + Capt. Moggy + Red Beacon Pole
  const bridgeConsole = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.7, 0.9),
    createMatteMaterial(0x4c1d95, 0.75, 0.05)
  );
  bridgeConsole.position.set(5.2, 0.55, 6.4);
  bridgeConsole.rotation.y = -0.35;
  root.add(bridgeConsole);

  const beaconPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1.1, 10),
    createMatteMaterial(0xef4444, 0.7)
  );
  beaconPole.position.set(6.4, 0.75, 7.2);
  root.add(beaconPole);

  // 5. Populate 12 Matte 3D Chibi Crew Members across rooms and corridors
  const initialCommanderSnap = buildSpaceshipCommanderAgentSnapshot({ tickIndex: 0 });
  const crew: CrewActor[] = [];
  const crewConfigs: {
    suit: string;
    hat: 'hardhat' | 'visor' | 'headset' | 'goggles' | 'captain';
    pos: [number, number, number];
    room: SpaceshipSubAgentRoomId;
    role?: CrewActor['stationaryRole'];
  }[] = [
    { suit: '#10B981', hat: 'visor', pos: [-1.1, 0.2, 5.8], room: 'WIN/LOSS VAULT', role: 'vaultCelebrator' },
    { suit: '#059669', hat: 'visor', pos: [-0.4, 0.2, 5.5], room: 'WIN/LOSS VAULT', role: 'vaultCelebrator' },
    { suit: '#56E328', hat: 'captain', pos: [4.6, 0.2, 6.0], room: 'BRIDGE', role: 'bridgeCaptain' },
    { suit: '#EC4899', hat: 'headset', pos: [4.2, 0.2, 1.8], room: 'TRADING DESK', role: 'deskTrader' },
    { suit: '#FACC15', hat: 'hardhat', pos: [-1.8, 0.2, -6.0], room: 'OPTIMIZER' },
    { suit: '#F8FAFC', hat: 'headset', pos: [1.2, 0.2, -1.8], room: 'RESEARCH LAB' },
    { suit: '#E2E8F0', hat: 'goggles', pos: [2.4, 0.2, -2.4], room: 'RESEARCH LAB' },
    { suit: '#14B8A6', hat: 'visor', pos: [-5.2, 0.2, -1.2], room: 'BACKTEST CHAMBER' },
    { suit: '#F97316', hat: 'goggles', pos: [-5.5, 0.2, 3.0], room: 'STRATEGY FORGE' },
    { suit: '#DB2777', hat: 'headset', pos: [3.2, 0.2, 2.2], room: 'TRADING DESK' },
    { suit: '#38BDF8', hat: 'hardhat', pos: [-0.5, 0.2, 0.5], room: 'RESEARCH LAB' },
    { suit: '#A855F7', hat: 'visor', pos: [-2.2, 0.2, 1.6], room: 'STRATEGY FORGE' },
  ];

  crewConfigs.forEach((cfg, idx) => {
    const mesh = createChibiCrewMesh(cfg.suit, cfg.hat);
    mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    root.add(mesh);

    const initialSpeech = initialCommanderSnap.roomSubAgents[cfg.room].crewSpeechBubble;
    mesh.userData.inspectTitle =
      cfg.role === 'bridgeCaptain'
        ? 'CAPT. MOGGY (BRIDGE COMMANDER)'
        : `${cfg.room} CREW SPECIALIST #${idx + 1}`;
    mesh.userData.inspectDesc = `${initialCommanderSnap.roomSubAgents[cfg.room].agentName} · Live: "${initialSpeech}"`;
    mesh.userData.focusTarget = mesh.position;
    mesh.userData.characterRole = cfg.room;
    interactables.push(mesh);

    const actor: CrewActor = {
      id: `crew-${idx}`,
      group: mesh,
      roleColor: cfg.suit,
      position: new THREE.Vector3(cfg.pos[0], cfg.pos[1], cfg.pos[2]),
      target: new THREE.Vector3(cfg.pos[0], cfg.pos[1], cfg.pos[2]),
      waitTimer: idx * 0.5,
      speechText: initialSpeech,
      speechUntil: idx < 6 ? 5.5 : 0,
      assignedRoom: cfg.room,
      stationaryRole: cfg.role,
    };
    crew.push(actor);

    anchors.push({
      id: `crew-bubble-${idx}`,
      kind: 'crewBubble',
      worldPos: new THREE.Vector3(cfg.pos[0], cfg.pos[1] + 1.55, cfg.pos[2]),
      title: actor.speechText,
      color: cfg.suit,
      visible: actor.speechUntil > 0,
    });
  });

  function spawnLaser() {
    const isGreen = Math.random() < 0.68;
    const color = isGreen ? '#10B981' : '#EC4899';
    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.09, 0.28, 6, 10),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.4,
      })
    );
    mesh.rotation.x = Math.PI / 2;
    const start = new THREE.Vector3(7.2, 1.0, 0.6);
    const end = new THREE.Vector3(9.2, 2.0, -4.2);
    mesh.position.copy(start);
    root.add(mesh);
    lasers.push({ mesh, progress: 0, start, end, color });
  }

  function fireLaserBurst() {
    for (let i = 0; i < 4; i++) {
      spawnLaser();
    }
  }

  let prevOrdersStat = -1;
  let prevSignalsStat = -1;
  let laserCooldown = 0;
  let vaultPulseTimer = 0;
  let vaultPulseWin = true;

  function triggerVaultPulse(win: boolean) {
    vaultPulseTimer = 1.6;
    vaultPulseWin = win;
    vaultLight.color.setHex(win ? 0x10b981 : 0xef4444);
    const orbMat = vaultOrb.material as THREE.MeshStandardMaterial;
    if (orbMat?.color) {
      orbMat.color.setHex(win ? 0x34d399 : 0xf87171);
      orbMat.emissive.setHex(win ? 0x10b981 : 0xef4444);
    }
  }

  function update(
    t: number,
    dt: number,
    stats: {
      signals: number;
      orders: number;
      wins: number;
      forged: number;
      sweeps: number;
      ledger?: SceneLedgerSnapshot;
    }
  ) {
    const safeDt = Math.max(0.001, Math.min(dt, 0.1));
    turbines.forEach((tb, i) => {
      tb.rotation.z = t * (4.5 + i);
    });
    vaultWheel.rotation.z = THREE.MathUtils.damp(
      vaultWheel.rotation.z,
      Math.sin(t * 1.2) * 0.6 + (vaultPulseTimer > 0 ? (vaultPulseWin ? 1.4 : -1.4) : 0),
      8,
      safeDt
    );
    kalshiStation.rotation.y = t * 0.45;
    forgeLight.intensity = 0.4 + Math.sin(t * 12) * 0.05;

    if (vaultPulseTimer > 0) {
      vaultPulseTimer = Math.max(0, vaultPulseTimer - safeDt);
      vaultLight.intensity = 0.4 + vaultPulseTimer * 0.95;
      if (vaultPulseTimer === 0) {
        const netPositive = (stats.ledger?.sessionPnlUsd ?? 0) >= 0;
        vaultLight.color.setHex(netPositive ? 0x10b981 : 0xf59e0b);
        const orbMat = vaultOrb.material as THREE.MeshStandardMaterial;
        if (orbMat?.color) {
          orbMat.color.setHex(0xfbbf24);
          orbMat.emissive.setHex(0xf59e0b);
        }
      }
    } else {
      vaultLight.intensity = 0.4 + Math.cos(t * 5) * 0.05;
    }

    // Animate profit orb flying into the vault door
    const orbCycle = (t * 0.65) % 1;
    vaultOrb.position.set(
      -1.6 + orbCycle * 1.4,
      1.1 + Math.sin(orbCycle * Math.PI) * 0.55,
      6.2 - orbCycle * 2.3
    );
    vaultOrb.scale.setScalar((1 - orbCycle * 0.35) * (vaultPulseTimer > 0 ? 1.3 : 1));

    const commanderSnap = buildSpaceshipCommanderAgentSnapshot({
      tickIndex: Math.floor(t / 1.8),
    });

    const ledgerVaultSubtitle = stats.ledger
      ? `Cash $${stats.ledger.cashUsd.toFixed(2)} · Eq $${stats.ledger.equityUsd.toFixed(2)} · ${stats.ledger.wins}W-${stats.ledger.losses}L`
      : commanderSnap.roomSubAgents['WIN/LOSS VAULT'].roomPillSubtitle;

    const roomSubtitles: Record<string, string> = {
      'room-optimizer': commanderSnap.roomSubAgents.OPTIMIZER.roomPillSubtitle,
      'room-research': commanderSnap.roomSubAgents['RESEARCH LAB'].roomPillSubtitle,
      'room-backtest': commanderSnap.roomSubAgents['BACKTEST CHAMBER'].roomPillSubtitle,
      'room-forge': commanderSnap.roomSubAgents['STRATEGY FORGE'].roomPillSubtitle,
      'room-trading': stats.ledger
        ? `${stats.ledger.ordersToday} orders · Open $${stats.ledger.openExposureUsd.toFixed(2)}`
        : commanderSnap.roomSubAgents['TRADING DESK'].roomPillSubtitle,
      'room-vault': ledgerVaultSubtitle,
      'room-bridge': `CAPT. MOGGY · ${commanderSnap.roomSubAgents.BRIDGE.roomPillSubtitle}`,
    };
    anchors.forEach((a) => {
      if (a.kind === 'roomPill' && roomSubtitles[a.id]) {
        a.subtitle = roomSubtitles[a.id];
      }
    });

    // Fire 3D hull laser cannon ONLY when a real evaluation/order or whale signal fires
    laserCooldown = Math.max(0, laserCooldown - safeDt);
    const realSignalOrOrderFired =
      (prevOrdersStat >= 0 && stats.orders > prevOrdersStat) ||
      (prevSignalsStat >= 0 && stats.signals > prevSignalsStat) ||
      commanderSnap.shouldFireHullLaser;
    prevOrdersStat = stats.orders;
    prevSignalsStat = stats.signals;

    if (realSignalOrOrderFired && laserCooldown <= 0 && lasers.length < 10) {
      spawnLaser();
      laserCooldown = 0.65;
    }

    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i];
      l.progress = THREE.MathUtils.damp(l.progress, 1.08, 3.2, safeDt);
      if (l.progress >= 1) {
        root.remove(l.mesh);
        l.mesh.geometry.dispose();
        lasers.splice(i, 1);
        continue;
      }
      l.mesh.position.lerpVectors(l.start, l.end, l.progress);
      l.mesh.position.y += Math.sin(l.progress * Math.PI) * 0.9;
      l.mesh.lookAt(l.end);
    }

    // Keep Capt. Moggy + 2–3 room sub-agents speaking their 100% live room-specific telemetry
    const activeBubbles = crew.filter((c) => c.speechUntil > t).length;
    if (activeBubbles < 4 && Math.random() < safeDt * 2.2) {
      const pick = crew[Math.floor(Math.random() * crew.length)];
      if (pick.speechUntil <= t) {
        pick.speechText =
          commanderSnap.roomSubAgents[pick.assignedRoom]?.crewSpeechBubble ||
          commanderSnap.commanderSpeechBubble;
        pick.speechUntil = t + 3.8;
      }
    }

    crew.forEach((c, idx) => {
      // Continuously sync room-specific live speech text while bubble is visible
      c.speechText =
        commanderSnap.roomSubAgents[c.assignedRoom]?.crewSpeechBubble || c.speechText;

      if (c.stationaryRole === 'vaultCelebrator') {
        const targetY = 0.2 + Math.abs(Math.sin(t * 5.5 + idx)) * 0.14;
        const targetRotY = Math.sin(t * 2 + idx) * 0.4;
        c.group.position.y = THREE.MathUtils.damp(c.group.position.y, targetY, 12, safeDt);
        c.group.rotation.y = THREE.MathUtils.damp(c.group.rotation.y, targetRotY, 10, safeDt);
      } else if (c.stationaryRole === 'bridgeCaptain' || c.stationaryRole === 'deskTrader') {
        const targetY = 0.2 + Math.sin(t * 4 + idx) * 0.04;
        c.group.position.y = THREE.MathUtils.damp(c.group.position.y, targetY, 12, safeDt);
        if (c.stationaryRole === 'bridgeCaptain' && c.speechUntil <= t) {
          c.speechUntil = t + 4.5;
        }
      } else {
        const dx = c.target.x - c.position.x;
        const dz = c.target.z - c.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.25) {
          c.waitTimer -= safeDt;
          if (c.waitTimer <= 0) {
            const rm =
              roomDefs.find((r) => r.title.includes(c.assignedRoom)) ||
              roomDefs[Math.floor(Math.random() * roomDefs.length)];
            c.target.set(
              rm.x + (Math.random() - 0.5) * (rm.w * 0.55),
              0.2,
              rm.z + (Math.random() - 0.5) * (rm.d * 0.55)
            );
            c.waitTimer = 1.4 + Math.random() * 2.5;
          }
        } else {
          const speed = 2.2;
          const stepX = c.position.x + (dx / dist) * speed * safeDt;
          const stepZ = c.position.z + (dz / dist) * speed * safeDt;
          c.position.x = THREE.MathUtils.damp(c.position.x, stepX, 18, safeDt);
          c.position.z = THREE.MathUtils.damp(c.position.z, stepZ, 18, safeDt);
          c.group.position.x = c.position.x;
          c.group.position.z = c.position.z;
          const targetBobY = 0.2 + Math.abs(Math.sin(t * 10 + idx)) * 0.08;
          c.group.position.y = THREE.MathUtils.damp(c.group.position.y, targetBobY, 14, safeDt);
          const targetYaw = Math.atan2(dx, dz);
          c.group.rotation.y = THREE.MathUtils.damp(c.group.rotation.y, targetYaw, 10, safeDt);
        }
      }

      // Articulated crew head & arm motion
      const headPivot = c.group.userData.headPivot as THREE.Group | undefined;
      const leftArmPivot = c.group.userData.leftArmPivot as THREE.Group | undefined;
      const rightArmPivot = c.group.userData.rightArmPivot as THREE.Group | undefined;
      const isSpeakingNow = c.speechUntil > t;
      if (headPivot) {
        headPivot.rotation.y = Math.sin(t * 3.2 + idx) * (isSpeakingNow ? 0.25 : 0.12);
        headPivot.rotation.x = Math.sin(t * 5.0 + idx) * (isSpeakingNow ? 0.12 : 0.04);
      }
      if (leftArmPivot && rightArmPivot) {
        const armSwing = Math.sin(t * 7.5 + idx) * (isSpeakingNow ? 0.45 : 0.22);
        leftArmPivot.rotation.x = armSwing;
        rightArmPivot.rotation.x = -armSwing;
      }
      c.group.userData.inspectDesc = `${commanderSnap.roomSubAgents[c.assignedRoom]?.agentName || 'Crew'} · Live: "${c.speechText}"`;

      const bubbleAnchor = anchors.find((a) => a.id === `crew-bubble-${idx}`);
      if (bubbleAnchor) {
        bubbleAnchor.worldPos.set(
          c.group.position.x,
          c.group.position.y + 1.55,
          c.group.position.z
        );
        bubbleAnchor.title = c.speechText;
        bubbleAnchor.visible = c.speechUntil > t && Boolean(c.speechText);
      }
    });
  }

  return {
    root,
    interactables,
    anchors,
    crew,
    turbines,
    kalshiStation,
    vaultWheel,
    forgeLight,
    vaultLight,
    lasers,
    fireLaserBurst,
    triggerVaultPulse,
    update,
  };
}

export function buildCouncilScene(): CouncilSceneRefs {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const anchors: ProjectedAnchor[] = [];
  const memberRigs = new Map<string, CouncilMemberRig>();

  // 1. Balanced 3-Point Warm Courtroom Lighting
  const ambLight = new THREE.AmbientLight(0xffe4c4, 0.35);
  root.add(ambLight);

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 0.65);
  dirLight.position.set(6, 12, 10);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  const d = 14;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 45;
  dirLight.shadow.bias = -0.0005;
  root.add(dirLight);

  const lampSpot = new THREE.SpotLight(0xfde68a, 1.1, 14, 0.65, 0.85, 2);
  lampSpot.position.set(0, 6.2, 0);
  lampSpot.target.position.set(0, 1.5, 0);
  root.add(lampSpot, lampSpot.target);

  // 2. Dark Wood Floor (#160E08), Deep Maroon Rug (#451A1C) & Muted Gold Border Ring (#B45309)
  const woodFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16, 0.16, 48),
    createMatteMaterial(0x160e08, 0.9, 0.05)
  );
  woodFloor.position.y = 0.04;
  woodFloor.receiveShadow = true;
  root.add(woodFloor);

  const maroonRug = new THREE.Mesh(
    new THREE.CylinderGeometry(8.6, 8.6, 0.08, 48),
    createMatteMaterial(0x451a1c, 0.9, 0)
  );
  maroonRug.position.y = 0.12;
  maroonRug.receiveShadow = true;
  root.add(maroonRug);

  const rugGoldRing = new THREE.Mesh(
    new THREE.TorusGeometry(8.6, 0.08, 10, 64),
    createMatteMaterial(0xb45309, 0.75, 0.15)
  );
  rugGoldRing.rotation.x = Math.PI / 2;
  rugGoldRing.position.y = 0.16;
  root.add(rugGoldRing);

  // 3. Dark Espresso/Walnut Courtroom Back Walls (#261810, roughness 0.9)
  const wallMat = createMatteMaterial(0x261810, 0.9, 0.05);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 10.5, 0.5), wallMat);
  backWall.position.set(0, 5.2, -6.5);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Vertical wood trim pilasters on back wall
  for (let x = -9; x <= 9; x += 3) {
    const pilaster = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 10.5, 0.62),
      createMatteMaterial(0x3a2416, 0.85, 0.05)
    );
    pilaster.position.set(x, 5.2, -6.45);
    root.add(pilaster);
  }

  // Dark Bronze Circular Vault Door on the Far Left Angled Wall
  const leftVaultGroup = new THREE.Group();
  leftVaultGroup.position.set(-9.6, 3.2, -4.2);
  leftVaultGroup.rotation.y = 0.45;
  const leftVaultRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.18, 12, 32),
    createMatteMaterial(0x78350f, 0.7, 0.2)
  );
  const leftVaultDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 0.2, 32),
    createMatteMaterial(0x4a3525, 0.8, 0.15)
  );
  leftVaultDisc.rotation.x = Math.PI / 2;
  leftVaultGroup.add(leftVaultRing, leftVaultDisc);
  root.add(leftVaultGroup);

  // Subtle Floating Golden Dust Specks (count 40, opacity 0.4)
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(40 * 3);
  for (let i = 0; i < 40; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 14;
    dustPos[i * 3 + 1] = 1.5 + Math.random() * 5.0;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 8;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xfbbf24,
    size: 0.09,
    transparent: true,
    opacity: 0.4,
  });
  root.add(new THREE.Points(dustGeo, dustMat));

  // 4. Left Wall: 2x3 Recessed CRT Cubbies (olive-lit square wall cubbies + 6 dark monitors)
  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const crtGroup = new THREE.Group();
    crtGroup.position.set(-6.6 + col * 1.65, 5.2 - row * 1.35, -5.8);
    crtGroup.rotation.y = 0.22;

    // Olive-toned recessed square wall cubby frame
    const cubbyFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 1.26, 0.48),
      createMatteMaterial(0x283618, 0.85, 0.05)
    );
    cubbyFrame.position.z = -0.04;

    const casing = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 1.12, 0.4),
      createMatteMaterial(0x141418, 0.85, 0.05)
    );
    const crtTex = createCrtMonitorTexture(i);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.34, 0.98),
      new THREE.MeshStandardMaterial({
        map: crtTex,
        emissive: 0x22c55e,
        emissiveMap: crtTex,
        emissiveIntensity: 0.1,
        roughness: 0.85,
        metalness: 0.05,
      })
    );
    screen.position.z = 0.21;
    crtGroup.add(cubbyFrame, casing, screen);
    root.add(crtGroup);
  }

  // 5. Center Back Wall: Wooden "THE COUNCIL" Plaque
  const plaqueTex = createCouncilPlaqueTexture();
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.85, 0.24),
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.8,
      metalness: 0.05,
    })
  );
  plaque.position.set(0, 5.65, -6.15);
  root.add(plaque);

  // 6. Right Wall: "WHO CALLED IT?" Accuracy Scoreboard
  const boardGroup = new THREE.Group();
  boardGroup.position.set(5.2, 4.75, -5.6);
  boardGroup.rotation.y = -0.22;
  const boardTex = createWhoCalledItTexture();
  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 3.0, 0.2),
    new THREE.MeshStandardMaterial({
      map: boardTex,
      emissive: 0xffffff,
      emissiveMap: boardTex,
      emissiveIntensity: 0.08,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  boardGroup.add(boardMesh);
  root.add(boardGroup);

  // 7. Hanging Green Conical Banker's Lamp (#1E4620, roughness 0.6)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0, 6.4, -0.5);
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 3.5, 8),
    createMatteMaterial(0x4a3525, 0.8)
  );
  cord.position.y = 1.75;
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, 0.75, 24, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x1e4620,
      roughness: 0.6,
      metalness: 0.05,
      emissive: 0x000000,
      emissiveIntensity: 0,
      side: THREE.DoubleSide,
    })
  );
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    })
  );
  bulb.position.y = -0.15;
  lampGroup.add(cord, shade, bulb);
  root.add(lampGroup);

  // 8. Circular Green-Felt Council Table & Center Hologram Globe
  const tableGroup = new THREE.Group();
  tableGroup.position.set(0, 0.2, 0.2);

  const tableBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.2, 1.35, 36),
    createMatteMaterial(0x4a2810, 0.8, 0.05)
  );
  tableBase.position.y = 0.675;
  tableBase.receiveShadow = true;
  tableGroup.add(tableBase);

  // Warm dark wood rim (#78350F, roughness 0.7)
  const tableRim = new THREE.Mesh(
    new THREE.CylinderGeometry(5.38, 5.38, 0.26, 48),
    createMatteMaterial(0x78350f, 0.7, 0.05)
  );
  tableRim.position.y = 1.38;
  tableRim.receiveShadow = true;
  tableGroup.add(tableRim);

  // Deep, dark matte casino olive-green felt top (#2E5A1C)
  const feltTop = new THREE.Mesh(
    new THREE.CylinderGeometry(5.0, 5.0, 0.06, 48),
    new THREE.MeshStandardMaterial({
      map: createTableFeltTexture(),
      roughness: 0.9,
      metalness: 0,
      emissive: 0x000000,
      emissiveIntensity: 0,
    })
  );
  feltTop.position.y = 1.51;
  feltTop.receiveShadow = true;
  tableGroup.add(feltTop);

  // Center Wireframe Globe on Dark Bronze/Gold Ring Base (#B45309)
  const holoGlobe = new THREE.Group();
  holoGlobe.position.set(0, 2.35, -0.2);
  const projBase = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.07, 12, 32),
    createMatteMaterial(0xb45309, 0.65, 0.2)
  );
  projBase.rotation.x = Math.PI / 2;
  projBase.position.y = -0.78;
  holoGlobe.add(projBase);

  const wireSphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.78, 2),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.2,
      wireframe: true,
      transparent: true,
      opacity: 0.7,
    })
  );
  const orbitRing1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.02, 8, 32),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.15,
      transparent: true,
      opacity: 0.65,
    })
  );
  orbitRing1.rotation.x = 0.6;
  const orbitRing2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.08, 0.02, 8, 32),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.15,
      transparent: true,
      opacity: 0.55,
    })
  );
  orbitRing2.rotation.y = 0.8;
  orbitRing2.rotation.x = -0.45;

  const globeLight = new THREE.PointLight(0xf59e0b, 0.35, 3.5, 2);
  holoGlobe.add(wireSphere, orbitRing1, orbitRing2, globeLight);
  tableGroup.add(holoGlobe);

  // Table [APPROVED] / [REJECTED] Stamp (angled double-bordered neon-green holographic rectangle flat on front edge of felt)
  const approvedStampTex = createTableStampTexture(true);
  const rejectedStampTex = createTableStampTexture(false);
  const stampMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.05),
    new THREE.MeshBasicMaterial({
      map: approvedStampTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  stampMesh.rotation.x = -Math.PI / 2;
  stampMesh.rotation.z = -0.08;
  stampMesh.position.set(0, 1.56, 2.25);
  tableGroup.add(stampMesh);

  root.add(tableGroup);

  // 9. Build the 6 Distinct Matte Clay/Toy Council Characters + High-Back Chairs + Crisp Non-Glowing Vote Paddles
  const riskStripeTex = createRiskStripeTexture();
  const eyeWhiteMat = createMatteMaterial(0xf8fafc, 0.75, 0.02);
  const pupilMat = createMatteMaterial(0x090514, 0.6, 0.05);
  const darkOutlineMat = createMatteMaterial(0x111111, 0.8, 0.05);

  COUNCIL_MEMBERS.forEach((m) => {
    const memberGroup = new THREE.Group();
    memberGroup.position.set(m.x, 1.4, m.z);
    memberGroup.rotation.y = m.angle;

    // High-Back Chair: dark espresso/charcoal outer frame (#1C1917) + matte colored inner cushion
    const chairGroup = new THREE.Group();
    chairGroup.position.set(0, 1.1, -0.68);
    const chairOuterFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 2.88, 0.24),
      createMatteMaterial(0x1c1917, 0.85, 0.05)
    );
    chairOuterFrame.castShadow = true;
    chairOuterFrame.receiveShadow = true;
    const chairCushion = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 2.52, 0.12),
      createMatteMaterial(m.chairColor, 0.85, 0.05)
    );
    chairCushion.position.z = 0.09;
    chairGroup.add(chairOuterFrame, chairCushion);
    memberGroup.add(chairGroup);

    const headGroup = new THREE.Group();
    memberGroup.add(headGroup);

    if (m.id === 'DOUBT') {
      // Matte warm-tan sphere (#C8A27E), small flat brown cap, half-closed tan upper eyelids, thick angled dark-brown eyebrow bars, curved frown, cylindrical arms holding 3D magnifying glass
      const tanMat = createMatteMaterial(0xc8a27e, 0.75, 0.05);
      const brownMat = createMatteMaterial(0x4a3525, 0.75, 0.05);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.82, 24, 24), tanMat);
      body.position.y = 0.75;
      body.castShadow = true;
      body.receiveShadow = true;
      headGroup.add(body);

      const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.54, 0.14, 20), brownMat);
      beret.position.set(0, 1.52, 0);
      headGroup.add(beret);

      [-0.24, 0.24].forEach((ex, i) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), eyeWhiteMat);
        eye.position.set(ex, 0.96, 0.68);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), pupilMat);
        pupil.position.set(0, -0.02, 0.12);
        eye.add(pupil);

        const lid = new THREE.Mesh(
          new THREE.SphereGeometry(0.158, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          tanMat
        );
        lid.rotation.x = 0.22;
        eye.add(lid);
        headGroup.add(eye);

        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.08), brownMat);
        brow.position.set(ex, 1.15, 0.76);
        brow.rotation.z = i === 0 ? -0.22 : 0.22;
        headGroup.add(brow);
      });

      const frown = new THREE.Mesh(
        new THREE.TorusGeometry(0.15, 0.028, 8, 16, Math.PI),
        brownMat
      );
      frown.position.set(0, 0.68, 0.77);
      headGroup.add(frown);

      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 10), tanMat);
      armL.position.set(-0.68, 0.64, 0.28);
      armL.rotation.z = 0.5;
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 10), tanMat);
      armR.position.set(0.68, 0.68, 0.35);
      armR.rotation.z = -0.6;
      headGroup.add(armL, armR);

      const magGroup = new THREE.Group();
      magGroup.position.set(0.88, 0.88, 0.58);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.045, 10, 24),
        createMatteMaterial(0x3e2723, 0.7, 0.1)
      );
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.24, 20),
        new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        })
      );
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.44, 8),
        brownMat
      );
      handle.position.set(-0.18, -0.28, 0);
      handle.rotation.z = -0.5;
      magGroup.add(rim, lens, handle);
      headGroup.add(magGroup);
    } else if (m.id === 'PANIC') {
      // Matte ice-blue body (#98B4CE), 5 sharp white 3D cones on top, two huge asymmetrical bulging white eyeballs with tiny black pupils, worried black eyebrow bars, upside-down U-shaped black frown mouth
      const slateMat = createMatteMaterial(0x98b4ce, 0.75, 0.05);
      const spikeMat = createMatteMaterial(0xf8fafc, 0.75, 0.05);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 1.55, 20), slateMat);
      body.position.y = 0.85;
      body.castShadow = true;
      body.receiveShadow = true;
      headGroup.add(body);

      for (let k = -2; k <= 2; k++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 8), spikeMat);
        spike.position.set(k * 0.16, 1.82, 0);
        spike.rotation.z = -k * 0.14;
        headGroup.add(spike);
      }

      // Asymmetrical bulging white eyeballs with dark outlines & tiny black pupils
      [
        { ex: -0.23, r: 0.185 },
        { ex: 0.23, r: 0.155 },
      ].forEach(({ ex, r }, i) => {
        const outline = new THREE.Mesh(new THREE.SphereGeometry(r + 0.015, 14, 14), darkOutlineMat);
        outline.position.set(ex, 1.15, 0.52);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 14), eyeWhiteMat);
        eye.position.set(ex, 1.15, 0.55);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), pupilMat);
        pupil.position.set(0, 0, r * 0.88);
        eye.add(pupil);
        headGroup.add(outline, eye);

        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), darkOutlineMat);
        brow.position.set(ex, 1.39, 0.6);
        brow.rotation.z = i === 0 ? 0.34 : -0.34;
        headGroup.add(brow);
      });

      // Big upside-down U-shaped black frown mouth
      const frown = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.035, 8, 16, Math.PI),
        darkOutlineMat
      );
      frown.position.set(0, 0.76, 0.61);
      headGroup.add(frown);
    } else if (m.id === 'GREED') {
      // Plump golden-orange sphere (#ECA024), matte black 3D top hat with orange-red ribbon band, white eyes with smug golden upper eyelids, dark pupils
      const goldBodyMat = createMatteMaterial(0xeca024, 0.75, 0.05);
      const hatMat = createMatteMaterial(0x18181b, 0.75, 0.05);
      const ribbonMat = createMatteMaterial(0xea580c, 0.75, 0.05);
      const lidMat = createMatteMaterial(0xc2781a, 0.75, 0.05);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.86, 24, 24), goldBodyMat);
      body.position.y = 0.8;
      body.castShadow = true;
      body.receiveShadow = true;
      headGroup.add(body);

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 20), hatMat);
      brim.position.y = 1.58;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.62, 20), hatMat);
      crown.position.y = 1.9;
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.12, 20), ribbonMat);
      ribbon.position.y = 1.68;
      headGroup.add(brim, crown, ribbon);

      [-0.25, 0.25].forEach((ex, i) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), eyeWhiteMat);
        eye.position.set(ex, 1.0, 0.72);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), pupilMat);
        pupil.position.set(0, -0.02, 0.12);
        eye.add(pupil);

        const smugLid = new THREE.Mesh(
          new THREE.SphereGeometry(0.158, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
          lidMat
        );
        smugLid.rotation.x = 0.18;
        eye.add(smugLid);
        headGroup.add(eye);

        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.07), hatMat);
        brow.position.set(ex, 1.18, 0.78);
        brow.rotation.z = i === 0 ? -0.18 : 0.18;
        headGroup.add(brow);
      });

      const smirk = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.03, 8, 16, Math.PI),
        hatMat
      );
      smirk.rotation.z = Math.PI + 0.15;
      smirk.position.set(0.04, 0.78, 0.8);
      headGroup.add(smirk);
    } else if (m.id === 'FOMO') {
      // Tall coral-pink monster (#EE4B7A) with 8 small pointed pink 3D cones/horns around the top and sides of its head, big round cartoon eyes, curved eyebrows
      const fomoMat = createMatteMaterial(0xee4b7a, 0.75, 0.05);
      const hornMat = createMatteMaterial(0xf472b6, 0.75, 0.05);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 1.55, 20), fomoMat);
      body.position.y = 0.85;
      body.castShadow = true;
      body.receiveShadow = true;
      headGroup.add(body);

      // 8 pointed pink 3D cones/horns around top and sides of head
      const hornPlacements: [number, number, number, number][] = [
        [-0.45, 1.74, 0, 0.35],
        [-0.2, 1.8, 0.12, 0.15],
        [0.2, 1.8, 0.12, -0.15],
        [0.45, 1.74, 0, -0.35],
        [-0.68, 1.38, 0, 0.78],
        [0.68, 1.38, 0, -0.78],
        [-0.68, 1.05, 0.1, 0.95],
        [0.68, 1.05, 0.1, -0.95],
      ];
      hornPlacements.forEach(([hx, hy, hz, rz]) => {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.32, 9), hornMat);
        h.position.set(hx, hy, hz);
        h.rotation.z = rz;
        headGroup.add(h);
      });

      [-0.24, 0.24].forEach((ex, i) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 14), eyeWhiteMat);
        eye.position.set(ex, 1.15, 0.62);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), pupilMat);
        pupil.position.set(0, 0, 0.13);
        eye.add(pupil);
        headGroup.add(eye);

        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.07), darkOutlineMat);
        brow.position.set(ex, 1.38, 0.68);
        brow.rotation.z = i === 0 ? -0.25 : 0.25;
        headGroup.add(brow);
      });

      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.06), darkOutlineMat);
      mouth.position.set(0, 0.82, 0.68);
      headGroup.add(mouth);
    } else if (m.id === 'THE QUANT') {
      // Rectangular matte kelly-green 3D block (#68B946) with dark-green top cap (#3B7A23), crisp black rectangular 3D eyeglasses frames (#111111), and small red cigarette/stylus cylinder
      const quantMat = createMatteMaterial(0x68b946, 0.75, 0.05);
      const quantTopMat = createMatteMaterial(0x3b7a23, 0.75, 0.05);
      const frameMat = createMatteMaterial(0x111111, 0.75, 0.05);
      const redDetailMat = createMatteMaterial(0xdc2626, 0.75, 0.05);

      const block = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.65, 0.85), quantMat);
      block.position.y = 0.85;
      block.castShadow = true;
      block.receiveShadow = true;
      headGroup.add(block);

      const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.29, 0.18, 0.89), quantTopMat);
      topCap.position.y = 1.72;
      headGroup.add(topCap);

      [-0.28, 0.28].forEach((gx) => {
        const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.08), frameMat);
        frameOuter.position.set(gx, 1.22, 0.44);
        const lensWhite = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.09), eyeWhiteMat);
        lensWhite.position.set(gx, 1.22, 0.445);
        const sqPupil = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.1), frameMat);
        sqPupil.position.set(gx, 1.22, 0.45);
        headGroup.add(frameOuter, lensWhite, sqPupil);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.08), frameMat);
      bridge.position.set(0, 1.24, 0.44);
      headGroup.add(bridge);

      const stylus = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), redDetailMat);
      stylus.rotation.x = Math.PI / 3;
      stylus.rotation.z = 0.3;
      stylus.position.set(0.16, 0.82, 0.52);
      headGroup.add(stylus);
    } else if (m.id === 'RISK') {
      // Tapered bucket torso wrapped in vertical black-and-white stripes, matte red spherical head (#DC2626), tilted black dome helmet with a yellow stripe
      const bucket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.48, 1.15, 20),
        new THREE.MeshStandardMaterial({
          map: riskStripeTex,
          roughness: 0.75,
          metalness: 0.05,
          emissive: 0x000000,
          emissiveIntensity: 0,
        })
      );
      bucket.position.y = 0.6;
      bucket.castShadow = true;
      bucket.receiveShadow = true;

      const redHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 20, 20),
        createMatteMaterial(0xdc2626, 0.75, 0.05)
      );
      redHead.position.y = 1.42;
      redHead.castShadow = true;

      const helmetGroup = new THREE.Group();
      helmetGroup.position.set(0, 1.46, 0);
      helmetGroup.rotation.z = -0.14;
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
        createMatteMaterial(0x18181b, 0.75, 0.05)
      );
      const helmetStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.32, 1.12),
        createMatteMaterial(0xfacc15, 0.75, 0.05)
      );
      helmetStripe.position.set(0, 0.22, 0);
      helmetGroup.add(helmet, helmetStripe);

      [-0.18, 0.18].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), eyeWhiteMat);
        eye.position.set(ex, 1.38, 0.44);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), pupilMat);
        pupil.position.set(0, 0, 0.1);
        eye.add(pupil);
        headGroup.add(eye);
      });

      headGroup.add(bucket, redHead, helmetGroup);
    }

    // Articulated Left & Right Arm Pivots for expressive persona poses
    const armMat = createMatteMaterial(m.barColor, 0.75, 0.05);
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.62, 0.72, 0.22);
    const leftArmLimb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.085, 0.34, 6, 10),
      armMat
    );
    leftArmLimb.position.set(-0.08, -0.14, 0.14);
    leftArmLimb.rotation.x = Math.PI / 3;
    leftArmPivot.add(leftArmLimb);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.62, 0.72, 0.22);
    const rightArmLimb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.085, 0.34, 6, 10),
      armMat
    );
    rightArmLimb.position.set(0.08, -0.14, 0.14);
    rightArmLimb.rotation.x = Math.PI / 3;
    rightArmPivot.add(rightArmLimb);
    headGroup.add(leftArmPivot, rightArmPivot);

    // Lollipop Vote Paddles (clean stick + crisp circular YES/NO paddle head aligned in world space below speech bubbles)
    const paddleGroup = new THREE.Group();
    paddleGroup.position.set(-0.65, 0.45, 0.3);
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8),
      createMatteMaterial(0x94a3b8, 0.8, 0.05)
    );
    stick.position.y = 0.36;
    paddleGroup.add(stick);

    const yesMesh = new THREE.Group();
    const noMesh = new THREE.Group();
    paddleGroup.add(yesMesh, noMesh);
    paddleGroup.visible = false;
    memberGroup.add(paddleGroup);

    const paddleTopWorld = new THREE.Vector3(-0.65, 1.2, 0.3)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), m.angle)
      .add(new THREE.Vector3(m.x, 1.4, m.z));

    headGroup.userData = {
      inspectTitle: m.id,
      inspectDesc: `Council Instinct (${m.accuracy}% accuracy) · Click to focus camera & inspect live vote`,
      focusTarget: new THREE.Vector3(m.x, 2.4, m.z),
      personaId: m.id,
    };
    interactables.push(...headGroup.children);
    root.add(memberGroup);

    memberRigs.set(m.id, {
      id: m.id,
      group: memberGroup,
      headGroup,
      leftArmPivot,
      rightArmPivot,
      paddleGroup,
      yesMesh,
      noMesh,
      baseY: 0,
    });

    anchors.push({
      id: `council-name-${m.id}`,
      kind: 'councilName',
      worldPos: new THREE.Vector3(m.x * 0.78, 1.85, m.z * 0.78 + 0.55),
      title: m.id,
      color: m.barColor,
      visible: true,
    });

    anchors.push({
      id: `council-bubble-${m.id}`,
      kind: 'councilBubble',
      worldPos: new THREE.Vector3(m.x, 3.85, m.z),
      title: '',
      color: m.barColor,
      visible: false,
    });

    anchors.push({
      id: `council-vote-${m.id}`,
      kind: 'councilVote',
      worldPos: paddleTopWorld,
      title: 'YES',
      color: '#10B981',
      visible: false,
    });
  });

  // 10. CHAIR MOGGY (True 3D Voxel Pixel-Art Green Cat assembled from 3D cubes in #56E328 with dark-green ear/forehead accent cubes, 2x2 black-and-white pixel eyes, pink nose cube, stepped voxel tail, and wooden gavel)
  const moggyGroup = new THREE.Group();
  moggyGroup.position.set(5.3, 0.2, 2.0);
  moggyGroup.rotation.y = -0.55;

  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.5, 1.2, 28),
    createMatteMaterial(0x261810, 0.85, 0.05)
  );
  podium.position.y = 0.6;
  const podiumRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.055, 12, 32),
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xd97706,
      emissiveIntensity: 0.15,
      roughness: 0.65,
      metalness: 0.15,
    })
  );
  podiumRing.rotation.x = Math.PI / 2;
  podiumRing.position.y = 1.2;
  moggyGroup.add(podium, podiumRing);

  const moggyMat = createMatteMaterial(0x56e328, 0.75, 0.05);
  const moggyAccentMat = createMatteMaterial(0x16a34a, 0.75, 0.05);

  // Voxel Cat Head & Torso Layers
  const moggyTorso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.55, 0.88), moggyMat);
  moggyTorso.position.y = 1.48;
  moggyTorso.castShadow = true;
  const moggyHead = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.78, 0.96), moggyMat);
  moggyHead.position.y = 2.08;
  moggyHead.castShadow = true;
  moggyGroup.add(moggyTorso, moggyHead);

  // Stepped Voxel Ears + Dark-Green Ear/Forehead Accent Cubes
  [-0.42, 0.42].forEach((ex) => {
    const earBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.28), moggyMat);
    earBase.position.set(ex, 2.56, 0);
    const earTip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.22), moggyAccentMat);
    earTip.position.set(ex, 2.74, 0);
    moggyGroup.add(earBase, earTip);
  });
  const foreheadStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.98), moggyAccentMat);
  foreheadStripe.position.set(0, 2.34, 0);
  moggyGroup.add(foreheadStripe);

  // 2x2 Black-and-White Pixel Eyes + Pink Nose Cube + Voxel Whisker Cheeks
  [-0.3, 0.3].forEach((mx) => {
    const mEyeOuter = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.08), darkOutlineMat);
    mEyeOuter.position.set(mx, 2.1, 0.48);
    const mEyeHighlight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.09), eyeWhiteMat);
    mEyeHighlight.position.set(mx - 0.06, 2.16, 0.49);
    moggyGroup.add(mEyeOuter, mEyeHighlight);
  });

  const noseCube = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.12, 0.09),
    createMatteMaterial(0xf472b6, 0.75, 0.05)
  );
  noseCube.position.set(0, 1.94, 0.49);
  moggyGroup.add(noseCube);

  // Stepped Voxel Tail
  const tailSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.42), moggyMat);
  tailSeg1.position.set(0.45, 1.4, -0.58);
  const tailSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.38, 0.2), moggyMat);
  tailSeg2.position.set(0.45, 1.62, -0.74);
  const tailSeg3 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), moggyAccentMat);
  tailSeg3.position.set(0.45, 1.88, -0.84);
  moggyGroup.add(tailSeg1, tailSeg2, tailSeg3);

  // Matte brown wooden 3D gavel (#78350F)
  const gavelMat = createMatteMaterial(0x78350f, 0.75, 0.05);
  const gavelPivot = new THREE.Group();
  gavelPivot.position.set(-0.85, 1.65, 0.45);
  const gavelHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.85, 10),
    gavelMat
  );
  gavelHandle.position.y = 0.35;
  const gavelHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.48, 14),
    gavelMat
  );
  gavelHead.rotation.z = Math.PI / 2;
  gavelHead.position.y = 0.78;
  gavelPivot.add(gavelHandle, gavelHead);
  moggyGroup.add(gavelPivot);

  // Sounding block & procedural holo-table gavel shockwave ring when Chair Moggy slams verdict
  const soundingBlock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 0.12, 20),
    createMatteMaterial(0x451a03, 0.75, 0.1)
  );
  soundingBlock.position.set(-0.85, 1.26, 0.82);
  moggyGroup.add(soundingBlock);

  const moggyShockwaveGeo = new THREE.RingGeometry(0.32, 0.48, 36);
  moggyShockwaveGeo.rotateX(-Math.PI / 2);
  const moggyShockwaveMat = new THREE.MeshBasicMaterial({
    color: 0x00f59b,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const moggyShockwaveRing = new THREE.Mesh(moggyShockwaveGeo, moggyShockwaveMat);
  moggyShockwaveRing.position.set(0, 1.58, 0.2);
  tableGroup.add(moggyShockwaveRing);

  moggyHead.userData = {
    inspectTitle: 'CHAIR MOGGY',
    inspectDesc: 'Overlord & Final Verdict · Click to slam the gavel!',
    focusTarget: new THREE.Vector3(5.3, 2.3, 2.0),
    action: 'slamGavel',
    personaId: 'MOGGY',
  };
  interactables.push(moggyHead, moggyTorso, gavelHead);
  root.add(moggyGroup);

  anchors.push({
    id: 'council-name-MOGGY',
    kind: 'councilName',
    worldPos: new THREE.Vector3(5.3, 1.1, 3.15),
    title: 'CHAIR MOGGY',
    color: '#56E328',
    visible: true,
  });

  anchors.push({
    id: 'council-bubble-MOGGY',
    kind: 'councilBubble',
    worldPos: new THREE.Vector3(5.3, 3.35, 2.0),
    title: '',
    color: '#00F59B',
    visible: false,
  });

  let lastAccuracySig = '';

  function update(
    t: number,
    dt: number,
    debate: {
      speeches: Record<string, string>;
      votes: Record<string, boolean | null>;
      chairVerdict: string;
      tableStamp: string;
      cycleTime: number;
      ledger?: SceneLedgerSnapshot;
    }
  ) {
    const safeDt = Math.max(0.001, Math.min(dt, 0.1));
    holoGlobe.rotation.y = t * 0.65;
    holoGlobe.position.y = THREE.MathUtils.damp(
      holoGlobe.position.y,
      2.35 + Math.sin(t * 2.5) * 0.08,
      12,
      safeDt
    );

    if (debate.ledger) {
      const moggyAnchor = anchors.find((a) => a.id === 'council-name-MOGGY');
      if (moggyAnchor) {
        const pnlSign = debate.ledger.sessionPnlUsd >= 0 ? '+$' : '-$';
        moggyAnchor.subtitle = `Eq $${debate.ledger.equityUsd.toFixed(2)} · ${pnlSign}${Math.abs(debate.ledger.sessionPnlUsd).toFixed(2)} · ${debate.ledger.wins}W-${debate.ledger.losses}L`;
      }
    }

    // Dynamically update WHO CALLED IT? 3D board texture whenever agent_accuracy_v2 changes
    const liveAcc = getLatestWhoCalledItAccuracy();
    const accSig = JSON.stringify(liveAcc);
    if (accSig !== lastAccuracySig) {
      lastAccuracySig = accSig;
      updateWhoCalledItTexture(boardTex, liveAcc);
    }

    const isApprovedStamp = debate.tableStamp === '[APPROVED]';

    COUNCIL_MEMBERS.forEach((m, idx) => {
      const rig = memberRigs.get(m.id);
      if (!rig) return;

      const speech = debate.speeches[m.id] || '';
      const isSpeaking = Boolean(speech) && debate.cycleTime < 5.2;
      const vote = debate.votes[m.id];

      // Compute expressive articulated pose per Council persona
      const pose = computeArticulatedCharacterPose(m.id, t + idx * 0.35, {
        isSpeaking,
        vote,
        isVerdictApproved: isApprovedStamp,
      });

      rig.headGroup.position.y = THREE.MathUtils.damp(
        rig.headGroup.position.y,
        pose.torsoBobY,
        14,
        safeDt
      );
      rig.headGroup.rotation.x = THREE.MathUtils.damp(
        rig.headGroup.rotation.x,
        pose.torsoPitch + pose.headPitch * 0.5,
        12,
        safeDt
      );
      rig.headGroup.rotation.y = THREE.MathUtils.damp(
        rig.headGroup.rotation.y,
        pose.headYaw,
        12,
        safeDt
      );
      rig.headGroup.rotation.z = THREE.MathUtils.damp(
        rig.headGroup.rotation.z,
        pose.headRoll,
        12,
        safeDt
      );

      rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(
        rig.leftArmPivot.rotation.x,
        pose.leftArmPitch,
        14,
        safeDt
      );
      rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(
        rig.leftArmPivot.rotation.z,
        pose.leftArmRoll,
        14,
        safeDt
      );
      rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(
        rig.rightArmPivot.rotation.x,
        pose.rightArmPitch,
        14,
        safeDt
      );
      rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(
        rig.rightArmPivot.rotation.z,
        pose.rightArmRoll,
        14,
        safeDt
      );

      if (m.id === 'PANIC') {
        const targetX = Math.sin(t * 28) * (isSpeaking ? 0.045 : 0.025);
        rig.headGroup.position.x = THREE.MathUtils.damp(
          rig.headGroup.position.x,
          targetX,
          20,
          safeDt
        );
      }

      rig.headGroup.userData.inspectDesc = speech
        ? `Live Speech: "${speech}" · Vote: ${vote === true ? 'YES' : vote === false ? 'NO' : 'DELIBERATING'}`
        : `Council Instinct · Click to focus camera & inspect live vote`;

      const bubbleAnchor = anchors.find((a) => a.id === `council-bubble-${m.id}`);
      if (bubbleAnchor) {
        bubbleAnchor.title = speech;
        bubbleAnchor.visible = isSpeaking;
      }

      const voteAnchor = anchors.find((a) => a.id === `council-vote-${m.id}`);
      const nameAnchor = anchors.find((a) => a.id === `council-name-${m.id}`);
      if (vote !== null && vote !== undefined) {
        rig.paddleGroup.visible = true;
        rig.yesMesh.visible = vote === true;
        rig.noMesh.visible = vote === false;
        rig.paddleGroup.position.y = THREE.MathUtils.damp(
          rig.paddleGroup.position.y,
          0.12,
          12,
          safeDt
        );
        if (voteAnchor) {
          voteAnchor.visible = true;
          voteAnchor.title = vote ? 'YES' : 'NO';
          voteAnchor.color = vote ? '#10B981' : '#EF4444';
        }
        if (nameAnchor) {
          nameAnchor.extra = vote ? 'YES' : 'NO';
        }
      } else {
        rig.paddleGroup.position.y = THREE.MathUtils.damp(
          rig.paddleGroup.position.y,
          -0.45,
          12,
          safeDt
        );
        if (rig.paddleGroup.position.y < -0.35) {
          rig.paddleGroup.visible = false;
        }
        if (voteAnchor) voteAnchor.visible = false;
        if (nameAnchor) nameAnchor.extra = undefined;
      }
    });

    const moggyBubble = anchors.find((a) => a.id === 'council-bubble-MOGGY');
    if (moggyBubble) {
      moggyBubble.title = debate.chairVerdict;
      moggyBubble.visible = Boolean(debate.chairVerdict);
    }

    const isSlamWindow =
      Boolean(debate.chairVerdict) && debate.cycleTime >= 5.2 && debate.cycleTime < 6.4;
    const targetGavelRotX = isSlamWindow ? 1.05 : -0.35 + Math.sin(t * 3) * 0.08;
    gavelPivot.rotation.x = THREE.MathUtils.damp(
      gavelPivot.rotation.x,
      targetGavelRotX,
      18,
      safeDt
    );

    // Animate Moggy holo-table gavel shockwave ring when verdict stamp lands
    if (debate.tableStamp) {
      const wavePhase = (t * 1.4) % 1;
      const ringScale = 1 + wavePhase * 9.5;
      moggyShockwaveRing.scale.set(ringScale, ringScale, 1);
      moggyShockwaveMat.color.setHex(
        debate.tableStamp === '[APPROVED]' ? 0x00f59b : 0xff3b5c
      );
      moggyShockwaveMat.opacity = (1 - wavePhase) * 0.55;
    } else {
      moggyShockwaveMat.opacity = THREE.MathUtils.damp(
        moggyShockwaveMat.opacity,
        0,
        10,
        safeDt
      );
    }

    const stampMat = stampMesh.material as THREE.MeshBasicMaterial;
    if (debate.tableStamp) {
      stampMat.map = debate.tableStamp === '[APPROVED]' ? approvedStampTex : rejectedStampTex;
      stampMat.opacity = THREE.MathUtils.damp(stampMat.opacity, 0.78, 12, safeDt);
    } else {
      stampMat.opacity = THREE.MathUtils.damp(stampMat.opacity, 0, 12, safeDt);
    }
  }

  return {
    root,
    interactables,
    anchors,
    memberRigs,
    moggyGroup,
    gavelPivot,
    holoGlobe,
    stampMesh,
    approvedStampTex,
    rejectedStampTex,
    update,
  };
}

export function buildCinematicScene(initialPlanets: OrbitalPlanet[]): CinematicSceneRefs {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const anchors: ProjectedAnchor[] = [];
  const planetEntries: PlanetMeshEntry[] = [];
  const comets: CometEntry[] = [];
  const shockwaves: ShockwaveEntry[] = [];

  // Dedicated Balanced Cinematic Lighting
  const ambLight = new THREE.AmbientLight(0xe0e7ff, 0.45);
  root.add(ambLight);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.65);
  dirLight.position.set(10, 20, 12);
  root.add(dirLight);

  // Starfield background points
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(1000 * 3);
  for (let i = 0; i < 1000; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 90;
    starPos[i * 3 + 1] = -10 + (Math.random() - 0.5) * 30;
    starPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  root.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xc4b5fd, size: 0.15, transparent: true, opacity: 0.65 })
    )
  );

  // 1. Central Radar Disc, Radial Spokes & 5 Concentric Probability Lanes (90c, 70c, 50c, 30c, 10c)
  const radarDisc = new THREE.Mesh(
    new THREE.CircleGeometry(8.8, 64),
    new THREE.MeshBasicMaterial({
      color: 0x1e3a8a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  radarDisc.rotation.x = -Math.PI / 2;
  root.add(radarDisc);

  // 12 Radial Spokes across the radar disc
  for (let s = 0; s < 12; s++) {
    const spokeAngle = (s / 12) * Math.PI * 2;
    const pts = [
      new THREE.Vector3(0, 0.015, 0),
      new THREE.Vector3(Math.cos(spokeAngle) * 8.8, 0.015, Math.sin(spokeAngle) * 8.8),
    ];
    const spokeGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const spokeLine = new THREE.Line(
      spokeGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 })
    );
    root.add(spokeLine);
  }

  const laneCents = [90, 70, 50, 30, 10];
  laneCents.forEach((cents) => {
    const r = 8.8 - (cents / 100) * 6.4;
    const ringGeo = new THREE.RingGeometry(r - 0.03, r + 0.03, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
      })
    );
    ringMesh.position.y = 0.02;
    root.add(ringMesh);

    anchors.push({
      id: `lane-${cents}`,
      kind: 'laneLabel',
      worldPos: new THREE.Vector3(Math.cos(0.4) * r, 0.1, Math.sin(0.4) * r),
      title: `${cents}¢`,
      color: '#93C5FD',
      visible: true,
    });
  });

  // Colored Perimeter Category Arcs + Full Ring of Fine Teal Compass Tick Marks
  ORBITAL_CATEGORIES.forEach((cat, idx) => {
    const startRad = (cat.angleDeg - 26) * (Math.PI / 180);
    const arcGeo = new THREE.RingGeometry(8.5, 8.88, 32, 1, startRad, 52 * (Math.PI / 180));
    arcGeo.rotateX(-Math.PI / 2);
    const arcMesh = new THREE.Mesh(
      arcGeo,
      new THREE.MeshStandardMaterial({
        color: cat.color,
        emissive: cat.color,
        emissiveIntensity: 0.35,
        roughness: 0.6,
        side: THREE.DoubleSide,
      })
    );
    arcMesh.position.y = 0.04;
    root.add(arcMesh);

    const labelRad = cat.angleDeg * (Math.PI / 180);
    anchors.push({
      id: `cat-${idx}`,
      kind: 'categoryLabel',
      worldPos: new THREE.Vector3(Math.cos(labelRad) * 9.85, 0.2, Math.sin(labelRad) * 9.85),
      title: cat.name,
      color: cat.color,
      visible: true,
    });
  });

  // Full ring of fine teal compass tick marks around outer perimeter
  const tickPts: THREE.Vector3[] = [];
  for (let t = 0; t < 72; t++) {
    const a = (t / 72) * Math.PI * 2;
    const innerR = 9.02;
    const outerR = t % 6 === 0 ? 9.38 : 9.2;
    tickPts.push(new THREE.Vector3(Math.cos(a) * innerR, 0.03, Math.sin(a) * innerR));
    tickPts.push(new THREE.Vector3(Math.cos(a) * outerR, 0.03, Math.sin(a) * outerR));
  }
  const tickGeo = new THREE.BufferGeometry().setFromPoints(tickPts);
  const tickLines = new THREE.LineSegments(
    tickGeo,
    new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.5 })
  );
  root.add(tickLines);

  // Sweeping Radar Beam
  const radarBeam = new THREE.Group();
  const beamGeo = new THREE.ConeGeometry(1.4, 8.6, 16, 1, true);
  beamGeo.translate(0, -4.3, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMesh = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beamMesh.position.y = 0.05;
  radarBeam.add(beamMesh);
  root.add(radarBeam);

  // 2. Central Contained Sun Core ([0, 0, 0]) — radius 1.35 core + soft translucent halo opacity 0.35
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 32, 32),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    })
  );
  const sunHalo = new THREE.Mesh(
    new THREE.SphereGeometry(1.78, 24, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    })
  );
  sunCore.add(sunHalo);
  sunCore.userData = {
    inspectTitle: 'CORE BANKROLL SUN',
    inspectDesc: 'Central liquidity core · Click to launch incoming signal comet!',
    focusTarget: new THREE.Vector3(0, 0, 0),
    action: 'spawnComet',
  };
  interactables.push(sunCore);
  root.add(sunCore);

  anchors.push({
    id: 'sun-pnl',
    kind: 'sunLabel',
    worldPos: new THREE.Vector3(0, -1.5, 1.4),
    title: 'SESSION PNL +$1,819.21',
    subtitle: 'BANKROLL $2,819',
    color: '#00F59B',
    visible: true,
  });

  // 3. Twin 3D Spiral Vortexes (WINS Left & LOSSES Right)
  function createSpiralVortex(colorHex: number): THREE.Group {
    const vg = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0x020617 })
    );
    vg.add(core);

    for (let r = 1; r <= 4; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.55 + r * 0.45, 0.065, 12, 36, Math.PI * 1.45),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.45,
          roughness: 0.5,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = r * 1.1;
      vg.add(ring);
    }
    return vg;
  }

  const winsVortex = createSpiralVortex(0x10b981);
  winsVortex.position.set(-10.2, 0.2, 1.8);
  root.add(winsVortex);

  const lossesVortex = createSpiralVortex(0xef4444);
  lossesVortex.position.set(10.2, 0.2, 1.8);
  root.add(lossesVortex);

  anchors.push({
    id: 'vortex-wins',
    kind: 'vortexLabel',
    worldPos: new THREE.Vector3(-10.2, -1.2, 3.4),
    title: 'WINS',
    subtitle: '237W · +$37.11',
    color: '#00F59B',
    visible: true,
  });

  anchors.push({
    id: 'vortex-losses',
    kind: 'vortexLabel',
    worldPos: new THREE.Vector3(10.2, -1.2, 3.4),
    title: 'LOSSES',
    subtitle: '154L · -$19.28',
    color: '#FF3B5C',
    visible: true,
  });

  // 4. Orbiting 3D Trade Planets & Trails
  initialPlanets.forEach((p) => {
    const cat = ORBITAL_CATEGORIES[p.categoryIndex % ORBITAL_CATEGORIES.length];
    const pGroup = new THREE.Group();
    const pMesh = new THREE.Mesh(
      new THREE.SphereGeometry(p.size, 20, 20),
      new THREE.MeshStandardMaterial({
        color: cat.color,
        emissive: cat.color,
        emissiveIntensity: 0.22,
        roughness: 0.6,
        metalness: 0.08,
      })
    );
    pGroup.position.set(p.x, p.y, p.z);
    pGroup.add(pMesh);

    pMesh.userData = {
      inspectTitle: p.label,
      inspectDesc: `Open 15m Crypto Contract · Category: ${cat.name} · Click to settle into gravity vortex`,
      focusTarget: pGroup.position,
      planetId: p.id,
    };
    interactables.push(pMesh);
    root.add(pGroup);

    const trailSegments = 24;
    const trailPositions = new Float32Array(trailSegments * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: cat.color, transparent: true, opacity: 0.45 })
    );
    root.add(trailLine);

    const anchor: ProjectedAnchor = {
      id: `planet-label-${p.id}`,
      kind: 'planetLabel',
      worldPos: new THREE.Vector3(p.x, p.y + 0.45, p.z),
      title: p.label,
      color: cat.color,
      visible: true,
    };
    anchors.push(anchor);

    planetEntries.push({
      data: { ...p },
      group: pGroup,
      mesh: pMesh,
      trailLine,
      trailPositions,
      anchor,
    });
  });

  function spawnShockwaveRing(pos: THREE.Vector3) {
    const ringGeo = new THREE.RingGeometry(0.28, 0.38, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f59b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.copy(pos);
    root.add(ringMesh);
    shockwaves.push({ mesh: ringMesh, progress: 0 });
  }

  function spawnSignalComet() {
    const cg = new THREE.Group();
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.6,
        roughness: 0.3,
      })
    );
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 2.2, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 })
    );
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -1.1;
    cg.add(head, tail);
    root.add(cg);

    comets.push({
      mesh: cg,
      angle: Math.random() * Math.PI * 2,
      progress: 0,
      speed: 0.55 + Math.random() * 0.35,
      targetPlanetIdx: Math.floor(Math.random() * planetEntries.length),
    });
  }

  // Spawn an initial shockwave ring so the scene starts with an active pulse ring visible
  if (planetEntries.length > 0) {
    spawnShockwaveRing(planetEntries[0].group.position);
  }

  function triggerSettlement(planetId?: string) {
    const target = planetId
      ? planetEntries.find((e) => e.data.id === planetId)
      : planetEntries.find((e) => !e.data.settling);
    if (target && !target.data.settling) {
      target.data.settling = true;
      target.data.settleProgress = 0;
      target.data.settleWin = Math.random() < 0.606;
    }
  }

  let winVortexCount = 0;
  let winVortexSum = 0;
  let lossVortexCount = 0;
  let lossVortexSum = 0;

  function triggerLedgerPulse(win: boolean, ticker?: string) {
    const matchedEntry = ticker
      ? planetEntries.find((e) =>
          e.data.label.toUpperCase().includes(ticker.split('-')[0].toUpperCase())
        )
      : undefined;
    const targetPos = matchedEntry
      ? matchedEntry.group.position
      : new THREE.Vector3(win ? -10.2 : 10.2, 0.4, 1.8);
    spawnShockwaveRing(targetPos);
    spawnSignalComet();
  }

  function update(
    t: number,
    dt: number,
    speedMultiplier: number,
    sessionPnl: number,
    balance: number,
    onSettle: (win: boolean, amount: number) => void,
    ledger?: SceneLedgerSnapshot
  ) {
    const safeDt = Math.max(0.001, Math.min(dt, 0.1));
    const effDt = safeDt * speedMultiplier;
    radarBeam.rotation.y = -t * 0.65 * speedMultiplier;
    winsVortex.rotation.y = t * 2.2 * speedMultiplier;
    lossesVortex.rotation.y = -t * 2.2 * speedMultiplier;
    const pulse = 1 + Math.sin(t * 3.5) * 0.05;
    sunCore.scale.set(pulse, pulse, pulse);

    const effectiveSessionPnl = ledger ? ledger.sessionPnlUsd : sessionPnl;
    const effectiveEquity = ledger ? ledger.equityUsd : balance;
    const effectiveCash = ledger ? ledger.cashUsd : balance;

    const sunLabel = anchors.find((a) => a.id === 'sun-pnl');
    if (sunLabel) {
      const sign = effectiveSessionPnl >= 0 ? '+$' : '-$';
      sunLabel.title = `SESSION PNL ${sign}${Math.abs(effectiveSessionPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      sunLabel.subtitle = `EQUITY $${effectiveEquity.toFixed(2)} · CASH $${effectiveCash.toFixed(2)}`;
    }

    if (ledger) {
      winVortexCount = ledger.wins;
      winVortexSum = ledger.winPotUsd;
      lossVortexCount = ledger.losses;
      lossVortexSum = ledger.lossPotUsd;
      const wAnc = anchors.find((a) => a.id === 'vortex-wins');
      if (wAnc) wAnc.subtitle = `${winVortexCount}W · +$${winVortexSum.toFixed(2)}`;
      const lAnc = anchors.find((a) => a.id === 'vortex-losses');
      if (lAnc) lAnc.subtitle = `${lossVortexCount}L · -$${lossVortexSum.toFixed(2)}`;
    }

    if (Math.random() < effDt * 0.55 && comets.length < 4) {
      spawnSignalComet();
    }
    if (Math.random() < effDt * 0.22) {
      triggerSettlement();
    }

    for (let i = comets.length - 1; i >= 0; i--) {
      const c = comets[i];
      c.progress += effDt * c.speed;
      const targetEntry = planetEntries[c.targetPlanetIdx % planetEntries.length];
      if (c.progress >= 1) {
        if (targetEntry) {
          spawnShockwaveRing(targetEntry.group.position);
        }
        root.remove(c.mesh);
        comets.splice(i, 1);
        continue;
      }
      const startX = Math.cos(c.angle) * 20;
      const startZ = Math.sin(c.angle) * 20;
      const endPos = targetEntry ? targetEntry.group.position : new THREE.Vector3(0, 0.3, 0);
      const x = startX + (endPos.x - startX) * c.progress;
      const z = startZ + (endPos.z - startZ) * c.progress;
      c.mesh.position.set(x, 0.4 + (1 - c.progress) * 2.4, z);
      c.mesh.lookAt(endPos);
    }

    // Update expanding shockwave pulse rings around hit planets
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.progress += effDt * 0.85;
      if (sw.progress >= 1) {
        root.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        shockwaves.splice(i, 1);
        continue;
      }
      const scale = 1 + sw.progress * 4.5;
      sw.mesh.scale.set(scale, scale, scale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - sw.progress) * 0.85;
    }

    // Continuously sync the first 5 orbiting planets to live markets-live.json prices & open-position highlights
    const liveMarkets = getLatestSpaceshipLiveMarkets();
    const openSeriesSet = new Set(
      (ledger?.openTickers || []).map((tk) => tk.split('-')[0].toUpperCase())
    );
    planetEntries.forEach((entry, idx) => {
      const p = entry.data;
      let shortTick = p.label.split(' ')[0] || 'KXBTC15M';
      if (idx < liveMarkets.length) {
        const lm = liveMarkets[idx];
        shortTick = (lm.ticker || 'KXBTC15M').split('-')[0] || 'KXBTC15M';
        const yesBid = Math.max(1, Math.min(99, Math.round(lm.yes_bid_cents ?? lm.last_price_cents ?? p.priceCents)));
        const noBid = Math.max(1, Math.min(99, Math.round(lm.no_bid_cents ?? 100 - yesBid)));
        const activeSide: 'YES' | 'NO' = yesBid >= noBid ? 'YES' : 'NO';
        const activePrice = activeSide === 'YES' ? yesBid : noBid;
        p.priceCents = activePrice;
        p.side = activeSide;
        const hasOpenPosition = openSeriesSet.has(shortTick.toUpperCase());
        p.label = `${shortTick} ${activeSide} ${activePrice}¢${hasOpenPosition ? ' · OPEN' : ''}`;
        entry.anchor.title = p.label;
        const planetMat = entry.mesh.material as THREE.MeshStandardMaterial;
        if (planetMat && 'emissiveIntensity' in planetMat) {
          planetMat.emissiveIntensity = hasOpenPosition ? 0.65 + Math.sin(t * 5) * 0.2 : 0.25;
        }
      }

      const targetRadius = computeProbabilityLaneRadius(p.priceCents);
      p.radius = THREE.MathUtils.damp(p.radius, targetRadius, 6, effDt);

      if (!p.settling) {
        p.angle += p.angularSpeed * effDt;
        const targetX = Math.cos(p.angle) * p.radius;
        const targetZ = Math.sin(p.angle) * p.radius;
        p.x = THREE.MathUtils.damp(p.x, targetX, 16, effDt);
        p.z = THREE.MathUtils.damp(p.z, targetZ, 16, effDt);
        p.y = 0.3;
        entry.group.position.set(p.x, p.y, p.z);
        entry.anchor.worldPos.set(p.x, p.y + 0.5, p.z);
        entry.anchor.visible = true;

        const posAttr = entry.trailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let k = 0; k < 24; k++) {
          const histAngle = p.angle - k * 0.045;
          posAttr.setXYZ(k, Math.cos(histAngle) * p.radius, 0.15, Math.sin(histAngle) * p.radius);
        }
        posAttr.needsUpdate = true;
      } else {
        p.settleProgress += effDt * 0.65;
        const vx = p.settleWin ? -10.2 : 10.2;
        const vz = 1.8;
        const k = Math.min(1, p.settleProgress);
        const ease = k * k;
        const swirl = k * Math.PI * 5;
        const px = p.x + (vx - p.x) * ease + Math.cos(swirl) * (1 - k) * 1.4;
        const pz = p.z + (vz - p.z) * ease + Math.sin(swirl) * (1 - k) * 1.4;
        entry.group.position.set(px, 0.3 * (1 - k), pz);
        entry.anchor.visible = false;

        if (p.settleProgress >= 1) {
          const amt = 1.0;
          if (!ledger) {
            if (p.settleWin) {
              winVortexCount++;
              winVortexSum = Number((winVortexSum + amt).toFixed(2));
              const wAnc = anchors.find((a) => a.id === 'vortex-wins');
              if (wAnc) wAnc.subtitle = `${winVortexCount}W · +$${winVortexSum.toFixed(2)}`;
            } else {
              lossVortexCount++;
              lossVortexSum = Number((lossVortexSum + 0.46).toFixed(2));
              const lAnc = anchors.find((a) => a.id === 'vortex-losses');
              if (lAnc) lAnc.subtitle = `${lossVortexCount}L · -$${lossVortexSum.toFixed(2)}`;
            }
          }
          onSettle(p.settleWin, amt);
          p.settling = false;
          p.settleProgress = 0;
        }
      }
    });
  }

  return {
    root,
    interactables,
    anchors,
    planetEntries,
    winsVortex,
    lossesVortex,
    sunCore,
    radarBeam,
    spawnSignalComet,
    triggerSettlement,
    triggerLedgerPulse,
    update,
  };
}
