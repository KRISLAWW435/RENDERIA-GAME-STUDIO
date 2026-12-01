import type {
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

export interface CharacterPixelAnalysisOptions {
  fileName?: string;
  mimeType?: string;
  referenceBoundsList?: Array<Pick<TechnicalImageCheckBounds, 'widthRatio' | 'heightRatio'>>;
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

  const alphaRatio = transparentPixels / totalPixels;
  const hasAlpha = alphaRatio >= 0.05;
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
  const touchesEdgesHard = edgeOpaqueRatio > 0.35;
  const isClipped = !isEmpty && hasAlpha && touchesEdgesHard;

  const warnings: string[] = [];
  if (naturalWidth < 120 || naturalHeight < 120) {
    warnings.push(
      `Файл слишком маленький (${naturalWidth}×${naturalHeight}) — скачай в большем качестве (минимум 120×120).`,
    );
  }
  if (isEmpty) {
    warnings.push('Изображение пустое — в файле не найден видимый герой.');
  } else if (!hasAlpha) {
    warnings.push(
      'Фон не прозрачный — удали фон во встроенном инструменте или в PhotoRoom и сохрани PNG.',
    );
  } else if (isClipped) {
    warnings.push(
      'Герой обрезан у края кадра — создай изображение заново так, чтобы голова, руки и ноги помещались целиком.',
    );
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

  const aspectOk = naturalWidth >= 120 && naturalHeight >= 120 && ratio >= 0.35 && ratio <= 2.4;
  const passed =
    naturalWidth >= 120 &&
    naturalHeight >= 120 &&
    hasAlpha &&
    !isEmpty &&
    !isClipped;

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
    warnings,
    checkedAt: new Date().toISOString(),
  };
}

export async function runTechnicalImageCheck(
  file: File,
  kind: 'background' | 'character' | 'artwork',
  options?: {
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
    referenceBoundsList: options?.referenceBoundsList,
  });
}
