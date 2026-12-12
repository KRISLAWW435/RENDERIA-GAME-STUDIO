import type {
  BackgroundBrightness,
  ButtonEffectId,
  DecorativeEffectId,
  LayoutPresetId,
  RunnerStartScreenConfig,
  StartScreenDecorativeEffectsConfig,
  StartScreenElementPos,
  TitleEffectId,
  TitleFontId,
  TitleStyle,
} from '../types/project';

export const LOGICAL_STAGE_WIDTH = 960;
export const LOGICAL_STAGE_HEIGHT = 540;

export const SAFE_ZONE = {
  x: 40,
  y: 32,
  width: LOGICAL_STAGE_WIDTH - 80,
  height: LOGICAL_STAGE_HEIGHT - 64,
} as const;

/** Keep preset CTA clear of bottom ~15% edge (540 * 0.85 = 459px) */
export const CTA_SAFE_BOTTOM_Y = 456;

export const BRIGHTNESS_ALPHA_MAP: Record<BackgroundBrightness, number> = {
  natural: 0,
  light: 0.1,
  lighter: 0.18,
};

export interface SpriteContentBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ElementBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  centerY: number;
}

export interface StartScreenZoneGeometry {
  titleAlign: 'left' | 'center' | 'right';
  titleX: number;
  titleY: number;
  maxTextWidth: number;
  maxTextHeight: number;
  baseFontSize: number;
  subtitleDefaultCenterX: number;
  subtitleDefaultTopY: number;
  heroCenterX: number;
  heroGroundY: number;
  heroMaxWidth: number;
  heroTargetHeight: number;
  buttonCenterX: number;
  buttonCenterY: number;
  buttonSlotStyle: {
    left?: string;
    right?: string;
    top?: string;
    bottom?: string;
    transform?: string;
    transformOrigin: string;
  };
}

export function getStartScreenFontFamily(
  fontId?: TitleFontId,
  titleStyle?: TitleStyle,
): string {
  const resolved = fontId || (titleStyle === 'clean' ? 'onest' : 'rubik');
  if (resolved === 'nunito') return 'Nunito, Onest, sans-serif';
  if (resolved === 'onest') return 'Onest, sans-serif';
  if (resolved === 'manrope') return 'Manrope, Onest, sans-serif';
  if (resolved === 'jetbrains') return '"JetBrains Mono", monospace';
  return 'Rubik, Onest, sans-serif';
}

export function getStartScreenFontWeight(
  fontId?: TitleFontId,
  titleStyle?: TitleStyle,
): string {
  const resolved = fontId || (titleStyle === 'clean' ? 'onest' : 'rubik');
  return resolved === 'nunito' ? '900' : '800';
}

export function resolveBrightnessAlpha(brightness?: BackgroundBrightness): number {
  if (!brightness) return BRIGHTNESS_ALPHA_MAP.light;
  return BRIGHTNESS_ALPHA_MAP[brightness] ?? BRIGHTNESS_ALPHA_MAP.light;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function clampNormalizedPos(
  pos: StartScreenElementPos,
  elementW = 140,
  elementH = 44,
): StartScreenElementPos {
  const halfW = Math.min(elementW / 2, SAFE_ZONE.width / 2 - 4);
  const halfH = Math.min(elementH / 2, SAFE_ZONE.height / 2 - 4);
  const minCx = SAFE_ZONE.x + halfW;
  const maxCx = SAFE_ZONE.x + SAFE_ZONE.width - halfW;
  const minCy = SAFE_ZONE.y + halfH;
  const maxCy = SAFE_ZONE.y + SAFE_ZONE.height - halfH;

  const px = clamp(pos.x * LOGICAL_STAGE_WIDTH, minCx, maxCx);
  const py = clamp(pos.y * LOGICAL_STAGE_HEIGHT, minCy, maxCy);
  return {
    x: Number((px / LOGICAL_STAGE_WIDTH).toFixed(4)),
    y: Number((py / LOGICAL_STAGE_HEIGHT).toFixed(4)),
  };
}

export function resolveButtonMetrics(
  sc: Pick<
    RunnerStartScreenConfig,
    | 'buttonSkin'
    | 'buttonColor'
    | 'buttonTextColor'
    | 'buttonOutline'
    | 'buttonEffect'
    | 'buttonScale'
    | 'buttonText'
    | 'layoutPreset'
  >,
) {
  const scale = Math.max(0.75, Math.min(1.4, sc.buttonScale || 1));
  const bg = sc.buttonColor || '#F3C54A';
  const fg = sc.buttonTextColor || '#263D45';
  const effect: ButtonEffectId = sc.buttonEffect || 'shadow-3d';
  const radiusPx =
    sc.buttonSkin === 'pill'
      ? 999
      : sc.buttonSkin === 'chunky'
        ? 18
        : sc.buttonSkin === 'square'
          ? 6
          : 12;

  let borderCss = sc.buttonOutline
    ? '2px solid rgba(255,255,255,0.9)'
    : sc.buttonSkin === 'chunky'
      ? '2px solid rgba(38,61,69,0.22)'
      : 'none';
  if (effect === 'outline') {
    borderCss = '3px solid #FFFFFF';
  }

  let boxShadowCss = '0 6px 0 rgba(20, 36, 44, 0.28)';
  if (effect === 'flat') {
    boxShadowCss = '0 4px 12px rgba(20, 36, 44, 0.18)';
  } else if (effect === 'glow') {
    boxShadowCss = `0 0 22px ${bg}B3, 0 5px 0 rgba(20, 36, 44, 0.25)`;
  } else if (effect === 'outline') {
    boxShadowCss = '0 6px 16px rgba(15, 28, 34, 0.34)';
  }

  const labelLen = (sc.buttonText || 'Начать игру').trim().length;
  const fontSizePx = labelLen > 26 ? 14 : labelLen > 18 ? 16 : 18;
  const paddingCss =
    labelLen > 26 ? '10px 20px' : labelLen > 18 ? '11px 24px' : '12px 30px';
  const padV = labelLen > 26 ? 10 : labelLen > 18 ? 11 : 12;
  const padH = labelLen > 26 ? 20 : labelLen > 18 ? 24 : 30;

  const preset = sc.layoutPreset || 'hero-right';
  const zoneMaxWidth =
    preset === 'hero-center' ? 520 : preset === 'hero-bottom' ? 360 : 420;
  const maxWidthPx = Math.round(zoneMaxWidth / Math.max(1, scale));

  const approxCharW = fontSizePx * 0.58;
  const rawW = Math.min(maxWidthPx, Math.max(120, Math.round(labelLen * approxCharW + padH * 2)));
  const estimatedWidth = Math.round(rawW * scale);
  const estimatedHeight = Math.round((fontSizePx * 1.2 + padV * 2 + 4) * scale);

  return {
    scale,
    bg,
    fg,
    effect,
    radiusPx,
    borderCss,
    boxShadowCss,
    fontSizePx,
    paddingCss,
    maxWidthPx,
    estimatedWidth,
    estimatedHeight,
  };
}

export function computeStartScreenZones(
  sc: Pick<
    RunnerStartScreenConfig,
    | 'layoutPreset'
    | 'titleAlign'
    | 'titleScale'
    | 'heroScale'
    | 'subtitleFontSize'
    | 'subtitleGap'
    | 'buttonSkin'
    | 'buttonColor'
    | 'buttonTextColor'
    | 'buttonOutline'
    | 'buttonEffect'
    | 'buttonScale'
    | 'buttonText'
    | 'titlePos'
    | 'subtitlePos'
    | 'buttonPos'
  >,
): StartScreenZoneGeometry {
  const preset: LayoutPresetId = sc.layoutPreset || 'hero-right';
  const defaultAlign: 'left' | 'center' | 'right' =
    preset === 'hero-center' || preset === 'hero-bottom'
      ? 'center'
      : preset === 'hero-left'
        ? 'right'
        : 'left';
  const titleAlign = sc.titleAlign || defaultAlign;

  const isTopCenter = preset === 'hero-center' || preset === 'hero-bottom';
  const maxTextWidth = isTopCenter ? 720 : 430;
  const maxTextHeight = isTopCenter ? 120 : 185;

  const baseFontSize = Math.round(44 * Math.max(0.7, Math.min(1.35, sc.titleScale || 1)));

  // Compute default title center & anchor
  let defaultCenterX = LOGICAL_STAGE_WIDTH / 2;
  if (!isTopCenter) {
    defaultCenterX = preset === 'hero-right' ? 64 + maxTextWidth / 2 : LOGICAL_STAGE_WIDTH - 64 - maxTextWidth / 2;
  }

  let titleX = defaultCenterX;
  if (sc.titlePos) {
    const clampedT = clampNormalizedPos(sc.titlePos, Math.min(maxTextWidth, 340), baseFontSize * 1.3);
    const cx = clampedT.x * LOGICAL_STAGE_WIDTH;
    titleX =
      titleAlign === 'left'
        ? clamp(cx - 120, SAFE_ZONE.x, SAFE_ZONE.x + SAFE_ZONE.width - 140)
        : titleAlign === 'right'
          ? clamp(cx + 120, SAFE_ZONE.x + 140, SAFE_ZONE.x + SAFE_ZONE.width)
          : cx;
  } else if (!isTopCenter) {
    if (preset === 'hero-right') {
      titleX =
        titleAlign === 'center'
          ? 64 + maxTextWidth / 2
          : titleAlign === 'right'
            ? 64 + maxTextWidth
            : 64;
    } else {
      titleX =
        titleAlign === 'center'
          ? LOGICAL_STAGE_WIDTH - 64 - maxTextWidth / 2
          : titleAlign === 'left'
            ? LOGICAL_STAGE_WIDTH - 64 - maxTextWidth
            : LOGICAL_STAGE_WIDTH - 64;
    }
  } else {
    titleX =
      titleAlign === 'left'
        ? (LOGICAL_STAGE_WIDTH - maxTextWidth) / 2
        : titleAlign === 'right'
          ? (LOGICAL_STAGE_WIDTH + maxTextWidth) / 2
          : LOGICAL_STAGE_WIDTH / 2;
  }

  const defaultTitleY = preset === 'hero-bottom' ? 78 : preset === 'hero-center' ? 74 : 168;
  const titleY = sc.titlePos
    ? Math.round(
        clamp(
          sc.titlePos.y * LOGICAL_STAGE_HEIGHT + baseFontSize * 0.35,
          SAFE_ZONE.y + baseFontSize * 0.85,
          SAFE_ZONE.y + SAFE_ZONE.height - 40,
        ),
      )
    : defaultTitleY;

  const hScale = Math.max(0.7, Math.min(1.4, sc.heroScale || 1));
  const heroCenterX =
    preset === 'hero-left'
      ? 210
      : preset === 'hero-center' || preset === 'hero-bottom'
        ? LOGICAL_STAGE_WIDTH / 2
        : LOGICAL_STAGE_WIDTH - 210;
  const heroGroundY =
    preset === 'hero-center'
      ? 492
      : preset === 'hero-bottom'
        ? LOGICAL_STAGE_HEIGHT - 22
        : LOGICAL_STAGE_HEIGHT - 42;

  const btnMetrics = resolveButtonMetrics({
    buttonSkin: sc.buttonSkin || 'pill',
    buttonColor: sc.buttonColor,
    buttonTextColor: sc.buttonTextColor,
    buttonOutline: sc.buttonOutline,
    buttonEffect: sc.buttonEffect,
    buttonScale: sc.buttonScale ?? 1,
    buttonText: sc.buttonText || 'Начать игру',
    layoutPreset: preset,
  });

  // Cohesive UI grouping for preset CTA (never anchored to bottom 12-15% edge!)
  let defaultBtnCx = defaultCenterX;
  let defaultBtnCy = 356;

  if (preset === 'hero-right') {
    defaultBtnCx =
      titleAlign === 'left'
        ? 64 + btnMetrics.estimatedWidth / 2
        : titleAlign === 'right'
          ? 64 + maxTextWidth - btnMetrics.estimatedWidth / 2
          : 64 + maxTextWidth / 2;
    defaultBtnCy = 342;
  } else if (preset === 'hero-left') {
    defaultBtnCx =
      titleAlign === 'right'
        ? LOGICAL_STAGE_WIDTH - 64 - btnMetrics.estimatedWidth / 2
        : titleAlign === 'left'
          ? LOGICAL_STAGE_WIDTH - 64 - maxTextWidth + btnMetrics.estimatedWidth / 2
          : LOGICAL_STAGE_WIDTH - 64 - maxTextWidth / 2;
    defaultBtnCy = 342;
  } else if (preset === 'hero-center') {
    defaultBtnCx = LOGICAL_STAGE_WIDTH / 2;
    // Grouped right under upper-third title/subtitle, well above heroStanding zone
    defaultBtnCy = 204;
  } else {
    // hero-bottom: title/subtitle top-center, CTA directly underneath in clear upper-mid area
    defaultBtnCx = LOGICAL_STAGE_WIDTH / 2;
    defaultBtnCy = 208;
  }

  let btnCx = defaultBtnCx;
  let btnCy = defaultBtnCy;
  if (sc.buttonPos) {
    const clampedB = clampNormalizedPos(
      sc.buttonPos,
      btnMetrics.estimatedWidth,
      btnMetrics.estimatedHeight,
    );
    btnCx = clampedB.x * LOGICAL_STAGE_WIDTH;
    btnCy = clampedB.y * LOGICAL_STAGE_HEIGHT;
  } else {
    // Even for presets, guarantee button bottom stays well inside CTA_SAFE_BOTTOM_Y (not bottom 12-15%)
    const halfH = btnMetrics.estimatedHeight / 2;
    btnCy = clamp(btnCy, SAFE_ZONE.y + halfH, CTA_SAFE_BOTTOM_Y - halfH);
    btnCx = clamp(
      btnCx,
      SAFE_ZONE.x + btnMetrics.estimatedWidth / 2,
      SAFE_ZONE.x + SAFE_ZONE.width - btnMetrics.estimatedWidth / 2,
    );
  }

  const buttonSlotStyle: StartScreenZoneGeometry['buttonSlotStyle'] = {
    left: `${Math.round(btnCx)}px`,
    top: `${Math.round(btnCy)}px`,
    transform: 'translate(-50%, -50%)',
    transformOrigin: 'center center',
  };

  const subGap = clamp(sc.subtitleGap ?? 10, 0, 40);
  const subFontSz = clamp(sc.subtitleFontSize ?? 18, 12, 34);

  return {
    titleAlign,
    titleX,
    titleY,
    maxTextWidth,
    maxTextHeight,
    baseFontSize,
    subtitleDefaultCenterX: titleX,
    subtitleDefaultTopY: titleY + Math.round(baseFontSize * 0.5) + subGap + subFontSz,
    heroCenterX,
    heroGroundY,
    heroMaxWidth: Math.round(210 * hScale),
    heroTargetHeight: Math.round((preset === 'hero-center' || preset === 'hero-bottom' ? 205 : 225) * hScale),
    buttonCenterX: Math.round(btnCx),
    buttonCenterY: Math.round(btnCy),
    buttonSlotStyle,
  };
}

export function wrapWordsByMeasure(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number,
): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const breakLongWord = (word: string): string[] => {
    if (measureWidth(word) <= maxWidth) return [word];
    const parts: string[] = [];
    let chunk = '';
    for (const ch of word) {
      const next = chunk + ch;
      if (chunk.length > 0 && measureWidth(next) > maxWidth) {
        parts.push(chunk);
        chunk = ch;
      } else {
        chunk = next;
      }
    }
    if (chunk) parts.push(chunk);
    return parts;
  };

  const normalizedWords: string[] = [];
  for (const w of words) {
    normalizedWords.push(...breakLongWord(w));
  }

  const lines: string[] = [];
  let line = normalizedWords[0];
  for (let i = 1; i < normalizedWords.length; i++) {
    const candidate = `${line} ${normalizedWords[i]}`;
    if (measureWidth(candidate) <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = normalizedWords[i];
    }
  }
  lines.push(line);
  return lines;
}

export function fitCanvasTextLines(
  measureWithFont: (fontSize: number, text: string) => number,
  text: string,
  maxWidth: number,
  maxHeight: number,
  baseFontSize: number,
  minFontSize = 20,
): { fontSize: number; lineHeight: number; lines: string[] } {
  const cleanText = String(text || '').trim() || 'Моя игра';
  let fontSize = Math.max(minFontSize, Math.round(baseFontSize));
  let lines: string[] = [cleanText];
  let lineHeight = Math.round(fontSize * 1.12);

  while (fontSize >= minFontSize) {
    lines = wrapWordsByMeasure(cleanText, maxWidth, (s) => measureWithFont(fontSize, s));
    lineHeight = Math.round(fontSize * 1.12);
    const totalH = lines.length * lineHeight;
    const fitsLines = lines.length <= 3 || totalH <= maxHeight;
    const allFitWidth = lines.every((ln) => measureWithFont(fontSize, ln) <= maxWidth + 2);
    if (totalH <= maxHeight && fitsLines && allFitWidth) {
      break;
    }
    if (fontSize === minFontSize) break;
    fontSize = Math.max(minFontSize, fontSize - 2);
  }

  return { fontSize, lineHeight, lines };
}

export interface StartScreenInteractiveBoxes {
  titleBox: ElementBoxRect;
  subtitleBox: ElementBoxRect | null;
  buttonBox: ElementBoxRect;
}

export function computeStartScreenInteractiveBoxes(
  sc: RunnerStartScreenConfig,
  ctx?: CanvasRenderingContext2D | null,
): StartScreenInteractiveBoxes {
  const zones = computeStartScreenZones(sc);
  const fontFamily = getStartScreenFontFamily(sc.titleFont, sc.titleStyle);
  const fontWeight = getStartScreenFontWeight(sc.titleFont, sc.titleStyle);

  const measureTitle = (fs: number, s: string) => {
    if (ctx) {
      ctx.font = `${fontWeight} ${fs}px ${fontFamily}`;
      return ctx.measureText(s).width;
    }
    return s.length * fs * 0.56;
  };

  const fitted = fitCanvasTextLines(
    measureTitle,
    sc.title || 'Название игры',
    zones.maxTextWidth,
    zones.maxTextHeight,
    zones.baseFontSize,
    22,
  );

  let maxTitleW = 0;
  for (const line of fitted.lines) {
    maxTitleW = Math.max(maxTitleW, measureTitle(fitted.fontSize, line));
  }
  const titleW = Math.max(80, Math.round(maxTitleW + 20));
  const titleH = Math.max(40, fitted.lines.length * fitted.lineHeight + 8);
  const titleTop = Math.round(zones.titleY - fitted.fontSize * 0.85);
  const titleLeft =
    zones.titleAlign === 'center'
      ? Math.round(zones.titleX - titleW / 2)
      : zones.titleAlign === 'right'
        ? Math.round(zones.titleX - titleW + 10)
        : Math.round(zones.titleX - 10);

  const titleBox: ElementBoxRect = {
    x: clamp(titleLeft, SAFE_ZONE.x - 16, LOGICAL_STAGE_WIDTH - SAFE_ZONE.x - titleW + 16),
    y: clamp(titleTop, SAFE_ZONE.y - 12, LOGICAL_STAGE_HEIGHT - SAFE_ZONE.y - titleH + 12),
    w: titleW,
    h: titleH,
    centerX: 0,
    centerY: 0,
  };
  titleBox.centerX = Math.round(titleBox.x + titleBox.w / 2);
  titleBox.centerY = Math.round(titleBox.y + titleBox.h / 2);

  let subtitleBox: ElementBoxRect | null = null;
  const subText = (sc.subtitle || '').trim();
  if (subText) {
    const subSize = clamp(sc.subtitleFontSize ?? 18, 12, 34);
    const subFamily = getStartScreenFontFamily(sc.subtitleFont || 'onest', 'clean');
    const subWeight = sc.subtitleWeight || '600';
    const subItalic = sc.subtitleItalic ? 'italic ' : '';
    const subLineHeight = Math.round(subSize * 1.28);
    const measureSub = (s: string) => {
      if (ctx) {
        ctx.font = `${subItalic}${subWeight} ${subSize}px ${subFamily}`;
        return ctx.measureText(s).width;
      }
      return s.length * subSize * 0.54;
    };
    const subLines = wrapWordsByMeasure(subText, zones.maxTextWidth, measureSub).slice(0, 2);
    let maxSubW = 0;
    for (const sLine of subLines) maxSubW = Math.max(maxSubW, measureSub(sLine));
    const subW = Math.max(90, Math.round(maxSubW + 16));
    const subH = Math.max(28, subLines.length * subLineHeight + 6);

    const gap = clamp(sc.subtitleGap ?? 10, 0, 40);
    const defaultSubStartY =
      zones.titleY + (fitted.lines.length - 1) * fitted.lineHeight + Math.round(subSize * 0.95) + gap;
    const subBaselineY = sc.subtitlePos
      ? clamp(
          sc.subtitlePos.y * LOGICAL_STAGE_HEIGHT + subSize * 0.35,
          SAFE_ZONE.y + subSize,
          SAFE_ZONE.y + SAFE_ZONE.height - 20,
        )
      : defaultSubStartY;

    const anchorX = sc.subtitlePos
      ? clamp(
          sc.subtitlePos.x * LOGICAL_STAGE_WIDTH,
          SAFE_ZONE.x + subW / 2,
          SAFE_ZONE.x + SAFE_ZONE.width - subW / 2,
        )
      : zones.titleX;

    const subLeft = sc.subtitlePos
      ? Math.round(anchorX - subW / 2)
      : zones.titleAlign === 'center'
        ? Math.round(anchorX - subW / 2)
        : zones.titleAlign === 'right'
          ? Math.round(anchorX - subW + 8)
          : Math.round(anchorX - 8);
    const subTop = Math.round(subBaselineY - subSize * 0.85);

    subtitleBox = {
      x: clamp(subLeft, SAFE_ZONE.x - 16, LOGICAL_STAGE_WIDTH - SAFE_ZONE.x - subW + 16),
      y: clamp(subTop, SAFE_ZONE.y - 8, LOGICAL_STAGE_HEIGHT - SAFE_ZONE.y - subH + 8),
      w: subW,
      h: subH,
      centerX: 0,
      centerY: 0,
    };
    subtitleBox.centerX = Math.round(subtitleBox.x + subtitleBox.w / 2);
    subtitleBox.centerY = Math.round(subtitleBox.y + subtitleBox.h / 2);
  }

  const btnM = resolveButtonMetrics(sc);
  const buttonBox: ElementBoxRect = {
    x: Math.round(zones.buttonCenterX - btnM.estimatedWidth / 2),
    y: Math.round(zones.buttonCenterY - btnM.estimatedHeight / 2),
    w: btnM.estimatedWidth,
    h: btnM.estimatedHeight,
    centerX: zones.buttonCenterX,
    centerY: zones.buttonCenterY,
  };

  return { titleBox, subtitleBox, buttonBox };
}

export function computeCoverDrawRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const srcRatio = safeSrcW / safeSrcH;
  const dstRatio = Math.max(1, dstW) / Math.max(1, dstH);

  if (srcRatio > dstRatio) {
    const sw = Math.round(safeSrcH * dstRatio);
    const sx = Math.round((safeSrcW - sw) / 2);
    return { sx, sy: 0, sw, sh: safeSrcH };
  }
  const sh = Math.round(safeSrcW / dstRatio);
  const sy = Math.round((safeSrcH - sh) / 2);
  return { sx: 0, sy, sw: safeSrcW, sh };
}

export function computeProportionalSpriteRect(
  srcW: number,
  srcH: number,
  bounds: SpriteContentBounds | null,
  maxW: number,
  targetVisualHeight: number,
  centerX: number,
  groundY: number,
): { x: number; y: number; w: number; h: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const b =
    bounds && bounds.w > 0 && bounds.h > 0
      ? bounds
      : { x: 0, y: 0, w: safeSrcW, h: safeSrcH };

  const scale = Math.min(
    Math.max(8, maxW) / Math.max(1, b.w),
    Math.max(8, targetVisualHeight) / Math.max(1, b.h),
  );
  const drawW = safeSrcW * scale;
  const drawH = safeSrcH * scale;
  const drawX = centerX - (b.x + b.w * 0.5) * scale;
  const drawY = groundY - (b.y + b.h) * scale;

  return { x: drawX, y: drawY, w: drawW, h: drawH };
}

export function computeMirroredBgTiles(
  bgOffset: number,
  natW: number,
  natH: number,
  dstW = LOGICAL_STAGE_WIDTH,
  dstH = LOGICAL_STAGE_HEIGHT,
): Array<{ x: number; w: number; mirrored: boolean; tileIndex: number }> {
  const tileW = Math.max(dstW, Math.round((dstH * Math.max(1, natW)) / Math.max(1, natH)));
  const safeOffset = Math.max(0, bgOffset);
  const firstTileIdx = Math.floor(safeOffset / tileW);
  const localOx = safeOffset - firstTileIdx * tileW;
  const tiles: Array<{ x: number; w: number; mirrored: boolean; tileIndex: number }> = [];

  for (let i = 0; ; i++) {
    const x = i * tileW - localOx;
    if (x >= dstW) break;
    const tileIndex = firstTileIdx + i;
    tiles.push({
      x,
      w: tileW + 1,
      mirrored: tileIndex % 2 === 1,
      tileIndex,
    });
  }

  return tiles;
}

const imageBoundsCache = new WeakMap<HTMLImageElement, SpriteContentBounds>();

export function detectImageOpaqueBounds(img: HTMLImageElement): SpriteContentBounds {
  const cached = imageBoundsCache.get(img);
  if (cached) return cached;

  const w = Math.max(1, img.naturalWidth);
  const h = Math.max(1, img.naturalHeight);
  const fallback: SpriteContentBounds = { x: 0, y: 0, w, h };

  if (typeof document === 'undefined') return fallback;
  try {
    const sampleScale = Math.min(1, 160 / Math.max(w, h));
    const sw = Math.max(1, Math.round(w * sampleScale));
    const sh = Math.max(1, Math.round(h * sampleScale));
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const cctx = canvas.getContext('2d');
    if (!cctx) return fallback;
    cctx.clearRect(0, 0, sw, sh);
    cctx.drawImage(img, 0, 0, sw, sh);
    const data = cctx.getImageData(0, 0, sw, sh).data;

    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3] > 24) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      imageBoundsCache.set(img, fallback);
      return fallback;
    }

    const res: SpriteContentBounds = {
      x: Math.floor(minX / sampleScale),
      y: Math.floor(minY / sampleScale),
      w: Math.max(1, Math.ceil((maxX - minX + 1) / sampleScale)),
      h: Math.max(1, Math.ceil((maxY - minY + 1) / sampleScale)),
    };
    imageBoundsCache.set(img, res);
    return res;
  } catch {
    imageBoundsCache.set(img, fallback);
    return fallback;
  }
}

export interface DecorativeEffectPresetMeta {
  id: DecorativeEffectId;
  label: string;
  description: string;
}

export const DECORATIVE_EFFECT_PRESETS: DecorativeEffectPresetMeta[] = [
  { id: 'sparks', label: 'Искры', description: 'Тёплые золотые огоньки плавно взлетают вверх' },
  { id: 'glow-particles', label: 'Светящиеся частицы', description: 'Мягкие светлячки в воздухе' },
  { id: 'portal-glow', label: 'Свечение портала', description: 'Мягкое волшебное сияние за героем' },
  { id: 'light-rays', label: 'Световые лучи', description: 'Тёплые диагональные лучи сверху' },
  { id: 'floating-elements', label: 'Плавающие элементы', description: 'Лёгкие звёздочки и магические ромбы' },
];

export function drawStartScreenDecorativeEffects(
  ctx: CanvasRenderingContext2D,
  decorativeEffects: StartScreenDecorativeEffectsConfig | undefined,
  elapsedSeconds: number,
  zones: StartScreenZoneGeometry,
): void {
  const enabled = decorativeEffects?.enabledEffects || [];
  if (!enabled.length) return;

  const intensity = clamp(decorativeEffects?.intensity ?? 0.55, 0.1, 1);
  const speed = clamp(decorativeEffects?.speed ?? 1, 0.5, 2);
  const t = elapsedSeconds * speed;
  const W = LOGICAL_STAGE_WIDTH;
  const H = LOGICAL_STAGE_HEIGHT;

  ctx.save();

  if (enabled.includes('light-rays')) {
    ctx.save();
    for (let r = 0; r < 4; r++) {
      const sway = Math.sin(t * 0.45 + r * 1.4) * 32;
      const xTop = 110 + r * 225 + sway;
      const topW = 56 + (r % 2) * 26;
      const botW = 140 + (r % 2) * 40;
      const grad = ctx.createLinearGradient(xTop, 0, xTop + 70, H * 0.9);
      grad.addColorStop(0, `rgba(255, 248, 214, ${(0.18 * intensity).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(255, 244, 195, ${(0.07 * intensity).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 244, 195, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(xTop, 0);
      ctx.lineTo(xTop + topW, 0);
      ctx.lineTo(xTop + botW + 90, H);
      ctx.lineTo(xTop + 20, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  if (enabled.includes('portal-glow')) {
    const cx = zones.heroCenterX;
    const cy = Math.max(150, zones.heroGroundY - 120);
    const pulse = 1 + Math.sin(t * 1.8) * 0.08;
    const radius = 175 * pulse;
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, radius);
    g.addColorStop(0, `rgba(122, 228, 217, ${(0.42 * intensity).toFixed(3)})`);
    g.addColorStop(0.48, `rgba(32, 181, 167, ${(0.22 * intensity).toFixed(3)})`);
    g.addColorStop(1, 'rgba(32, 181, 167, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  if (enabled.includes('glow-particles')) {
    const count = Math.round(10 + intensity * 14);
    for (let i = 0; i < count; i++) {
      const seed = i * 73.13;
      const baseX = ((seed * 19) % (W - 80)) + 40;
      const baseY = ((seed * 11) % (H - 80)) + 40;
      const px = baseX + Math.sin(t * 0.7 + i) * 26;
      const py = baseY + Math.cos(t * 0.55 + i * 1.3) * 18;
      const r = 4 + (i % 4) * 2.2;
      const alpha = (0.32 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + i))) * intensity;
      const og = ctx.createRadialGradient(px, py, 0, px, py, r * 3);
      og.addColorStop(0, `rgba(255, 250, 210, ${alpha.toFixed(3)})`);
      og.addColorStop(0.5, `rgba(122, 228, 217, ${(alpha * 0.55).toFixed(3)})`);
      og.addColorStop(1, 'rgba(122, 228, 217, 0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(px, py, r * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (enabled.includes('sparks')) {
    const count = Math.round(14 + intensity * 18);
    for (let i = 0; i < count; i++) {
      const phase = ((t * (0.16 + (i % 5) * 0.03) + i * 0.17) % 1);
      const px = ((i * 137 + 60) % (W - 60)) + 30 + Math.sin(t * 2.1 + i) * 18;
      const py = H - 24 - phase * (H - 48);
      const fade = Math.sin(phase * Math.PI);
      const r = 2.2 + (i % 3) * 1.1;
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(255, 224, 110, ${(fade * 0.9 * intensity).toFixed(3)})`
          : `rgba(243, 197, 74, ${(fade * 0.85 * intensity).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (enabled.includes('floating-elements')) {
    const count = Math.round(8 + intensity * 10);
    for (let i = 0; i < count; i++) {
      const phase = ((t * (0.09 + (i % 4) * 0.02) + i * 0.23) % 1);
      const px = ((i * 163 + 80) % (W - 100)) + 50 + Math.sin(t * 0.9 + i * 1.7) * 22;
      const py = H - 30 - phase * (H - 60);
      const fade = Math.sin(phase * Math.PI);
      const size = 5 + (i % 3) * 2.5;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 0.6 + i);
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(255, 255, 255, ${(fade * 0.55 * intensity).toFixed(3)})`
          : `rgba(253, 224, 71, ${(fade * 0.55 * intensity).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.65, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.65, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

export interface CanvasStartScreenDrawOptions {
  startScreen: RunnerStartScreenConfig;
  artworkImg: HTMLImageElement | null;
  levelBgImg: HTMLImageElement | null;
  heroImg: HTMLImageElement | null;
  drawTitleAndSubtitle?: boolean;
  wireframe?: boolean;
  emptyBgMessage?: string;
  elapsedSeconds?: number;
}

function isVeryLightColor(hex: string): boolean {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.62;
}

const startScreenCoverCache =
  typeof WeakMap !== 'undefined'
    ? new WeakMap<
        object,
        { key: string; surface: HTMLCanvasElement }
      >()
    : null;

function canUseBrowserCoverCache(img: HTMLImageElement): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLImageElement !== 'undefined' &&
    img instanceof HTMLImageElement &&
    Boolean(startScreenCoverCache)
  );
}

function drawCoverBackdropSharp(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  logicalW: number,
  logicalH: number,
  veilAlpha: number,
): void {
  const crop = computeCoverDrawRect(img.naturalWidth, img.naturalHeight, logicalW, logicalH);
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }
  const targetCanvas = (ctx as { canvas?: { width?: number; height?: number } }).canvas;
  const devW = Math.max(logicalW, Math.min(2560, Math.round(targetCanvas?.width || logicalW)));
  const devH = Math.max(logicalH, Math.min(1440, Math.round(targetCanvas?.height || logicalH)));

  if (canUseBrowserCoverCache(img) && startScreenCoverCache) {
    const key = `${img.naturalWidth}x${img.naturalHeight}:${devW}x${devH}:${veilAlpha.toFixed(3)}`;
    let cached = startScreenCoverCache.get(img);
    if (!cached || cached.key !== key) {
      const off = document.createElement('canvas');
      off.width = devW;
      off.height = devH;
      const octx = off.getContext('2d');
      if (octx) {
        octx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in octx) {
          octx.imageSmoothingQuality = 'high';
        }
        octx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, devW, devH);
        if (veilAlpha > 0) {
          octx.fillStyle = `rgba(255, 255, 255, ${veilAlpha})`;
          octx.fillRect(0, 0, devW, devH);
        }
        cached = { key, surface: off };
        startScreenCoverCache.set(img, cached);
      }
    }
    if (cached) {
      ctx.drawImage(cached.surface, 0, 0, logicalW, logicalH);
      return;
    }
  }

  ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, logicalW, logicalH);
  if (veilAlpha > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${veilAlpha})`;
    ctx.fillRect(0, 0, logicalW, logicalH);
  }
}

export function drawStartScreenCanvasFrame(
  ctx: CanvasRenderingContext2D,
  opts: CanvasStartScreenDrawOptions,
): void {
  const W = LOGICAL_STAGE_WIDTH;
  const H = LOGICAL_STAGE_HEIGHT;
  const sc = opts.startScreen;
  const drawText = opts.drawTitleAndSubtitle !== false;

  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }

  const hasArtworkImg =
    Boolean(opts.artworkImg && opts.artworkImg.complete && opts.artworkImg.naturalWidth > 0);
  const hasLevelBgImg =
    Boolean(opts.levelBgImg && opts.levelBgImg.complete && opts.levelBgImg.naturalWidth > 0);

  if (hasArtworkImg && opts.artworkImg) {
    drawCoverBackdropSharp(ctx, opts.artworkImg, W, H, 0);
  } else if (hasLevelBgImg && opts.levelBgImg) {
    const alpha = resolveBrightnessAlpha(sc.backgroundBrightness);
    drawCoverBackdropSharp(ctx, opts.levelBgImg, W, H, alpha);
  } else if (opts.wireframe) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#E3EFEF');
    g.addColorStop(1, '#F5F9F9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#EBF5F4');
    g.addColorStop(1, '#F8FBFA');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const zones = computeStartScreenZones(sc);

  if (!opts.wireframe) {
    drawStartScreenDecorativeEffects(ctx, sc.decorativeEffects, opts.elapsedSeconds ?? 1.2, zones);
  }

  // CRITICAL: Never overlay separate heroSprite PNG on top of cohesive startScreenArtwork!
  if (
    !opts.wireframe &&
    !hasArtworkImg &&
    !sc.startScreenArtworkRef &&
    opts.heroImg &&
    opts.heroImg.complete &&
    opts.heroImg.naturalWidth > 0
  ) {
    const bounds = detectImageOpaqueBounds(opts.heroImg);
    const rect = computeProportionalSpriteRect(
      opts.heroImg.naturalWidth,
      opts.heroImg.naturalHeight,
      bounds,
      zones.heroMaxWidth,
      zones.heroTargetHeight,
      zones.heroCenterX,
      zones.heroGroundY,
    );
    const isPixelHero =
      opts.heroImg.naturalWidth <= 96 && opts.heroImg.naturalHeight <= 96;
    ctx.save();
    ctx.imageSmoothingEnabled = !isPixelHero;
    if (!isPixelHero && 'imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.shadowColor = 'rgba(15, 28, 34, 0.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.drawImage(opts.heroImg, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
  }

  if (!drawText) return;

  const hasAnyScene = !opts.wireframe && (hasArtworkImg || hasLevelBgImg);
  const fontFamily = getStartScreenFontFamily(sc.titleFont, sc.titleStyle);
  const fontWeight = getStartScreenFontWeight(sc.titleFont, sc.titleStyle);
  const tEffect: TitleEffectId =
    sc.titleEffect || (sc.titleStyle === 'bold' ? 'outline' : 'shadow-3d');

  ctx.save();
  ctx.textAlign = zones.titleAlign;
  const fitted = fitCanvasTextLines(
    (fontSize, txt) => {
      ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      return ctx.measureText(txt).width;
    },
    sc.title || 'Название игры',
    zones.maxTextWidth,
    zones.maxTextHeight,
    zones.baseFontSize,
    22,
  );

  ctx.font = `${fontWeight} ${fitted.fontSize}px ${fontFamily}`;
  let maxTitleW = 0;
  for (const line of fitted.lines) {
    maxTitleW = Math.max(maxTitleW, ctx.measureText(line).width);
  }

  // Independent subtitle metrics
  const subSize = clamp(sc.subtitleFontSize ?? 18, 12, 34);
  const subFontFamily = getStartScreenFontFamily(sc.subtitleFont || 'onest', 'clean');
  const subWeight = sc.subtitleWeight || '600';
  const subItalic = sc.subtitleItalic ? 'italic ' : '';
  const subEffect = sc.subtitleEffect || 'soft-shadow';
  const subLineHeight = Math.round(subSize * 1.28);
  const subGap = clamp(sc.subtitleGap ?? 10, 0, 40);

  let subLines: string[] = [];
  let maxSubW = 0;
  if (sc.subtitle && sc.subtitle.trim()) {
    ctx.font = `${subItalic}${subWeight} ${subSize}px ${subFontFamily}`;
    subLines = wrapWordsByMeasure(sc.subtitle.trim(), zones.maxTextWidth, (s) =>
      ctx.measureText(s).width,
    ).slice(0, 2);
    for (const sLine of subLines) {
      maxSubW = Math.max(maxSubW, ctx.measureText(sLine).width);
    }
  }

  const hasCustomTitlePos = Boolean(sc.titlePos);
  const hasCustomSubPos = Boolean(sc.subtitlePos);
  const hasBacking = tEffect === 'pill-backing' || Boolean(sc.titleBacking);

  // Wireframe architectural container card for high contrast in Stage 1 mockup
  if (opts.wireframe) {
    const padX = 24;
    const padTop = 18;
    const padBottom = 18;
    const titleBlockH = fitted.lines.length * fitted.lineHeight;
    const subBlockH = subLines.length > 0 ? subGap + subLines.length * subLineHeight : 0;
    const boxH = padTop + titleBlockH + subBlockH + padBottom;
    const boxW = Math.min(W - 80, Math.max(280, Math.max(maxTitleW, maxSubW) + padX * 2));
    let boxX =
      zones.titleAlign === 'center'
        ? zones.titleX - boxW / 2
        : zones.titleAlign === 'right'
          ? zones.titleX - boxW + padX
          : zones.titleX - padX;
    boxX = clamp(boxX, SAFE_ZONE.x, W - boxW - SAFE_ZONE.x);
    const boxY = Math.max(SAFE_ZONE.y, zones.titleY - fitted.fontSize + 4 - padTop + 8);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 16);
    else ctx.rect(boxX, boxY, boxW, boxH);
    ctx.fill();
    ctx.strokeStyle = 'rgba(32, 181, 167, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.restore();
  } else if (hasBacking) {
    const padX = 24;
    const padTop = 14;
    const padBottom = 16;
    const titleBlockH = fitted.lines.length * fitted.lineHeight;
    const includeSubInBacking = !hasCustomTitlePos && !hasCustomSubPos && subLines.length > 0;
    const subBlockH = includeSubInBacking ? subGap + subLines.length * subLineHeight : 0;
    const boxH = padTop + titleBlockH + subBlockH + padBottom;
    const boxW = Math.min(
      W - 32,
      Math.max(maxTitleW, includeSubInBacking ? maxSubW : 0) + padX * 2,
    );
    let boxX =
      zones.titleAlign === 'center'
        ? zones.titleX - boxW / 2
        : zones.titleAlign === 'right'
          ? zones.titleX - boxW + padX
          : zones.titleX - padX;
    boxX = clamp(boxX, 16, W - boxW - 16);
    const boxY = Math.max(12, zones.titleY - fitted.fontSize + 2 - padTop + 8);
    ctx.save();
    ctx.fillStyle = 'rgba(20, 34, 40, 0.58)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 16);
    else ctx.rect(boxX, boxY, boxW, boxH);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Draw Title
  ctx.font = `${fontWeight} ${fitted.fontSize}px ${fontFamily}`;
  const rawTitleColor = sc.titleColor || '#FFFFFF';
  const titleColor = opts.wireframe
    ? '#1B343D'
    : !hasAnyScene && !hasBacking && isVeryLightColor(rawTitleColor)
      ? '#1E353D'
      : rawTitleColor;

  for (let i = 0; i < fitted.lines.length; i++) {
    const lineY = zones.titleY + i * fitted.lineHeight;
    if (!opts.wireframe && tEffect === 'shadow-3d' && (hasAnyScene || hasBacking)) {
      ctx.fillStyle = 'rgba(20, 36, 44, 0.72)';
      ctx.fillText(fitted.lines[i], zones.titleX, lineY + 4);
    }
    ctx.fillStyle = titleColor;
    ctx.shadowColor =
      !opts.wireframe && (hasAnyScene || hasBacking) ? 'rgba(15, 28, 34, 0.74)' : 'transparent';
    ctx.shadowBlur = opts.wireframe || tEffect === 'outline' ? 0 : hasAnyScene || hasBacking ? 12 : 0;
    if (!opts.wireframe && tEffect === 'outline') {
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(20, 36, 44, 0.9)';
      ctx.strokeText(fitted.lines[i], zones.titleX, lineY);
    }
    ctx.fillText(fitted.lines[i], zones.titleX, lineY);
  }

  // Draw Subtitle (independently positioned & styled)
  if (subLines.length > 0) {
    const subX = sc.subtitlePos
      ? clamp(
          sc.subtitlePos.x * W,
          SAFE_ZONE.x + maxSubW / 2,
          SAFE_ZONE.x + SAFE_ZONE.width - maxSubW / 2,
        )
      : zones.titleX;
    const subAlign = sc.subtitlePos ? 'center' : zones.titleAlign;
    const subStartY = sc.subtitlePos
      ? clamp(
          sc.subtitlePos.y * H + subSize * 0.35,
          SAFE_ZONE.y + subSize,
          SAFE_ZONE.y + SAFE_ZONE.height - subLines.length * subLineHeight + 16,
        )
      : zones.titleY + (fitted.lines.length - 1) * fitted.lineHeight + Math.round(subSize * 0.95) + subGap;

    ctx.textAlign = subAlign;
    ctx.font = `${subItalic}${subWeight} ${subSize}px ${subFontFamily}`;

    const rawSubColor = sc.subtitleColor || (hasAnyScene || hasBacking ? '#FFFFFF' : '#3E5A63');
    const subPillBacking = !opts.wireframe && subEffect === 'pill-backing';
    const resolvedSubColor = opts.wireframe
      ? '#3D5B64'
      : !hasAnyScene && !hasBacking && !subPillBacking && isVeryLightColor(rawSubColor)
        ? '#3E5A63'
        : rawSubColor;

    if (subPillBacking) {
      const padX = 16;
      const padY = 6;
      const boxW = Math.min(W - 48, maxSubW + padX * 2);
      const boxH = subLines.length * subLineHeight + padY * 2;
      const bx =
        subAlign === 'center'
          ? subX - boxW / 2
          : subAlign === 'right'
            ? subX - boxW + padX
            : subX - padX;
      const by = subStartY - subSize + 2 - padY;
      ctx.save();
      ctx.fillStyle = 'rgba(20, 34, 40, 0.56)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(clamp(bx, 16, W - boxW - 16), by, boxW, boxH, 12);
      else ctx.rect(clamp(bx, 16, W - boxW - 16), by, boxW, boxH);
      ctx.fill();
      ctx.restore();
    }

    ctx.shadowBlur =
      !opts.wireframe && subEffect !== 'none' && subEffect !== 'outline' && (hasAnyScene || hasBacking)
        ? 8
        : 0;
    ctx.shadowColor =
      !opts.wireframe && subEffect !== 'none' && subEffect !== 'outline' && (hasAnyScene || hasBacking)
        ? 'rgba(15, 28, 34, 0.8)'
        : 'transparent';

    for (let j = 0; j < subLines.length; j++) {
      const ly = subStartY + j * subLineHeight;
      if (!opts.wireframe && subEffect === 'outline') {
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(20, 36, 44, 0.9)';
        ctx.strokeText(subLines[j], subX, ly);
      } else if (!opts.wireframe && subEffect === 'shadow-3d' && (hasAnyScene || hasBacking)) {
        ctx.fillStyle = 'rgba(20, 36, 44, 0.72)';
        ctx.fillText(subLines[j], subX, ly + 3);
      }
      ctx.fillStyle = resolvedSubColor;
      ctx.fillText(subLines[j], subX, ly);
    }
  }

  ctx.restore();
}
