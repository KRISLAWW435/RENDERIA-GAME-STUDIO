import {
  segmentCharacterSilhouetteMask,
  type HeroBgContrastAnalysis,
} from './videoSpriteProcessor';

export interface WhiteBgRemovalResult {
  removedPixels: number;
  remainingOpaquePixels: number;
  totalPixels: number;
  contrastAnalysis?: HeroBgContrastAnalysis;
}

/**
 * Silhouette- and edge-aware border-seeded background remover for static pose PNGs.
 * Removes connected solid/near-white background while using Sobel edge barriers to protect
 * white/silver hair, light clothing, enclosed eyes, and soft highlights.
 */
export function removeWhiteBackgroundFloodFill(
  rgbaData: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 36,
): WhiteBgRemovalResult {
  const totalPixels = width * height;
  if (width <= 0 || height <= 0 || rgbaData.length < totalPixels * 4) {
    return { removedPixels: 0, remainingOpaquePixels: 0, totalPixels: 0 };
  }

  const seg = segmentCharacterSilhouetteMask(rgbaData, width, height, {
    tolerance,
    edgeFeather: true,
    despill: true,
  });
  if (seg.despillRgba.length === rgbaData.length) {
    rgbaData.set(seg.despillRgba);
  }

  return {
    removedPixels: seg.removal.removedPixels,
    remainingOpaquePixels: seg.removal.remainingOpaquePixels,
    totalPixels: seg.removal.totalPixels,
    contrastAnalysis: seg.contrastAnalysis,
  };
}

export async function removeWhiteBackgroundFromFile(
  file: File,
  tolerance = 36,
): Promise<{
  file: File;
  previewUrl: string;
  stats: WhiteBgRemovalResult;
  originalRgba: Uint8ClampedArray;
  autoMask: Uint8Array;
  width: number;
  height: number;
}> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось загрузить изображение для очистки фона'));
      el.src = srcUrl;
    });

    const width = Math.max(1, img.naturalWidth);
    const height = Math.max(1, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const originalRgba = new Uint8ClampedArray(imageData.data);
    const seg = segmentCharacterSilhouetteMask(originalRgba, width, height, {
      tolerance,
      edgeFeather: true,
      despill: true,
    });
    imageData.data.set(seg.despillRgba);
    ctx.putImageData(imageData, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Не удалось сохранить PNG с прозрачностью'))),
        'image/png',
      );
    });
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const outFile = new File([blob], `${baseName}_nobg.png`, { type: 'image/png' });
    const previewUrl = URL.createObjectURL(outFile);
    return {
      file: outFile,
      previewUrl,
      stats: {
        removedPixels: seg.removal.removedPixels,
        remainingOpaquePixels: seg.removal.remainingOpaquePixels,
        totalPixels: seg.removal.totalPixels,
        contrastAnalysis: seg.contrastAnalysis,
      },
      originalRgba,
      autoMask: seg.mask,
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

