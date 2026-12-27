import type { StepSpec, TopicSpec } from '../types/topic';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2,
): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let lineCount = 0;
  let currY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currY);
      line = words[i];
      currY += lineHeight;
      lineCount += 1;
      if (lineCount >= maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(' ');
        const truncated =
          ctx.measureText(rest).width > maxWidth
            ? `${rest.slice(0, Math.max(0, Math.floor(rest.length * 0.72)))}…`
            : rest;
        ctx.fillText(truncated, x, currY);
        return currY + lineHeight;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currY);
    currY += lineHeight;
  }
  return currY;
}

/**
 * Captures the live WebGL canvas (requires preserveDrawingBuffer: true) and composes
 * a crisp downloadable PNG study flashcard for iPad / GoodNotes review.
 */
export function downloadStudyFlashcard(
  canvas: HTMLCanvasElement,
  topic: TopicSpec,
  step: StepSpec,
  stepIndex: number,
): void {
  const outW = 1280;
  const outH = 960;
  const card = document.createElement('canvas');
  card.width = outW;
  card.height = outH;
  const ctx = card.getContext('2d');
  if (!ctx) return;

  // Warm Studio card background
  ctx.fillStyle = '#f4f2ee';
  ctx.fillRect(0, 0, outW, outH);

  // Header strip
  ctx.fillStyle = '#b83b1a';
  ctx.fillRect(0, 0, outW, 76);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText("K'ielts · Thẻ học Task 1", 44, 47);

  ctx.fillStyle = '#fde6d8';
  ctx.font = '600 20px "Be Vietnam Pro", system-ui, sans-serif';
  const badgeText = `${topic.title}  ·  Bước ${stepIndex + 1}/${topic.steps.length}`;
  const bw = ctx.measureText(badgeText).width;
  ctx.fillText(badgeText, outW - bw - 44, 46);

  // 3D snapshot frame
  const frameX = 44;
  const frameY = 104;
  const frameW = outW - 88;
  const frameH = 540;

  ctx.fillStyle = '#ece7de';
  ctx.strokeStyle = '#d6cec2';
  ctx.lineWidth = 2;
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.strokeRect(frameX, frameY, frameW, frameH);

  // Draw live WebGL canvas preserving aspect ratio (cover-centered cleanly)
  const srcRatio = canvas.width / Math.max(canvas.height, 1);
  const dstRatio = frameW / frameH;
  let sx = 0;
  let sy = 0;
  let sw = canvas.width;
  let sh = canvas.height;
  if (srcRatio > dstRatio) {
    sw = canvas.height * dstRatio;
    sx = (canvas.width - sw) / 2;
  } else {
    sh = canvas.width / dstRatio;
    sy = (canvas.height - sh) / 2;
  }
  ctx.drawImage(canvas, sx, sy, sw, sh, frameX + 2, frameY + 2, frameW - 4, frameH - 4);

  // Bottom vocabulary & diffSummary deck
  const deckY = 670;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e2ddd5';
  ctx.lineWidth = 2;
  ctx.fillRect(frameX, deckY, frameW, 248);
  ctx.strokeRect(frameX, deckY, frameW, 248);

  // Step title
  ctx.fillStyle = '#1e1b18';
  ctx.font = '800 32px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(`${stepIndex + 1}. ${step.label}`, frameX + 28, deckY + 48);

  // Optional diffSummary pill next to title
  if (step.diffSummary) {
    const titleW = ctx.measureText(`${stepIndex + 1}. ${step.label}`).width;
    ctx.font = '700 17px "Be Vietnam Pro", system-ui, sans-serif';
    const pillW = ctx.measureText(step.diffSummary).width + 24;
    const pillX = Math.min(frameX + 44 + titleW, outW - 72 - pillW);
    ctx.fillStyle = '#fdf1ed';
    ctx.fillRect(pillX, deckY + 22, pillW, 32);
    ctx.strokeStyle = '#efd2c9';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, deckY + 22, pillW, 32);
    ctx.fillStyle = '#9e2212';
    ctx.fillText(step.diffSummary, pillX + 12, deckY + 44);
  }

  // Vietnamese gloss
  ctx.fillStyle = '#57534e';
  ctx.font = '500 20px "Be Vietnam Pro", system-ui, sans-serif';
  wrapText(ctx, step.vi, frameX + 28, deckY + 84, frameW - 56, 26, 1);

  // Divider line
  ctx.strokeStyle = '#ece6dd';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(frameX + 28, deckY + 106);
  ctx.lineTo(frameX + frameW - 28, deckY + 106);
  ctx.stroke();

  // Verbs & Synonyms two-column footer
  const colMid = frameX + frameW * 0.48;
  ctx.fillStyle = '#b83b1a';
  ctx.font = '700 16px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText('ĐỘNG TỪ & CẤU TRÚC CỐT LÕI', frameX + 28, deckY + 136);
  ctx.fillStyle = '#1e1b18';
  ctx.font = '600 20px "Be Vietnam Pro", system-ui, sans-serif';
  wrapText(ctx, step.verbs.join('  ·  '), frameX + 28, deckY + 168, frameW * 0.42, 27, 2);

  ctx.fillStyle = '#0f766e';
  ctx.font = '700 16px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText('TỪ ĐỒNG NGHĨA & PARAPHRASE', colMid + 16, deckY + 136);
  ctx.fillStyle = '#1e1b18';
  ctx.font = '500 19px "Be Vietnam Pro", system-ui, sans-serif';
  wrapText(ctx, step.synonyms.slice(0, 3).join('  |  '), colMid + 16, deckY + 168, frameW * 0.46, 27, 2);

  const link = document.createElement('a');
  const slug = `${topic.id}-step-${stepIndex + 1}`.replace(/[^a-z0-9-_]/gi, '-');
  link.download = `k-ielts-card-${slug}.png`;
  link.href = card.toDataURL('image/png');
  link.click();
}
