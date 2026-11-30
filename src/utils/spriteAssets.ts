import type { AssetPurpose, MarkEmotion } from '../types/project';

export const GENERATED_IMAGES = {
  studioBackground: '/src/assets/images/studio_background_1796050065217.jpg',
  markPortrait: '/src/assets/images/mark_art_director_1796050066488.jpg',
  markFullbody: '/src/assets/images/mark_director_fullbody_1796063903244.jpg',
  markExpressionsPrimary: '/src/assets/images/mark_3d_expressions_primary_1796057912492.jpg',
  markExpressionsExtra: '/src/assets/images/mark_3d_expressions_extra_1796057912068.jpg',
  rewardsSheet: '/src/assets/images/casual_rewards_pack_1796050067671.jpg',
  caveBackground: '/src/assets/images/backup_game_cave_bg_1796050068185.jpg',
  heroAndItemsSheet: '/src/assets/images/backup_game_hero_and_items_1796050069029.jpg',
  worldsGalleryA: '/src/assets/images/worlds_gallery_a_1796057913315.jpg',
  worldsGalleryB: '/src/assets/images/worlds_gallery_b_1796057914967.jpg',
  visualStylesShowcase: '/src/assets/images/visual_styles_showcase_1796057916114.jpg',
  gameSplashScene: '/src/assets/images/casual_game_splash_scene_1796057915451.jpg',
} as const;

interface QuadrantSpec {
  src: string;
  col: 0 | 1;
  row: 0 | 1;
  removeWhiteBg: boolean;
  fullImage?: boolean;
}

const SPRITE_SPECS: Record<string, QuadrantSpec> = {
  // Unified 3D Mark (full-body standing + studio director emotions)
  'mark-fullbody': {
    src: GENERATED_IMAGES.markFullbody,
    col: 0,
    row: 0,
    fullImage: true,
    removeWhiteBg: true,
  },
  'mark-welcome': {
    src: GENERATED_IMAGES.markFullbody,
    col: 0,
    row: 0,
    fullImage: true,
    removeWhiteBg: true,
  },
  'mark-speaking': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'mark-explaining': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'mark-thinking': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'mark-approved': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  'mark-interested': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 0,
    removeWhiteBg: true,
  },
  'mark-waiting': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'mark-concerned': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'mark-celebrating': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  // Rewards
  recoin: {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 0,
    row: 0,
    removeWhiteBg: true,
  },
  'save-chest': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'medal-star': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'medal-palette': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  // Backup kit items
  'backup-hero': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 0,
    row: 0,
    removeWhiteBg: true,
  },
  'backup-robot': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'backup-key': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'backup-map': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  // Illustrated 16:9 game worlds (no white keying)
  'world-forest': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'world-space': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'world-desert': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'world-underwater': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  'world-cyber': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'world-ice': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'world-clouds': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'world-amusement': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  // Visual art styles showcase (16:9 quadrants)
  'style-3d': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'style-2d': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'style-pixel': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'style-fairytale': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
};

const cachedDataUrls = new Map<string, Promise<string>>();
const imageLoadCache = new Map<string, Promise<HTMLImageElement>>();

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  const existing = imageLoadCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Не удалось загрузить изображение ${src}`));
    img.src = src;
  });
  imageLoadCache.set(src, promise);
  return promise;
}

/**
 * Flood-fill near-white background connected to quadrant edges so interior white details
 * (like Mark's t-shirt or eyes) stay intact while outer white backdrop becomes transparent.
 */
function keyOuterWhiteBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isNearWhite = (idx: number) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r > 235 && g > 235 && b > 235 && maxC - minC < 22;
  };

  const pushIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (isNearWhite(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    const p = idx * 4;
    data[p + 3] = 0;

    if (x > 0) pushIfBg(x - 1, y);
    if (x < width - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < height - 1) pushIfBg(x, y + 1);
  }

  // Soft 1px edge feathering next to transparent pixels
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;
      const hasTransparentNeighbor =
        data[((y - 1) * width + x) * 4 + 3] === 0 ||
        data[((y + 1) * width + x) * 4 + 3] === 0 ||
        data[(y * width + x - 1) * 4 + 3] === 0 ||
        data[(y * width + x + 1) * 4 + 3] === 0;
      if (hasTransparentNeighbor && data[p] > 210 && data[p + 1] > 210 && data[p + 2] > 210) {
        data[p + 3] = 90;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

async function sliceSpriteCanvas(spec: QuadrantSpec): Promise<HTMLCanvasElement> {
  const img = await loadHtmlImage(spec.src);
  const canvas = document.createElement('canvas');

  if (spec.fullImage) {
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (spec.removeWhiteBg) {
      keyOuterWhiteBackground(ctx, canvas.width, canvas.height);
    }
    return canvas;
  }

  const quadW = Math.floor(img.naturalWidth / 2);
  const quadH = Math.floor(img.naturalHeight / 2);
  const pad = spec.removeWhiteBg ? Math.floor(Math.min(quadW, quadH) * 0.02) : 2;

  canvas.width = quadW - pad * 2;
  canvas.height = quadH - pad * 2;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');

  ctx.drawImage(
    img,
    spec.col * quadW + pad,
    spec.row * quadH + pad,
    canvas.width,
    canvas.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  if (spec.removeWhiteBg) {
    keyOuterWhiteBackground(ctx, canvas.width, canvas.height);
  }
  return canvas;
}

export function getExtractedSpriteUrl(spriteKey: string): Promise<string> {
  if (spriteKey === 'mark-portrait') {
    return Promise.resolve(GENERATED_IMAGES.markPortrait);
  }
  if (spriteKey === 'backup-cave') {
    return Promise.resolve(GENERATED_IMAGES.caveBackground);
  }
  if (spriteKey === 'game-splash-scene') {
    return Promise.resolve(GENERATED_IMAGES.gameSplashScene);
  }

  const existing = cachedDataUrls.get(spriteKey);
  if (existing) return existing;

  const spec = SPRITE_SPECS[spriteKey];
  if (!spec) {
    return Promise.resolve(GENERATED_IMAGES.markFullbody);
  }

  const promise = sliceSpriteCanvas(spec)
    .then((canvas) => canvas.toDataURL('image/png'))
    .catch(() => spec.src);

  cachedDataUrls.set(spriteKey, promise);
  return promise;
}

export function getMarkSpriteKey(emotion: MarkEmotion): string {
  switch (emotion) {
    case 'portrait':
      return 'mark-fullbody';
    case 'welcome':
      return 'mark-welcome';
    case 'speaking':
    case 'explaining':
      return 'mark-speaking';
    case 'thinking':
      return 'mark-thinking';
    case 'interested':
      return 'mark-interested';
    case 'waiting':
      return 'mark-waiting';
    case 'concerned':
      return 'mark-concerned';
    case 'approved':
      return 'mark-approved';
    case 'celebrating':
      return 'mark-celebrating';
    default:
      return 'mark-welcome';
  }
}

export interface BackupKitAssetItem {
  id: string;
  spriteKey: string;
  fileName: string;
  label: string;
  purpose: AssetPurpose;
  description: string;
}

export const BACKUP_STUDIO_ASSETS: BackupKitAssetItem[] = [
  {
    id: 'cave-bg',
    spriteKey: 'backup-cave',
    fileName: 'crystal_cave_location.jpg',
    label: 'Кристальная пещера (фон 16:9)',
    purpose: 'background',
    description: 'Готовая локация с древней аркой, факелом и свободным низом под диалог.',
  },
  {
    id: 'explorer-boy',
    spriteKey: 'backup-hero',
    fileName: 'explorer_leo_character.png',
    label: 'Исследователь Лео (персонаж)',
    purpose: 'character',
    description: 'Главный герой-путешественник на прозрачном фоне для Figma.',
  },
  {
    id: 'helper-robot',
    spriteKey: 'backup-robot',
    fileName: 'helper_pixel_robot.png',
    label: 'Робот-помощник Пиксель (персонаж)',
    purpose: 'character',
    description: 'Компаньон героя на прозрачном фоне.',
  },
  {
    id: 'golden-key',
    spriteKey: 'backup-key',
    fileName: 'ancient_golden_key.png',
    label: 'Золотой ключ (предмет)',
    purpose: 'collectible',
    description: 'Собираемый предмет для уровня раннера.',
  },
  {
    id: 'treasure-map',
    spriteKey: 'backup-map',
    fileName: 'rolled_treasure_map.png',
    label: 'Карта сокровищ (предмет)',
    purpose: 'collectible',
    description: 'Бонусный предмет-артефакт для уровня.',
  },
];

export async function createBackupAssetBlob(
  item: BackupKitAssetItem,
): Promise<{ blob: Blob; width: number; height: number; hasAlpha: boolean }> {
  if (item.spriteKey === 'backup-cave') {
    const res = await fetch(GENERATED_IMAGES.caveBackground);
    const blob = await res.blob();
    const img = await loadHtmlImage(GENERATED_IMAGES.caveBackground);
    return {
      blob,
      width: img.naturalWidth,
      height: img.naturalHeight,
      hasAlpha: false,
    };
  }

  const spec = SPRITE_SPECS[item.spriteKey];
  if (!spec) {
    throw new Error('Неизвестный резервный ассет');
  }
  const canvas = await sliceSpriteCanvas(spec);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Не удалось сформировать PNG'))),
      'image/png',
    );
  });
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    hasAlpha: true,
  };
}
