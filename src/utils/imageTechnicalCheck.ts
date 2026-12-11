import type {
  PlatformSizeId,
  TechnicalImageCheckBounds,
  TechnicalImageCheckResult,
} from '../types/project';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Файл не распознан как изображение'));
    img.src = src;
  });
}

export function isJpegImageFile(file: Pick<File, 'name' | 'type'>): boolean {
  return (
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    /\.jpe?g$/i.test(file.name || '')
  );
}

export interface CharacterPixelAnalysisOptions {
  fileName?: string;
  mimeType?: string;
  mode?: 'character' | 'platform' | 'object';
  expectedPlatformSize?: PlatformSizeId;
  referenceBoundsList?: Array<Pick<TechnicalImageCheckBounds, 'widthRatio' | 'heightRatio'>>;
}

export function computeLaplacianSharpness(
  data: Uint8ClampedArray,
  sw: number,
  sh: number,
): number {
  if (sw < 3 || sh < 3) return 0;
  let sumAbs = 0;
  let count = 0;
  for (let y = 1; y < sh - 1; y++) {
    for (let x = 1; x < sw - 1; x++) {
      const idx = (y * sw + x) * 4;
      if (data[idx + 3] < 200) continue;
      const top = ((y - 1) * sw + x) * 4;
      const bottom = ((y + 1) * sw + x) * 4;
      const left = (y * sw + (x - 1)) * 4;
      const right = (y * sw + (x + 1)) * 4;
      if (
        data[top + 3] < 160 ||
        data[bottom + 3] < 160 ||
        data[left + 3] < 160 ||
        data[right + 3] < 160
      ) {
        continue;
      }
      const luma = (o: number) => 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      const lap = Math.abs(
        4 * luma(idx) - luma(top) - luma(bottom) - luma(left) - luma(right),
      );
      sumAbs += lap;
      count += 1;
    }
  }
  return count > 0 ? Number((sumAbs / count).toFixed(2)) : 0;
}

export function analyzeCharacterRasterPixels(
  data: Uint8ClampedArray,
  sw: number,
  sh: number,
  naturalWidth: number,
  naturalHeight: number,
  options: CharacterPixelAnalysisOptions = {},
): TechnicalImageCheckResult {
  const totalPixels = Math.max(1, sw * sh);
  let transparentPixels = 0;
  let nonEmptyPixels = 0;
  let edgeOpaquePixels = 0;
  let edgeTotalPixels = 0;

  let minX = sw;
  let minY = sh;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const alpha = data[idx + 3];
      if (alpha < 200) {
        transparentPixels += 1;
      }
      if (alpha >= 40) {
        nonEmptyPixels += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (x === 0 || x === sw - 1 || y === 0 || y === sh - 1) {
        edgeTotalPixels += 1;
        if (alpha > 220) edgeOpaquePixels += 1;
      }
    }
  }

  const mode = options.mode || 'character';
  const isPlatform = mode === 'platform';
  const isObject = mode === 'object';
  const isJpg =
    options.mimeType === 'image/jpeg' ||
    options.mimeType === 'image/jpg' ||
    /\.jpe?g$/i.test(options.fileName || '');

  const alphaThreshold = isPlatform || isObject ? 0.03 : 0.05;
  const alphaRatio = transparentPixels / totalPixels;
  const hasAlpha = !isJpg && alphaRatio >= alphaThreshold;
  const edgeOpaqueRatio = edgeTotalPixels > 0 ? edgeOpaquePixels / edgeTotalPixels : 0;
  const ratio = naturalWidth / Math.max(1, naturalHeight);

  const bounds: TechnicalImageCheckBounds | undefined =
    maxX >= minX && maxY >= minY
      ? {
          minX: Number((minX / sw).toFixed(3)),
          maxX: Number(((maxX + 1) / sw).toFixed(3)),
          minY: Number((minY / sh).toFixed(3)),
          maxY: Number(((maxY + 1) / sh).toFixed(3)),
          widthRatio: Number(((maxX - minX + 1) / sw).toFixed(3)),
          heightRatio: Number(((maxY - minY + 1) / sh).toFixed(3)),
        }
      : undefined;

  const isEmpty = nonEmptyPixels < Math.max(16, Math.round(totalPixels * 0.002));
  const touchesEdgesHard = isPlatform
    ? edgeOpaqueRatio > 0.72
    : edgeOpaqueRatio > 0.35;
  const isClipped = !isEmpty && hasAlpha && touchesEdgesHard;
  const sharpnessScore = !isEmpty ? computeLaplacianSharpness(data, sw, sh) : 0;

  const minReqWidth = isPlatform || isObject ? 96 : 120;
  const minReqHeight = isPlatform ? 64 : isObject ? 96 : 120;

  const warnings: string[] = [];
  let qualityWarning: string | undefined;
  if (naturalWidth < minReqWidth || naturalHeight < minReqHeight) {
    warnings.push(
      `Файл слишком маленький (${naturalWidth}×${naturalHeight}) — скачай в большем качестве (минимум ${minReqWidth}×${minReqHeight}).`,
    );
  } else if (!isPlatform && (naturalWidth < 180 || naturalHeight < 180)) {
    qualityWarning = `Разрешение ${naturalWidth}×${naturalHeight} невысокое — для чётких контуров лучше от 220×220.`;
  }
  if (isEmpty) {
    warnings.push('Изображение пустое — в файле не найден видимый объект.');
  } else if (isJpg) {
    warnings.push(
      'Формат JPG не поддерживает прозрачный фон (фон не прозрачный) — вокруг объекта останется прямоугольный фон. Удали фон в PhotoRoom или встроенном редакторе и загрузи PNG.',
    );
  } else if (!hasAlpha) {
    warnings.push(
      'Фон не прозрачный — вокруг объекта остался сплошной фон. Удали фон в PhotoRoom или встроенном редакторе и сохрани PNG.',
    );
  } else if (isClipped && !isPlatform) {
    warnings.push(
      'Объект обрезан у края кадра — создай изображение заново так, чтобы он помещался целиком.',
    );
  } else if (sharpnessScore > 0 && sharpnessScore < 4.5 && Math.max(naturalWidth, naturalHeight) >= 120) {
    qualityWarning =
      'Изображение выглядит слегка размытым — используй более чёткий исходник PNG без растягивания.';
  }

  let scaleWarning: string | undefined;
  if (
    bounds &&
    options.referenceBoundsList &&
    options.referenceBoundsList.length > 0 &&
    hasAlpha &&
    !isEmpty
  ) {
    const avgHeightRatio =
      options.referenceBoundsList.reduce((acc, item) => acc + item.heightRatio, 0) /
      options.referenceBoundsList.length;
    if (
      avgHeightRatio > 0 &&
      (bounds.heightRatio > avgHeightRatio * 1.85 || bounds.heightRatio < avgHeightRatio * 0.45)
    ) {
      scaleWarning =
        'Размер фигуры заметно отличается от других поз — проверь высоту в полоске Align Poses и масштабе.';
    }
  }

  const aspectOk = isPlatform
    ? naturalWidth >= minReqWidth && naturalHeight >= minReqHeight && ratio >= 0.5 && ratio <= 4.5
    : naturalWidth >= minReqWidth && naturalHeight >= minReqHeight && ratio >= 0.35 && ratio <= 2.4;

  const effectiveRatio =
    isPlatform && hasAlpha && bounds && bounds.widthRatio > 0 && bounds.heightRatio > 0
      ? (naturalWidth * bounds.widthRatio) / Math.max(1, naturalHeight * bounds.heightRatio)
      : ratio;

  if (isPlatform && hasAlpha && options.expectedPlatformSize === '1x1' && effectiveRatio > 1.45) {
    qualityWarning =
      'Ты выбрал маленький блок 1×1, а картинка получилась вытянутой. Проверь превью на сетке — для блока 1×1 лучше подходит формат 1:1 «Профиль».';
  } else if (isPlatform && hasAlpha && options.expectedPlatformSize === '2x1' && effectiveRatio < 1.35) {
    qualityWarning =
      'Ты выбрал широкую платформу 2×1, а картинка почти квадратная. Проверь превью на сетке — для платформы 2×1 лучше выбрать формат 16:9 «Широкий экран».';
  } else if (isPlatform && hasAlpha && options.expectedPlatformSize === '2x1' && effectiveRatio > 2.95) {
    qualityWarning =
      'Ты выбрал платформу 2×1, а картинка очень длинная. Проверь превью на сетке — возможно, для такой дороги лучше подойдёт размер 3×1.';
  } else if (isPlatform && hasAlpha && options.expectedPlatformSize === '3x1' && effectiveRatio < 2.1) {
    qualityWarning =
      'Ты выбрал длинную платформу 3×1, а картинка недостаточно вытянутая. Проверь превью на сетке — для длинной платформы лучше подходит формат 4:1 «Панорама».';
  }

  const passed =
    naturalWidth >= minReqWidth &&
    naturalHeight >= minReqHeight &&
    hasAlpha &&
    !isEmpty &&
    (isPlatform ? true : !isClipped);

  return {
    passed,
    fileName: options.fileName,
    mimeType: options.mimeType,
    width: naturalWidth,
    height: naturalHeight,
    hasAlpha,
    alphaRatio,
    aspectOk,
    bounds,
    isClipped,
    nonEmptyPixels,
    scaleWarning,
    sharpnessScore,
    qualityWarning,
    warnings,
    checkedAt: new Date().toISOString(),
  };
}

export async function runTechnicalImageCheck(
  file: File,
  kind: 'background' | 'character' | 'artwork' | 'platform' | 'object',
  options?: {
    expectedPlatformSize?: PlatformSizeId;
    referenceBoundsList?: Array<Pick<TechnicalImageCheckBounds, 'widthRatio' | 'heightRatio'>>;
  },
): Promise<TechnicalImageCheckResult> {
  const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
  const formatOk = allowedMimes.includes(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);

  if (!formatOk) {
    return {
      passed: false,
      fileName: file.name,
      mimeType: file.type,
      width: 0,
      height: 0,
      hasAlpha: false,
      alphaRatio: 0,
      aspectOk: false,
      warnings: ['Поддерживаются только изображения PNG, JPG или WEBP.'],
      checkedAt: new Date().toISOString(),
    };
  }

  let dataUrl = '';
  let img: HTMLImageElement;
  try {
    dataUrl = await readFileAsDataUrl(file);
    img = await loadImage(dataUrl);
  } catch (err) {
    return {
      passed: false,
      fileName: file.name,
      mimeType: file.type,
      width: 0,
      height: 0,
      hasAlpha: false,
      alphaRatio: 0,
      aspectOk: false,
      warnings: [
        err instanceof Error
          ? err.message
          : 'Файл повреждён или не декодируется как изображение.',
      ],
      checkedAt: new Date().toISOString(),
    };
  }

  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const sampleCanvas = document.createElement('canvas');
  const maxDim = 256;
  const scale = Math.min(1, maxDim / Math.max(width, height, 1));
  sampleCanvas.width = Math.max(1, Math.round(width * scale));
  sampleCanvas.height = Math.max(1, Math.round(height * scale));
  const ctx = sampleCanvas.getContext('2d');

  if (!ctx) {
    return {
      passed: false,
      fileName: file.name,
      mimeType: file.type,
      width,
      height,
      hasAlpha: false,
      alphaRatio: 0,
      aspectOk: false,
      warnings: ['Не удалось проверить пиксели изображения в браузере.'],
      checkedAt: new Date().toISOString(),
    };
  }

  ctx.imageSmoothingEnabled = scale < 1;
  if (scale < 1) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.clearRect(0, 0, sampleCanvas.width, sampleCanvas.height);
  ctx.drawImage(img, 0, 0, sampleCanvas.width, sampleCanvas.height);
  const data = ctx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
  const sw = sampleCanvas.width;
  const sh = sampleCanvas.height;

  if (kind === 'background' || kind === 'artwork') {
    let transparentPixels = 0;
    const totalPixels = sw * sh;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 200) transparentPixels += 1;
    }
    const alphaRatio = totalPixels > 0 ? transparentPixels / totalPixels : 0;
    const hasAlpha = alphaRatio >= 0.05;
    const ratio = width / Math.max(1, height);
    const warnings: string[] = [];
    const aspectOk = ratio >= 1.25 && width >= 640 && height >= 360;
    const subjectLabel = kind === 'artwork' ? 'цельной заставки' : 'фона экрана';
    if (width < 640 || height < 360) {
      warnings.push(`Разрешение ${width}×${height} маловато — лучше минимум 960×540 (16:9).`);
    }
    if (ratio < 1.25) {
      warnings.push(`Изображение вертикальное или квадратное — для ${subjectLabel} нужен формат 16:9.`);
    }
    return {
      passed: width >= 480 && height >= 270,
      fileName: file.name,
      mimeType: file.type,
      width,
      height,
      hasAlpha,
      alphaRatio,
      aspectOk,
      warnings,
      checkedAt: new Date().toISOString(),
    };
  }

  return analyzeCharacterRasterPixels(data, sw, sh, width, height, {
    fileName: file.name,
    mimeType: file.type,
    mode: kind === 'platform' || kind === 'object' ? kind : 'character',
    expectedPlatformSize: options?.expectedPlatformSize,
    referenceBoundsList: options?.referenceBoundsList,
  });
}
