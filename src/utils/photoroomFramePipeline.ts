import JSZip from 'jszip';
import { imageFileToRgbaFrame, rgbaFrameToPngFile, type RgbaFrame } from './videoSpriteProcessor';

export const PHOTOROOM_URL = 'https://www.photoroom.com/tools/background-remover';

export interface PhotoRoomChecklistItem {
  id: string;
  label: string;
}

export const PHOTOROOM_QUALITY_CHECKLIST: readonly PhotoRoomChecklistItem[] = [
  {
    id: 'no-white-spots',
    label: 'Вокруг персонажа не осталось белых или серых пятен.',
  },
  {
    id: 'clean-gaps',
    label: 'Между руками, ногами и волосами нет остатков фона.',
  },
  {
    id: 'hair-details',
    label: 'Волосы и тонкие детали не исчезли.',
  },
  {
    id: 'no-holes',
    label: 'Внутри персонажа нет случайных прозрачных дыр.',
  },
  {
    id: 'no-halo',
    label: 'По краям нет белого ореола.',
  },
  {
    id: 'shoes-intact',
    label: 'Обувь и другие части персонажа полностью сохранены.',
  },
  {
    id: 'truly-transparent',
    label: 'Фон действительно прозрачный.',
  },
] as const;

export const PHOTOROOM_GUIDE_STEPS: readonly string[] = [
  'Скачай кадр на компьютер.',
  'Открой PhotoRoom.',
  'Загрузи изображение.',
  'Подожди, пока сервис автоматически удалит фон.',
  'Проверь волосы, руки, ноги и мелкие детали.',
  'Нажми Download.',
  'Выбери PNG с прозрачным фоном.',
  'Вернись в RENDERIA GAME STUDIO и загрузи результат.',
] as const;

export const JPG_REJECT_ERROR =
  'Формат JPG не подходит: в нём нет прозрачного фона. Скачай из PhotoRoom PNG с прозрачностью.';

export const JUMP_VIDEO_REJECT_ERROR =
  'Для прыжка видео не нужно — загрузи одну PNG-картинку позы на прозрачном фоне.';

export function isVideoFileNameOrType(fileName: string, mimeType?: string): boolean {
  const lower = (fileName || '').trim().toLowerCase();
  const mime = (mimeType || '').trim().toLowerCase();
  if (mime.startsWith('video/')) return true;
  return /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(lower);
}

export function hasVideoMagicBytes(bytes: Uint8Array): boolean {
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return true;
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return true;
  }
  return false;
}

export function formatFrameExportFileName(motion: 'run' | 'jump', slotIndex: number): string {
  const num = String(Math.max(1, slotIndex + 1)).padStart(2, '0');
  return `${motion}_${num}.png`;
}

export function isJpgFileNameOrType(fileName: string, mimeType?: string): boolean {
  const lower = (fileName || '').trim().toLowerCase();
  const mime = (mimeType || '').trim().toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg') return true;
  return /\.(jpe?g|jfif)$/i.test(lower);
}

export function hasJpegMagicBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export function hasPngMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

export interface TransparentPngInspection {
  valid: boolean;
  hasTransparency: boolean;
  isEmpty: boolean;
  transparentRatio: number;
  borderTransparentRatio: number;
  opaqueRatio: number;
  errorMessage?: string;
  warningMessage?: string;
}

export function inspectTransparentPngBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  fileName: string,
  mimeType?: string,
): TransparentPngInspection {
  if (isJpgFileNameOrType(fileName, mimeType)) {
    return {
      valid: false,
      hasTransparency: false,
      isEmpty: false,
      transparentRatio: 0,
      borderTransparentRatio: 0,
      opaqueRatio: 1,
      errorMessage: JPG_REJECT_ERROR,
    };
  }

  const totalPixels = Math.max(0, width * height);
  if (width <= 0 || height <= 0 || rgba.length < totalPixels * 4) {
    return {
      valid: false,
      hasTransparency: false,
      isEmpty: true,
      transparentRatio: 0,
      borderTransparentRatio: 0,
      opaqueRatio: 0,
      errorMessage: 'Файл повреждён или пустой — попробуй загрузить PNG ещё раз.',
    };
  }

  let transparentPixels = 0;
  let opaquePixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    const a = rgba[i * 4 + 3];
    if (a <= 24) {
      transparentPixels++;
    } else {
      opaquePixels++;
    }
  }

  let borderTransparent = 0;
  let borderTotal = 0;
  for (let x = 0; x < width; x++) {
    borderTotal += 2;
    if (rgba[x * 4 + 3] <= 24) borderTransparent++;
    if (rgba[((height - 1) * width + x) * 4 + 3] <= 24) borderTransparent++;
  }
  for (let y = 1; y < height - 1; y++) {
    borderTotal += 2;
    if (rgba[y * width * 4 + 3] <= 24) borderTransparent++;
    if (rgba[(y * width + width - 1) * 4 + 3] <= 24) borderTransparent++;
  }

  const transparentRatio = transparentPixels / totalPixels;
  const opaqueRatio = opaquePixels / totalPixels;
  const borderTransparentRatio = borderTotal > 0 ? borderTransparent / borderTotal : 0;

  if (opaqueRatio < 0.005) {
    return {
      valid: false,
      hasTransparency: true,
      isEmpty: true,
      transparentRatio,
      borderTransparentRatio,
      opaqueRatio,
      errorMessage:
        'Кадр получился пустым — персонаж полностью исчез. Попробуй обработать его в PhotoRoom снова.',
    };
  }

  if (transparentRatio < 0.03 && borderTransparentRatio < 0.12) {
    return {
      valid: false,
      hasTransparency: false,
      isEmpty: false,
      transparentRatio,
      borderTransparentRatio,
      opaqueRatio,
      errorMessage:
        'У этого PNG фон остался непрозрачным. В PhotoRoom выбери скачивание PNG с прозрачным фоном.',
    };
  }

  const warningMessage =
    borderTransparentRatio < 0.45
      ? 'По краям кадра ещё может оставаться фон — проверь его на тёмном и светлом фоне.'
      : undefined;

  return {
    valid: true,
    hasTransparency: true,
    isEmpty: false,
    transparentRatio,
    borderTransparentRatio,
    opaqueRatio,
    warningMessage,
  };
}

export async function inspectUploadedFramePng(
  file: File,
  maxDim = 1024,
): Promise<{
  frame?: RgbaFrame;
  inspection: TransparentPngInspection;
}> {
  if (isJpgFileNameOrType(file.name, file.type)) {
    return {
      inspection: {
        valid: false,
        hasTransparency: false,
        isEmpty: false,
        transparentRatio: 0,
        borderTransparentRatio: 0,
        opaqueRatio: 1,
        errorMessage: JPG_REJECT_ERROR,
      },
    };
  }

  try {
    const headerBuf = await file.slice(0, 16).arrayBuffer();
    const header = new Uint8Array(headerBuf);
    if (hasJpegMagicBytes(header)) {
      return {
        inspection: {
          valid: false,
          hasTransparency: false,
          isEmpty: false,
          transparentRatio: 0,
          borderTransparentRatio: 0,
          opaqueRatio: 1,
          errorMessage: JPG_REJECT_ERROR,
        },
      };
    }
    if (header.length >= 8 && !hasPngMagicBytes(header)) {
      return {
        inspection: {
          valid: false,
          hasTransparency: false,
          isEmpty: false,
          transparentRatio: 0,
          borderTransparentRatio: 0,
          opaqueRatio: 1,
          errorMessage: 'Нужен именно PNG-файл с прозрачным фоном (JPG и другие форматы не подходят).',
        },
      };
    }
  } catch {
    // Fallback to image decode check below
  }

  const frame = await imageFileToRgbaFrame(file, maxDim);
  const inspection = inspectTransparentPngBuffer(
    frame.rgba,
    frame.width,
    frame.height,
    file.name,
    file.type,
  );
  return {
    ...(inspection.valid ? { frame } : {}),
    inspection,
  };
}

export interface JumpPosePngInspection extends TransparentPngInspection {
  isClipped: boolean;
  borderClean: boolean;
  hasInteriorHoles: boolean;
  hasContourHalo: boolean;
  width: number;
  height: number;
  recommendation?: string;
}

function detectJumpInteriorHolesAndHalo(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): { hasInteriorHoles: boolean; hasContourHalo: boolean } {
  const total = width * height;
  if (total <= 0) {
    return { hasInteriorHoles: false, hasContourHalo: false };
  }

  // 1. Exterior transparent flood-fill from image borders to find enclosed interior holes
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const tryPush = (idx: number) => {
    if (visited[idx]) return;
    if (rgba[idx * 4 + 3] <= 24) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    tryPush(x);
    tryPush((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    tryPush(y * width);
    tryPush(y * width + (width - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) tryPush(idx - 1);
    if (x < width - 1) tryPush(idx + 1);
    if (y > 0) tryPush(idx - width);
    if (y < height - 1) tryPush(idx + width);
  }

  let enclosedTransparentCount = 0;
  let contourCount = 0;
  let contourLightHaloCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const off = idx * 4;
      const a = rgba[off + 3];
      if (a <= 24) {
        if (!visited[idx]) enclosedTransparentCount++;
        continue;
      }

      const touchesTransparent =
        (x > 0 && rgba[(idx - 1) * 4 + 3] <= 24) ||
        (x < width - 1 && rgba[(idx + 1) * 4 + 3] <= 24) ||
        (y > 0 && rgba[(idx - width) * 4 + 3] <= 24) ||
        (y < height - 1 && rgba[(idx + width) * 4 + 3] <= 24);

      if (touchesTransparent) {
        contourCount++;
        const r = rgba[off];
        const g = rgba[off + 1];
        const b = rgba[off + 2];
        const lum = (r + g + b) / 3;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (a < 210 && lum >= 215 && sat <= 45) {
          contourLightHaloCount++;
        }
      }
    }
  }

  const hasInteriorHoles = enclosedTransparentCount >= 12;
  const hasContourHalo =
    contourCount > 0 &&
    contourLightHaloCount >= 12 &&
    contourLightHaloCount / contourCount >= 0.12;

  return { hasInteriorHoles, hasContourHalo };
}

export function inspectJumpPosePngBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  fileName: string,
  mimeType?: string,
): JumpPosePngInspection {
  const base = inspectTransparentPngBuffer(rgba, width, height, fileName, mimeType);
  if (!base.valid) {
    let recommendation: string | undefined;
    if (isJpgFileNameOrType(fileName, mimeType)) {
      recommendation =
        'Открой PhotoRoom, удали фон и скачай файл именно в формате PNG с прозрачным фоном (не JPG).';
    } else if (base.isEmpty) {
      recommendation =
        'Похоже, кадр пустой. Сгенерируй позу прыжка ещё раз с контрастным фоном и удали фон в PhotoRoom.';
    } else if (!base.hasTransparency) {
      recommendation =
        'У этого PNG нет прозрачности. В PhotoRoom выбери «Download» → «Transparent PNG» и загрузи полученный файл.';
    }
    return {
      ...base,
      isClipped: false,
      borderClean: false,
      hasInteriorHoles: false,
      hasContourHalo: false,
      width,
      height,
      recommendation,
    };
  }

  let topTouch = 0;
  let bottomTouch = 0;
  let leftTouch = 0;
  let rightTouch = 0;
  for (let x = 0; x < width; x++) {
    if (rgba[x * 4 + 3] > 60) topTouch++;
    if (rgba[((height - 1) * width + x) * 4 + 3] > 60) bottomTouch++;
  }
  for (let y = 0; y < height; y++) {
    if (rgba[y * width * 4 + 3] > 60) leftTouch++;
    if (rgba[(y * width + width - 1) * 4 + 3] > 60) rightTouch++;
  }

  const maxEdgeTouchRatio = Math.max(
    topTouch / Math.max(1, width),
    bottomTouch / Math.max(1, width),
    leftTouch / Math.max(1, height),
    rightTouch / Math.max(1, height),
  );
  const isClipped = maxEdgeTouchRatio > 0.35 || base.borderTransparentRatio < 0.72;
  const borderClean = base.borderTransparentRatio >= 0.88 && !isClipped;
  const { hasInteriorHoles, hasContourHalo } = detectJumpInteriorHolesAndHalo(
    rgba,
    width,
    height,
  );

  if (isClipped && base.borderTransparentRatio < 0.65) {
    return {
      ...base,
      valid: false,
      isClipped: true,
      borderClean: false,
      hasInteriorHoles,
      hasContourHalo,
      width,
      height,
      errorMessage:
        'По краям кадра остался фон или герой сильно обрезан — проверь картинку и очисти фон в PhotoRoom.',
      recommendation:
        'Убедись, что герой полностью помещается в кадре со свободными отступами, удали фон в PhotoRoom и скачай PNG с прозрачностью.',
    };
  }

  const warnings: string[] = [];
  if (isClipped) {
    warnings.push(
      'Кажется, герой касается края кадра — лучше оставить небольшие отступы вокруг позы, чтобы ноги и руки не обрезались.',
    );
  } else if (!borderClean) {
    warnings.push(
      'На границах кадра могут оставаться мелкие следы фона — проверь позу на тёмном и светлом фоне.',
    );
  }
  if (hasInteriorHoles) {
    warnings.push(
      'Внутри силуэта героя заметны прозрачные отверстия — проверь картинку на тёмном и светлом фоне.',
    );
  }
  if (hasContourHalo) {
    warnings.push(
      'По контуру героя заметен светлый ореол — проверь края на тёмном фоне и при необходимости дочисти в PhotoRoom.',
    );
  }
  if (warnings.length === 0 && base.warningMessage) {
    warnings.push(base.warningMessage);
  }
  const warningMessage = warnings.length > 0 ? warnings[0] : undefined;

  return {
    ...base,
    isClipped,
    borderClean,
    hasInteriorHoles,
    hasContourHalo,
    width,
    height,
    warningMessage,
    recommendation: warningMessage
      ? 'Переключи фон предпросмотра на Тёмный и Светлый. Если заметны пятна, дочисти картинку в PhotoRoom.'
      : undefined,
  };
}

export async function inspectSingleJumpPosePng(
  file: File,
  maxDim = 1024,
): Promise<{
  frame?: RgbaFrame;
  inspection: JumpPosePngInspection;
}> {
  if (isVideoFileNameOrType(file.name, file.type)) {
    return {
      inspection: {
        valid: false,
        hasTransparency: false,
        isEmpty: false,
        isClipped: false,
        borderClean: false,
        hasInteriorHoles: false,
        hasContourHalo: false,
        width: 0,
        height: 0,
        transparentRatio: 0,
        borderTransparentRatio: 0,
        opaqueRatio: 1,
        errorMessage: JUMP_VIDEO_REJECT_ERROR,
        recommendation: 'Сделай одну статичную картинку позы прыжка в формате PNG с прозрачным фоном.',
      },
    };
  }

  if (isJpgFileNameOrType(file.name, file.type)) {
    return {
      inspection: {
        valid: false,
        hasTransparency: false,
        isEmpty: false,
        isClipped: false,
        borderClean: false,
        hasInteriorHoles: false,
        hasContourHalo: false,
        width: 0,
        height: 0,
        transparentRatio: 0,
        borderTransparentRatio: 0,
        opaqueRatio: 1,
        errorMessage: JPG_REJECT_ERROR,
        recommendation:
          'Открой PhotoRoom, удали фон и нажми Download в формате PNG с прозрачным фоном (не JPG).',
      },
    };
  }

  try {
    const headerBuf = await file.slice(0, 16).arrayBuffer();
    const header = new Uint8Array(headerBuf);
    if (hasVideoMagicBytes(header)) {
      return {
        inspection: {
          valid: false,
          hasTransparency: false,
          isEmpty: false,
          isClipped: false,
          borderClean: false,
          hasInteriorHoles: false,
          hasContourHalo: false,
          width: 0,
          height: 0,
          transparentRatio: 0,
          borderTransparentRatio: 0,
          opaqueRatio: 1,
          errorMessage: JUMP_VIDEO_REJECT_ERROR,
          recommendation: 'Для позы прыжка загрузи PNG-картинку, а не видеофайл.',
        },
      };
    }
    if (hasJpegMagicBytes(header)) {
      return {
        inspection: {
          valid: false,
          hasTransparency: false,
          isEmpty: false,
          isClipped: false,
          borderClean: false,
          hasInteriorHoles: false,
          hasContourHalo: false,
          width: 0,
          height: 0,
          transparentRatio: 0,
          borderTransparentRatio: 0,
          opaqueRatio: 1,
          errorMessage: JPG_REJECT_ERROR,
          recommendation:
            'Файл внутри оказался JPG, хотя расширение может быть другим. Сохрани из PhotoRoom настоящий PNG с прозрачностью.',
        },
      };
    }
    if (header.length >= 8 && !hasPngMagicBytes(header)) {
      return {
        inspection: {
          valid: false,
          hasTransparency: false,
          isEmpty: false,
          isClipped: false,
          borderClean: false,
          hasInteriorHoles: false,
          hasContourHalo: false,
          width: 0,
          height: 0,
          transparentRatio: 0,
          borderTransparentRatio: 0,
          opaqueRatio: 1,
          errorMessage: 'Нужен именно PNG-файл с прозрачным фоном (JPG и другие форматы не подходят).',
          recommendation: 'Скачай из PhotoRoom картинку в формате PNG с прозрачным фоном.',
        },
      };
    }
  } catch {
    // Fallback to image decode check below
  }

  try {
    const frame = await imageFileToRgbaFrame(file, maxDim);
    const inspection = inspectJumpPosePngBuffer(
      frame.rgba,
      frame.width,
      frame.height,
      file.name,
      file.type,
    );
    return {
      ...(inspection.valid ? { frame } : {}),
      inspection,
    };
  } catch {
    return {
      inspection: {
        valid: false,
        hasTransparency: false,
        isEmpty: true,
        isClipped: false,
        borderClean: false,
        hasInteriorHoles: false,
        hasContourHalo: false,
        width: 0,
        height: 0,
        transparentRatio: 0,
        borderTransparentRatio: 0,
        opaqueRatio: 0,
        errorMessage: 'Не удалось прочитать изображение. Попробуй сохранить PNG из PhotoRoom ещё раз.',
        recommendation: 'Проверь, что файл не повреждён и действительно сохранён как PNG.',
      },
    };
  }
}

export interface ParsedFrameOrdinal {
  slotIndex: number | null;
  confidence: 'exact' | 'ordinal' | 'ambiguous';
}

export function parseFrameOrdinalFromFileName(
  fileName: string,
  motion: 'run' | 'jump',
): ParsedFrameOrdinal {
  const baseName = (fileName || '')
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[^.]+$/, '')
    .trim()
    .toLowerCase();

  if (!baseName) {
    return { slotIndex: null, confidence: 'ambiguous' };
  }

  // Strip common PhotoRoom / bg-remover / browser duplicate suffixes
  const cleaned = baseName
    .replace(/\s*\(\d+\)\s*$/g, '')
    .replace(/(?:[-_](?:photoroom|nobg|removebg(?:-preview)?|transparent|cutout|bg[-_]?removed))+$/gi, '')
    .trim();

  // Exact prefix match: run_01, run-1, jump_03, hero_run_2
  const exactRegex = new RegExp(`^(?:hero[-_])?${motion}[-_]?0*(\\d{1,2})$`, 'i');
  const exactMatch = cleaned.match(exactRegex);
  if (exactMatch) {
    const num = Number(exactMatch[1]);
    if (Number.isFinite(num) && num >= 1) {
      return { slotIndex: num - 1, confidence: 'exact' };
    }
  }

  // Opposite motion explicitly mentioned -> reject auto-match so child maps manually
  const otherMotion = motion === 'run' ? 'jump' : 'run';
  if (new RegExp(`(?:^|[-_])${otherMotion}(?:[-_]|\\d|$)`, 'i').test(cleaned)) {
    return { slotIndex: null, confidence: 'ambiguous' };
  }

  // Generic framed names: frame_01, кадр_02, 01, 2
  const genericPatterns = [
    /^(?:frame|кадр|img|sprite)[-_ ]?0*(\d{1,2})$/i,
    /^0*(\d{1,2})$/,
  ];
  for (const pat of genericPatterns) {
    const m = cleaned.match(pat);
    if (m) {
      const num = Number(m[1]);
      if (Number.isFinite(num) && num >= 1) {
        return { slotIndex: num - 1, confidence: 'ordinal' };
      }
    }
  }

  // Trailing 1-2 digit number after separator, ONLY if there are no long numeric timestamps elsewhere
  const allNumbers = cleaned.match(/\d+/g) || [];
  if (allNumbers.length === 1 && allNumbers[0].length <= 2) {
    const num = Number(allNumbers[0]);
    if (Number.isFinite(num) && num >= 1) {
      return { slotIndex: num - 1, confidence: 'ordinal' };
    }
  }

  return { slotIndex: null, confidence: 'ambiguous' };
}

export interface NamedUploadEntry {
  id: string;
  fileName: string;
}

export interface MatchedFrameUpload<T extends NamedUploadEntry> {
  entry: T;
  slotIndex: number;
  confidence: 'exact' | 'ordinal';
}

export interface UnmatchedFrameUpload<T extends NamedUploadEntry> {
  entry: T;
  reason: string;
  suggestedSlotIndex: number | null;
}

export interface FrameBatchMatchResult<T extends NamedUploadEntry> {
  matched: Array<MatchedFrameUpload<T>>;
  needsManualMapping: Array<UnmatchedFrameUpload<T>>;
}

export function matchUploadedFilesToFrameSlots<T extends NamedUploadEntry>(
  entries: T[],
  slotCount: number,
  motion: 'run' | 'jump',
): FrameBatchMatchResult<T> {
  const candidates = new Map<
    number,
    Array<{ entry: T; confidence: 'exact' | 'ordinal' }>
  >();
  const needsManualMapping: Array<UnmatchedFrameUpload<T>> = [];

  for (const entry of entries) {
    const parsed = parseFrameOrdinalFromFileName(entry.fileName, motion);
    if (
      parsed.slotIndex === null ||
      parsed.confidence === 'ambiguous' ||
      parsed.slotIndex < 0 ||
      parsed.slotIndex >= slotCount
    ) {
      const outOfRange =
        parsed.slotIndex !== null && parsed.slotIndex >= slotCount;
      needsManualMapping.push({
        entry,
        reason: outOfRange
          ? `Номер в имени «${entry.fileName}» выходит за пределы кадров (1–${slotCount}).`
          : `Не удалось точно определить номер кадра из имени «${entry.fileName}».`,
        suggestedSlotIndex:
          parsed.slotIndex !== null && parsed.slotIndex >= 0 && parsed.slotIndex < slotCount
            ? parsed.slotIndex
            : null,
      });
      continue;
    }

    const list = candidates.get(parsed.slotIndex) || [];
    list.push({ entry, confidence: parsed.confidence });
    candidates.set(parsed.slotIndex, list);
  }

  const matched: Array<MatchedFrameUpload<T>> = [];
  for (const [slotIndex, items] of Array.from(candidates.entries()).sort((a, b) => a[0] - b[0])) {
    if (items.length === 1) {
      matched.push({
        entry: items[0].entry,
        slotIndex,
        confidence: items[0].confidence,
      });
    } else {
      for (const item of items) {
        needsManualMapping.push({
          entry: item.entry,
          reason: `Несколько файлов претендуют на Кадр ${slotIndex + 1} — выбери вручную, куда положить каждый.`,
          suggestedSlotIndex: slotIndex,
        });
      }
    }
  }

  return {
    matched,
    needsManualMapping,
  };
}

export async function buildFramesZipBlobFromEntries(
  entries: Array<{ fileName: string; data: Uint8Array | ArrayBuffer | Blob }>,
): Promise<Blob> {
  const zip = new JSZip();
  for (const entry of entries) {
    const cleanName = entry.fileName.replace(/[/\\]+/g, '_');
    if (entry.data instanceof Blob) {
      zip.file(cleanName, await entry.data.arrayBuffer());
    } else {
      zip.file(cleanName, entry.data);
    }
  }
  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function buildOriginalFramesZipFromSlots(
  slots: Array<{ slotIndex: number; frame: RgbaFrame | null; deleted: boolean }>,
  motion: 'run' | 'jump',
): Promise<{ blob: Blob; zipFileName: string; count: number }> {
  const entries: Array<{ fileName: string; data: Blob }> = [];
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot || slot.deleted || !slot.frame) continue;
    const fileName = formatFrameExportFileName(motion, i);
    const { file } = await rgbaFrameToPngFile(
      slot.frame.rgba,
      slot.frame.width,
      slot.frame.height,
      fileName,
    );
    entries.push({ fileName, data: file });
  }
  const blob = await buildFramesZipBlobFromEntries(entries);
  return {
    blob,
    zipFileName: `${motion}_frames_for_photoroom.zip`,
    count: entries.length,
  };
}

function isUnsafeZipPath(entryPath: string): boolean {
  if (!entryPath) return true;
  if (entryPath.startsWith('/') || entryPath.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(entryPath)) return true;
  return entryPath.split(/[\\/]/).some((part) => part === '..');
}

export async function extractPngFilesFromZip(zipFile: File): Promise<{
  pngFiles: File[];
  rejectedFiles: Array<{ fileName: string; reason: string }>;
}> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(zipFile);
  } catch {
    throw new Error('Не удалось открыть ZIP-архив. Убедись, что файл не повреждён.');
  }

  const pngFiles: File[] = [];
  const rejectedFiles: Array<{ fileName: string; reason: string }> = [];

  const names = Object.keys(zip.files).sort((a, b) => a.localeCompare(b));
  for (const fullPath of names) {
    if (isUnsafeZipPath(fullPath)) {
      throw new Error(`Недопустимый путь в архиве: ${fullPath}`);
    }
    const zipEntry = zip.files[fullPath];
    if (!zipEntry || zipEntry.dir) continue;
    if (fullPath.startsWith('__MACOSX/')) continue;
    const baseName = fullPath.split(/[\\/]/).pop() || '';
    if (!baseName || baseName.startsWith('.')) continue;

    if (isJpgFileNameOrType(baseName)) {
      rejectedFiles.push({
        fileName: baseName,
        reason: JPG_REJECT_ERROR,
      });
      continue;
    }

    if (!baseName.toLowerCase().endsWith('.png')) {
      continue;
    }

    const bytes = new Uint8Array(await zipEntry.async('uint8array'));
    if (hasJpegMagicBytes(bytes)) {
      rejectedFiles.push({
        fileName: baseName,
        reason: JPG_REJECT_ERROR,
      });
      continue;
    }

    pngFiles.push(new File([bytes], baseName, { type: 'image/png' }));
  }

  return {
    pngFiles,
    rejectedFiles,
  };
}
