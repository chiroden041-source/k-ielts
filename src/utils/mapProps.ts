import * as THREE from 'three';
import type { MapPathSpec, PartSpec, ScaleBarSpec, StepSpec, TopicSpec } from '../types/topic';
import {
  type FootprintBox,
  clampShipToOpenWater,
  extractLandAndWaterZones,
  getPartRawColor,
  isPartWaterSurface,
  isPointInBoxes,
  isPointOnLandFootprint,
  isStageVisible,
  isStepVisibleInMapView,
  measureMapFootprint,
  normalizeHexColor,
  resolveAmbientLifeCounts,
} from './topicHelpers';

export interface DisposableBag {
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
  texs: THREE.Texture[];
}

export interface AmbientActor {
  group: THREE.Group;
  kind: 'pedestrian' | 'student' | 'car' | 'boat' | 'animal';
  update: (elapsed: number) => void;
}

function trackGeo<T extends THREE.BufferGeometry>(bag: DisposableBag, geo: T): T {
  bag.geos.push(geo);
  return geo;
}

function trackMat<T extends THREE.Material>(bag: DisposableBag, mat: T): T {
  bag.mats.push(mat);
  return mat;
}

function trackTex<T extends THREE.Texture>(bag: DisposableBag, tex: T): T {
  bag.texs.push(tex);
  return tex;
}

function createLetterBadgeTexture(
  letter: string,
  bgHex: string,
  fgHex: string,
  borderHex: string,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = bgHex;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = borderHex;
    ctx.stroke();

    ctx.font = '800 66px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fgHex;
    ctx.fillText(letter, size / 2, size / 2 + 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp 3D Compass Rose (N pointing toward -Z in red, S toward +Z, E toward +X, W toward -X).
 */
export function createCompassRose(bag: DisposableBag): THREE.Group {
  const group = new THREE.Group();

  const baseGeo = trackGeo(bag, new THREE.CylinderGeometry(1.06, 1.14, 0.14, 32));
  const baseMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.08 }),
  );
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.07;
  group.add(base);

  const bezelGeo = trackGeo(bag, new THREE.TorusGeometry(1.06, 0.065, 10, 40));
  const bezelMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 }),
  );
  const bezel = new THREE.Mesh(bezelGeo, bezelMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.y = 0.14;
  group.add(bezel);

  // Subtle cross hairlines
  const lineGeo = trackGeo(bag, new THREE.BoxGeometry(0.05, 0.02, 1.9));
  const lineMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 }));
  const nsLine = new THREE.Mesh(lineGeo, lineMat);
  nsLine.position.y = 0.145;
  group.add(nsLine);
  const ewLine = new THREE.Mesh(lineGeo, lineMat);
  ewLine.rotation.y = Math.PI / 2;
  ewLine.position.y = 0.145;
  group.add(ewLine);

  // Directional needles
  const majorNeedleGeo = trackGeo(bag, new THREE.ConeGeometry(0.24, 0.88, 4));
  const minorNeedleGeo = trackGeo(bag, new THREE.ConeGeometry(0.18, 0.72, 4));

  const northMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  const northNeedle = new THREE.Mesh(majorNeedleGeo, northMat);
  northNeedle.rotation.x = -Math.PI / 2;
  northNeedle.position.set(0, 0.2, -0.46);
  northNeedle.scale.set(1, 1, 0.48);
  group.add(northNeedle);

  const southMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.3 }),
  );
  const southNeedle = new THREE.Mesh(majorNeedleGeo, southMat);
  southNeedle.rotation.x = Math.PI / 2;
  southNeedle.position.set(0, 0.2, 0.46);
  southNeedle.scale.set(1, 1, 0.48);
  group.add(southNeedle);

  const ewMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.35 }),
  );
  const eastNeedle = new THREE.Mesh(minorNeedleGeo, ewMat);
  eastNeedle.rotation.z = -Math.PI / 2;
  eastNeedle.position.set(0.38, 0.19, 0);
  eastNeedle.scale.set(1, 1, 0.48);
  group.add(eastNeedle);

  const westNeedle = new THREE.Mesh(minorNeedleGeo, ewMat);
  westNeedle.rotation.z = Math.PI / 2;
  westNeedle.position.set(-0.38, 0.19, 0);
  westNeedle.scale.set(1, 1, 0.48);
  group.add(westNeedle);

  const capGeo = trackGeo(bag, new THREE.SphereGeometry(0.14, 14, 10));
  const capMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.8 }),
  );
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.22;
  group.add(cap);

  // Flat readable N / S / E / W letter discs
  const badgeGeo = trackGeo(bag, new THREE.PlaneGeometry(0.76, 0.76));
  const labels: Array<{ char: string; pos: [number, number, number]; bg: string; fg: string; border: string }> = [
    { char: 'N', pos: [0, 0.17, -1.46], bg: '#dc2626', fg: '#ffffff', border: '#991b1b' },
    { char: 'S', pos: [0, 0.17, 1.46], bg: '#ffffff', fg: '#1e293b', border: '#64748b' },
    { char: 'E', pos: [1.46, 0.17, 0], bg: '#ffffff', fg: '#334155', border: '#94a3b8' },
    { char: 'W', pos: [-1.46, 0.17, 0], bg: '#ffffff', fg: '#334155', border: '#94a3b8' },
  ];

  labels.forEach((lbl) => {
    const tex = trackTex(bag, createLetterBadgeTexture(lbl.char, lbl.bg, lbl.fg, lbl.border));
    const mat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    const disc = new THREE.Mesh(badgeGeo, mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(lbl.pos[0], lbl.pos[1], lbl.pos[2]);
    group.add(disc);
  });

  return group;
}

/**
 * Bold 3D left-to-right arrow separating side-by-side Before / After map dioramas.
 */
export function createTimeArrow(
  bag: DisposableBag,
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): {
  group: THREE.Group;
  update: (elapsed: number) => void;
} {
  const group = new THREE.Group();
  group.position.set(0, 1.85, 0);
  if (orientation === 'vertical') {
    // Rotate +X shaft/head so it points toward +Z (from Before at -Z toward After at +Z)
    group.rotation.y = -Math.PI / 2;
  }

  const arrowMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({
      color: 0xd9481f,
      emissive: 0x9a3412,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.25,
    }),
  );

  const shaftGeo = trackGeo(bag, new THREE.CylinderGeometry(0.24, 0.24, 1.8, 16));
  const shaft = new THREE.Mesh(shaftGeo, arrowMat);
  shaft.rotation.z = -Math.PI / 2;
  shaft.position.x = -0.35;
  group.add(shaft);

  const headGeo = trackGeo(bag, new THREE.ConeGeometry(0.62, 1.05, 16));
  const head = new THREE.Mesh(headGeo, arrowMat);
  head.rotation.z = -Math.PI / 2;
  head.position.x = 0.82;
  group.add(head);

  const haloGeo = trackGeo(bag, new THREE.TorusGeometry(0.45, 0.055, 8, 24));
  const haloMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.75 }),
  );
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.rotation.y = Math.PI / 2;
  halo.position.x = -1.25;
  group.add(halo);

  return {
    group,
    update: (elapsed: number) => {
      const slide = Math.sin(elapsed * 2.2) * 0.22;
      if (orientation === 'vertical') {
        group.position.x = 0;
        group.position.z = slide;
      } else {
        group.position.x = slide;
        group.position.z = 0;
      }
      group.position.y = 1.85 + Math.sin(elapsed * 1.6) * 0.1;
      arrowMat.emissiveIntensity = 0.28 + Math.sin(elapsed * 3.0) * 0.18;
      halo.rotation.x = elapsed * 1.4;
    },
  };
}

function createScaleLabelPlateTexture(
  totalLabel: string,
  segments: number,
  barWidthRatio: number,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const w = 1280;
  const h = 216;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const barLeft = w * (0.5 - barWidthRatio * 0.5);
    const barRight = w * (0.5 + barWidthRatio * 0.5);
    const barSpan = barRight - barLeft;

    // Subtle crisp tick marks dropping from the bar edge
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    for (let i = 0; i <= segments; i++) {
      const tx = barLeft + (barSpan * i) / segments;
      ctx.beginPath();
      ctx.moveTo(tx, 2);
      ctx.lineTo(tx, 34);
      ctx.stroke();
    }

    const numMatch = totalLabel.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
    const totalNum = numMatch ? Number(numMatch[1]) : NaN;
    const formatTick = (val: number) => String(Number(val.toFixed(1)));

    ctx.font = '800 58px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillStyle = '#0f172a';

    const drawCrisp = (text: string, x: number, y: number, align: CanvasTextAlign) => {
      ctx.textAlign = align;
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    };

    // Left "0"
    drawCrisp('0', barLeft, 44, 'center');

    // Intermediate ticks: show all quarters when segments === 4, otherwise midpoint
    if (Number.isFinite(totalNum) && totalNum > 0) {
      if (segments === 4) {
        [1, 2, 3].forEach((idx) => {
          const tx = barLeft + (barSpan * idx) / 4;
          drawCrisp(formatTick((totalNum * idx) / 4), tx, 44, 'center');
        });
      } else if (segments >= 2) {
        drawCrisp(formatTick(totalNum / 2), (barLeft + barRight) * 0.5, 44, 'center');
      }
    }

    // Right totalLabel (e.g. "100 Metres") centered under the right bar tick (clamped safely inside canvas)
    const rightText = totalLabel.trim() || '100 Metres';
    const rightTextW = ctx.measureText(rightText).width;
    const maxCenterX = w - 20 - rightTextW * 0.5;
    drawCrisp(rightText, Math.min(barRight + 32, maxCenterX), 44, 'center');
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders an authentic 3D architectural alternating black/white Scale Bar directly in Three.js
 * world units so zooming the camera preserves true spatial proportions.
 */
export function create3DScaleBar(
  scaleBar: ScaleBarSpec,
  bag: DisposableBag,
  maxAnisotropy = 4,
): THREE.Group {
  const group = new THREE.Group();
  const totalW = Math.max(2.0, scaleBar.worldUnits);
  const segments = Math.max(2, Math.min(6, Math.round(scaleBar.segments)));
  const segW = totalW / segments;
  const barD = 0.42;
  const barH = 0.16;

  // High-contrast dark slate outline frame so white alternating blocks pop cleanly against light skies
  const frameGeo = trackGeo(bag, new THREE.BoxGeometry(totalW + 0.18, 0.08, barD + 0.16));
  const frameMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.12 }),
  );
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.position.y = 0.04;
  group.add(frame);

  const segGeo = trackGeo(bag, new THREE.BoxGeometry(segW, barH, barD));
  const blackMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.1 }),
  );
  const whiteMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.04 }),
  );

  for (let i = 0; i < segments; i++) {
    const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? blackMat : whiteMat);
    const x = -totalW * 0.5 + (i + 0.5) * segW;
    seg.position.set(x, 0.08 + barH * 0.5, 0);
    group.add(seg);
  }

  // Crisp tick marks & labels ("0", midpoint/quarters, "100 Metres")
  const plateW = totalW + 3.8;
  const barRatio = totalW / plateW;
  const labelTex = trackTex(
    bag,
    createScaleLabelPlateTexture(scaleBar.totalLabel, segments, barRatio, maxAnisotropy),
  );
  const labelGeo = trackGeo(bag, new THREE.PlaneGeometry(plateW, 1.05));
  const labelMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      map: labelTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const labelPlane = new THREE.Mesh(labelGeo, labelMat);
  labelPlane.rotation.x = -Math.PI / 2;
  labelPlane.position.set(0, 0.12, barD * 0.5 + 0.72);
  group.add(labelPlane);

  return group;
}

export interface MapSurfaceHeights {
  groundTopY: number;
  waterTopY: number;
}

/**
 * Measures the top Y elevation of flat terrain plates (grass/island/ground vs sea/water)
 * from `envParts` so `paths` always render cleanly ABOVE terrain with zero buried segments.
 */
export function computeMapSurfaceHeights(envParts: PartSpec[] | undefined): MapSurfaceHeights {
  let groundTopY = 0.085;
  let waterTopY = 0.04;
  if (!envParts || envParts.length === 0) {
    return { groundTopY, waterTopY };
  }
  let foundGround = false;
  let foundWater = false;
  for (const part of envParts) {
    const isFlatPlate = part.s[1] <= 0.25 && Math.max(part.s[0], part.s[2]) >= 4;
    if (!isFlatPlate) continue;
    const topY = part.p[1] + part.s[1] * 0.5;
    if (isPartWaterSurface(part)) {
      waterTopY = foundWater ? Math.max(waterTopY, topY) : topY;
      foundWater = true;
    } else if (Math.max(part.s[0], part.s[2]) >= 6 && Math.min(part.s[0], part.s[2]) >= 4) {
      groundTopY = foundGround ? Math.max(groundTopY, topY) : topY;
      foundGround = true;
    }
  }
  return {
    groundTopY: Math.max(groundTopY, waterTopY + 0.02),
    waterTopY,
  };
}

function createPathStripeTexture(
  kind: MapPathSpec['kind'],
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    if (kind === 'footpath') {
      // High-contrast dashed footpath stones with warm amber outline so they pop on grass and sand
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 10;
      const dashW = 88;
      [20, 148].forEach((dx) => {
        ctx.beginPath();
        ctx.roundRect(dx, 24, dashW, h - 48, 22);
        ctx.fill();
        ctx.stroke();
      });
    } else if (kind === 'vehicle_track') {
      // Continuous bright gravel/stone track with bold slate curbs
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 16, w, h - 32);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 32, w, h - 64);
    } else if (kind === 'road') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, 12, w, h - 24);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(28, h * 0.5 - 6, 78, 12);
      ctx.fillRect(156, h * 0.5 - 6, 78, 12);
    } else if (kind === 'river') {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 12, w, h - 24);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.5)';
      ctx.fillRect(24, h * 0.35, 64, 8);
      ctx.fillRect(140, h * 0.62, 72, 8);
    } else {
      // swimming_boundary rope
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h * 0.4, w, h * 0.2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function samplePathCurvePoints(
  points: Array<[number, number]>,
  closed: boolean,
): THREE.Vector3[] {
  const vecs = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  if (vecs.length === 2 && !closed) {
    const out: THREE.Vector3[] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      out.push(vecs[0].clone().lerp(vecs[1], i / steps));
    }
    return out;
  }
  const curve = new THREE.CatmullRomCurve3(vecs, closed, 'centripetal', 0.35);
  const segCount = Math.max(24, Math.min(72, vecs.length * 10));
  return curve.getPoints(segCount);
}

function buildFlatRibbonGeometry(
  sampled: THREE.Vector3[],
  width: number,
  y: number,
  closed: boolean,
): { geo: THREE.BufferGeometry; totalLen: number } {
  const count = sampled.length;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const halfW = width * 0.5;

  let accumLen = 0;
  const cumLens: number[] = [0];
  for (let i = 1; i < count; i++) {
    accumLen += sampled[i].distanceTo(sampled[i - 1]);
    cumLens.push(accumLen);
  }

  for (let i = 0; i < count; i++) {
    const curr = sampled[i];
    const prev =
      i > 0 ? sampled[i - 1] : closed && count > 2 ? sampled[count - 2] : curr;
    const next =
      i < count - 1 ? sampled[i + 1] : closed && count > 2 ? sampled[1] : curr;
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;

    positions.push(curr.x - nx * halfW, y, curr.z - nz * halfW);
    positions.push(curr.x + nx * halfW, y, curr.z + nz * halfW);
    normals.push(0, 1, 0, 0, 1, 0);
    const u = cumLens[i] / Math.max(0.5, width * 1.9);
    uvs.push(u, 0, u, 1);

    if (i < count - 1) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return { geo, totalLen: accumLen };
}

/**
 * Renders structured map paths (`footpath`, `vehicle_track`, `road`, `river`, `swimming_boundary`)
 * onto a map stage board with support for smooth closed loops (`closed: true`) elevated cleanly
 * above the terrain plates.
 */
export function buildMapPathsGroup(
  paths: MapPathSpec[] | undefined,
  stage: 'before' | 'after',
  bag: DisposableBag,
  maxAnisotropy = 4,
  surfaceHeights?: MapSurfaceHeights,
): THREE.Group {
  const group = new THREE.Group();
  if (!paths || paths.length === 0) return group;

  const visible = paths.filter((p) => isStageVisible(p.mapStage, stage));
  if (visible.length === 0) return group;

  const groundTopY = surfaceHeights?.groundTopY ?? 0.085;
  const waterTopY = surfaceHeights?.waterTopY ?? 0.04;

  const texByKind = new Map<MapPathSpec['kind'], THREE.CanvasTexture>();
  const getTex = (kind: MapPathSpec['kind']) => {
    const existing = texByKind.get(kind);
    if (existing) return existing;
    const t = trackTex(bag, createPathStripeTexture(kind, maxAnisotropy));
    texByKind.set(kind, t);
    return t;
  };

  let buoyGeo: THREE.SphereGeometry | null = null;
  let buoyWhiteMat: THREE.MeshStandardMaterial | null = null;
  let buoyBlueMat: THREE.MeshStandardMaterial | null = null;

  visible.forEach((path) => {
    if (path.points.length < 2) return;
    const closed = Boolean(path.closed) && path.points.length >= 3;
    const sampled = samplePathCurvePoints(path.points, closed);
    if (sampled.length < 2) return;

    if (path.kind === 'swimming_boundary') {
      const ropeRes = buildFlatRibbonGeometry(sampled, 0.09, waterTopY + 0.035, closed);
      trackGeo(bag, ropeRes.geo);
      const ropeMat = trackMat(
        bag,
        new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 }),
      );
      group.add(new THREE.Mesh(ropeRes.geo, ropeMat));

      if (!buoyGeo) {
        buoyGeo = trackGeo(bag, new THREE.SphereGeometry(0.13, 10, 8));
        buoyWhiteMat = trackMat(
          bag,
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
        );
        buoyBlueMat = trackMat(
          bag,
          new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 }),
        );
      }
      const buoyCount = Math.max(5, Math.min(20, Math.round(ropeRes.totalLen / 1.0)));
      for (let b = 0; b <= buoyCount; b++) {
        const idx = Math.min(
          sampled.length - 1,
          Math.round((b / buoyCount) * (sampled.length - 1)),
        );
        const pt = sampled[idx];
        const buoy = new THREE.Mesh(buoyGeo, b % 2 === 0 ? buoyWhiteMat! : buoyBlueMat!);
        buoy.position.set(pt.x, waterTopY + 0.08, pt.z);
        group.add(buoy);
      }
      return;
    }

    const width = path.width ?? (path.kind === 'footpath' ? 0.42 : path.kind === 'vehicle_track' ? 0.72 : 1.15);
    const y =
      path.kind === 'river'
        ? waterTopY + 0.025
        : path.kind === 'footpath'
          ? groundTopY + 0.042
          : groundTopY + 0.032;
    const { geo } = buildFlatRibbonGeometry(sampled, width, y, closed);
    trackGeo(bag, geo);

    const baseTex = getTex(path.kind);
    const mat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({
        map: baseTex,
        color: 0xffffff,
        roughness: path.kind === 'river' ? 0.24 : 0.82,
        metalness: path.kind === 'river' ? 0.12 : 0.02,
        transparent: path.kind === 'footpath',
        alphaTest: path.kind === 'footpath' ? 0.12 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      }),
    );
    const ribbonMesh = new THREE.Mesh(geo, mat);
    ribbonMesh.userData = { isMapPathRibbon: true };
    group.add(ribbonMesh);
  });

  return group;
}

// isPartWaterSurface imported from topicHelpers handles water detection

function isRoadPart(part: PartSpec): boolean {
  if (isPartWaterSurface(part)) return false;
  const hex = normalizeHexColor(getPartRawColor(part), '');
  if (!hex || hex.length !== 7) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const isNeutralDark = max - min < 28 && max >= 55 && max <= 165;
  const elongated = Math.max(part.s[0], part.s[2]) >= Math.min(part.s[0], part.s[2]) * 3;
  return isNeutralDark && elongated && part.s[1] <= 0.2 && Math.max(part.s[0], part.s[2]) >= 5;
}

function seededOffset(seed: number, range: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * range;
}

/**
 * Generates lightweight continuous low-poly ambient life (pedestrians, students, cars, boats, farm animals)
 * tailored to a specific map stage ('before' | 'after') and attaches actors to `parentGroup`.
 */
export function buildAmbientLifeForStage(
  topic: TopicSpec,
  stage: 'before' | 'after',
  parentGroup: THREE.Group,
  bag: DisposableBag,
  disableShadows: boolean,
): AmbientActor[] {
  const counts = resolveAmbientLifeCounts(topic, stage);
  const actors: AmbientActor[] = [];
  const visibleSteps = topic.steps.filter((s) => isStepVisibleInMapView(s, 'map', stage));
  const envParts = topic.envParts ?? [];

  const waterPart = envParts.find(isPartWaterSurface);
  const roadPart = envParts.find(isRoadPart);
  const vehiclePath = (topic.paths ?? []).find(
    (p) =>
      isStageVisible(p.mapStage, stage) &&
      (p.kind === 'vehicle_track' || p.kind === 'road') &&
      p.points.length >= 2,
  );
  const { landBoxes, waterBoxes } = extractLandAndWaterZones(topic, stage);
  const { mapW, mapD } = measureMapFootprint(topic);
  const mapBounds = { halfW: mapW * 0.5, halfD: mapD * 0.5 };
  const schoolStep = visibleSteps.find((s) =>
    /school|university|college|campus|trường|đại học/i.test(`${s.label} ${s.vi}`),
  );
  const farmStep = visibleSteps.find((s) =>
    /farm|agri|field|rural|pasture|nông nghiệp|đồng|trang trại/i.test(`${s.label} ${s.vi}`),
  );
  const walkSteps: StepSpec[] = visibleSteps.filter((s) =>
    /housing|residential|house|home|shop|retirement|resort|hotel|town|village|park|nhà|dân cư|cửa hàng|dưỡng lão/i.test(
      `${s.label} ${s.vi}`,
    ),
  );
  const fallbackWalkSteps = walkSteps.length > 0 ? walkSteps : visibleSteps;

  // Shared geometries for smooth low-poly performance
  const headGeo = trackGeo(bag, new THREE.SphereGeometry(0.11, 10, 8));
  const torsoGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.095, 0.22, 4, 8));
  const packGeo = trackGeo(bag, new THREE.BoxGeometry(0.14, 0.17, 0.08));
  const skinMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0xf6c9a5, roughness: 0.72 }));

  const pedestrianShirts = [0xe11d48, 0x0284c7, 0x16a34a, 0xd97706, 0x7c3aed, 0xec4899, 0x0d9488];
  const studentShirts = [0x1d4ed8, 0x0ea5e9, 0xf59e0b, 0x2563eb];
  const packMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));

  const makePerson = (
    shirtColor: number,
    isStudent: boolean,
    center: [number, number],
    radiusX: number,
    radiusZ: number,
    speed: number,
    phase: number,
    kind: 'pedestrian' | 'student',
  ): AmbientActor => {
    const g = new THREE.Group();
    const shirtMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.58, metalness: 0.05 }),
    );
    const body = new THREE.Mesh(torsoGeo, shirtMat);
    body.position.y = 0.24;
    if (!disableShadows) body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 0.49;
    g.add(head);

    if (isStudent) {
      const pack = new THREE.Mesh(packGeo, packMat);
      pack.position.set(0, 0.26, -0.11);
      g.add(pack);
    }

    parentGroup.add(g);
    return {
      group: g,
      kind,
      update: (elapsed: number) => {
        const ang = elapsed * speed + phase;
        const x = center[0] + Math.cos(ang) * radiusX;
        const z = center[1] + Math.sin(ang) * radiusZ;
        const dx = -Math.sin(ang) * radiusX;
        const dz = Math.cos(ang) * radiusZ;
        g.position.set(x, 0.14 + Math.abs(Math.sin(elapsed * 7.5 + phase * 3)) * 0.055, z);
        g.rotation.y = Math.atan2(dx, dz);
      },
    };
  };

  // Pedestrians
  for (let i = 0; i < counts.pedestrians; i++) {
    const targetStep = fallbackWalkSteps[i % Math.max(1, fallbackWalkSteps.length)];
    const cx = targetStep ? targetStep.pos[0] + (i % 2 === 0 ? -0.4 : 0.45) : -1.8;
    const cz = targetStep ? targetStep.pos[2] + (i % 3 - 1) * 0.45 : 0.8;
    const rx = 0.7 + seededOffset(i + 3, 0.65);
    const rz = 0.65 + seededOffset(i + 9, 0.55);
    const speed = 0.42 + seededOffset(i + 5, 0.35);
    actors.push(
      makePerson(
        pedestrianShirts[i % pedestrianShirts.length],
        false,
        [cx, cz],
        rx,
        rz,
        i % 2 === 0 ? speed : -speed,
        i * 1.35 + (stage === 'after' ? 0.5 : 0),
        'pedestrian',
      ),
    );
  }

  // Students near school
  if (counts.students > 0 && schoolStep) {
    for (let i = 0; i < counts.students; i++) {
      const cx = schoolStep.pos[0] + (i % 2 === 0 ? -0.55 : 0.55);
      const cz = schoolStep.pos[2] + 0.95;
      actors.push(
        makePerson(
          studentShirts[i % studentShirts.length],
          true,
          [cx, cz],
          0.65 + seededOffset(i + 15, 0.4),
          0.32 + seededOffset(i + 19, 0.25),
          (i % 2 === 0 ? 1 : -1) * (0.58 + seededOffset(i + 21, 0.3)),
          i * 1.6,
          'student',
        ),
      );
    }
  }

  // Mini Cars ONLY on vehicle_track / road paths or explicit road envParts (NEVER on footpaths)
  if (counts.cars > 0 && (vehiclePath || roadPart)) {
    const carBodyGeo = trackGeo(bag, new THREE.BoxGeometry(0.46, 0.18, 0.84));
    const carCabinGeo = trackGeo(bag, new THREE.BoxGeometry(0.38, 0.15, 0.44));
    const wheelGeo = trackGeo(bag, new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10));
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
    const glassMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.3 }),
    );
    const carColors = [0xef4444, 0x2563eb, 0xf59e0b, 0x10b981, 0xf8fafc, 0x8b5cf6];

    const sampledPath = vehiclePath
      ? samplePathCurvePoints(vehiclePath.points, Boolean(vehiclePath.closed) && vehiclePath.points.length >= 3)
      : null;

    for (let i = 0; i < counts.cars; i++) {
      const g = new THREE.Group();
      const bodyMat = trackMat(
        bag,
        new THREE.MeshStandardMaterial({
          color: carColors[(i + (stage === 'after' ? 1 : 0)) % carColors.length],
          roughness: 0.32,
          metalness: 0.45,
        }),
      );
      const body = new THREE.Mesh(carBodyGeo, bodyMat);
      body.position.y = 0.16;
      if (!disableShadows) body.castShadow = true;
      g.add(body);

      const cabin = new THREE.Mesh(carCabinGeo, glassMat);
      cabin.position.set(0, 0.31, -0.04);
      g.add(cabin);

      const wheelOffsets: Array<[number, number]> = [
        [-0.24, 0.25],
        [0.24, 0.25],
        [-0.24, -0.25],
        [0.24, -0.25],
      ];
      wheelOffsets.forEach(([wx, wz]) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.09, wz);
        g.add(w);
      });

      parentGroup.add(g);

      if (sampledPath && sampledPath.length >= 2) {
        const carScale = vehiclePath?.kind === 'vehicle_track' ? 0.72 : 0.92;
        g.scale.setScalar(carScale);
        const isClosed = Boolean(vehiclePath?.closed);
        const phase = i / Math.max(1, counts.cars);
        const speed = 0.11 + (i % 3) * 0.025;
        actors.push({
          group: g,
          kind: 'car',
          update: (elapsed: number) => {
            const raw = (elapsed * speed + phase) % (isClosed ? 1 : 2);
            const t = isClosed ? raw : raw <= 1 ? raw : 2 - raw;
            const forward = isClosed || raw <= 1;
            const fIdx = Math.min(sampledPath.length - 1.001, Math.max(0, t * (sampledPath.length - 1)));
            const i0 = Math.floor(fIdx);
            const i1 = Math.min(sampledPath.length - 1, i0 + 1);
            const frac = fIdx - i0;
            const p0 = sampledPath[i0];
            const p1 = sampledPath[i1];
            const x = p0.x + (p1.x - p0.x) * frac;
            const z = p0.z + (p1.z - p0.z) * frac;
            const dx = (p1.x - p0.x) * (forward ? 1 : -1);
            const dz = (p1.z - p0.z) * (forward ? 1 : -1);
            g.position.set(x, 0.06, z);
            if (Math.hypot(dx, dz) > 0.0005) {
              g.rotation.y = Math.atan2(dx, dz);
            }
          },
        });
      } else if (roadPart) {
        const alongZ = roadPart.s[2] >= roadPart.s[0];
        const span = (alongZ ? roadPart.s[2] : roadPart.s[0]) * 0.84;
        const halfSpan = span / 2;
        const roadCenterX = roadPart.p[0];
        const roadCenterZ = roadPart.p[2];
        const roadTopY = roadPart.p[1] + roadPart.s[1] / 2;
        const laneSign = i % 2 === 0 ? 1 : -1;
        const laneOffset = laneSign * 0.24;
        const speed = 1.65 + (i % 3) * 0.32;
        const startPhase = (i / Math.max(1, counts.cars)) * span;
        actors.push({
          group: g,
          kind: 'car',
          update: (elapsed: number) => {
            const travel = (elapsed * speed + startPhase) % (span * 2);
            const forward = travel < span;
            const posAlong = forward ? -halfSpan + travel : halfSpan - (travel - span);
            const dirSign = forward ? 1 : -1;
            const bridgeBump = Math.abs(posAlong + 5.2) < 1.35 && alongZ ? 0.26 : 0;
            if (alongZ) {
              const x = roadCenterX + laneOffset * dirSign;
              g.position.set(x, roadTopY + bridgeBump, roadCenterZ + posAlong);
              g.rotation.y = forward ? 0 : Math.PI;
            } else {
              const z = roadCenterZ + laneOffset * dirSign;
              g.position.set(roadCenterX + posAlong, roadTopY, z);
              g.rotation.y = forward ? Math.PI / 2 : -Math.PI / 2;
            }
          },
        });
      }
    }
  }

  // Boats ONLY in verified Open Water (never spawning or cruising onto island/land/buildings)
  if (counts.boats > 0 && waterPart) {
    const alongX = waterPart.s[0] >= waterPart.s[2];
    const fullSpan = (alongX ? waterPart.s[0] : waterPart.s[2]) * 0.72;
    const waterY = waterPart.p[1] + waterPart.s[1] / 2 + 0.06;

    // Collect explicit docked ship prop footprints so ambient boats never stack on top of them
    const dockedShipBoxes: FootprintBox[] = visibleSteps.flatMap((st) =>
      st.parts
        .filter((p) => p.prop === 'ship')
        .map((p) => {
          const wx = st.pos[0] + p.p[0];
          const wz = st.pos[2] + p.p[2];
          return {
            minX: wx - 1.85,
            maxX: wx + 1.85,
            minZ: wz - 1.85,
            maxZ: wz + 1.85,
          };
        }),
    );
    const boatBlockedBoxes: FootprintBox[] = [...landBoxes, ...dockedShipBoxes];

    // Probe clean open-water lanes (centerline for rivers, North/East/West/South edges for island seas)
    const candidateAxes: Array<{ cx: number; cz: number; horizontal: boolean }> = [
      { cx: waterPart.p[0], cz: waterPart.p[2], horizontal: alongX },
      { cx: waterPart.p[0], cz: -mapD * 0.5 + 1.15, horizontal: true },
      { cx: mapW * 0.5 - 1.35, cz: waterPart.p[2], horizontal: false },
      { cx: -mapW * 0.5 + 1.35, cz: waterPart.p[2], horizontal: false },
      { cx: waterPart.p[0], cz: mapD * 0.5 - 1.15, horizontal: true },
    ];

    const validTracks: Array<{
      cx: number;
      cz: number;
      horizontal: boolean;
      amplitude: number;
    }> = [];

    for (let i = 0; i < counts.boats; i++) {
      const laneOffset = i % 2 === 0 ? -0.42 : 0.42;
      let chosenTrack: { cx: number; cz: number; horizontal: boolean; amplitude: number } | null = null;

      for (let aIdx = 0; aIdx < candidateAxes.length; aIdx++) {
        const axis = candidateAxes[(aIdx + i) % candidateAxes.length];
        const testCx = axis.horizontal ? axis.cx : axis.cx + laneOffset;
        const testCz = axis.horizontal ? axis.cz + laneOffset : axis.cz;
        const clamped = clampShipToOpenWater(testCx, testCz, boatBlockedBoxes, waterBoxes, mapBounds);
        if (!clamped) continue;

        // Verify a safe open-water cruise amplitude (<= 2.2) along this shoreline axis
        let safeAmp = 0;
        for (const candAmp of [2.0, 1.3, 0.75, 0.35]) {
          let allClear = true;
          for (const frac of [-1, -0.5, 0, 0.5, 1]) {
            const px = clamped.x + (axis.horizontal ? frac * candAmp : 0);
            const pz = clamped.z + (axis.horizontal ? 0 : frac * candAmp);
            if (
              isPointOnLandFootprint(px, pz, boatBlockedBoxes, 0.65) ||
              (waterBoxes.length > 0 && !isPointInBoxes(px, pz, waterBoxes, -0.45)) ||
              Math.abs(px) > mapBounds.halfW - 0.85 ||
              Math.abs(pz) > mapBounds.halfD - 0.85
            ) {
              allClear = false;
              break;
            }
          }
          if (allClear) {
            safeAmp = candAmp;
            break;
          }
        }

        if (safeAmp > 0) {
          chosenTrack = {
            cx: clamped.x,
            cz: clamped.z,
            horizontal: axis.horizontal,
            amplitude: Math.min(safeAmp, Math.max(0.45, fullSpan * 0.25)),
          };
          break;
        }
      }

      if (chosenTrack) {
        validTracks.push(chosenTrack);
      }
    }

    if (validTracks.length > 0) {
      const hullGeo = trackGeo(bag, new THREE.BoxGeometry(0.95, 0.2, 0.42));
      const bowGeo = trackGeo(bag, new THREE.ConeGeometry(0.3, 0.42, 4));
      bowGeo.rotateZ(-Math.PI / 2);
      const cabinGeo = trackGeo(bag, new THREE.BoxGeometry(0.38, 0.24, 0.28));
      const hullColors = [0xffffff, 0xfef3c7, 0xe0f2fe];
      const cabinMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0xb83b1a, roughness: 0.45 }));

      validTracks.forEach((track, i) => {
        const g = new THREE.Group();
        const hullMat = trackMat(
          bag,
          new THREE.MeshStandardMaterial({ color: hullColors[i % hullColors.length], roughness: 0.4 }),
        );
        const hull = new THREE.Mesh(hullGeo, hullMat);
        hull.position.y = 0.09;
        g.add(hull);

        const bow = new THREE.Mesh(bowGeo, hullMat);
        bow.position.set(0.62, 0.1, 0);
        bow.scale.set(1, 0.85, 0.9);
        g.add(bow);

        const cabin = new THREE.Mesh(cabinGeo, cabinMat);
        cabin.position.set(-0.08, 0.28, 0);
        g.add(cabin);

        const speed = 0.55 + i * 0.14;
        const phase = i * 2.1;

        parentGroup.add(g);
        actors.push({
          group: g,
          kind: 'boat',
          update: (elapsed: number) => {
            const travel = Math.sin(elapsed * speed + phase) * track.amplitude;
            const vel = Math.cos(elapsed * speed + phase);
            const bob = Math.sin(elapsed * 2.4 + i * 1.9) * 0.03;
            const roll = Math.sin(elapsed * 2.0 + i) * 0.05;
            if (track.horizontal) {
              g.position.set(track.cx + travel, waterY + bob, track.cz);
              g.rotation.set(roll, vel >= 0 ? 0 : Math.PI, 0);
            } else {
              g.position.set(track.cx, waterY + bob, track.cz + travel);
              g.rotation.set(roll, vel >= 0 ? -Math.PI / 2 : Math.PI / 2, 0);
            }
          },
        });
      });
    }
  }

  // Farm Animals (sheep / cows) grazing inside farmland
  if (counts.animals > 0 && farmStep) {
    const bodyGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.14, 0.24, 4, 8));
    bodyGeo.rotateX(Math.PI / 2);
    const headAGeo = trackGeo(bag, new THREE.SphereGeometry(0.11, 8, 8));
    const legGeo = trackGeo(bag, new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6));
    const darkMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0x3f2d21, roughness: 0.85 }));
    const animalColors = [0xf8fafc, 0xfef3c7, 0xd6a572, 0x78350f];

    for (let i = 0; i < counts.animals; i++) {
      const g = new THREE.Group();
      const coatMat = trackMat(
        bag,
        new THREE.MeshStandardMaterial({ color: animalColors[i % animalColors.length], roughness: 0.88 }),
      );
      const body = new THREE.Mesh(bodyGeo, coatMat);
      body.position.y = 0.26;
      g.add(body);

      const head = new THREE.Mesh(headAGeo, darkMat);
      head.position.set(0, 0.34, 0.24);
      g.add(head);

      const legs: Array<[number, number]> = [
        [-0.08, 0.12],
        [0.08, 0.12],
        [-0.08, -0.12],
        [0.08, -0.12],
      ];
      legs.forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(lx, 0.09, lz);
        g.add(leg);
      });

      const cx = farmStep.pos[0] + (i % 3 - 1) * 0.95;
      const cz = farmStep.pos[2] + (Math.floor(i / 3) - 0.5) * 1.1;
      const speed = 0.28 + seededOffset(i + 30, 0.22);
      const phase = i * 1.9;

      parentGroup.add(g);
      actors.push({
        group: g,
        kind: 'animal',
        update: (elapsed: number) => {
          const ang = elapsed * speed + phase;
          const x = cx + Math.cos(ang) * 0.42;
          const z = cz + Math.sin(ang) * 0.38;
          const dx = -Math.sin(ang) * 0.42;
          const dz = Math.cos(ang) * 0.38;
          const nod = Math.sin(elapsed * 2.2 + phase) * 0.025;
          g.position.set(x, 0.16 + Math.abs(nod) * 0.3, z);
          g.rotation.y = Math.atan2(dx, dz);
        },
      });
    }
  }

  actors.forEach((a) => a.update(0));
  return actors;
}
