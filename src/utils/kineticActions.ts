import * as THREE from 'three';
import type { ActionSpec, PropKind } from '../types/topic';
import { normalizeHexColor } from './topicHelpers';
import type { DisposableBag } from './mapProps';
import { createDetailedProp, getWaterRippleTexture, type PropTextureCache } from './proceduralProps';

export interface KineticActionRig {
  group: THREE.Group;
  update: (elapsed: number, mult: number) => void;
}

export interface KineticRigContext {
  isMapMode?: boolean;
  maxShipAmplitude?: number;
  parallelAlongZ?: boolean;
  laneLocalOffset?: [number, number];
  isPointOnLand?: (localX: number, localZ: number) => boolean;
}

function safeColor(raw: string | undefined, fallback: string): THREE.Color {
  const hex = normalizeHexColor(raw, fallback);
  try {
    return new THREE.Color(hex);
  } catch {
    return new THREE.Color(fallback);
  }
}

function buildSunRaysRig(action: ActionSpec, bag: DisposableBag): KineticActionRig {
  const group = new THREE.Group();
  const baseColor = safeColor(action.color, '#f59e0b');

  // Glowing sun overhead
  const sunGeo = new THREE.SphereGeometry(0.42, 22, 16);
  const sunMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.52,
    roughness: 0.38,
    metalness: 0.0,
  });
  const haloGeo = new THREE.SphereGeometry(0.62, 18, 14);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  bag.geos.push(sunGeo, haloGeo);
  bag.mats.push(sunMat, haloMat);

  const sunPivot = new THREE.Group();
  sunPivot.position.set(1.05, 3.05, -0.35);
  sunPivot.add(new THREE.Mesh(sunGeo, sunMat));
  const halo = new THREE.Mesh(haloGeo, haloMat);
  sunPivot.add(halo);
  group.add(sunPivot);

  // 4 diagonal sun ray arrows sliding down toward the station
  const shaftGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.44, 10);
  const headGeo = new THREE.ConeGeometry(0.095, 0.22, 12);
  headGeo.rotateX(Math.PI);
  bag.geos.push(shaftGeo, headGeo);

  const rays: Array<{ holder: THREE.Group; mat: THREE.MeshBasicMaterial; phase: number; spreadX: number; spreadZ: number }> = [];
  for (let i = 0; i < 4; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xf59e0b : 0xea580c,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    bag.mats.push(rMat);
    const holder = new THREE.Group();
    const shaft = new THREE.Mesh(shaftGeo, rMat);
    shaft.position.y = 0.22;
    const head = new THREE.Mesh(headGeo, rMat);
    head.position.y = -0.05;
    holder.add(shaft, head);
    // Tilt diagonally down-left toward station center
    holder.rotation.z = -0.44;
    holder.rotation.x = 0.14;
    group.add(holder);
    rays.push({
      holder,
      mat: rMat,
      phase: i * 0.25,
      spreadX: (i - 1.5) * 0.26,
      spreadZ: (i % 2 === 0 ? -0.18 : 0.18),
    });
  }

  return {
    group,
    update(elapsed, mult) {
      const pulse = 1 + Math.sin(elapsed * 2.6 * mult) * 0.09;
      halo.scale.setScalar(pulse);
      sunMat.emissiveIntensity = 0.45 + Math.sin(elapsed * 3.0 * mult) * 0.16;
      rays.forEach((ray) => {
        const u = (elapsed * 0.72 * mult + ray.phase) % 1;
        ray.holder.position.set(
          0.95 + ray.spreadX - u * 0.85,
          2.68 - u * 1.48,
          -0.28 + ray.spreadZ + u * 0.28,
        );
        ray.mat.opacity = Math.sin(u * Math.PI) * 0.95;
      });
    },
  };
}

function buildWaterWashRig(action: ActionSpec, bag: DisposableBag, isSoftwareGl: boolean): KineticActionRig {
  const group = new THREE.Group();
  const dropColor = safeColor(action.color, '#38bdf8');

  // Overhead horizontal spray pipe & nozzle
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.78 });
  const barGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.35, 12).rotateZ(Math.PI / 2);
  const nozzleGeo = new THREE.CylinderGeometry(0.075, 0.16, 0.18, 16);
  const supportGeo = new THREE.CylinderGeometry(0.045, 0.05, 2.55, 10);
  bag.geos.push(barGeo, nozzleGeo, supportGeo);
  bag.mats.push(metalMat);

  const stand = new THREE.Mesh(supportGeo, metalMat);
  stand.position.set(-0.92, 1.35, -0.45);
  group.add(stand);

  const bar = new THREE.Mesh(barGeo, metalMat);
  bar.position.set(-0.28, 2.6, -0.1);
  group.add(bar);

  const nozzleX = [-0.4, 0, 0.4];
  nozzleX.forEach((nx) => {
    const n = new THREE.Mesh(nozzleGeo, metalMat);
    n.position.set(nx, 2.5, 0.05);
    group.add(n);
  });

  // 10 falling blue droplets
  const dropPts = [
    new THREE.Vector2(0.005, -0.11),
    new THREE.Vector2(0.055, -0.06),
    new THREE.Vector2(0.06, 0.0),
    new THREE.Vector2(0.01, 0.11),
  ];
  const dropGeo = new THREE.LatheGeometry(dropPts, 10);
  bag.geos.push(dropGeo);

  const drops: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; phase: number; ox: number; oz: number }> = [];
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: dropColor,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.86,
    });
    bag.mats.push(mat);
    const mesh = new THREE.Mesh(dropGeo, mat);
    group.add(mesh);
    drops.push({
      mesh,
      mat,
      phase: i / 10,
      ox: nozzleX[i % nozzleX.length] + ((i % 2 === 0 ? 1 : -1) * 0.09),
      oz: 0.05 + (((i * 3) % 5) - 2) * 0.08,
    });
  }

  // 4 splash ring puffs near ground
  const splashGeo = new THREE.RingGeometry(0.14, 0.24, 18).rotateX(-Math.PI / 2);
  bag.geos.push(splashGeo);
  const splashes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; ox: number }> = [];
  for (let i = 0; i < 4; i++) {
    const sMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    bag.mats.push(sMat);
    const m = new THREE.Mesh(splashGeo, sMat);
    m.position.set(nozzleX[i % 3], 0.2, 0.08 + (i % 2 === 0 ? -0.14 : 0.14));
    if (!isSoftwareGl) m.renderOrder = 3;
    group.add(m);
    splashes.push({ mesh: m, mat: sMat, phase: i * 0.25, ox: nozzleX[i % 3] });
  }

  return {
    group,
    update(elapsed, mult) {
      drops.forEach((d) => {
        const u = (elapsed * 1.15 * mult + d.phase) % 1;
        d.mesh.position.set(d.ox, 2.4 - u * 2.22, d.oz);
        d.mat.opacity = u < 0.08 ? u * 10 : u > 0.88 ? (1 - u) * 7.5 : 0.88;
      });
      splashes.forEach((s) => {
        const u = (elapsed * 1.3 * mult + s.phase) % 1;
        const sc = 0.55 + u * 1.65;
        s.mesh.scale.set(sc, sc, 1);
        s.mesh.position.x = s.ox;
        s.mat.opacity = (1 - u) * 0.75;
      });
    },
  };
}

function buildStirMixRig(action: ActionSpec, bag: DisposableBag): KineticActionRig {
  const group = new THREE.Group();
  const liqColor = safeColor(action.color, '#d97706');

  // Stirring paddle arm orbiting in sin/cos
  const armPivot = new THREE.Group();
  armPivot.position.set(0, 1.35, 0);

  const stickGeo = new THREE.CylinderGeometry(0.055, 0.045, 1.75, 12);
  const paddleGeo = new THREE.BoxGeometry(0.28, 0.36, 0.06);
  const stickMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.65, metalness: 0.1 });
  const paddleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.7 });
  bag.geos.push(stickGeo, paddleGeo);
  bag.mats.push(stickMat, paddleMat);

  const stick = new THREE.Mesh(stickGeo, stickMat);
  stick.position.y = 0.35;
  const paddle = new THREE.Mesh(paddleGeo, paddleMat);
  paddle.position.y = -0.5;
  armPivot.add(stick, paddle);
  armPivot.rotation.z = 0.28;
  group.add(armPivot);

  // Rotating liquid swirl ring
  const swirlGeo = new THREE.TorusGeometry(0.42, 0.048, 8, 28, Math.PI * 1.4).rotateX(Math.PI / 2);
  const swirlMat = new THREE.MeshStandardMaterial({
    color: liqColor,
    roughness: 0.2,
    metalness: 0.05,
    transparent: true,
    opacity: 0.85,
  });
  bag.geos.push(swirlGeo);
  bag.mats.push(swirlMat);
  const swirl1 = new THREE.Mesh(swirlGeo, swirlMat);
  swirl1.position.y = 0.92;
  const swirl2 = new THREE.Mesh(swirlGeo, swirlMat);
  swirl2.position.y = 1.04;
  swirl2.scale.setScalar(0.66);
  group.add(swirl1, swirl2);

  return {
    group,
    update(elapsed, mult) {
      const t = elapsed * 2.5 * mult;
      armPivot.position.x = Math.cos(t) * 0.26;
      armPivot.position.z = Math.sin(t) * 0.26;
      armPivot.rotation.z = Math.cos(t) * 0.24;
      armPivot.rotation.x = Math.sin(t) * 0.24;
      swirl1.rotation.y = t * 1.25;
      swirl2.rotation.y = -t * 1.65;
    },
  };
}

function buildPourAddRig(
  action: ActionSpec,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  texCache?: PropTextureCache,
): KineticActionRig {
  const group = new THREE.Group();
  const streamColor = safeColor(action.color, '#0284c7');

  const pitcherPivot = new THREE.Group();
  pitcherPivot.position.set(0.86, 2.25, 0.15);
  const propKind: PropKind = action.targetProp ?? 'cup';
  const cupRes = createDetailedProp(propKind, action.color, bag, isSoftwareGl, texCache);
  cupRes.group.scale.setScalar(0.85);
  cupRes.group.position.set(-0.15, -0.35, 0);
  pitcherPivot.add(cupRes.group);
  group.add(pitcherPivot);

  const dropGeo = new THREE.SphereGeometry(0.068, 10, 8);
  const dropMat = new THREE.MeshStandardMaterial({
    color: streamColor,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.9,
  });
  bag.geos.push(dropGeo);
  bag.mats.push(dropMat);

  const particles: Array<{ mesh: THREE.Mesh; offset: number }> = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat);
    group.add(m);
    particles.push({ mesh: m, offset: i / 8 });
  }

  return {
    group,
    update(elapsed, mult) {
      const cycle = (elapsed * 0.42 * mult) % 1;
      // Tilt down smoothly in [0.15..0.72], return upright otherwise
      let tilt = 0;
      if (cycle < 0.2) tilt = (cycle / 0.2) * 1.15;
      else if (cycle < 0.72) tilt = 1.15 + Math.sin(cycle * 14) * 0.04;
      else if (cycle < 0.9) tilt = (1 - (cycle - 0.72) / 0.18) * 1.15;
      pitcherPivot.rotation.z = tilt;

      const pouring = cycle >= 0.16 && cycle <= 0.76;
      particles.forEach((p) => {
        if (!pouring) {
          p.mesh.visible = false;
          return;
        }
        p.mesh.visible = true;
        const u = (elapsed * 1.7 * mult + p.offset) % 1;
        const startX = 0.46;
        const startY = 2.02;
        p.mesh.position.set(
          startX - u * 0.36,
          startY - u * u * 1.45,
          0.15 + Math.sin(u * 6 + p.offset * 12) * 0.03,
        );
        const sc = 0.65 + (1 - u) * 0.55;
        p.mesh.scale.setScalar(sc);
      });
    },
  };
}

function buildFeedMachineRig(
  action: ActionSpec,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  texCache?: PropTextureCache,
): KineticActionRig {
  const group = new THREE.Group();
  const beltGroup = new THREE.Group();
  beltGroup.position.set(0, 0.22, 0.72);
  group.add(beltGroup);

  const beltGeo = new THREE.BoxGeometry(2.6, 0.14, 0.72);
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.22 });
  const rollerGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.76, 14).rotateX(Math.PI / 2);
  const rollerMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });
  bag.geos.push(beltGeo, rollerGeo);
  bag.mats.push(beltMat, rollerMat);

  beltGroup.add(new THREE.Mesh(beltGeo, beltMat));
  const rollerL = new THREE.Mesh(rollerGeo, rollerMat);
  rollerL.position.set(-1.26, 0, 0);
  const rollerR = new THREE.Mesh(rollerGeo, rollerMat);
  rollerR.position.set(1.26, 0, 0);
  beltGroup.add(rollerL, rollerR);

  // Moving cleats on belt
  const cleatGeo = new THREE.BoxGeometry(0.06, 0.04, 0.66);
  const cleatMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55 });
  bag.geos.push(cleatGeo);
  bag.mats.push(cleatMat);
  const cleats: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(cleatGeo, cleatMat);
    c.position.set(0, 0.08, 0);
    beltGroup.add(c);
    cleats.push(c);
  }

  // Gate arch frame in center
  const archMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.65 });
  const postGeo = new THREE.BoxGeometry(0.14, 0.88, 0.14);
  const beamGeo = new THREE.BoxGeometry(0.24, 0.18, 0.94);
  bag.geos.push(postGeo, beamGeo);
  bag.mats.push(archMat);
  const postF = new THREE.Mesh(postGeo, archMat);
  postF.position.set(0, 0.45, 0.4);
  const postB = new THREE.Mesh(postGeo, archMat);
  postB.position.set(0, 0.45, -0.4);
  const beam = new THREE.Mesh(beamGeo, archMat);
  beam.position.set(0, 0.88, 0);
  beltGroup.add(postF, postB, beam);

  // 3 target props gliding through the machine gate
  const propKind: PropKind = action.targetProp ?? 'bottle';
  const items: Array<{ holder: THREE.Group; phase: number }> = [];
  for (let i = 0; i < 3; i++) {
    const res = createDetailedProp(propKind, action.color, bag, isSoftwareGl, texCache);
    res.group.scale.setScalar(propKind === 'bottle' || propKind === 'flask' ? 0.42 : 0.48);
    const holder = new THREE.Group();
    holder.add(res.group);
    beltGroup.add(holder);
    items.push({ holder, phase: i / 3 });
  }

  return {
    group,
    update(elapsed, mult) {
      const spd = 0.28 * mult;
      rollerL.rotation.z = -elapsed * 3.0 * mult;
      rollerR.rotation.z = -elapsed * 3.0 * mult;
      cleats.forEach((c, idx) => {
        const u = (elapsed * spd + idx / cleats.length) % 1;
        c.position.x = -1.22 + u * 2.44;
      });
      items.forEach((it) => {
        const u = (elapsed * spd + it.phase) % 1;
        it.holder.position.set(-1.2 + u * 2.4, 0.08, 0);
        // Subtle fade-like scale pop at edges so loop feels seamless
        const edge = Math.min(u * 8, (1 - u) * 8, 1);
        it.holder.scale.setScalar(Math.max(0.05, edge));
      });
    },
  };
}

function buildHeatSteamRig(action: ActionSpec, bag: DisposableBag): KineticActionRig {
  const group = new THREE.Group();
  const flameColor = safeColor(action.color, '#f97316');

  // 5 flickering flames near base
  const flameGeo = new THREE.ConeGeometry(0.16, 0.48, 12);
  bag.geos.push(flameGeo);
  const flames: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseX: number; baseZ: number; phase: number }> = [];
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const fMat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? flameColor : 0xfbbf24,
      emissive: i % 2 === 0 ? 0xea580c : 0xd97706,
      emissiveIntensity: 1.1,
      roughness: 0.3,
      transparent: true,
      opacity: 0.9,
    });
    bag.mats.push(fMat);
    const f = new THREE.Mesh(flameGeo, fMat);
    const bx = Math.cos(ang) * 0.42;
    const bz = 0.65 + Math.sin(ang) * 0.24;
    f.position.set(bx, 0.34, bz);
    group.add(f);
    flames.push({ mesh: f, mat: fMat, baseX: bx, baseZ: bz, phase: i * 1.4 });
  }

  // 7 rising steam puffs expanding and fading opacity to 0
  const puffGeo = new THREE.SphereGeometry(0.24, 14, 10);
  bag.geos.push(puffGeo);
  const puffs: Array<{ mesh: THREE.Group; mat: THREE.MeshStandardMaterial; phase: number; ox: number; oz: number }> = [];
  for (let i = 0; i < 7; i++) {
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xf4f0e8,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    bag.mats.push(pMat);
    const pGroup = new THREE.Group();
    const core = new THREE.Mesh(puffGeo, pMat);
    const side1 = new THREE.Mesh(puffGeo, pMat);
    side1.position.set(-0.18, -0.05, 0.08);
    side1.scale.setScalar(0.68);
    const side2 = new THREE.Mesh(puffGeo, pMat);
    side2.position.set(0.18, 0.06, -0.08);
    side2.scale.setScalar(0.62);
    pGroup.add(core, side1, side2);
    group.add(pGroup);
    puffs.push({
      mesh: pGroup,
      mat: pMat,
      phase: i / 7,
      ox: ((i % 3) - 1) * 0.24,
      oz: (i % 2 === 0 ? 1 : -1) * 0.14,
    });
  }

  return {
    group,
    update(elapsed, mult) {
      flames.forEach((f) => {
        const flicker = Math.sin(elapsed * 9.0 * mult + f.phase) * 0.22 + Math.cos(elapsed * 14.0 + f.phase) * 0.08;
        f.mesh.scale.set(1 - flicker * 0.3, 1 + flicker * 1.15, 1 - flicker * 0.3);
        f.mesh.position.y = 0.34 + flicker * 0.08;
        f.mat.emissiveIntensity = 0.95 + Math.abs(flicker) * 1.2;
      });
      puffs.forEach((p) => {
        const u = (elapsed * 0.38 * mult + p.phase) % 1;
        p.mesh.position.set(
          p.ox + Math.sin(u * Math.PI * 2 + p.phase * 6) * 0.18,
          1.72 + u * 1.75,
          p.oz,
        );
        const sc = 0.48 + u * 1.15;
        p.mesh.scale.setScalar(sc);
        p.mat.opacity = Math.sin(u * Math.PI) * 0.72 * (1 - u * 0.45);
      });
    },
  };
}

function buildTransportMoveRig(
  action: ActionSpec,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  texCache?: PropTextureCache,
  ctx?: KineticRigContext,
): KineticActionRig | null {
  const group = new THREE.Group();
  const propKind: PropKind = action.targetProp === 'ship' ? 'ship' : 'truck';
  const isShip = propKind === 'ship';

  const lx = ctx?.laneLocalOffset?.[0] ?? 0;
  const lz = ctx?.laneLocalOffset?.[1] ?? (ctx?.isMapMode ? 0.9 : 1.05);

  if (ctx?.isMapMode && isShip && ctx.isPointOnLand?.(lx, lz)) {
    return null;
  }

  const laneGroup = new THREE.Group();
  laneGroup.position.set(lx, isShip && ctx?.isMapMode ? 0.05 : 0.11, lz);
  if (ctx?.parallelAlongZ) {
    laneGroup.rotation.y = Math.PI / 2;
  }
  group.add(laneGroup);

  let laneMat: THREE.MeshStandardMaterial | null = null;
  if (!(isShip && ctx?.isMapMode)) {
    const laneGeo = new THREE.BoxGeometry(isShip ? 2.4 : 3.2, 0.06, 0.98);
    laneMat = isShip
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: getWaterRippleTexture(texCache, bag),
          roughness: 0.22,
          metalness: 0.12,
        })
      : new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.05 });
    bag.geos.push(laneGeo);
    bag.mats.push(laneMat);
    laneGroup.add(new THREE.Mesh(laneGeo, laneMat));
  }

  if (!isShip) {
    // Dashed center road markings
    const dashGeo = new THREE.BoxGeometry(0.32, 0.015, 0.06);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    bag.geos.push(dashGeo);
    bag.mats.push(dashMat);
    for (let i = -2; i <= 2; i++) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(i * 0.56, 0.036, 0);
      laneGroup.add(dash);
    }
  }

  const propRes = createDetailedProp(propKind, action.color, bag, isSoftwareGl, texCache);
  propRes.group.scale.setScalar(isShip ? 0.55 : ctx?.isMapMode ? 0.52 : 0.62);
  propRes.group.position.set(0, 0.04, 0);
  laneGroup.add(propRes.group);

  // Wake ripples behind ship
  const wakes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  if (isShip) {
    const wGeo = new THREE.RingGeometry(0.14, 0.22, 16).rotateX(-Math.PI / 2);
    bag.geos.push(wGeo);
    for (let i = 0; i < 3; i++) {
      const wMat = new THREE.MeshBasicMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      bag.mats.push(wMat);
      const wMesh = new THREE.Mesh(wGeo, wMat);
      wMesh.position.y = 0.045;
      laneGroup.add(wMesh);
      wakes.push({ mesh: wMesh, mat: wMat, phase: i / 3 });
    }
  }

  const shipAmplitude = Math.min(0.8, Math.max(0.3, ctx?.maxShipAmplitude ?? 0.68));
  const truckAmplitude = ctx?.isMapMode ? 0.78 : 1.05;
  const travelAmplitude = isShip ? shipAmplitude : truckAmplitude;

  return {
    group,
    update(elapsed, mult) {
      const travel = Math.sin(elapsed * 0.95 * mult);
      const vel = Math.cos(elapsed * 0.95 * mult);
      propRes.group.position.x = travel * travelAmplitude;
      propRes.group.rotation.y = vel >= 0 ? 0 : Math.PI;
      if (isShip) {
        propRes.group.position.y = 0.04 + Math.sin(elapsed * 3.0 * mult) * 0.035;
        propRes.group.rotation.z = Math.sin(elapsed * 2.2 * mult) * 0.04;
        if (laneMat?.map) {
          laneMat.map.offset.x = (elapsed * 0.14 * mult) % 1;
        }
        wakes.forEach((w) => {
          const u = (elapsed * 0.9 * mult + w.phase) % 1;
          const dir = vel >= 0 ? -1 : 1;
          w.mesh.position.x = propRes.group.position.x + dir * (0.48 + u * 0.52);
          w.mesh.scale.setScalar(0.6 + u * 1.15);
          w.mat.opacity = (1 - u) * 0.6;
        });
      } else if (propRes.wheels) {
        const spin = -elapsed * 5.2 * mult * (vel >= 0 ? 1 : -1);
        propRes.wheels.forEach((w) => {
          w.rotation.z = spin;
        });
      }
    },
  };
}

function buildGrowMatureRig(
  action: ActionSpec,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  texCache?: PropTextureCache,
): KineticActionRig {
  const group = new THREE.Group();
  const propKind: PropKind = action.targetProp ?? 'pineapple';
  const unripeColor = new THREE.Color('#4d7c0f');
  const ripeColor = safeColor(action.color, propKind === 'pineapple' ? '#f5b027' : '#d97706');
  const workColor = new THREE.Color();

  // Small soil mound ring
  const soilGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.16, 20);
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.94 });
  bag.geos.push(soilGeo);
  bag.mats.push(soilMat);
  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.position.set(0.95, 0.16, 0.62);
  group.add(soil);

  const propRes = createDetailedProp(propKind, undefined, bag, isSoftwareGl, texCache);
  propRes.group.position.set(0.95, 0.22, 0.62);
  group.add(propRes.group);

  return {
    group,
    update(elapsed, mult) {
      const u = (elapsed * 0.26 * mult) % 1;
      // Smooth grow curve 0.45 -> 1.08, then brief hold before looping
      const g = u < 0.8 ? THREE.MathUtils.smoothstep(u, 0, 0.8) : 1 - (u - 0.8) * 0.5;
      const sc = 0.45 + g * 0.6;
      propRes.group.scale.setScalar(sc);
      if (propRes.colorTargets && propRes.colorTargets.length > 0) {
        workColor.copy(unripeColor).lerp(ripeColor, Math.min(1, g * 1.1));
        propRes.colorTargets.forEach((m) => {
          m.color.copy(workColor);
        });
      }
    },
  };
}

function buildCutSliceRig(action: ActionSpec, bag: DisposableBag): KineticActionRig {
  const group = new THREE.Group();
  const baseColor = safeColor(action.color, '#94a3b8');

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.2, metalness: 0.9 });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 });
  const postGeo = new THREE.BoxGeometry(0.12, 1.35, 0.12);
  const bladeGeo = new THREE.BoxGeometry(0.08, 0.38, 0.86);
  const armGeo = new THREE.BoxGeometry(0.86, 0.1, 0.14);
  const slabGeo = new THREE.BoxGeometry(0.95, 0.24, 0.52);
  bag.geos.push(postGeo, bladeGeo, armGeo, slabGeo);
  bag.mats.push(frameMat, bladeMat, slabMat);

  const stand = new THREE.Mesh(postGeo, frameMat);
  stand.position.set(0.65, 0.78, 0.72);
  group.add(stand);

  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(0.15, 0.22, 0.72);
  group.add(slab);

  const cutterPivot = new THREE.Group();
  cutterPivot.position.set(0.65, 1.12, 0.72);
  const arm = new THREE.Mesh(armGeo, frameMat);
  arm.position.set(-0.42, 0, 0);
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.position.set(-0.62, -0.18, 0);
  cutterPivot.add(arm, blade);
  group.add(cutterPivot);

  return {
    group,
    update(elapsed, mult) {
      const wave = Math.sin(elapsed * 3.8 * mult);
      // Chop sharply down then lift smoothly
      const angle = wave < 0 ? wave * 0.55 : wave * 0.28;
      cutterPivot.rotation.z = 0.22 + angle;
      const hit = Math.max(0, -wave);
      slab.scale.set(1 + hit * 0.08, 1 - hit * 0.12, 1);
    },
  };
}

function buildPressCrushRig(action: ActionSpec, bag: DisposableBag): KineticActionRig {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: safeColor(action.color, '#b83b1a'), roughness: 0.42, metalness: 0.45 });
  const doughMat = new THREE.MeshStandardMaterial({ color: 0xd9a05b, roughness: 0.72 });

  const postGeo = new THREE.CylinderGeometry(0.08, 0.09, 1.9, 12);
  const capGeo = new THREE.BoxGeometry(1.45, 0.22, 0.88);
  const pistonGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 14);
  const plateGeo = new THREE.BoxGeometry(0.95, 0.18, 0.68);
  const matGeo = new THREE.CylinderGeometry(0.36, 0.38, 0.38, 16);
  bag.geos.push(postGeo, capGeo, pistonGeo, plateGeo, matGeo);
  bag.mats.push(metalMat, accentMat, doughMat);

  [-0.6, 0.6].forEach((px) => {
    const post = new THREE.Mesh(postGeo, metalMat);
    post.position.set(px, 1.05, 0.42);
    group.add(post);
  });
  const topCap = new THREE.Mesh(capGeo, accentMat);
  topCap.position.set(0, 1.98, 0.42);
  group.add(topCap);

  const pressHead = new THREE.Group();
  const piston = new THREE.Mesh(pistonGeo, metalMat);
  piston.position.y = 0.56;
  const plate = new THREE.Mesh(plateGeo, metalMat);
  pressHead.add(piston, plate);
  pressHead.position.set(0, 1.35, 0.42);
  group.add(pressHead);

  const crushed = new THREE.Mesh(matGeo, doughMat);
  crushed.position.set(0, 0.3, 0.42);
  group.add(crushed);

  return {
    group,
    update(elapsed, mult) {
      const cycle = (Math.sin(elapsed * 2.2 * mult) + 1) * 0.5; // 0 = up, 1 = pressed
      pressHead.position.y = 1.42 - cycle * 0.82;
      crushed.scale.set(1 + cycle * 0.38, 1 - cycle * 0.52, 1 + cycle * 0.38);
      crushed.position.y = 0.12 + 0.19 * (1 - cycle * 0.52);
    },
  };
}

function buildFermentBubbleRig(action: ActionSpec, bag: DisposableBag): KineticActionRig {
  const group = new THREE.Group();
  const bubbleColor = safeColor(action.color, '#bae6fd');

  const bGeo = new THREE.SphereGeometry(0.085, 12, 10);
  bag.geos.push(bGeo);

  const bubbles: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; phase: number; ox: number; oz: number; r: number }> = [];
  for (let i = 0; i < 10; i++) {
    const bMat = new THREE.MeshStandardMaterial({
      color: bubbleColor,
      emissive: bubbleColor,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    bag.mats.push(bMat);
    const mesh = new THREE.Mesh(bGeo, bMat);
    const ang = (i / 10) * Math.PI * 2;
    const rad = 0.18 + (i % 3) * 0.16;
    group.add(mesh);
    bubbles.push({
      mesh,
      mat: bMat,
      phase: i / 10,
      ox: Math.cos(ang) * rad,
      oz: Math.sin(ang) * rad + 0.2,
      r: 0.6 + (i % 4) * 0.25,
    });
  }

  return {
    group,
    update(elapsed, mult) {
      bubbles.forEach((b) => {
        const u = (elapsed * 0.48 * mult + b.phase) % 1;
        b.mesh.position.set(
          b.ox + Math.sin(u * Math.PI * 3 + b.phase * 8) * 0.08,
          0.42 + u * 1.55,
          b.oz,
        );
        const popScale = u > 0.88 ? 1 + (u - 0.88) * 4.5 : 0.65 + u * 0.55;
        b.mesh.scale.setScalar(b.r * popScale);
        b.mat.opacity = u > 0.88 ? (1 - (u - 0.88) / 0.12) * 0.72 : Math.sin(u * Math.PI * 0.9) * 0.78;
      });
    },
  };
}

function buildPackSealRig(
  action: ActionSpec,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  texCache?: PropTextureCache,
): KineticActionRig {
  const group = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.position.set(0, 0.14, 0.78);
  group.add(baseGroup);

  const railGeo = new THREE.BoxGeometry(2.4, 0.08, 0.76);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.7 });
  const stampMat = new THREE.MeshStandardMaterial({ color: safeColor(action.color, '#b83b1a'), roughness: 0.38, metalness: 0.4 });
  const postGeo = new THREE.BoxGeometry(0.12, 1.45, 0.12);
  const beamGeo = new THREE.BoxGeometry(0.65, 0.16, 0.76);
  const stampHeadGeo = new THREE.BoxGeometry(0.56, 0.18, 0.56);
  const rodGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.78, 12);
  bag.geos.push(railGeo, postGeo, beamGeo, stampHeadGeo, rodGeo);
  bag.mats.push(frameMat, stampMat);

  baseGroup.add(new THREE.Mesh(railGeo, frameMat));
  [-0.36, 0.36].forEach((pz) => {
    const p = new THREE.Mesh(postGeo, frameMat);
    p.position.set(0, 0.72, pz);
    baseGroup.add(p);
  });
  const beam = new THREE.Mesh(beamGeo, frameMat);
  beam.position.set(0, 1.42, 0);
  baseGroup.add(beam);

  const stamper = new THREE.Group();
  const rod = new THREE.Mesh(rodGeo, frameMat);
  rod.position.y = 0.42;
  const head = new THREE.Mesh(stampHeadGeo, stampMat);
  stamper.add(rod, head);
  stamper.position.set(0, 0.96, 0);
  baseGroup.add(stamper);

  const propKind: PropKind = action.targetProp ?? 'crate_box';
  const boxRes = createDetailedProp(propKind, action.color, bag, isSoftwareGl, texCache);
  boxRes.group.scale.setScalar(propKind === 'crate_box' ? 0.56 : 0.48);
  boxRes.group.position.set(0, 0.05, 0);
  baseGroup.add(boxRes.group);

  return {
    group,
    update(elapsed, mult) {
      const cycle = (elapsed * 0.44 * mult) % 1;
      // 0..0.32 slide in, 0.32..0.62 stop & stamp down/up, 0.62..1.0 slide out right
      let bx = 0;
      let stampY = 1.02;
      if (cycle < 0.32) {
        const u = cycle / 0.32;
        bx = -1.05 + u * 1.05;
      } else if (cycle < 0.62) {
        bx = 0;
        const u = (cycle - 0.32) / 0.3;
        stampY = 1.02 - Math.sin(u * Math.PI) * 0.48;
      } else {
        const u = (cycle - 0.62) / 0.38;
        bx = u * 1.08;
      }
      boxRes.group.position.x = bx;
      stamper.position.y = stampY;
      const edge = Math.min(cycle * 10, (1 - cycle) * 10, 1);
      boxRes.group.scale.setScalar((propKind === 'crate_box' ? 0.56 : 0.48) * Math.max(0.05, edge));
    },
  };
}

/**
 * Builds one of the 12 continuous 24/7 Kinetic Action Animation rigs mounted
 * around/above a 3D station plinth. Respects focus multiplier (1.6x when selected).
 */
export function buildKineticActionRig(
  action: ActionSpec,
  stepGroup: THREE.Group,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  texCache?: PropTextureCache,
  ctx?: KineticRigContext,
): KineticActionRig | null {
  let rig: KineticActionRig | null = null;
  switch (action.type) {
    case 'sun_rays':
      rig = buildSunRaysRig(action, bag);
      break;
    case 'water_wash':
      rig = buildWaterWashRig(action, bag, isSoftwareGl);
      break;
    case 'stir_mix':
      rig = buildStirMixRig(action, bag);
      break;
    case 'pour_add':
      rig = buildPourAddRig(action, bag, isSoftwareGl, texCache);
      break;
    case 'feed_machine':
      rig = buildFeedMachineRig(action, bag, isSoftwareGl, texCache);
      break;
    case 'heat_steam':
      rig = buildHeatSteamRig(action, bag);
      break;
    case 'transport_move':
      rig = buildTransportMoveRig(action, bag, isSoftwareGl, texCache, ctx);
      break;
    case 'grow_mature':
      rig = buildGrowMatureRig(action, bag, isSoftwareGl, texCache);
      break;
    case 'cut_slice':
      rig = buildCutSliceRig(action, bag);
      break;
    case 'press_crush':
      rig = buildPressCrushRig(action, bag);
      break;
    case 'ferment_bubble':
      rig = buildFermentBubbleRig(action, bag);
      break;
    case 'pack_seal':
      rig = buildPackSealRig(action, bag, isSoftwareGl, texCache);
      break;
    default:
      return null;
  }

  if (rig) {
    stepGroup.add(rig.group);
  }
  return rig;
}
