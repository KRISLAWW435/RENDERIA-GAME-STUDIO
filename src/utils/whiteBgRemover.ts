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
    const totalPixels = width * height;
    let transparentPixels = 0;
    for (let i = 0; i < totalPixels; i++) {
      if (originalRgba[i * 4 + 3] <= 24) transparentPixels++;
    }
    let borderTransparent = 0;
    let borderTotal = 0;
    for (let x = 0; x < width; x++) {
      borderTotal += 2;
      if (originalRgba[x * 4 + 3] <= 24) borderTransparent++;
      if (originalRgba[((height - 1) * width + x) * 4 + 3] <= 24) borderTransparent++;
    }
    for (let y = 1; y < height - 1; y++) {
      borderTotal += 2;
      if (originalRgba[y * width * 4 + 3] <= 24) borderTransparent++;
      if (originalRgba[(y * width + width - 1) * 4 + 3] <= 24) borderTransparent++;
    }
    const borderTransparentRatio = borderTotal > 0 ? borderTransparent / borderTotal : 0;
    const transparentRatio = totalPixels > 0 ? transparentPixels / totalPixels : 0;
    const isAlreadyTransparent = borderTransparentRatio >= 0.45 && transparentRatio >= 0.04;

    if (isAlreadyTransparent) {
      const alphaMask = new Uint8Array(totalPixels);
      for (let i = 0; i < totalPixels; i++) {
        alphaMask[i] = originalRgba[i * 4 + 3];
      }
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Не удалось сохранить PNG с прозрачностью'))),
          'image/png',
        );
      });
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const outFile = new File([blob], `${baseName}.png`, { type: 'image/png' });
      const previewUrl = URL.createObjectURL(outFile);
      return {
        file: outFile,
        previewUrl,
        stats: {
          removedPixels: 0,
          remainingOpaquePixels: totalPixels - transparentPixels,
          totalPixels,
        },
        originalRgba,
        autoMask: alphaMask,
        width,
        height,
      };
    }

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

