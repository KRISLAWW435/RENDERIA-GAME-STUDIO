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

/**
 * Draws a flat-top 2D side-view modular tile that seamlessly fuses with neighboring solid tiles
 * (0px gaps horizontally/vertically, flush top surface at `y` so hero feet never float).
 */
export function drawModularTileCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ref: string,
  neighbors: TileNeighbors = { top: false, bottom: false, left: false, right: false },
): boolean {
  const key = normalizeModularTileKey(ref);
  if (!key) return false;

  if (key.startsWith('set:')) {
    const setId = key.slice(4);
    const meta = PLATFORM_SETS.find((s) => s.id === setId);
    if (!meta) return false;
    const pal = meta.palette;
    const raw = ref.slice('preset:tile:'.length);
    const rw = w + 0.6;
    const rh = h + 0.6;
    const hasTop = Boolean(neighbors.top) || raw === 'dirt' || raw === 'forest-dirt-fill';
    const hasBottom = Boolean(neighbors.bottom);
    const hasLeft = Boolean(neighbors.left);
    const hasRight = Boolean(neighbors.right);

    if (setId === 'cloud') {
      const rw = w + 0.6;
      const topY = y;
      const deckH = Math.max(6, Math.round(h * 0.24));
      const padL = hasLeft ? 0 : Math.max(2, w * 0.08);
      const padR = hasRight ? 0 : Math.max(2, w * 0.08);
      const leftX = x + padL;
      const rightX = x + rw - padR;
      const midX = (leftX + rightX) * 0.5;
      const bottomY = y + h * 0.88;

      ctx.save();
      ctx.beginPath();
      if (hasLeft) {
        ctx.moveTo(x, topY + 2);
      } else {
        ctx.moveTo(leftX + w * 0.14, topY + 2);
      }
      ctx.lineTo(hasRight ? x + rw : rightX - w * 0.14, topY + 2);
      if (!hasRight) {
        ctx.quadraticCurveTo(rightX + w * 0.04, topY + 2, rightX, topY + h * 0.36);
        ctx.quadraticCurveTo(rightX + w * 0.02, bottomY, rightX - w * 0.2, bottomY);
      } else {
        ctx.lineTo(x + rw, bottomY);
      }
      if (typeof ctx.bezierCurveTo === 'function') {
        ctx.bezierCurveTo(midX + w * 0.18, bottomY + h * 0.12, midX + w * 0.04, bottomY + h * 0.14, midX, bottomY - h * 0.04);
        ctx.bezierCurveTo(midX - w * 0.08, bottomY + h * 0.14, leftX + w * 0.18, bottomY + h * 0.12, hasLeft ? x : leftX + w * 0.2, bottomY);
      } else {
        ctx.lineTo(hasLeft ? x : leftX + w * 0.2, bottomY);
      }
      if (!hasLeft) {
        ctx.quadraticCurveTo(leftX - w * 0.02, bottomY, leftX, topY + h * 0.36);
        ctx.quadraticCurveTo(leftX - w * 0.04, topY + 2, leftX + w * 0.14, topY + 2);
      } else {
        ctx.lineTo(x, topY + 2);
      }
      ctx.closePath();

      ctx.fillStyle = pal.body;
      ctx.fill();
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Fluffy internal puffs + flat walkable snow-white deck flush near top
      ctx.fillStyle = pal.light;
      ctx.beginPath();
      ctx.arc(x + w * 0.3, y + h * 0.44, Math.max(4, w * 0.2), 0, Math.PI * 2);
      ctx.arc(x + w * 0.68, y + h * 0.46, Math.max(4, w * 0.18), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      const deckLeft = hasLeft ? x : leftX + w * 0.08;
      const deckRight = hasRight ? x + rw : rightX - w * 0.08;
      ctx.fillRect(deckLeft, topY, Math.max(4, deckRight - deckLeft), deckH);
      ctx.fillStyle = pal.shade;
      ctx.fillRect(deckLeft, topY + deckH - 1.5, Math.max(4, deckRight - deckLeft), 1.5);

      if (raw === 'cloud-moving') {
        ctx.fillStyle = '#0284C7';
        ctx.font = `900 ${Math.max(10, Math.round(h * 0.3))}px Onest, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('↕', x + w * 0.5, y + h * 0.62);
      }

      ctx.restore();
      return true;
    }

    const r = Math.min(pal.r, Math.max(2, Math.round(Math.min(w, h) * 0.14)));
    const rTL = !hasTop && !hasLeft ? r : 0;
    const rTR = !hasTop && !hasRight ? r : 0;
    const rBR = !hasBottom && !hasRight ? r : 0;
    const rBL = !hasBottom && !hasLeft ? r : 0;

    ctx.save();
    if (typeof ctx.quadraticCurveTo === 'function') {
      ctx.beginPath();
      ctx.moveTo(x + rTL, y);
      ctx.lineTo(x + rw - rTR, y);
      if (rTR > 0) ctx.quadraticCurveTo(x + rw, y, x + rw, y + rTR);
      else ctx.lineTo(x + rw, y);
      ctx.lineTo(x + rw, y + rh - rBR);
      if (rBR > 0) ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rBR, y + rh);
      else ctx.lineTo(x + rw, y + rh);
      ctx.lineTo(x + rBL, y + rh);
      if (rBL > 0) ctx.quadraticCurveTo(x, y + rh, x, y + rh - rBL);
      else ctx.lineTo(x, y + rh);
      ctx.lineTo(x, y + rTL);
      if (rTL > 0) ctx.quadraticCurveTo(x, y, x + rTL, y);
      else ctx.lineTo(x, y);
      ctx.closePath();
      if (typeof ctx.clip === 'function') ctx.clip();
    }

    ctx.fillStyle = pal.body;
    ctx.fillRect(x, y, rw, rh);

    if (setId === 'grass-dirt' || setId === 'sand') {
      ctx.fillStyle = pal.dark;
      ctx.fillRect(x + w * 0.14, y + h * 0.5, Math.max(2, w * 0.18), Math.max(2, h * 0.09));
      ctx.fillRect(x + w * 0.62, y + h * 0.7, Math.max(2, w * 0.2), Math.max(2, h * 0.1));
      ctx.fillStyle = pal.light;
      ctx.fillRect(x + w * 0.36, y + h * 0.56, Math.max(2, w * 0.14), Math.max(2, h * 0.07));
    } else if (setId === 'stone') {
      ctx.fillStyle = pal.light;
      ctx.fillRect(x + 2, y + h * 0.32, w * 0.42, h * 0.24);
      ctx.fillRect(x + w * 0.12, y + h * 0.64, w * 0.5, h * 0.24);
      ctx.fillStyle = pal.dark;
      ctx.fillRect(x + w * 0.5, y + h * 0.32, w * 0.44, h * 0.24);
    } else if (setId === 'wood-bridge') {
      ctx.fillStyle = pal.dark;
      ctx.fillRect(x, y + h * 0.35, rw, Math.max(2, h * 0.06));
      ctx.fillRect(x, y + h * 0.68, rw, Math.max(2, h * 0.06));
      ctx.fillStyle = pal.accent;
      ctx.fillRect(x + w * 0.14, y + h * 0.2, 3, 3);
      ctx.fillRect(x + w * 0.8, y + h * 0.2, 3, 3);
    } else if (setId === 'asphalt') {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(x + w * 0.16, y + h * 0.48, w * 0.28, Math.max(2, h * 0.07));
      ctx.fillRect(x + w * 0.6, y + h * 0.48, w * 0.24, Math.max(2, h * 0.07));
    } else if (setId === 'cloud') {
      ctx.fillStyle = pal.light;
      ctx.beginPath();
      ctx.arc(x + w * 0.28, y + h * 0.56, w * 0.18, 0, Math.PI * 2);
      ctx.arc(x + w * 0.72, y + h * 0.58, w * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (setId === 'underwater-coral') {
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(x + w * 0.26, y + h * 0.56, Math.max(2, w * 0.08), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.light;
      ctx.fillRect(x + w * 0.42, y + h * 0.44, w * 0.24, Math.max(3, h * 0.1));
    } else if (setId === 'ice') {
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(x + w * 0.16, y + h * 0.26, w * 0.22, h * 0.52);
    } else if (setId === 'neon') {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(x + w * 0.12, y + h * 0.46, w * 0.76, Math.max(2, h * 0.06));
      ctx.fillStyle = pal.edge;
      ctx.fillRect(x + w * 0.2, y + h * 0.7, w * 0.6, Math.max(2, h * 0.05));
    }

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
        ctx.fillRect(x + w * 0.1, y + capH - 1, Math.max(2, w * 0.2), Math.max(2, h * 0.08));
        ctx.fillRect(x + w * 0.56, y + capH - 1, Math.max(2, w * 0.26), Math.max(2, h * 0.09));
      }
    }
    if (!hasLeft) {
      ctx.fillStyle = pal.edge;
      ctx.fillRect(x, y, Math.max(2, w * 0.06), rh);
    }
    if (!hasRight) {
      ctx.fillStyle = pal.edge;
      ctx.fillRect(x + w - Math.max(2, w * 0.06), y, Math.max(2, w * 0.06), rh);
    }
    if (!hasBottom) {
      ctx.fillStyle = pal.bottom;
      ctx.fillRect(x, y + h - Math.max(3, h * 0.08), rw, Math.max(3, h * 0.08));
    }

    ctx.restore();
    return true;
  }

  const rw = w + 0.6;
  const rh = h + 0.6;
  const hasTop = Boolean(neighbors.top);
  const hasBottom = Boolean(neighbors.bottom);
  const hasLeft = Boolean(neighbors.left);
  const hasRight = Boolean(neighbors.right);

  ctx.save();

  if (key === 'grass' || key === 'dirt') {
    // Rich brown soil body
    ctx.fillStyle = '#6D452B';
    ctx.fillRect(x, y, rw, rh);

    // Subtle organic earth strata flecks
    ctx.fillStyle = '#57351F';
    ctx.fillRect(x + w * 0.14, y + h * 0.48, Math.max(2, w * 0.18), Math.max(2, h * 0.1));
    ctx.fillRect(x + w * 0.62, y + h * 0.68, Math.max(2, w * 0.2), Math.max(2, h * 0.11));
    ctx.fillStyle = '#865839';
    ctx.fillRect(x + w * 0.36, y + h * 0.56, Math.max(2, w * 0.14), Math.max(2, h * 0.08));
    ctx.fillRect(x + w * 0.72, y + h * 0.38, Math.max(2, w * 0.12), Math.max(2, h * 0.08));

    if (key === 'grass' && !hasTop) {
      // Crisp side-view green turf cap flush at y
      const grassH = Math.max(6, Math.round(h * 0.25));
      ctx.fillStyle = '#47A83B';
      ctx.fillRect(x, y, rw, grassH);
      // Bright sun highlight along the exact walking line
      ctx.fillStyle = '#73DA53';
      ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
      // Scalloped turf overhang
      ctx.fillStyle = '#3B8E31';
      ctx.fillRect(x + w * 0.08, y + grassH - 1, Math.max(2, w * 0.22), Math.max(2, h * 0.08));
      ctx.fillRect(x + w * 0.54, y + grassH - 1, Math.max(2, w * 0.28), Math.max(2, h * 0.1));
      ctx.fillRect(x + w * 0.86, y + grassH - 1, Math.max(2, w * 0.14), Math.max(2, h * 0.06));
    } else if (key === 'dirt' && !hasTop) {
      ctx.fillStyle = '#8B5D3E';
      ctx.fillRect(x, y, rw, Math.max(3, Math.round(h * 0.14)));
    }

    if (!hasLeft) {
      ctx.fillStyle = 'rgba(32, 18, 10, 0.26)';
      ctx.fillRect(x, y, 2, rh);
    }
    if (!hasRight) {
      ctx.fillStyle = 'rgba(32, 18, 10, 0.26)';
      ctx.fillRect(x + w - 2, y, 2, rh);
    }
    if (!hasBottom) {
      ctx.fillStyle = 'rgba(32, 18, 10, 0.35)';
      ctx.fillRect(x, y + h - 3, rw, 3);
    }
  } else if (key === 'stone' || key === 'plat-steps') {
    ctx.fillStyle = '#505E70';
    ctx.fillRect(x, y, rw, rh);

    // Masonry ashlar stones
    ctx.fillStyle = '#68788C';
    ctx.fillRect(x + 1, y + 2, w * 0.46, h * 0.42);
    ctx.fillRect(x + w * 0.52, y + 2, w * 0.46, h * 0.42);
    ctx.fillRect(x + 1, y + h * 0.5, w * 0.64, h * 0.44);
    ctx.fillRect(x + w * 0.69, y + h * 0.5, w * 0.29, h * 0.44);

    if (!hasTop) {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(x, y, rw, Math.max(3, Math.round(h * 0.12)));
      if (key === 'plat-steps') {
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(x, y, w * 0.5, Math.max(3, Math.round(h * 0.16)));
      }
    }
    if (!hasBottom) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y + h - 3, rw, 3);
    }
  } else if (key === 'ice') {
    ctx.fillStyle = '#29A8E8';
    ctx.fillRect(x, y, rw, rh);

    ctx.fillStyle = '#56CBF9';
    ctx.fillRect(x + (hasLeft ? 0 : 2), y + (hasTop ? 0 : 2), w - (hasLeft ? 0 : 2) - (hasRight ? 0 : 2), h * 0.62);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.16, y + h * 0.22);
    ctx.lineTo(x + w * 0.44, y + h * 0.22);
    ctx.lineTo(x + w * 0.26, y + h * 0.78);
    ctx.lineTo(x + w * 0.08, y + h * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + w * 0.58, y + h * 0.28);
    ctx.lineTo(x + w * 0.74, y + h * 0.28);
    ctx.lineTo(x + w * 0.62, y + h * 0.68);
    ctx.lineTo(x + w * 0.5, y + h * 0.68);
    ctx.closePath();
    ctx.fill();

    if (!hasTop) {
      ctx.fillStyle = '#E0F7FF';
      ctx.fillRect(x, y, rw, Math.max(4, Math.round(h * 0.18)));
    }
    if (!hasBottom) {
      ctx.fillStyle = '#0369A1';
      ctx.fillRect(x, y + h - 3, rw, 3);
    }
    if (!hasLeft) {
      ctx.fillStyle = 'rgba(224, 247, 255, 0.5)';
      ctx.fillRect(x, y, 2, rh);
    }
    if (!hasRight) {
      ctx.fillStyle = 'rgba(3, 105, 161, 0.45)';
      ctx.fillRect(x + w - 2, y, 2, rh);
    }
  } else if (key === 'wood' || key === 'plat-long') {
    const beamH = key === 'plat-long' ? Math.round(h * 0.72) : rh;
    ctx.fillStyle = '#9C5B28';
    ctx.fillRect(x, y, rw, beamH);

    ctx.fillStyle = '#BA7338';
    ctx.fillRect(x, y + 2, rw, Math.round(beamH * 0.36));
    ctx.fillStyle = '#7C441A';
    ctx.fillRect(x, y + Math.round(beamH * 0.42), rw, 2);
    ctx.fillRect(x, y + beamH - 3, rw, 3);

    ctx.fillStyle = '#E0A165';
    ctx.fillRect(x, y, rw, Math.max(3, Math.round(h * 0.1)));

    ctx.fillStyle = '#4A2810';
    ctx.fillRect(x + w * 0.14, y + Math.round(beamH * 0.2), 3, 3);
    ctx.fillRect(x + w * 0.8, y + Math.round(beamH * 0.2), 3, 3);

    if (!hasLeft) {
      ctx.fillStyle = '#5E3111';
      ctx.fillRect(x, y, 2, beamH);
    }
    if (!hasRight) {
      ctx.fillStyle = '#5E3111';
      ctx.fillRect(x + w - 2, y, 2, beamH);
    }
  } else if (key === 'plat-small') {
    ctx.fillStyle = '#B8541A';
    ctx.fillRect(x, y, rw, rh);
    ctx.fillStyle = '#D96B27';
    ctx.fillRect(x + 2, y + 2, w * 0.44, h * 0.4);
    ctx.fillRect(x + w * 0.5, y + 2, w * 0.46, h * 0.4);
    ctx.fillRect(x + 2, y + h * 0.48, w * 0.26, h * 0.44);
    ctx.fillRect(x + w * 0.34, y + h * 0.48, w * 0.36, h * 0.44);
    ctx.fillRect(x + w * 0.76, y + h * 0.48, w * 0.2, h * 0.44);
    ctx.fillStyle = '#F2994A';
    ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.09)));
    ctx.fillStyle = '#7A320C';
    ctx.fillRect(x, y + h - 3, rw, 3);
  } else if (key === 'plat-medium') {
    const platH = Math.round(h * 0.74);
    ctx.fillStyle = '#57534E';
    ctx.fillRect(x, y, rw, platH);
    ctx.fillStyle = '#4CA644';
    ctx.fillRect(x, y, rw, Math.max(5, Math.round(h * 0.22)));
    ctx.fillStyle = '#73DA53';
    ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
    ctx.fillStyle = '#292524';
    ctx.fillRect(x, y + platH - 3, rw, 3);
    if (!hasLeft) ctx.fillRect(x, y, 2, platH);
    if (!hasRight) ctx.fillRect(x + w - 2, y, 2, platH);
  } else if (key === 'plat-floating') {
    const platH = Math.round(h * 0.78);
    ctx.fillStyle = '#524B44';
    ctx.fillRect(x, y, rw, platH);
    ctx.fillStyle = '#6D452B';
    ctx.fillRect(x, y + Math.round(h * 0.16), rw, Math.round(h * 0.36));
    ctx.fillStyle = '#47A83B';
    ctx.fillRect(x, y, rw, Math.max(6, Math.round(h * 0.24)));
    ctx.fillStyle = '#73DA53';
    ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
    ctx.fillStyle = '#332E2A';
    ctx.fillRect(x, y + platH - 3, rw, 3);
  }

  ctx.restore();
  return true;
}

const modularThumbCache = new Map<string, string>();

export function getModularTileThumbDataUrl(ref: string): string {
  if (ref === 'preset:tile:set:cloud') {
    return getPlatformSetPreviewDataUrl('cloud');
  }
  if (ref === 'preset:tile:cloud-moving') {
    return getPlatformSetPreviewDataUrl('cloud-moving');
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
