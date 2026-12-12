import {
  PLATFORM_SETS,
  getPlatformSetPreviewDataUrl,
  resolvePlatformSetIdFromRef,
} from './platformSets';

export interface TileNeighbors {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
  topLeft?: boolean;
  topRight?: boolean;
  bottomLeft?: boolean;
  bottomRight?: boolean;
}

const MODULAR_TILE_KEYS = new Set([
  'grass',
  'forest-grass-top',
  'dirt',
  'forest-dirt-fill',
  'stone',
  'ice',
  'wood',
  'sand',
  'asphalt',
  'cloud',
  'cloud-short',
  'cloud-long',
  'cloud-puff',
  'cloud-moving',
  'coral',
  'neon',
  'plat-small',
  'plat-medium',
  'plat-long',
  'plat-steps',
  'plat-floating',
]);

export function normalizeModularTileKey(ref: string): string | null {
  if (!ref || !ref.startsWith('preset:tile:')) return null;
  const setId = resolvePlatformSetIdFromRef(ref);
  if (setId) return `set:${setId}`;
  const raw = ref.slice('preset:tile:'.length);
  if (!MODULAR_TILE_KEYS.has(raw)) return null;
  if (raw === 'forest-grass-top') return 'grass';
  if (raw === 'forest-dirt-fill') return 'dirt';
  return raw;
}

export function isModularTileRef(ref: string): boolean {
  return normalizeModularTileKey(ref) !== null;
}

export function isCloudTileRef(ref: string): boolean {
  if (!ref || !ref.startsWith('preset:tile:')) return false;
  const raw = ref.slice('preset:tile:'.length);
  return (
    raw === 'set:cloud' ||
    raw === 'cloud' ||
    raw === 'cloud-short' ||
    raw === 'cloud-long' ||
    raw === 'cloud-puff' ||
    raw === 'cloud-moving'
  );
}

export function isMovingCloudTileRef(ref: string): boolean {
  return ref === 'preset:tile:cloud-moving';
}

function traceCloudTopEdge(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  topY: number,
  w: number,
  colIdx: number,
  hasLeft: boolean,
  hasRight: boolean,
  hasTop: boolean,
) {
  if (hasTop) {
    ctx.lineTo(x1, topY);
    return;
  }
  const span = Math.max(4, x1 - x0);
  const midX = (x0 + x1) * 0.5;
  const puffAmp = Math.max(2.5, Math.min(6, w * 0.11));
  if (!hasLeft && !hasRight && typeof ctx.bezierCurveTo === 'function') {
    // Standalone 1-cell puffy cloud: soft double crest
    ctx.bezierCurveTo(
      x0 + span * 0.22,
      topY - puffAmp * 1.15,
      midX - span * 0.08,
      topY - puffAmp * 1.25,
      midX,
      topY - puffAmp * 0.45,
    );
    ctx.bezierCurveTo(
      midX + span * 0.1,
      topY - puffAmp * 1.05,
      x1 - span * 0.2,
      topY - puffAmp * 0.9,
      x1,
      topY,
    );
  } else if (typeof ctx.quadraticCurveTo === 'function') {
    const crestLift = colIdx % 2 === 0 ? puffAmp * 1.15 : puffAmp * 0.65;
    ctx.quadraticCurveTo(midX, topY - crestLift, x1, topY);
  } else {
    ctx.lineTo(x1, topY);
  }
}

function drawCloudTileCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  raw: string,
  hasTop: boolean,
  hasBottom: boolean,
  hasLeft: boolean,
  hasRight: boolean,
  drawMovingBadge: boolean,
  colHint?: number,
) {
  const overlap = 0.9;
  const edgeY = y + (hasTop ? -overlap : 1.5);
  const seamBottomY = y + (hasBottom ? h + overlap : h * 0.85);
  const padL = hasLeft ? -overlap : Math.max(1.5, w * 0.04);
  const padR = hasRight ? -overlap : Math.max(1.5, w * 0.04);
  const leftX = x + padL;
  const rightX = x + w - padR;
  const crestStartX = hasLeft || hasTop ? leftX : leftX + Math.min(w * 0.08, 4);
  const crestEndX = hasRight || hasTop ? rightX : rightX - Math.min(w * 0.08, 4);
  const botStartX = hasRight || hasBottom ? rightX : rightX - Math.min(w * 0.08, 4);
  const botEndX = hasLeft || hasBottom ? leftX : leftX + Math.min(w * 0.08, 4);
  const midX = (crestStartX + crestEndX) * 0.5;
  const sideY = y + h * 0.48;
  const colIdx = typeof colHint === 'number' ? Math.abs(Math.round(colHint)) : Math.abs(Math.round(x / Math.max(1, w)));
  const botAmp = Math.max(3, Math.min(7, h * 0.14));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(crestStartX, edgeY);

  // 1. Top edge
  traceCloudTopEdge(ctx, crestStartX, crestEndX, edgeY, w, colIdx, hasLeft, hasRight, hasTop);

  // 2. Right edge
  if (!hasRight && typeof ctx.bezierCurveTo === 'function') {
    const rTopCtrlX = hasTop ? rightX : rightX + w * 0.04;
    const rBotCtrlX = hasBottom ? rightX : rightX - w * 0.02;
    ctx.bezierCurveTo(
      rTopCtrlX,
      edgeY,
      rightX + w * 0.08,
      sideY - h * 0.12,
      rightX + w * 0.04,
      sideY,
    );
    ctx.bezierCurveTo(
      rightX + w * 0.06,
      sideY + h * 0.2,
      rBotCtrlX,
      seamBottomY,
      botStartX,
      seamBottomY,
    );
  } else {
    ctx.lineTo(botStartX, seamBottomY);
  }

  // 3. Bottom edge
  if (!hasBottom && typeof ctx.bezierCurveTo === 'function') {
    const bSpan = botStartX - botEndX;
    const dipA = seamBottomY + (colIdx % 2 === 0 ? botAmp * 1.15 : botAmp * 0.85);
    ctx.bezierCurveTo(
      botStartX - bSpan * 0.22,
      dipA,
      midX + bSpan * 0.16,
      dipA,
      midX,
      seamBottomY + botAmp * 0.22,
    );
    ctx.bezierCurveTo(
      midX - bSpan * 0.16,
      dipA,
      botEndX + bSpan * 0.22,
      dipA,
      botEndX,
      seamBottomY,
    );
  } else {
    ctx.lineTo(botEndX, seamBottomY);
  }

  // 4. Left edge
  if (!hasLeft && typeof ctx.bezierCurveTo === 'function') {
    const lBotCtrlX = hasBottom ? leftX : leftX - w * 0.02;
    const lTopCtrlX = hasTop ? leftX : leftX - w * 0.04;
    ctx.bezierCurveTo(
      lBotCtrlX,
      seamBottomY,
      leftX - w * 0.06,
      sideY + h * 0.2,
      leftX - w * 0.04,
      sideY,
    );
    ctx.bezierCurveTo(
      leftX - w * 0.08,
      sideY - h * 0.12,
      lTopCtrlX,
      edgeY,
      crestStartX,
      edgeY,
    );
  } else {
    ctx.lineTo(crestStartX, edgeY);
  }
  ctx.closePath();

  if (typeof ctx.createLinearGradient === 'function') {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, hasTop ? '#E6F4FE' : '#FFFFFF');
    grad.addColorStop(0.5, '#ECF7FF');
    grad.addColorStop(1, hasBottom ? '#E6F4FE' : '#BCE1F8');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#E6F4FE';
  }
  ctx.fill();

  // Inner soft volumetric cloud highlights (clipped to cloud body so no square seams)
  if (typeof ctx.arc === 'function') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(x + w * 0.34, y + h * 0.42, Math.max(4, w * 0.17), 0, Math.PI * 2);
    ctx.arc(x + w * 0.66, y + h * 0.46, Math.max(4, w * 0.15), 0, Math.PI * 2);
    ctx.fill();
  }

  // Stroke ONLY exposed outer edges (never internal shared boundaries)
  ctx.strokeStyle = '#7DB4DC';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (!hasTop) {
    ctx.beginPath();
    ctx.moveTo(crestStartX, edgeY);
    traceCloudTopEdge(ctx, crestStartX, crestEndX, edgeY, w, colIdx, hasLeft, hasRight, false);
    ctx.stroke();

    // Soft bright top rim highlight following organic contour
    if (typeof ctx.quadraticCurveTo === 'function') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = Math.max(2, h * 0.08);
      ctx.beginPath();
      ctx.moveTo(crestStartX + (hasLeft ? 0 : 2), edgeY + 2);
      traceCloudTopEdge(
        ctx,
        crestStartX + (hasLeft ? 0 : 2),
        crestEndX - (hasRight ? 0 : 2),
        edgeY + 2,
        w,
        colIdx,
        hasLeft,
        hasRight,
        false,
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  if (!hasRight && typeof ctx.bezierCurveTo === 'function') {
    const rsTopCtrlX = hasTop ? rightX : rightX + w * 0.04;
    const rsBotCtrlX = hasBottom ? rightX : rightX - w * 0.02;
    ctx.beginPath();
    ctx.moveTo(crestEndX, edgeY);
    ctx.bezierCurveTo(
      rsTopCtrlX,
      edgeY,
      rightX + w * 0.08,
      sideY - h * 0.12,
      rightX + w * 0.04,
      sideY,
    );
    ctx.bezierCurveTo(
      rightX + w * 0.06,
      sideY + h * 0.2,
      rsBotCtrlX,
      seamBottomY,
      botStartX,
      seamBottomY,
    );
    ctx.stroke();
  }

  if (!hasBottom && typeof ctx.bezierCurveTo === 'function') {
    const bSpan = botStartX - botEndX;
    const dipA = seamBottomY + (colIdx % 2 === 0 ? botAmp * 1.15 : botAmp * 0.85);
    ctx.beginPath();
    ctx.moveTo(botStartX, seamBottomY);
    ctx.bezierCurveTo(
      botStartX - bSpan * 0.22,
      dipA,
      midX + bSpan * 0.16,
      dipA,
      midX,
      seamBottomY + botAmp * 0.22,
    );
    ctx.bezierCurveTo(
      midX - bSpan * 0.16,
      dipA,
      botEndX + bSpan * 0.22,
      dipA,
      botEndX,
      seamBottomY,
    );
    ctx.stroke();
  }

  if (!hasLeft && typeof ctx.bezierCurveTo === 'function') {
    const lsBotCtrlX = hasBottom ? leftX : leftX - w * 0.02;
    const lsTopCtrlX = hasTop ? leftX : leftX - w * 0.04;
    ctx.beginPath();
    ctx.moveTo(botEndX, seamBottomY);
    ctx.bezierCurveTo(
      lsBotCtrlX,
      seamBottomY,
      leftX - w * 0.06,
      sideY + h * 0.2,
      leftX - w * 0.04,
      sideY,
    );
    ctx.bezierCurveTo(
      leftX - w * 0.08,
      sideY - h * 0.12,
      lsTopCtrlX,
      edgeY,
      crestStartX,
      edgeY,
    );
    ctx.stroke();
  }

  if (drawMovingBadge && raw === 'cloud-moving') {
    ctx.fillStyle = '#0284C7';
    ctx.font = `900 ${Math.max(10, Math.round(h * 0.3))}px Onest, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↕', x + w * 0.5, y + h * 0.56);
  }

  ctx.restore();
}

/**
 * Draws a flat-top 2D side-view modular tile that seamlessly fuses with neighboring solid tiles
 * and renders distinct theme silhouettes (organic clouds, slim wood bridges, chamfered neon/stone,
 * faceted icicles, scalloped grass & coral) while keeping walkable surface flush at `y`.
 */
export function drawModularTileCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ref: string,
  neighbors: TileNeighbors = { top: false, bottom: false, left: false, right: false },
  options?: { drawMovingBadge?: boolean; colHint?: number },
): boolean {
  const key = normalizeModularTileKey(ref);
  if (!key) return false;

  const raw = ref.slice('preset:tile:'.length);
  const setId = key.startsWith('set:')
    ? key.slice(4)
    : resolvePlatformSetIdFromRef(ref) ?? 'grass-dirt';
  const meta = PLATFORM_SETS.find((s) => s.id === setId) ?? PLATFORM_SETS[0];
  const pal = meta.palette;
  const rw = w + 0.6;
  const rh = h + 0.6;
  const hasTop = Boolean(neighbors.top) || raw === 'dirt' || raw === 'forest-dirt-fill';
  const hasBottom = Boolean(neighbors.bottom);
  const hasLeft = Boolean(neighbors.left);
  const hasRight = Boolean(neighbors.right);

  if (setId === 'cloud') {
    drawCloudTileCell(
      ctx,
      x,
      y,
      w,
      h,
      raw,
      hasTop,
      hasBottom,
      hasLeft,
      hasRight,
      options?.drawMovingBadge !== false,
      options?.colHint,
    );
    return true;
  }

  // Distinct platform silhouette geometry per theme while keeping walkable top at y
  const isSlimDeck =
    !hasTop &&
    !hasBottom &&
    (setId === 'wood-bridge' || setId === 'neon' || setId === 'asphalt' || raw === 'plat-long' || raw === 'plat-medium');
  const bodyH = isSlimDeck
    ? Math.round(h * (setId === 'wood-bridge' ? 0.68 : setId === 'neon' ? 0.72 : 0.76))
    : setId === 'ice' && !hasBottom
      ? Math.round(h * 0.84)
      : rh;

  const chamf =
    setId === 'stone' || setId === 'neon' || setId === 'ice'
      ? Math.max(3, Math.round(Math.min(w, h) * 0.14))
      : 0;
  const r = Math.min(
    setId === 'grass-dirt' || setId === 'sand' || setId === 'underwater-coral' ? 8 : pal.r,
    Math.max(2, Math.round(Math.min(w, h) * 0.16)),
  );
  const rTL = !hasTop && !hasLeft ? r : 0;
  const rTR = !hasTop && !hasRight ? r : 0;
  const rBR = !hasBottom && !hasRight ? r : 0;
  const rBL = !hasBottom && !hasLeft ? r : 0;

  ctx.save();

  const useFancyClip =
    !hasBottom &&
    typeof ctx.quadraticCurveTo === 'function' &&
    typeof ctx.clip === 'function';

  if (useFancyClip) {
    ctx.beginPath();
    if (chamf > 0) {
      const cTL = !hasTop && !hasLeft ? chamf : 0;
      const cTR = !hasTop && !hasRight ? chamf : 0;
      const cBR = !hasBottom && !hasRight ? chamf : 0;
      const cBL = !hasBottom && !hasLeft ? chamf : 0;
      ctx.moveTo(x + cTL, y);
      ctx.lineTo(x + rw - cTR, y);
      if (cTR > 0) ctx.lineTo(x + rw, y + cTR);
      ctx.lineTo(x + rw, y + bodyH - cBR);
      if (cBR > 0) ctx.lineTo(x + rw - cBR, y + bodyH);
      ctx.lineTo(x + cBL, y + bodyH);
      if (cBL > 0) ctx.lineTo(x, y + bodyH - cBL);
      ctx.lineTo(x, y + cTL);
      if (cTL > 0) ctx.lineTo(x + cTL, y);
    } else {
      ctx.moveTo(x + rTL, y);
      ctx.lineTo(x + rw - rTR, y);
      if (rTR > 0) ctx.quadraticCurveTo(x + rw, y, x + rw, y + rTR);
      else ctx.lineTo(x + rw, y);
      ctx.lineTo(x + rw, y + bodyH - rBR);
      if (rBR > 0) ctx.quadraticCurveTo(x + rw, y + bodyH, x + rw - rBR, y + bodyH);
      else ctx.lineTo(x + rw, y + bodyH);
      if (setId === 'underwater-coral' && !hasBottom && typeof ctx.quadraticCurveTo === 'function') {
        ctx.quadraticCurveTo(x + rw * 0.72, y + bodyH + 4, x + rw * 0.5, y + bodyH - 1);
        ctx.quadraticCurveTo(x + rw * 0.25, y + bodyH + 4, x + rBL, y + bodyH);
      } else {
        ctx.lineTo(x + rBL, y + bodyH);
      }
      if (rBL > 0) ctx.quadraticCurveTo(x, y + bodyH, x, y + bodyH - rBL);
      else ctx.lineTo(x, y + bodyH);
      ctx.lineTo(x, y + rTL);
      if (rTL > 0) ctx.quadraticCurveTo(x, y, x + rTL, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
  }

  // Main solid fill (also satisfies headless mockCtx unit test bounds when hasBottom is true)
  ctx.fillStyle = pal.body;
  ctx.fillRect(x, y, rw, bodyH);

  // Theme interior texture & architectural details
  if (setId === 'grass-dirt') {
    ctx.fillStyle = pal.dark;
    ctx.fillRect(x + w * 0.14, y + bodyH * 0.48, Math.max(2, w * 0.18), Math.max(2, bodyH * 0.1));
    ctx.fillRect(x + w * 0.62, y + bodyH * 0.7, Math.max(2, w * 0.2), Math.max(2, bodyH * 0.11));
    ctx.fillStyle = pal.light;
    ctx.fillRect(x + w * 0.36, y + bodyH * 0.56, Math.max(2, w * 0.14), Math.max(2, bodyH * 0.08));
  } else if (setId === 'sand') {
    ctx.fillStyle = pal.dark;
    ctx.fillRect(x, y + bodyH * 0.44, rw, Math.max(2, bodyH * 0.14));
    ctx.fillStyle = pal.light;
    ctx.fillRect(x + w * 0.12, y + bodyH * 0.66, w * 0.52, Math.max(2, bodyH * 0.12));
  } else if (setId === 'stone') {
    ctx.fillStyle = pal.light;
    ctx.fillRect(x + 2, y + bodyH * 0.28, w * 0.43, bodyH * 0.26);
    ctx.fillRect(x + w * 0.12, y + bodyH * 0.62, w * 0.5, bodyH * 0.25);
    ctx.fillStyle = pal.dark;
    ctx.fillRect(x + w * 0.51, y + bodyH * 0.28, w * 0.43, bodyH * 0.26);
    ctx.fillRect(x + w * 0.66, y + bodyH * 0.62, w * 0.28, bodyH * 0.25);
  } else if (setId === 'wood-bridge') {
    ctx.fillStyle = pal.light;
    ctx.fillRect(x, y + bodyH * 0.26, rw, Math.max(2, bodyH * 0.22));
    ctx.fillStyle = pal.dark;
    ctx.fillRect(x, y + bodyH * 0.56, rw, Math.max(2, bodyH * 0.1));
    ctx.fillRect(x + w * 0.33, y + 2, Math.max(1.5, w * 0.04), bodyH - 4);
    ctx.fillRect(x + w * 0.67, y + 2, Math.max(1.5, w * 0.04), bodyH - 4);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x + w * 0.12, y + bodyH * 0.36, 3, 3);
    ctx.fillRect(x + w * 0.82, y + bodyH * 0.36, 3, 3);
  } else if (setId === 'asphalt') {
    ctx.fillStyle = pal.dark;
    ctx.fillRect(x + w * 0.1, y + bodyH * 0.36, w * 0.8, bodyH * 0.44);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x + w * 0.14, y + bodyH * 0.48, w * 0.26, Math.max(2, bodyH * 0.1));
    ctx.fillRect(x + w * 0.6, y + bodyH * 0.48, w * 0.26, Math.max(2, bodyH * 0.1));
  } else if (setId === 'underwater-coral') {
    if (typeof ctx.arc === 'function') {
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(x + w * 0.26, y + bodyH * 0.56, Math.max(2, w * 0.09), 0, Math.PI * 2);
      ctx.arc(x + w * 0.72, y + bodyH * 0.68, Math.max(2, w * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.light;
    ctx.fillRect(x + w * 0.4, y + bodyH * 0.42, w * 0.24, Math.max(3, bodyH * 0.12));
  } else if (setId === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, y + bodyH * 0.24);
    ctx.lineTo(x + w * 0.42, y + bodyH * 0.24);
    ctx.lineTo(x + w * 0.28, y + bodyH * 0.82);
    ctx.lineTo(x + w * 0.1, y + bodyH * 0.82);
    ctx.closePath();
    ctx.fill();
  } else if (setId === 'neon') {
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x + w * 0.12, y + bodyH * 0.48, w * 0.76, Math.max(2, bodyH * 0.09));
    ctx.fillStyle = pal.edge;
    ctx.fillRect(x + w * 0.22, y + bodyH * 0.74, w * 0.56, Math.max(2, bodyH * 0.08));
  }

  // Flush walkable top crust at y with theme-specific overhang tufts
  if (!hasTop) {
    const capH = Math.max(6, Math.round(h * pal.capRatio));
    ctx.fillStyle = pal.cap;
    ctx.fillRect(x, y, rw, capH);
    ctx.fillStyle = pal.hi;
    ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
    ctx.fillStyle = pal.shade;
    ctx.fillRect(x, y + capH - 2, rw, 2);

    if (setId === 'grass-dirt' || setId === 'underwater-coral') {
      ctx.fillStyle = pal.cap;
      if (typeof ctx.quadraticCurveTo === 'function') {
        ctx.beginPath();
        ctx.moveTo(x, y + capH - 1);
        ctx.quadraticCurveTo(x + w * 0.16, y + capH + h * 0.12, x + w * 0.34, y + capH - 1);
        ctx.quadraticCurveTo(x + w * 0.5, y + capH + h * 0.08, x + w * 0.64, y + capH - 1);
        ctx.quadraticCurveTo(x + w * 0.82, y + capH + h * 0.14, x + rw, y + capH - 1);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(x + w * 0.1, y + capH - 1, Math.max(2, w * 0.2), Math.max(2, h * 0.08));
        ctx.fillRect(x + w * 0.56, y + capH - 1, Math.max(2, w * 0.26), Math.max(2, h * 0.09));
      }
    }
  }

  if (!hasLeft) {
    ctx.fillStyle = pal.edge;
    ctx.fillRect(x, y, Math.max(2, w * 0.06), bodyH);
  }
  if (!hasRight) {
    ctx.fillStyle = pal.edge;
    ctx.fillRect(x + w - Math.max(2, w * 0.06), y, Math.max(2, w * 0.06), bodyH);
  }
  if (!hasBottom) {
    ctx.fillStyle = pal.bottom;
    ctx.fillRect(x, y + bodyH - Math.max(3, h * 0.08), rw, Math.max(3, h * 0.08));
  }

  ctx.restore();

  // Exterior silhouette ornaments drawn OUTSIDE clip along !hasBottom
  if (!hasBottom) {
    if (setId === 'ice') {
      ctx.save();
      ctx.fillStyle = pal.light;
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 1;
      const baseIcicleY = y + bodyH - 1;
      const teeth = [
        [0.14, 0.24, 0.34, 0.99],
        [0.44, 0.54, 0.64, 0.96],
        [0.72, 0.82, 0.9, 0.99],
      ];
      for (const [a, m, b, tipRatio] of teeth) {
        ctx.beginPath();
        ctx.moveTo(x + w * a, baseIcicleY);
        ctx.lineTo(x + w * m, y + h * tipRatio);
        ctx.lineTo(x + w * b, baseIcicleY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (setId === 'neon') {
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(x + w * 0.18, y + bodyH, w * 0.22, Math.max(3, h * 0.09));
      ctx.fillRect(x + w * 0.6, y + bodyH, w * 0.22, Math.max(3, h * 0.09));
      ctx.restore();
    } else if (setId === 'wood-bridge' && isSlimDeck) {
      ctx.save();
      ctx.fillStyle = pal.edge;
      ctx.fillRect(x + w * 0.14, y + bodyH, w * 0.72, Math.max(2, h * 0.07));
      ctx.restore();
    }
  }

  return true;
}

const modularThumbCache = new Map<string, string>();

export function getModularTileThumbDataUrl(ref: string): string {
  if (!ref || !ref.startsWith('preset:tile:')) return '';
  const raw = ref.slice('preset:tile:'.length);
  if (
    raw === 'cloud-moving' ||
    raw === 'cloud-short' ||
    raw === 'cloud-long' ||
    raw === 'cloud-puff'
  ) {
    return getPlatformSetPreviewDataUrl(raw);
  }
  const setId = resolvePlatformSetIdFromRef(ref);
  if (setId) {
    return getPlatformSetPreviewDataUrl(setId);
  }
  const key = normalizeModularTileKey(ref);
  if (!key) return '';
  const cached = modularThumbCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  try {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    drawModularTileCell(ctx, 0, 0, size, size, ref, {
      top: false,
      bottom: false,
      left: false,
      right: false,
    });
    const url = canvas.toDataURL('image/png');
    modularThumbCache.set(key, url);
    return url;
  } catch {
    return '';
  }
}
