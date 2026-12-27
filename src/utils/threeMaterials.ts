import * as THREE from 'three';
import type { GeoKind, GroundShape, MaterialKind, PartSpec } from '../types/topic';

export function createGroundTexture(baseColor: string, shape: GroundShape, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  if (shape === 'water') {
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * size;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(15,65,98,0.10)';
      ctx.lineWidth = 2 + (i % 3);
      ctx.beginPath();
      for (let x = 0; x <= size; x += 24) {
        const wave = Math.sin((x / size) * Math.PI * 4 + i * 0.8) * 5;
        if (x === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
  } else if (shape === 'map') {
    ctx.strokeStyle = 'rgba(72, 92, 58, 0.08)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    for (let i = 0; i < 650; i++) {
      const x = (i * 197) % size;
      const y = (i * 313) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(55,70,40,0.06)';
      ctx.fillRect(x, y, 6, 6);
    }
  } else {
    ctx.strokeStyle = 'rgba(60, 50, 38, 0.065)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    for (let i = 0; i < 500; i++) {
      const x = (i * 139) % size;
      const y = (i * 271) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(30,25,20,0.04)';
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(shape === 'round' ? 2 : 3, shape === 'round' ? 2 : 3);
  tex.anisotropy = Math.min(maxAnisotropy || 1, 8);
  return tex;
}

/**
 * Generates subtle grayscale procedural textures multiplied with material.color
 * so wood, water, stone, brushed metal, and foliage read like handcrafted diorama pieces.
 */
export function createMaterialTexture(
  material: MaterialKind,
  maxAnisotropy: number,
): THREE.CanvasTexture | null {
  if (material === 'sun_fire') return null;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // White neutral base so multiplied THREE.Color keeps its exact semantic hue
  ctx.fillStyle = '#f8f8f8';
  ctx.fillRect(0, 0, size, size);

  switch (material) {
    case 'wood': {
      for (let i = 0; i < 42; i++) {
        const y = (i / 42) * size;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(110, 72, 42, 0.22)' : 'rgba(155, 118, 82, 0.12)';
        ctx.lineWidth = 1.5 + (i % 4);
        ctx.beginPath();
        for (let x = 0; x <= size; x += 16) {
          const offset = Math.sin((x / size) * Math.PI * 2 + i * 0.55) * 4;
          if (x === 0) ctx.moveTo(x, y + offset);
          else ctx.lineTo(x, y + offset);
        }
        ctx.stroke();
      }
      break;
    }
    case 'water': {
      for (let i = 0; i < 28; i++) {
        const y = (i / 28) * size;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.42)' : 'rgba(30, 100, 150, 0.14)';
        ctx.lineWidth = 2 + (i % 2);
        ctx.beginPath();
        for (let x = 0; x <= size; x += 16) {
          const wave = Math.sin((x / size) * Math.PI * 4 + i * 0.9) * 3.5;
          if (x === 0) ctx.moveTo(x, y + wave);
          else ctx.lineTo(x, y + wave);
        }
        ctx.stroke();
      }
      break;
    }
    case 'metal': {
      for (let y = 0; y < size; y += 2) {
        const alpha = 0.03 + (((y * 37) % 10) / 100);
        ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(30,38,48,${alpha})`;
        ctx.fillRect(0, y, size, 1);
      }
      break;
    }
    case 'ceramic_stone': {
      for (let i = 0; i < 900; i++) {
        const x = (i * 173) % size;
        const y = (i * 251) % size;
        const r = 1 + (i % 3);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(90, 82, 72, 0.11)' : 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(x, y, r, r);
      }
      break;
    }
    case 'leaf_fresh':
    case 'leaf_dry': {
      for (let i = 0; i < 360; i++) {
        const x = (i * 197) % size;
        const y = (i * 293) % size;
        const rad = 4 + (i % 9);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.12)' : 'rgba(40, 62, 20, 0.14)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'tea_ripe': {
      for (let i = 0; i < 650; i++) {
        const x = (i * 149) % size;
        const y = (i * 229) % size;
        const rad = 2 + (i % 4);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(65, 32, 16, 0.16)' : 'rgba(220, 190, 160, 0.11)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'paper_pack': {
      for (let i = 0; i < 420; i++) {
        const x = (i * 131) % size;
        const y = (i * 311) % size;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 108, 92, 0.06)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(x, y, 2, 2);
      }
      break;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(material === 'wood' ? 1.5 : 2, material === 'wood' ? 1.5 : 2);
  tex.anisotropy = Math.min(maxAnisotropy || 1, 4);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(24, 18, 12, 0.34)');
  grad.addColorStop(0.55, 'rgba(24, 18, 12, 0.14)');
  grad.addColorStop(1, 'rgba(24, 18, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function buildRoundedBoxGeometry(): THREE.BufferGeometry {
  const w = 0.84;
  const h = 0.84;
  const r = 0.12;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.84,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  });
  geo.center();
  return geo;
}

function buildGearGeometry(teeth = 10): THREE.BufferGeometry {
  const outerR = 0.5;
  const innerR = 0.37;
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.78;
    const pts: Array<[number, number]> = [
      [Math.cos(a0) * innerR, Math.sin(a0) * innerR],
      [Math.cos(a1) * innerR, Math.sin(a1) * innerR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * outerR, Math.sin(a3) * outerR],
      [Math.cos(a4) * innerR, Math.sin(a4) * innerR],
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    else shape.lineTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) {
      shape.lineTo(pts[k][0], pts[k][1]);
    }
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.14, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  geo.center();
  return geo;
}

function buildDropletGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -0.5),
    new THREE.Vector2(0.28, -0.44),
    new THREE.Vector2(0.42, -0.22),
    new THREE.Vector2(0.36, 0.05),
    new THREE.Vector2(0.16, 0.34),
    new THREE.Vector2(0.01, 0.5),
  ];
  return new THREE.LatheGeometry(pts, 20);
}

export function createPartGeometry(geo: GeoKind): THREE.BufferGeometry {
  switch (geo) {
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1);
    case 'rounded_box':
      return buildRoundedBoxGeometry();
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    case 'tapered_cylinder':
      return new THREE.CylinderGeometry(0.28, 0.5, 1, 24);
    case 'glass_container':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 28);
    case 'sphere':
    case 'ellipsoid':
      return new THREE.SphereGeometry(0.5, 24, 18);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.5, 1, 8, 18);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 22);
    case 'torus':
      return new THREE.TorusGeometry(0.4, 0.12, 12, 28);
    case 'ring':
      return new THREE.TorusGeometry(0.48, 0.06, 10, 32);
    case 'octahedron':
      return new THREE.OctahedronGeometry(0.5, 0);
    case 'dome':
      return new THREE.SphereGeometry(0.5, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    case 'prism':
      return new THREE.CylinderGeometry(0, 0.72, 1, 4).rotateY(Math.PI / 4);
    case 'gear':
      return buildGearGeometry(10);
    case 'droplet':
      return buildDropletGeometry();
    case 'steam_puff':
      return new THREE.SphereGeometry(0.32, 16, 12);
    case 'curved_tube': {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.5, -0.2, 0),
        new THREE.Vector3(-0.2, 0.25, 0),
        new THREE.Vector3(0.25, 0.25, 0),
        new THREE.Vector3(0.5, -0.2, 0),
      ]);
      return new THREE.TubeGeometry(curve, 20, 0.12, 10, false);
    }
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

/**
 * Builds parametric per-part geometry for tapered_cylinder (custom topR/bottomR)
 * or curved_tube (custom CatmullRom points array). Caller must dispose via disposableBag.
 */
export function createParametricGeometry(part: PartSpec): THREE.BufferGeometry | null {
  if (part.geo === 'tapered_cylinder' && (part.topR !== undefined || part.bottomR !== undefined)) {
    const top = Math.max(0.02, part.topR ?? 0.28);
    const bot = Math.max(0.02, part.bottomR ?? 0.5);
    return new THREE.CylinderGeometry(top, bot, 1, 24);
  }
  if (part.geo === 'curved_tube' && part.points && part.points.length >= 2) {
    const vectors = part.points.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2]));
    const curve = new THREE.CatmullRomCurve3(vectors);
    return new THREE.TubeGeometry(curve, Math.max(16, vectors.length * 8), 0.1, 10, false);
  }
  return null;
}

export function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}
