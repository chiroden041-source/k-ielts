import * as THREE from 'three';
import type { PropKind } from '../types/topic';
import { normalizeHexColor } from './topicHelpers';
import type { DisposableBag } from './mapProps';

export interface PropTextureCache {
  pineapple?: THREE.CanvasTexture;
  crateWood?: THREE.CanvasTexture;
  brickClay?: THREE.CanvasTexture;
  waterRipple?: THREE.CanvasTexture;
  maxAnisotropy: number;
  dispose: () => void;
}

export interface DetailedPropResult {
  group: THREE.Group;
  wheels?: THREE.Object3D[];
  liquidMesh?: THREE.Mesh;
  colorTargets?: THREE.MeshStandardMaterial[];
}

function safeColor(raw: string | undefined, fallback: string): THREE.Color {
  const hex = normalizeHexColor(raw, fallback);
  try {
    return new THREE.Color(hex);
  } catch {
    return new THREE.Color(fallback);
  }
}

export function createPropTextureCache(maxAnisotropy: number): PropTextureCache {
  const cache: PropTextureCache = {
    maxAnisotropy: Math.min(maxAnisotropy || 1, 8),
    dispose() {
      cache.pineapple?.dispose();
      cache.crateWood?.dispose();
      cache.brickClay?.dispose();
      cache.waterRipple?.dispose();
      cache.pineapple = undefined;
      cache.crateWood = undefined;
      cache.brickClay = undefined;
      cache.waterRipple = undefined;
    },
  };
  return cache;
}

function getPineappleTexture(cache: PropTextureCache | undefined, bag: DisposableBag): THREE.CanvasTexture {
  if (cache?.pineapple) return cache.pineapple;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#c2780e');
  grad.addColorStop(0.5, '#e09115');
  grad.addColorStop(1, '#9c5b08');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Diamond-grid eye scales
  const step = 32;
  ctx.strokeStyle = '#6f3e07';
  ctx.lineWidth = 3;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Highlighted scale centers + brown eye dots
  for (let row = 0; row < size / (step / 2) + 1; row++) {
    const y = row * (step / 2);
    const xShift = row % 2 === 0 ? 0 : step / 2;
    for (let col = -1; col < size / step + 2; col++) {
      const x = col * step + xShift;
      ctx.fillStyle = 'rgba(255, 224, 120, 0.36)';
      ctx.beginPath();
      ctx.arc(x, y - 3, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4a2604';
      ctx.beginPath();
      ctx.arc(x, y + 1, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.3);
  tex.anisotropy = cache?.maxAnisotropy ?? 1;
  if (cache) cache.pineapple = tex;
  else bag.texs.push(tex);
  return tex;
}

function getCrateWoodTexture(cache: PropTextureCache | undefined, bag: DisposableBag): THREE.CanvasTexture {
  if (cache?.crateWood) return cache.crateWood;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c4935d';
  ctx.fillRect(0, 0, size, size);

  const plankH = size / 4;
  for (let i = 0; i < 4; i++) {
    const y = i * plankH;
    ctx.fillStyle = i % 2 === 0 ? '#bd8a52' : '#ca9a63';
    ctx.fillRect(0, y + 2, size, plankH - 4);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(92, 56, 22, 0.22)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      const gy = y + 8 + g * ((plankH - 16) / 6);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.3, gy + (g % 2 === 0 ? 3 : -3), size * 0.7, gy - 2, size, gy);
      ctx.stroke();
    }

    // Plank gap shadow
    ctx.fillStyle = '#6c451e';
    ctx.fillRect(0, y, size, 4);
  }

  // Side vertical frame strips with nails
  ctx.fillStyle = '#a4723e';
  ctx.fillRect(0, 0, 18, size);
  ctx.fillRect(size - 18, 0, 18, size);
  ctx.fillStyle = '#3d2814';
  for (let i = 0; i < 4; i++) {
    const cy = i * plankH + plankH / 2;
    ctx.beginPath();
    ctx.arc(9, cy, 3, 0, Math.PI * 2);
    ctx.arc(size - 9, cy, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = cache?.maxAnisotropy ?? 1;
  if (cache) cache.crateWood = tex;
  else bag.texs.push(tex);
  return tex;
}

function getBrickTexture(cache: PropTextureCache | undefined, bag: DisposableBag): THREE.CanvasTexture {
  if (cache?.brickClay) return cache.brickClay;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b4533c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const x = (i * 197) % size;
    const y = (i * 313) % size;
    const r = 1 + (i % 4);
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(72, 26, 16, 0.18)' : i % 2 === 0 ? 'rgba(235, 165, 128, 0.14)' : 'rgba(130, 52, 34, 0.15)';
    ctx.fillRect(x, y, r, r);
  }

  // Slight darker edge chamfer border
  ctx.strokeStyle = 'rgba(72, 24, 14, 0.28)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = cache?.maxAnisotropy ?? 1;
  if (cache) cache.brickClay = tex;
  else bag.texs.push(tex);
  return tex;
}

export function getWaterRippleTexture(cache: PropTextureCache | undefined, bag: DisposableBag): THREE.CanvasTexture {
  if (cache?.waterRipple) return cache.waterRipple;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 20; i++) {
    const y = (i / 20) * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.38)' : 'rgba(12,74,110,0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wave = Math.sin((x / size) * Math.PI * 4 + i * 0.8) * 5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = cache?.maxAnisotropy ?? 1;
  if (cache) cache.waterRipple = tex;
  else bag.texs.push(tex);
  return tex;
}

function trackMesh(
  mesh: THREE.Mesh,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  transparent = false,
): THREE.Mesh {
  if (!isSoftwareGl && !transparent) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  return mesh;
}

function createGlassMaterial(colorHex: string, isSoftwareGl: boolean, opacity = 0.36): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: safeColor(colorHex, '#d9eef7'),
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? Math.max(opacity, 0.38) : opacity,
    transmission: isSoftwareGl ? 0 : 0.28,
    ior: 1.5,
    reflectivity: 0.78,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
}

function buildPineapple(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  cache?: PropTextureCache,
): DetailedPropResult {
  const group = new THREE.Group();
  const tex = getPineappleTexture(cache, bag);
  const bodyPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.24, 0.06),
    new THREE.Vector2(0.36, 0.26),
    new THREE.Vector2(0.38, 0.56),
    new THREE.Vector2(0.32, 0.84),
    new THREE.Vector2(0.18, 1.0),
    new THREE.Vector2(0.01, 1.04),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 24);
  bag.geos.push(bodyGeo);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: color ? safeColor(color, '#ffffff') : new THREE.Color('#ffffff'),
    map: tex,
    roughness: 0.76,
    metalness: 0.02,
  });
  bag.mats.push(bodyMat);
  const body = trackMesh(new THREE.Mesh(bodyGeo, bodyMat), bag, isSoftwareGl);
  group.add(body);

  // Two radial tiers of spiky crown leaves (12 total)
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.09, 0.16, 0.055, 0.42);
  leafShape.lineTo(0, 0.58);
  leafShape.lineTo(-0.055, 0.42);
  leafShape.quadraticCurveTo(-0.09, 0.16, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.02,
    bevelEnabled: false,
    steps: 1,
  });
  leafGeo.translate(0, 0, -0.01);
  bag.geos.push(leafGeo);

  const outerLeafMat = new THREE.MeshStandardMaterial({
    color: 0x3f7a18,
    roughness: 0.65,
    metalness: 0.02,
  });
  const innerLeafMat = new THREE.MeshStandardMaterial({
    color: 0x5d9d22,
    roughness: 0.58,
    metalness: 0.02,
  });
  bag.mats.push(outerLeafMat, innerLeafMat);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.y = ang;
    const leaf = new THREE.Mesh(leafGeo, outerLeafMat);
    leaf.position.set(0, 0.94, 0.08);
    leaf.rotation.x = 0.85;
    leaf.scale.set(1.15, 0.96, 1.0);
    if (!isSoftwareGl) leaf.castShadow = true;
    holder.add(leaf);
    group.add(holder);
  }
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const holder = new THREE.Group();
    holder.rotation.y = ang;
    const leaf = new THREE.Mesh(leafGeo, innerLeafMat);
    leaf.position.set(0, 0.98, 0.04);
    leaf.rotation.x = 0.42;
    leaf.scale.set(0.95, 1.08, 1.0);
    if (!isSoftwareGl) leaf.castShadow = true;
    holder.add(leaf);
    group.add(holder);
  }

  return { group, colorTargets: [bodyMat] };
}

function buildBottle(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.27, 0.05),
    new THREE.Vector2(0.27, 0.72),
    new THREE.Vector2(0.24, 0.88),
    new THREE.Vector2(0.11, 1.08),
    new THREE.Vector2(0.095, 1.38),
    new THREE.Vector2(0.115, 1.41),
    new THREE.Vector2(0.095, 1.44),
  ];
  const glassGeo = new THREE.LatheGeometry(profile, 24);
  bag.geos.push(glassGeo);
  const glassMat = createGlassMaterial('#d8f0ee', isSoftwareGl, 0.38);
  bag.mats.push(glassMat);
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  const liquidColor = color ? safeColor(color, '#3b82f6') : new THREE.Color('#2f855a');
  const liquidGeo = new THREE.CylinderGeometry(0.23, 0.225, 0.64, 22);
  bag.geos.push(liquidGeo);
  const liquidMat = new THREE.MeshStandardMaterial({
    color: liquidColor,
    roughness: 0.22,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
  });
  bag.mats.push(liquidMat);
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
  liquidMesh.position.y = 0.36;
  liquidMesh.renderOrder = 1;
  group.add(liquidMesh);

  const labelGeo = new THREE.CylinderGeometry(0.274, 0.274, 0.34, 24, 1, true);
  bag.geos.push(labelGeo);
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee1,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  bag.mats.push(labelMat);
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.y = 0.44;
  group.add(label);

  const capGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.12, 20);
  bag.geos.push(capGeo);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.5,
  });
  bag.mats.push(capMat);
  const cap = trackMesh(new THREE.Mesh(capGeo, capMat), bag, isSoftwareGl);
  cap.position.y = 1.48;
  group.add(cap);

  return { group, liquidMesh, colorTargets: [liquidMat] };
}

function buildJar(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.32, 0),
    new THREE.Vector2(0.35, 0.06),
    new THREE.Vector2(0.35, 0.62),
    new THREE.Vector2(0.31, 0.74),
    new THREE.Vector2(0.28, 0.8),
    new THREE.Vector2(0.28, 0.88),
  ];
  const jarGeo = new THREE.LatheGeometry(profile, 24);
  bag.geos.push(jarGeo);
  const glassMat = createGlassMaterial('#e8f4f2', isSoftwareGl, 0.38);
  bag.mats.push(glassMat);
  const jarMesh = new THREE.Mesh(jarGeo, glassMat);
  jarMesh.renderOrder = 2;
  group.add(jarMesh);

  const liquidGeo = new THREE.CylinderGeometry(0.31, 0.3, 0.54, 22);
  bag.geos.push(liquidGeo);
  const liquidMat = new THREE.MeshStandardMaterial({
    color: safeColor(color, '#d97706'),
    roughness: 0.25,
    metalness: 0.04,
    transparent: true,
    opacity: 0.9,
  });
  bag.mats.push(liquidMat);
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
  liquidMesh.position.y = 0.3;
  liquidMesh.renderOrder = 1;
  group.add(liquidMesh);

  const lidGeo = new THREE.CylinderGeometry(0.305, 0.305, 0.14, 24);
  bag.geos.push(lidGeo);
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0xb8860b,
    roughness: 0.32,
    metalness: 0.65,
  });
  bag.mats.push(lidMat);
  const lid = trackMesh(new THREE.Mesh(lidGeo, lidMat), bag, isSoftwareGl);
  lid.position.y = 0.92;
  group.add(lid);

  return { group, liquidMesh, colorTargets: [liquidMat] };
}

function buildCup(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.34, 0.72),
    new THREE.Vector2(0.36, 0.76),
    new THREE.Vector2(0.32, 0.76),
    new THREE.Vector2(0.21, 0.06),
    new THREE.Vector2(0.01, 0.06),
  ];
  const cupGeo = new THREE.LatheGeometry(profile, 24);
  bag.geos.push(cupGeo);
  const cupMat = new THREE.MeshStandardMaterial({
    color: safeColor(color, '#ede6d9'),
    roughness: 0.42,
    metalness: 0.06,
  });
  bag.mats.push(cupMat);
  const cupMesh = trackMesh(new THREE.Mesh(cupGeo, cupMat), bag, isSoftwareGl);
  group.add(cupMesh);

  const handleGeo = new THREE.TorusGeometry(0.18, 0.04, 10, 20, Math.PI * 1.15);
  bag.geos.push(handleGeo);
  const handle = trackMesh(new THREE.Mesh(handleGeo, cupMat), bag, isSoftwareGl);
  handle.position.set(0.29, 0.4, 0);
  handle.rotation.z = -Math.PI / 2 - 0.12;
  group.add(handle);

  const liquidGeo = new THREE.CylinderGeometry(0.3, 0.28, 0.06, 20);
  bag.geos.push(liquidGeo);
  const liquidMat = new THREE.MeshStandardMaterial({
    color: 0x6b3f22,
    roughness: 0.18,
    metalness: 0.05,
  });
  bag.mats.push(liquidMat);
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
  liquidMesh.position.y = 0.62;
  group.add(liquidMesh);

  return { group, liquidMesh, colorTargets: [cupMat] };
}

function buildFlask(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.42, 0),
    new THREE.Vector2(0.45, 0.05),
    new THREE.Vector2(0.14, 0.72),
    new THREE.Vector2(0.13, 1.12),
    new THREE.Vector2(0.17, 1.16),
    new THREE.Vector2(0.14, 1.18),
  ];
  const flaskGeo = new THREE.LatheGeometry(profile, 24);
  bag.geos.push(flaskGeo);
  const glassMat = createGlassMaterial('#dff2f7', isSoftwareGl, 0.36);
  bag.mats.push(glassMat);
  const flaskMesh = new THREE.Mesh(flaskGeo, glassMat);
  flaskMesh.renderOrder = 2;
  group.add(flaskMesh);

  const liqGeo = new THREE.CylinderGeometry(0.26, 0.39, 0.38, 22);
  bag.geos.push(liqGeo);
  const liqMat = new THREE.MeshStandardMaterial({
    color: safeColor(color, '#0ea5e9'),
    roughness: 0.2,
    metalness: 0.04,
    transparent: true,
    opacity: 0.85,
  });
  bag.mats.push(liqMat);
  const liquidMesh = new THREE.Mesh(liqGeo, liqMat);
  liquidMesh.position.y = 0.22;
  liquidMesh.renderOrder = 1;
  group.add(liquidMesh);

  return { group, liquidMesh, colorTargets: [liqMat] };
}

function buildTruck(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  cache?: PropTextureCache,
): DetailedPropResult {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const chassisGeo = new THREE.BoxGeometry(1.9, 0.16, 0.82);
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.5 });
  bag.geos.push(chassisGeo);
  bag.mats.push(chassisMat);
  const chassis = trackMesh(new THREE.Mesh(chassisGeo, chassisMat), bag, isSoftwareGl);
  chassis.position.set(0, 0.28, 0);
  group.add(chassis);

  // Cargo box with wood/pack sheen
  const cargoGeo = new THREE.BoxGeometry(1.18, 0.82, 0.92);
  const cargoMat = new THREE.MeshStandardMaterial({
    color: safeColor(color, '#e6dccb'),
    map: getCrateWoodTexture(cache, bag),
    roughness: 0.72,
    metalness: 0.05,
  });
  bag.geos.push(cargoGeo);
  bag.mats.push(cargoMat);
  const cargo = trackMesh(new THREE.Mesh(cargoGeo, cargoMat), bag, isSoftwareGl);
  cargo.position.set(-0.34, 0.78, 0);
  group.add(cargo);

  // Sloped cab body
  const cabShape = new THREE.Shape();
  cabShape.moveTo(0, 0);
  cabShape.lineTo(0.62, 0);
  cabShape.lineTo(0.62, 0.34);
  cabShape.lineTo(0.42, 0.68);
  cabShape.lineTo(0, 0.68);
  cabShape.closePath();
  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 0.82,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
  });
  cabGeo.translate(0, 0, -0.41);
  bag.geos.push(cabGeo);
  const cabMat = new THREE.MeshStandardMaterial({
    color: 0xb83b1a,
    roughness: 0.38,
    metalness: 0.22,
  });
  bag.mats.push(cabMat);
  const cab = trackMesh(new THREE.Mesh(cabGeo, cabMat), bag, isSoftwareGl);
  cab.position.set(0.32, 0.35, 0);
  group.add(cab);

  // Windshield
  const winGeo = new THREE.BoxGeometry(0.06, 0.26, 0.68);
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.35,
  });
  bag.geos.push(winGeo);
  bag.mats.push(winMat);
  const windshield = new THREE.Mesh(winGeo, winMat);
  windshield.position.set(0.84, 0.84, 0);
  windshield.rotation.z = 0.52;
  group.add(windshield);

  // Headlights
  const lampGeo = new THREE.BoxGeometry(0.06, 0.1, 0.16);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  bag.geos.push(lampGeo);
  bag.mats.push(lampMat);
  [-0.27, 0.27].forEach((lz) => {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(0.96, 0.46, lz);
    group.add(lamp);
  });

  // 4 spinning rimmed wheels
  const tireGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 18).rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.16, 12).rotateX(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.19, 0.04, 0.17);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 });
  bag.geos.push(tireGeo, rimGeo, spokeGeo);
  bag.mats.push(tireMat, rimMat);

  const wheelCoords: Array<[number, number]> = [
    [-0.58, 0.44],
    [-0.58, -0.44],
    [0.62, 0.44],
    [0.62, -0.44],
  ];
  wheelCoords.forEach(([wx, wz]) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, 0.22, wz);
    wGroup.add(trackMesh(new THREE.Mesh(tireGeo, tireMat), bag, isSoftwareGl));
    wGroup.add(new THREE.Mesh(rimGeo, rimMat));
    wGroup.add(new THREE.Mesh(spokeGeo, tireMat));
    group.add(wGroup);
    wheels.push(wGroup);
  });

  return { group, wheels, colorTargets: [cabMat, cargoMat] };
}

function buildShip(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();

  // Pointed hull shape extruded vertically
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.1, -0.42);
  hullShape.lineTo(0.68, -0.42);
  hullShape.quadraticCurveTo(1.18, -0.2, 1.32, 0);
  hullShape.quadraticCurveTo(1.18, 0.2, 0.68, 0.42);
  hullShape.lineTo(-1.1, 0.42);
  hullShape.closePath();

  const lowerGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 2,
  });
  lowerGeo.rotateX(Math.PI / 2);
  const upperGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 2,
  });
  upperGeo.rotateX(Math.PI / 2);
  bag.geos.push(lowerGeo, upperGeo);

  const keelMat = new THREE.MeshStandardMaterial({ color: 0x9c2f20, roughness: 0.6, metalness: 0.12 });
  const hullMat = new THREE.MeshStandardMaterial({
    color: safeColor(color, '#334155'),
    roughness: 0.48,
    metalness: 0.28,
  });
  bag.mats.push(keelMat, hullMat);

  const lower = trackMesh(new THREE.Mesh(lowerGeo, keelMat), bag, isSoftwareGl);
  lower.position.y = 0.18;
  group.add(lower);

  const upper = trackMesh(new THREE.Mesh(upperGeo, hullMat), bag, isSoftwareGl);
  upper.position.y = 0.44;
  group.add(upper);

  // Deck containers (earth-toned logistics palette)
  const contGeo = new THREE.BoxGeometry(0.46, 0.26, 0.34);
  bag.geos.push(contGeo);
  const contColors = [0xb8472a, 0x2b6cb0, 0xc2780e, 0x3f7a18];
  const placements: Array<[number, number, number]> = [
    [0.12, 0.58, -0.18],
    [0.12, 0.58, 0.18],
    [0.62, 0.58, 0],
    [0.12, 0.85, 0],
  ];
  placements.forEach(([cx, cy, cz], i) => {
    const cMat = new THREE.MeshStandardMaterial({ color: contColors[i % contColors.length], roughness: 0.55, metalness: 0.2 });
    bag.mats.push(cMat);
    const cMesh = trackMesh(new THREE.Mesh(contGeo, cMat), bag, isSoftwareGl);
    cMesh.position.set(cx, cy, cz);
    group.add(cMesh);
  });

  // Bridge cabin
  const cabinGeo = new THREE.BoxGeometry(0.52, 0.56, 0.64);
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.45, metalness: 0.05 });
  bag.geos.push(cabinGeo);
  bag.mats.push(cabinMat);
  const cabin = trackMesh(new THREE.Mesh(cabinGeo, cabinMat), bag, isSoftwareGl);
  cabin.position.set(-0.66, 0.72, 0);
  group.add(cabin);

  const bridgeWinGeo = new THREE.BoxGeometry(0.06, 0.14, 0.54);
  const bridgeWinMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.12, metalness: 0.4 });
  bag.geos.push(bridgeWinGeo);
  bag.mats.push(bridgeWinMat);
  const bridgeWin = new THREE.Mesh(bridgeWinGeo, bridgeWinMat);
  bridgeWin.position.set(-0.39, 0.84, 0);
  group.add(bridgeWin);

  // Smokestack
  const stackGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.42, 16);
  const stackMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.55 });
  bag.geos.push(stackGeo);
  bag.mats.push(stackMat);
  const stack = trackMesh(new THREE.Mesh(stackGeo, stackMat), bag, isSoftwareGl);
  stack.position.set(-0.78, 1.15, 0);
  stack.rotation.z = 0.14;
  group.add(stack);

  return { group, colorTargets: [hullMat] };
}

function buildFaucetPipe(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: safeColor(color, '#64748b'),
    roughness: 0.28,
    metalness: 0.8,
  });
  bag.mats.push(metalMat);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.55, 0.15, 0),
    new THREE.Vector3(-0.42, 0.92, 0),
    new THREE.Vector3(0.06, 1.18, 0),
    new THREE.Vector3(0.46, 0.98, 0),
    new THREE.Vector3(0.48, 0.72, 0),
  ]);
  const pipeGeo = new THREE.TubeGeometry(curve, 24, 0.085, 14, false);
  bag.geos.push(pipeGeo);
  group.add(trackMesh(new THREE.Mesh(pipeGeo, metalMat), bag, isSoftwareGl));

  const flangeGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.1, 18);
  bag.geos.push(flangeGeo);
  const flange = trackMesh(new THREE.Mesh(flangeGeo, metalMat), bag, isSoftwareGl);
  flange.position.set(-0.55, 0.05, 0);
  group.add(flange);

  // Brass valve wheel
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb83b1a, roughness: 0.35, metalness: 0.5 });
  bag.mats.push(brassMat);
  const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 20), brassMat);
  bag.geos.push(valveWheel.geometry);
  valveWheel.position.set(-0.08, 1.32, 0);
  valveWheel.rotation.x = Math.PI / 2;
  group.add(valveWheel);

  const stemGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.18, 10);
  bag.geos.push(stemGeo);
  const stem = new THREE.Mesh(stemGeo, metalMat);
  stem.position.set(-0.08, 1.24, 0);
  group.add(stem);

  // Spray nozzle tip
  const nozzleGeo = new THREE.CylinderGeometry(0.08, 0.16, 0.18, 18);
  bag.geos.push(nozzleGeo);
  const nozzle = trackMesh(new THREE.Mesh(nozzleGeo, metalMat), bag, isSoftwareGl);
  nozzle.position.set(0.48, 0.66, 0);
  group.add(nozzle);

  return { group, colorTargets: [metalMat] };
}

function buildFruitRound(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0.06),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.36, 0.12),
    new THREE.Vector2(0.42, 0.38),
    new THREE.Vector2(0.35, 0.64),
    new THREE.Vector2(0.15, 0.76),
    new THREE.Vector2(0.01, 0.66),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 24);
  bag.geos.push(bodyGeo);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: safeColor(color, '#d97706'),
    roughness: 0.42,
    metalness: 0.04,
  });
  bag.mats.push(bodyMat);
  group.add(trackMesh(new THREE.Mesh(bodyGeo, bodyMat), bag, isSoftwareGl));

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.66, 0),
    new THREE.Vector3(0.03, 0.84, 0),
    new THREE.Vector3(0.09, 0.94, 0.02),
  ]);
  const stemGeo = new THREE.TubeGeometry(stemCurve, 10, 0.025, 8, false);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c3317, roughness: 0.88 });
  bag.geos.push(stemGeo);
  bag.mats.push(stemMat);
  group.add(new THREE.Mesh(stemGeo, stemMat));

  const leafGeo = new THREE.SphereGeometry(0.18, 12, 10);
  leafGeo.scale(1.1, 0.18, 0.55);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.68 });
  bag.geos.push(leafGeo);
  bag.mats.push(leafMat);
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  leaf.position.set(0.18, 0.8, 0);
  leaf.rotation.z = 0.35;
  group.add(leaf);

  return { group, colorTargets: [bodyMat] };
}

function buildLeafCluster(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): DetailedPropResult {
  const group = new THREE.Group();
  const baseGreen = safeColor(color, '#4d7c0f');
  const darkGreen = baseGreen.clone().offsetHSL(0, 0.02, -0.08);
  const brightGreen = baseGreen.clone().offsetHSL(0.02, 0.04, 0.06);

  const twigGeo = new THREE.CylinderGeometry(0.04, 0.065, 0.48, 10);
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 });
  bag.geos.push(twigGeo);
  bag.mats.push(twigMat);
  const twig = trackMesh(new THREE.Mesh(twigGeo, twigMat), bag, isSoftwareGl);
  twig.position.y = 0.24;
  group.add(twig);

  const bladeGeo = new THREE.SphereGeometry(0.32, 14, 10);
  bladeGeo.scale(1.25, 0.14, 0.58);
  bladeGeo.translate(0.28, 0, 0);
  bag.geos.push(bladeGeo);

  const matA = new THREE.MeshStandardMaterial({ color: baseGreen, roughness: 0.72 });
  const matB = new THREE.MeshStandardMaterial({ color: darkGreen, roughness: 0.78 });
  const matC = new THREE.MeshStandardMaterial({ color: brightGreen, roughness: 0.65 });
  bag.mats.push(matA, matB, matC);

  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2;
    const isTop = i % 2 === 1;
    const blade = new THREE.Mesh(bladeGeo, isTop ? matC : i % 3 === 0 ? matB : matA);
    blade.position.set(0, isTop ? 0.48 : 0.34, 0);
    blade.rotation.y = ang;
    blade.rotation.z = isTop ? 0.42 : 0.16;
    if (!isSoftwareGl) blade.castShadow = true;
    group.add(blade);
  }

  return { group, colorTargets: [matA, matB, matC] };
}

function buildBrick(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  cache?: PropTextureCache,
): DetailedPropResult {
  const group = new THREE.Group();
  const w = 1.0;
  const d = 0.5;
  const r = 0.05;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -d / 2);
  shape.lineTo(w / 2 - r, -d / 2);
  shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  shape.lineTo(w / 2, d / 2 - r);
  shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  shape.lineTo(-w / 2 + r, d / 2);
  shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  shape.lineTo(-w / 2, -d / 2 + r);
  shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);

  const brickGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
  });
  brickGeo.rotateX(Math.PI / 2);
  bag.geos.push(brickGeo);

  const tex = getBrickTexture(cache, bag);
  const brickMat = new THREE.MeshStandardMaterial({
    color: color ? safeColor(color, '#ffffff') : new THREE.Color('#ffffff'),
    map: tex,
    roughness: 0.88,
    metalness: 0.02,
  });
  bag.mats.push(brickMat);
  const brick = trackMesh(new THREE.Mesh(brickGeo, brickMat), bag, isSoftwareGl);
  brick.position.y = 0.37;
  group.add(brick);

  const holeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.025, 16);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x5f2618, roughness: 0.96 });
  bag.geos.push(holeGeo);
  bag.mats.push(holeMat);
  [-0.28, 0, 0.28].forEach((hx) => {
    const hole = new THREE.Mesh(holeGeo, holeMat);
    hole.position.set(hx, 0.4, 0);
    group.add(hole);
  });

  return { group, colorTargets: [brickMat] };
}

function buildCrateBox(
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  cache?: PropTextureCache,
): DetailedPropResult {
  const group = new THREE.Group();
  const tex = getCrateWoodTexture(cache, bag);

  const coreGeo = new THREE.BoxGeometry(0.88, 0.72, 0.88);
  const coreMat = new THREE.MeshStandardMaterial({
    color: color ? safeColor(color, '#ffffff') : new THREE.Color('#ffffff'),
    map: tex,
    roughness: 0.82,
    metalness: 0.02,
  });
  bag.geos.push(coreGeo);
  bag.mats.push(coreMat);
  const core = trackMesh(new THREE.Mesh(coreGeo, coreMat), bag, isSoftwareGl);
  core.position.y = 0.38;
  group.add(core);

  // Corner wooden rails
  const postGeo = new THREE.BoxGeometry(0.1, 0.78, 0.1);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8d5b32, roughness: 0.86, metalness: 0.02 });
  bag.geos.push(postGeo);
  bag.mats.push(trimMat);
  [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ].forEach(([px, pz]) => {
    const post = trackMesh(new THREE.Mesh(postGeo, trimMat), bag, isSoftwareGl);
    post.position.set(px, 0.39, pz);
    group.add(post);
  });

  // Top & bottom rim frame
  const railGeo = new THREE.BoxGeometry(0.95, 0.08, 0.95);
  bag.geos.push(railGeo);
  const topRail = new THREE.Mesh(railGeo, trimMat);
  topRail.position.y = 0.74;
  group.add(topRail);
  const botRail = new THREE.Mesh(railGeo, trimMat);
  botRail.position.y = 0.04;
  group.add(botRail);

  return { group, colorTargets: [coreMat] };
}

/**
 * Creates a detailed procedural 3D prop (bottom centered at y = 0) using
 * LatheGeometry, ExtrudeGeometry, and CanvasTextures with zero external assets.
 */
export function createDetailedProp(
  propType: PropKind,
  color: string | undefined,
  bag: DisposableBag,
  isSoftwareGl: boolean,
  texCache?: PropTextureCache,
): DetailedPropResult {
  switch (propType) {
    case 'pineapple':
      return buildPineapple(color, bag, isSoftwareGl, texCache);
    case 'bottle':
      return buildBottle(color, bag, isSoftwareGl);
    case 'jar':
      return buildJar(color, bag, isSoftwareGl);
    case 'cup':
      return buildCup(color, bag, isSoftwareGl);
    case 'flask':
      return buildFlask(color, bag, isSoftwareGl);
    case 'truck':
      return buildTruck(color, bag, isSoftwareGl, texCache);
    case 'ship':
      return buildShip(color, bag, isSoftwareGl);
    case 'faucet_pipe':
      return buildFaucetPipe(color, bag, isSoftwareGl);
    case 'fruit_round':
      return buildFruitRound(color, bag, isSoftwareGl);
    case 'leaf_cluster':
      return buildLeafCluster(color, bag, isSoftwareGl);
    case 'brick':
      return buildBrick(color, bag, isSoftwareGl, texCache);
    case 'crate_box':
      return buildCrateBox(color, bag, isSoftwareGl, texCache);
  }
}
