import * as THREE from 'three';
import type { MapLabelSpec } from '../types/topic';
import type { DisposableBag } from './mapProps';

export interface FloorTextLayout {
  planeWidth: number;
  planeHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  rotated: boolean;
  lines: string[];
  fontPx: number;
  isEntrance: boolean;
  isCompactLandmark: boolean;
}

export interface FloorOverlapBox {
  x: number;
  z: number;
  spanX: number;
  spanZ: number;
}

export interface ResolvedFloorPlacement {
  x: number;
  z: number;
  scale: number;
}

/**
 * Splits an architectural room/area label into 1-3 balanced lines so long titles
 * (e.g. "Car park: staff & public") wrap cleanly inside compact footprints.
 */
export function wrapFloorLabelLines(text: string, maxCharsPerLine: number): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return [''];
  const limit = Math.max(6, Math.floor(maxCharsPerLine));

  // Prefer natural break right after ":" when full text exceeds limit (e.g. "Car park: staff & public")
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 0 && colonIdx < clean.length - 2 && clean.length > limit) {
    const head = clean.slice(0, colonIdx + 1).trim();
    const tail = clean.slice(colonIdx + 1).trim();
    const tailLines = tail.length <= limit ? [tail] : wrapFloorLabelLines(tail, limit);
    const combined = [head, ...tailLines];
    if (combined.length <= 3) return combined;
  }

  const words = clean.split(' ');
  if (words.length === 1 || clean.length <= limit) {
    return [clean];
  }

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= limit || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= 3) return lines;
  return [lines[0], lines[1], lines.slice(2).join(' ')];
}

/**
 * Computes undistorted decal plane + canvas dimensions and compact typography (~65-70% of container)
 * for architectural 3D floor/roof decals. Forces vertical rotation when depth > width * 1.25.
 */
export function computeFloorTextLayout(
  label: Pick<MapLabelSpec, 'text' | 'width' | 'depth' | 'rotateVertical'>,
): FloorTextLayout {
  const text = label.text.trim() || 'Area';
  const isEntrance = /\bentrance\b/i.test(text);
  const isCompactLandmark = /\bbus\s*stop\b/i.test(text);

  const fallbackW = isCompactLandmark
    ? 1.45
    : Math.min(4.6, Math.max(1.8, text.length * 0.21 + 0.75));
  const fallbackD = isCompactLandmark ? 0.55 : 1.35;

  let rawW =
    typeof label.width === 'number' && Number.isFinite(label.width) && label.width > 0
      ? label.width
      : fallbackW;
  let rawD =
    typeof label.depth === 'number' && Number.isFinite(label.depth) && label.depth > 0
      ? label.depth
      : fallbackD;

  if (isCompactLandmark) {
    rawW = Math.min(1.6, rawW);
    rawD = Math.min(0.6, rawD);
  }

  // Strictly enforce vertical 90° rotation for North-South corridors, roads, or narrow vertical rooms
  const rotated =
    rawD > rawW * 1.25
      ? true
      : typeof label.rotateVertical === 'boolean'
        ? label.rotateVertical
        : rawD > rawW * 1.15;

  const longAxis = rotated ? Math.max(rawD, rawW) : rawW;
  const shortAxis = rotated ? Math.min(rawD, rawW) : rawD;

  // Keep comfortable interior margin inside walls/curbs
  const minPlaneW = isCompactLandmark ? 0.85 : 1.1;
  const minPlaneH = isCompactLandmark ? 0.44 : 0.68;
  const planeWidth = Math.max(minPlaneW, longAxis * 0.86);
  const planeHeight = Math.max(minPlaneH, shortAxis * 0.84);
  const aspect = Math.min(4.2, Math.max(0.75, planeWidth / planeHeight));

  const canvasWidth = 1024;
  const rawCanvasH = Math.round(canvasWidth / aspect);
  const canvasHeight = Math.min(1024, Math.max(244, rawCanvasH - (rawCanvasH % 2)));

  // Balanced wrapping for multi-word / colon labels
  const maxCharsPerLine = aspect >= 2.2 ? 18 : aspect >= 1.35 ? 14 : 11;
  const lines = wrapFloorLabelLines(text, maxCharsPerLine);

  const longestLen = Math.max(...lines.map((l) => l.length), 4);
  // Target ~65-70% of container box so text stays crisp & compact without touching adjacent areas
  const availW = canvasWidth * 0.68;
  const availH = canvasHeight * (isEntrance ? 0.5 : 0.68);

  const byWidth = Math.floor(availW / (longestLen * 0.57));
  const byHeight = Math.floor(availH / (lines.length * 1.2));
  const maxFont = lines.length === 1 ? 132 : 96;
  const fontPx = Math.max(30, Math.min(maxFont, Math.min(byWidth, byHeight)));

  return {
    planeWidth,
    planeHeight,
    canvasWidth,
    canvasHeight,
    rotated,
    lines,
    fontPx,
    isEntrance,
    isCompactLandmark,
  };
}

/**
 * Resolves 2D overlaps in the horizontal (x, z) plane among floor decals by shrinking (0.85x)
 * and/or nudging colliding labels apart while keeping them anchored close to their target room/road.
 */
export function resolveFloorLabelOverlaps(
  boxes: FloorOverlapBox[],
  gap = 0.14,
): ResolvedFloorPlacement[] {
  const placed: Array<{ x: number; z: number; spanX: number; spanZ: number; scale: number }> = [];

  const overlapsAny = (tx: number, tz: number, sx: number, sz: number) => {
    const hw = (sx + gap) * 0.5;
    const hd = (sz + gap) * 0.5;
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      const phw = (p.spanX * p.scale + gap) * 0.5;
      const phd = (p.spanZ * p.scale + gap) * 0.5;
      if (Math.abs(tx - p.x) < hw + phw && Math.abs(tz - p.z) < hd + phd) {
        return p;
      }
    }
    return null;
  };

  return boxes.map((box) => {
    let cx = box.x;
    let cz = box.z;
    let scale = 1.0;

    const firstHit = overlapsAny(cx, cz, box.spanX, box.spanZ);
    if (firstHit) {
      // Try compact 15% shrink in place first
      const shrunkSpanX = box.spanX * 0.85;
      const shrunkSpanZ = box.spanZ * 0.85;
      if (!overlapsAny(cx, cz, shrunkSpanX, shrunkSpanZ)) {
        scale = 0.85;
      } else {
        // Compute push vector away from the colliding neighbor + cardinal nudge candidates
        const dx = cx - firstHit.x;
        const dz = cz - firstHit.z;
        const signX = dx >= 0 ? 1 : -1;
        const signZ = dz >= 0 ? 1 : -1;
        const stepX = (box.spanX * 0.85 + firstHit.spanX * firstHit.scale) * 0.42 + gap;
        const stepZ = (box.spanZ * 0.85 + firstHit.spanZ * firstHit.scale) * 0.42 + gap;

        const candidates: Array<{ tx: number; tz: number; sc: number }> = [
          { tx: cx, tz: cz + signZ * stepZ * 0.72, sc: 0.85 },
          { tx: cx + signX * stepX * 0.72, tz: cz, sc: 0.85 },
          { tx: cx, tz: cz - signZ * stepZ * 0.72, sc: 0.85 },
          { tx: cx - signX * stepX * 0.72, tz: cz, sc: 0.85 },
          { tx: cx + signX * stepX * 0.55, tz: cz + signZ * stepZ * 0.55, sc: 0.85 },
          { tx: cx, tz: cz + signZ * (stepZ + 0.45), sc: 0.85 },
          { tx: cx + signX * (stepX + 0.45), tz: cz, sc: 0.85 },
        ];

        const clear = candidates.find(
          (c) => !overlapsAny(c.tx, c.tz, box.spanX * c.sc, box.spanZ * c.sc),
        );
        if (clear) {
          cx = clear.tx;
          cz = clear.tz;
          scale = clear.sc;
        } else {
          // Even if tightly crowded, separate along primary axis away from hit and scale down 15%
          scale = 0.85;
          if (Math.abs(dz) >= Math.abs(dx)) {
            cz += signZ * Math.min(0.95, stepZ * 0.65);
          } else {
            cx += signX * Math.min(0.95, stepX * 0.65);
          }
        }
      }
    }

    placed.push({ x: cx, z: cz, spanX: box.spanX, spanZ: box.spanZ, scale });
    return { x: cx, z: cz, scale };
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Renders crisp architectural floor text directly onto a CanvasTexture with a tight translucent
 * white rounded backdrop so decals stay 100% legible over roofs, roads, vehicles, and grass.
 */
export function createFloorTextMesh(
  labelData: MapLabelSpec,
  stepIndex: number | null,
  maxAnisotropy: number,
  isSelected: boolean,
  disposableBag: DisposableBag,
): THREE.Mesh {
  const layout = computeFloorTextLayout(labelData);

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, layout.canvasWidth, layout.canvasHeight);

    const cx = layout.canvasWidth / 2;
    const cy = layout.canvasHeight / 2;

    const lineHeight = layout.fontPx * 1.18;
    const totalTextH = layout.lines.length * lineHeight;
    const textCenterY = layout.isEntrance ? cy + layout.canvasHeight * 0.09 : cy;
    const startY = textCenterY - totalTextH / 2 + lineHeight / 2;

    ctx.font = `800 ${layout.fontPx}px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    // Measure actual text bounds so the translucent white plate hugs the text cleanly
    let maxLineW = 0;
    for (const line of layout.lines) {
      maxLineW = Math.max(maxLineW, ctx.measureText(line).width);
    }
    const arrowExtraTop = layout.isEntrance ? Math.max(46, layout.fontPx * 0.72) : 0;
    const padX = Math.max(24, layout.fontPx * 0.44);
    const padY = Math.max(16, layout.fontPx * 0.28);

    const boxW = Math.min(layout.canvasWidth - 16, maxLineW + padX * 2);
    const rawBoxTop = textCenterY - totalTextH / 2 - padY - arrowExtraTop;
    const rawBoxBottom = textCenterY + totalTextH / 2 + padY;
    const boxX = cx - boxW / 2;
    const boxY = Math.max(8, rawBoxTop);
    const boxH = Math.min(layout.canvasHeight - boxY - 8, rawBoxBottom - boxY);

    ctx.save();
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.min(34, boxH * 0.34));
    ctx.fillStyle = isSelected ? 'rgba(255, 247, 237, 0.92)' : 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
    ctx.strokeStyle = isSelected ? 'rgba(217, 72, 31, 0.95)' : 'rgba(15, 23, 42, 0.24)';
    ctx.lineWidth = isSelected ? 7 : 3;
    ctx.stroke();
    ctx.restore();

    const haloWidth = Math.max(5, Math.round(layout.fontPx * 0.14));
    const fillHex = isSelected ? '#9a3412' : '#0f172a';

    layout.lines.forEach((line, idx) => {
      const ly = startY + idx * lineHeight;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = haloWidth;
      ctx.strokeText(line, cx, ly);
      ctx.fillStyle = fillHex;
      ctx.fillText(line, cx, ly);
    });

    // Architectural directional entry arrow above "Entrance"
    if (layout.isEntrance) {
      const arrowTipY = Math.max(boxY + 14, textCenterY - totalTextH / 2 - layout.fontPx * 0.56);
      const shaftBottomY = arrowTipY + Math.max(32, layout.fontPx * 0.48);
      const headSpan = Math.max(18, layout.fontPx * 0.28);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const drawEntryArrow = (strokeColor: string, lw: number) => {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(cx, shaftBottomY);
        ctx.lineTo(cx, arrowTipY);
        ctx.moveTo(cx - headSpan, arrowTipY + headSpan);
        ctx.lineTo(cx, arrowTipY);
        ctx.lineTo(cx + headSpan, arrowTipY + headSpan);
        ctx.stroke();
      };

      drawEntryArrow('rgba(255, 255, 255, 0.95)', Math.max(12, Math.round(layout.fontPx * 0.18)));
      drawEntryArrow(fillHex, Math.max(6, Math.round(layout.fontPx * 0.1)));
      ctx.restore();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;

  const geometry = new THREE.PlaneGeometry(layout.planeWidth, layout.planeHeight);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  disposableBag.texs.push(texture);
  disposableBag.geos.push(geometry);
  disposableBag.mats.push(material);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 999;
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(-Math.PI / 2, layout.rotated ? Math.PI / 2 : 0, 0);
  mesh.userData = {
    stepId: labelData.stepId ?? null,
    stepIndex: stepIndex !== null && stepIndex >= 0 ? stepIndex : -1,
    isMapRoomLabel: true,
    changeType: labelData.changeType,
    mapState: labelData.mapState,
  };
  return mesh;
}
