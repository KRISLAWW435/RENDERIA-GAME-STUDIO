import type {
  CharacterPoseSlotKey,
  CharacterSpriteSettings,
  CharacterStateKey,
  PoseKey,
  SpriteNormalizationMeta,
  TechnicalImageCheckResult,
} from '../types/project';
import { clampNumber } from './heroConfig';
import { analyzeCharacterRasterPixels } from './imageTechnicalCheck';

export const DEFAULT_VIRTUAL_SPRITE_SIZE = 128;

export const SPRITE_SETTINGS_LIMITS = {
  minVirtualSize: 64,
  maxVirtualSize: 256,
  minAnimFps: 4,
  maxAnimFps: 24,
  minAttackDurationSec: 0.14,
  maxAttackDurationSec: 0.75,
  minHitDurationSec: 0.16,
  maxHitDurationSec: 0.8,
  minDeathDurationSec: 0.3,
  maxDeathDurationSec: 1.5,
  minOffset: -48,
  maxOffset: 48,
  minStateScale: 0.6,
  maxStateScale: 1.5,
} as const;

export const DEFAULT_CHARACTER_SPRITE_SETTINGS: CharacterSpriteSettings = {
  virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
  animFps: 10,
  attackDurationSec: 0.28,
  hitDurationSec: 0.35,
  deathDurationSec: 0.55,
  offsetX: 0,
  offsetY: 0,
};

export const CHARACTER_STATE_LABELS: Record<CharacterStateKey, { label: string; short: string; hint: string }> = {
  idle: { label: 'Покой (Idle)', short: 'Idle', hint: 'Герой спокойно стоит на месте' },
  run: { label: 'Бег (Run)', short: 'Run', hint: 'Цикл шагов при движении по земле' },
  jump: { label: 'Прыжок (Jump)', short: 'Jump', hint: 'Взлёт вверх после отрыва от земли' },
  fall: { label: 'Падение (Fall)', short: 'Fall', hint: 'Снижение вниз перед приземлением' },
  attack: { label: 'Атака (Attack)', short: 'Attack', hint: 'Отдельная поза удара или выстрела' },
  hit: { label: 'Урон (Hit)', short: 'Hit', hint: 'Краткая реакция при получении урона' },
  death: { label: 'Поражение (Death)', short: 'Death', hint: 'Финальный кадр при потере всех жизней' },
};

export function clampSpriteNormalizationMeta(
  raw?: Partial<SpriteNormalizationMeta> | null,
  fallbackVirtualSize: number = DEFAULT_VIRTUAL_SPRITE_SIZE,
): SpriteNormalizationMeta | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const nw = Math.max(1, Math.round(Number(raw.naturalWidth) || 1));
  const nh = Math.max(1, Math.round(Number(raw.naturalHeight) || 1));
  const vs = Math.round(
    clampNumber(
      Number(raw.virtualSize) || fallbackVirtualSize,
      SPRITE_SETTINGS_LIMITS.minVirtualSize,
      SPRITE_SETTINGS_LIMITS.maxVirtualSize,
    ),
  );
  const rb = raw.bounds;
  const minX = Math.max(0, Math.min(nw - 1, Math.round(Number(rb?.minX) || 0)));
  const minY = Math.max(0, Math.min(nh - 1, Math.round(Number(rb?.minY) || 0)));
  const maxX = Math.max(minX, Math.min(nw - 1, Math.round(Number(rb?.maxX ?? nw - 1))));
  const maxY = Math.max(minY, Math.min(nh - 1, Math.round(Number(rb?.maxY ?? nh - 1))));
  const bW = Math.max(1, maxX - minX + 1);
  const bH = Math.max(1, maxY - minY + 1);
  const anchorXRatio = Number(
    clampNumber(Number(rb?.anchorXRatio) || 0.5, 0.1, 0.9).toFixed(3),
  );
  return {
    naturalWidth: nw,
    naturalHeight: nh,
    virtualSize: vs,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: bW,
      height: bH,
      widthRatio: Number((bW / nw).toFixed(3)),
      heightRatio: Number((bH / nh).toFixed(3)),
      anchorXRatio,
    },
    ...(typeof raw.offsetX === 'number' && Number.isFinite(raw.offsetX)
      ? {
          offsetX: Math.round(
            clampNumber(raw.offsetX, SPRITE_SETTINGS_LIMITS.minOffset, SPRITE_SETTINGS_LIMITS.maxOffset),
          ),
        }
      : {}),
    ...(typeof raw.offsetY === 'number' && Number.isFinite(raw.offsetY)
      ? {
          offsetY: Math.round(
            clampNumber(raw.offsetY, SPRITE_SETTINGS_LIMITS.minOffset, SPRITE_SETTINGS_LIMITS.maxOffset),
          ),
        }
      : {}),
    ...(typeof raw.scale === 'number' && Number.isFinite(raw.scale)
      ? {
          scale: Number(
            clampNumber(
              raw.scale,
              SPRITE_SETTINGS_LIMITS.minStateScale,
              SPRITE_SETTINGS_LIMITS.maxStateScale,
            ).toFixed(2),
          ),
        }
      : {}),
    ...(typeof raw.updatedAt === 'string' && raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function clampCharacterSpriteSettings(
  raw?: Partial<CharacterSpriteSettings> | null,
  fallbackAnimFps?: number,
): CharacterSpriteSettings {
  const virtualSize = Math.round(
    clampNumber(
      Number(raw?.virtualSize) || DEFAULT_VIRTUAL_SPRITE_SIZE,
      SPRITE_SETTINGS_LIMITS.minVirtualSize,
      SPRITE_SETTINGS_LIMITS.maxVirtualSize,
    ),
  );
  const animFps = Math.round(
    clampNumber(
      Number(raw?.animFps) || Number(fallbackAnimFps) || DEFAULT_CHARACTER_SPRITE_SETTINGS.animFps,
      SPRITE_SETTINGS_LIMITS.minAnimFps,
      SPRITE_SETTINGS_LIMITS.maxAnimFps,
    ),
  );
  const attackDurationSec = Number(
    clampNumber(
      Number(raw?.attackDurationSec) || DEFAULT_CHARACTER_SPRITE_SETTINGS.attackDurationSec,
      SPRITE_SETTINGS_LIMITS.minAttackDurationSec,
      SPRITE_SETTINGS_LIMITS.maxAttackDurationSec,
    ).toFixed(2),
  );
  const hitDurationSec = Number(
    clampNumber(
      Number(raw?.hitDurationSec) || DEFAULT_CHARACTER_SPRITE_SETTINGS.hitDurationSec,
      SPRITE_SETTINGS_LIMITS.minHitDurationSec,
      SPRITE_SETTINGS_LIMITS.maxHitDurationSec,
    ).toFixed(2),
  );
  const deathDurationSec = Number(
    clampNumber(
      Number(raw?.deathDurationSec) || DEFAULT_CHARACTER_SPRITE_SETTINGS.deathDurationSec,
      SPRITE_SETTINGS_LIMITS.minDeathDurationSec,
      SPRITE_SETTINGS_LIMITS.maxDeathDurationSec,
    ).toFixed(2),
  );
  const offsetX = Math.round(
    clampNumber(
      Number(raw?.offsetX) || 0,
      SPRITE_SETTINGS_LIMITS.minOffset,
      SPRITE_SETTINGS_LIMITS.maxOffset,
    ),
  );
  const offsetY = Math.round(
    clampNumber(
      Number(raw?.offsetY) || 0,
      SPRITE_SETTINGS_LIMITS.minOffset,
      SPRITE_SETTINGS_LIMITS.maxOffset,
    ),
  );

  let perStateMeta: Partial<Record<CharacterStateKey | PoseKey, SpriteNormalizationMeta>> | undefined;
  if (raw?.perStateMeta && typeof raw.perStateMeta === 'object') {
    const entries: Array<[string, SpriteNormalizationMeta]> = [];
    for (const [k, v] of Object.entries(raw.perStateMeta)) {
      const clamped = clampSpriteNormalizationMeta(v, virtualSize);
      if (clamped) entries.push([k, clamped]);
    }
    if (entries.length > 0) {
      perStateMeta = Object.fromEntries(entries) as Partial<
        Record<CharacterStateKey | PoseKey, SpriteNormalizationMeta>
      >;
    }
  }

  return {
    virtualSize,
    animFps,
    attackDurationSec,
    hitDurationSec,
    deathDurationSec,
    offsetX,
    offsetY,
    ...(perStateMeta ? { perStateMeta } : {}),
  };
}

export interface SpriteOpaqueBounds {
  x: number;
  y: number;
  w: number;
  h: number;
  footW: number;
  anchorX: number;
  anchorXRatio: number;
  isEmpty: boolean;
}

export function computeOpaqueBoundsFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold: number = 40,
): SpriteOpaqueBounds {
  const sw = Math.max(1, Math.round(width));
  const sh = Math.max(1, Math.round(height));
  let minX = sw;
  let minY = sh;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (data[(y * sw + x) * 4 + 3] >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      x: 0,
      y: 0,
      w: sw,
      h: sh,
      footW: sw,
      anchorX: sw * 0.5,
      anchorXRatio: 0.5,
      isEmpty: true,
    };
  }

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const footStartY = Math.max(minY, maxY - Math.floor(h * 0.18));
  let footMinX = maxX;
  let footMaxX = minX;
  let footSumX = 0;
  let footCount = 0;
  for (let fy = footStartY; fy <= maxY; fy++) {
    for (let fx = minX; fx <= maxX; fx++) {
      if (data[(fy * sw + fx) * 4 + 3] >= alphaThreshold) {
        if (fx < footMinX) footMinX = fx;
        if (fx > footMaxX) footMaxX = fx;
        footSumX += fx;
        footCount += 1;
      }
    }
  }

  const footW = footCount > 0 ? Math.max(1, footMaxX - footMinX + 1) : w;
  const rawAnchorX = footCount > 0 ? footSumX / footCount + 0.5 : minX + w * 0.5;
  const clampedAnchorX = Math.max(minX + w * 0.25, Math.min(minX + w * 0.75, rawAnchorX));
  const anchorXRatio = (clampedAnchorX - minX) / Math.max(1, w);

  return {
    x: minX,
    y: minY,
    w,
    h,
    footW,
    anchorX: clampedAnchorX,
    anchorXRatio: Number(anchorXRatio.toFixed(3)),
    isEmpty: false,
  };
}

export interface VirtualSpriteDrawInput {
  srcW: number;
  srcH: number;
  bounds?: {
    x: number;
    y: number;
    w: number;
    h: number;
    anchorXRatio?: number;
  } | null;
  maxW: number;
  targetH: number;
  anchorX: number;
  groundY: number;
  animState?: string;
  idleRefAspect?: number | null;
  virtualSize?: number;
  offsetX?: number;
  offsetY?: number;
  stateScale?: number;
}

export interface VirtualSpriteDrawRect {
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  visualW: number;
  visualH: number;
  anchorX: number;
  anchorY: number;
}

/**
 * Fits any sprite resolution or padding inside a unified virtual display box anchored
 * at the bottom-center ground contact point (anchorX, groundY) without stretching
 * or shrinking the hero body unfairly on wide poses like Attack.
 */
export function computeVirtualSpriteDrawRect(
  input: VirtualSpriteDrawInput,
): VirtualSpriteDrawRect {
  const safeSrcW = Math.max(1, input.srcW || 1);
  const safeSrcH = Math.max(1, input.srcH || 1);
  const b =
    input.bounds && input.bounds.w > 0 && input.bounds.h > 0
      ? input.bounds
      : { x: 0, y: 0, w: safeSrcW, h: safeSrcH, anchorXRatio: 0.5 };

  const baseMaxW = Math.max(8, input.maxW);
  const baseTargetH = Math.max(8, input.targetH);
  // Wide attack poses (e.g. sword/arm reach) receive extra horizontal allowance
  // inside the virtual render envelope so the hero's body height stays consistent.
  const effectiveMaxW =
    input.animState === 'attack'
      ? Math.max(baseMaxW, Math.round(baseTargetH * 1.45))
      : Math.max(baseMaxW, Math.round(baseTargetH * 1.05));

  const baseScale = Math.min(
    effectiveMaxW / Math.max(1, b.w),
    baseTargetH / Math.max(1, b.h),
  );
  const stateScale = clampNumber(
    Number(input.stateScale) || 1,
    SPRITE_SETTINGS_LIMITS.minStateScale,
    SPRITE_SETTINGS_LIMITS.maxStateScale,
  );
  const scale = baseScale * stateScale;
  const virtualSize = Math.max(32, Number(input.virtualSize) || DEFAULT_VIRTUAL_SPRITE_SIZE);
  const pxPerVirtualUnit = baseTargetH / virtualSize;
  const dxPx = (Number(input.offsetX) || 0) * pxPerVirtualUnit;
  const dyPx = (Number(input.offsetY) || 0) * pxPerVirtualUnit;

  const anchorRatio = clampNumber(Number(b.anchorXRatio) || 0.5, 0.25, 0.75);
  const finalAnchorX = input.anchorX + dxPx;
  const finalAnchorY = input.groundY + dyPx;

  return {
    x: finalAnchorX - (b.x + b.w * anchorRatio) * scale,
    y: finalAnchorY - (b.y + b.h) * scale,
    w: safeSrcW * scale,
    h: safeSrcH * scale,
    scale,
    visualW: b.w * scale,
    visualH: b.h * scale,
    anchorX: finalAnchorX,
    anchorY: finalAnchorY,
  };
}

export interface SpriteUploadAnalysisResult {
  passed: boolean;
  needsBgRemoval: boolean;
  errorMessage?: string;
  warnings: string[];
  technicalCheck: TechnicalImageCheckResult;
  normalizationMeta?: SpriteNormalizationMeta;
  previewDataUrl?: string;
  naturalWidth: number;
  naturalHeight: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Файл повреждён или не распознан как изображение.'));
    img.src = src;
  });
}

export async function analyzeUploadedCharacterSpriteFile(
  file: File,
  options?: {
    virtualSize?: number;
    referenceBoundsList?: Array<{ widthRatio: number; heightRatio: number }>;
  },
): Promise<SpriteUploadAnalysisResult> {
  const virtualSize = Math.round(
    clampNumber(
      Number(options?.virtualSize) || DEFAULT_VIRTUAL_SPRITE_SIZE,
      SPRITE_SETTINGS_LIMITS.minVirtualSize,
      SPRITE_SETTINGS_LIMITS.maxVirtualSize,
    ),
  );
  const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
  const formatOk = allowedMimes.includes(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);

  if (!formatOk) {
    const msg = 'Поддерживаются только изображения PNG, JPG или WEBP.';
    return {
      passed: false,
      needsBgRemoval: false,
      errorMessage: msg,
      warnings: [msg],
      naturalWidth: 0,
      naturalHeight: 0,
      technicalCheck: {
        passed: false,
        fileName: file.name,
        mimeType: file.type,
        width: 0,
        height: 0,
        hasAlpha: false,
        alphaRatio: 0,
        aspectOk: false,
        warnings: [msg],
        checkedAt: new Date().toISOString(),
      },
    };
  }

  let dataUrl = '';
  let img: HTMLImageElement;
  try {
    dataUrl = await readFileAsDataUrl(file);
    img = await loadHtmlImage(dataUrl);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Не удалось открыть файл изображения. Проверь, что файл не повреждён.';
    return {
      passed: false,
      needsBgRemoval: false,
      errorMessage: msg,
      warnings: [msg],
      naturalWidth: 0,
      naturalHeight: 0,
      technicalCheck: {
        passed: false,
        fileName: file.name,
        mimeType: file.type,
        width: 0,
        height: 0,
        hasAlpha: false,
        alphaRatio: 0,
        aspectOk: false,
        warnings: [msg],
        checkedAt: new Date().toISOString(),
      },
    };
  }

  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (!nw || !nh) {
    const msg = 'Изображение имеет нулевой размер и не может использоваться в игре.';
    return {
      passed: false,
      needsBgRemoval: false,
      errorMessage: msg,
      warnings: [msg],
      naturalWidth: 0,
      naturalHeight: 0,
      technicalCheck: {
        passed: false,
        fileName: file.name,
        mimeType: file.type,
        width: 0,
        height: 0,
        hasAlpha: false,
        alphaRatio: 0,
        aspectOk: false,
        warnings: [msg],
        checkedAt: new Date().toISOString(),
      },
    };
  }

  const sampleCanvas = document.createElement('canvas');
  const sampleMax = 256;
  const scale = Math.min(1, sampleMax / Math.max(nw, nh));
  const sw = Math.max(1, Math.round(nw * scale));
  const sh = Math.max(1, Math.round(nh * scale));
  sampleCanvas.width = sw;
  sampleCanvas.height = sh;
  const ctx = sampleCanvas.getContext('2d');
  if (!ctx) {
    const msg = 'Браузер не смог проанализировать пиксели изображения.';
    return {
      passed: false,
      needsBgRemoval: false,
      errorMessage: msg,
      warnings: [msg],
      naturalWidth: nw,
      naturalHeight: nh,
      technicalCheck: {
        passed: false,
        fileName: file.name,
        mimeType: file.type,
        width: nw,
        height: nh,
        hasAlpha: false,
        alphaRatio: 0,
        aspectOk: false,
        warnings: [msg],
        checkedAt: new Date().toISOString(),
      },
    };
  }

  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(img, 0, 0, sw, sh);
  const rgba = ctx.getImageData(0, 0, sw, sh).data;

  const technicalCheck = analyzeCharacterRasterPixels(rgba, sw, sh, nw, nh, {
    fileName: file.name,
    mimeType: file.type,
    referenceBoundsList: options?.referenceBoundsList,
  });

  const opaque = computeOpaqueBoundsFromRgba(rgba, sw, sh, 40);
  const invScale = 1 / scale;
  const minX = Math.max(0, Math.min(nw - 1, Math.floor(opaque.x * invScale)));
  const minY = Math.max(0, Math.min(nh - 1, Math.floor(opaque.y * invScale)));
  const maxX = Math.max(minX, Math.min(nw - 1, Math.ceil((opaque.x + opaque.w) * invScale) - 1));
  const maxY = Math.max(minY, Math.min(nh - 1, Math.ceil((opaque.y + opaque.h) * invScale) - 1));

  const normalizationMeta = clampSpriteNormalizationMeta(
    {
      naturalWidth: nw,
      naturalHeight: nh,
      virtualSize,
      bounds: {
        minX,
        minY,
        maxX,
        maxY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        widthRatio: (maxX - minX + 1) / nw,
        heightRatio: (maxY - minY + 1) / nh,
        anchorXRatio: opaque.anchorXRatio,
      },
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      updatedAt: new Date().toISOString(),
    },
    virtualSize,
  );

  const needsBgRemoval = Boolean(!opaque.isEmpty && !technicalCheck.hasAlpha && !technicalCheck.isClipped);

  return {
    passed: technicalCheck.passed,
    needsBgRemoval,
    errorMessage: technicalCheck.passed ? undefined : technicalCheck.warnings[0],
    warnings: technicalCheck.warnings,
    technicalCheck,
    normalizationMeta,
    previewDataUrl: dataUrl,
    naturalWidth: nw,
    naturalHeight: nh,
  };
}

export function poseSlotToStateKey(slot: CharacterPoseSlotKey): CharacterStateKey {
  if (slot === 'runA' || slot === 'runB') return 'run';
  return slot;
}
