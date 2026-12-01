export interface WhiteBgRemovalResult {
  removedPixels: number;
  remainingOpaquePixels: number;
  totalPixels: number;
}

/**
 * Pure border-seeded BFS flood-fill background remover.
 * Removes near-white pixels connected to the image edges while keeping enclosed interior
 * white/light pixels (eyes, teeth, clothing highlights) intact.
 * Works both in browser ImageData and in Node unit tests.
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

  const tol = Math.max(4, Math.min(95, tolerance));
  const minChannelThreshold = Math.max(120, 255 - tol * 1.45);
  const chromaThreshold = Math.max(12, Math.round(tol * 0.72));
  const softEdgeRange = Math.max(10, Math.round(tol * 0.45));

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const isBgCandidate = (idx: number): boolean => {
    const o = idx * 4;
    const a = rgbaData[o + 3];
    if (a <= 12) return true;
    const r = rgbaData[o];
    const g = rgbaData[o + 1];
    const b = rgbaData[o + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= minChannelThreshold && maxC - minC <= chromaThreshold;
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    if (!isBgCandidate(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  // Seed BFS from all 4 outer borders
  for (let x = 0; x < width; x++) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  let removedPixels = 0;
  while (head < tail) {
    const idx = queue[head++];
    const o = idx * 4;
    if (rgbaData[o + 3] > 0) {
      rgbaData[o + 3] = 0;
      removedPixels++;
    }
    const x = idx % width;
    const y = (idx - x) / width;
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }

  // Light feathering for 1px semi-white halo bordering newly transparent pixels
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (visited[idx]) continue;
      const o = idx * 4;
      const a = rgbaData[o + 3];
      if (a <= 20) continue;

      const hasClearedNeighbor =
        visited[idx - 1] || visited[idx + 1] || visited[idx - width] || visited[idx + width];
      if (!hasClearedNeighbor) continue;

      const r = rgbaData[o];
      const g = rgbaData[o + 1];
      const b = rgbaData[o + 2];
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      const nearThreshold = minChannelThreshold - softEdgeRange;
      if (minC >= nearThreshold && maxC - minC <= chromaThreshold + 12) {
        const dist = Math.max(0, Math.min(1, (minChannelThreshold - minC) / softEdgeRange));
        rgbaData[o + 3] = Math.round(a * dist * 0.72);
      }
    }
  }

  let remainingOpaquePixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (rgbaData[i * 4 + 3] > 16) remainingOpaquePixels++;
  }

  return {
    removedPixels,
    remainingOpaquePixels,
    totalPixels,
  };
}

export async function removeWhiteBackgroundFromFile(
  file: File,
  tolerance = 36,
): Promise<{
  file: File;
  previewUrl: string;
  stats: WhiteBgRemovalResult;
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
    const stats = removeWhiteBackgroundFloodFill(imageData.data, width, height, tolerance);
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
    return { file: outFile, previewUrl, stats };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}
