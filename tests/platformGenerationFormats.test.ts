import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { analyzeCharacterRasterPixels } from '../src/utils/imageTechnicalCheck.ts';
import {
  PLATFORM_SIZE_OPTIONS,
  buildLesson3PlatformPrompt,
  getPlatformSizeSpec,
} from '../src/utils/lesson3Prompts.ts';
import {
  computeProportionalPlatformFit,
  evaluatePlatformAspectMismatch,
  getPlatformVirtualDimensions,
  trimTransparentBordersFromRgba,
} from '../src/utils/platformNormalization.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function makeRgbaWithPaddedObject(
  w: number,
  h: number,
  rect: { x0: number; y0: number; x1: number; y1: number },
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inside = x >= rect.x0 && x < rect.x1 && y >= rect.y0 && y < rect.y1;
      rgba[idx] = inside ? 40 : 0;
      rgba[idx + 1] = inside ? 170 : 0;
      rgba[idx + 2] = inside ? 160 : 0;
      rgba[idx + 3] = inside ? 255 : 0;
    }
  }
  return rgba;
}

test('Nano Banana generation format hints & prompt rules match 1x1, 2x1, and 3x1 specs', () => {
  const s1 = getPlatformSizeSpec('1x1');
  assert.equal(s1.generationFormatRatio, '1:1');
  assert.equal(s1.generationFormatName, 'Профиль');
  assert.equal(s1.generationFormatHint, 'Формат для генерации: 1:1 · Профиль');
  assert.ok(s1.generationFormatExplanation.includes('квадратный формат'));
  assert.ok(s1.promptFormatRequirement.includes('компактный квадратный объект'));
  assert.deepEqual(getPlatformVirtualDimensions('1x1').width, 256);
  assert.deepEqual(getPlatformVirtualDimensions('1x1').height, 256);

  const s2 = getPlatformSizeSpec('2x1');
  assert.equal(s2.generationFormatRatio, '16:9');
  assert.equal(s2.generationFormatName, 'Широкий экран');
  assert.equal(s2.generationFormatHint, 'Формат для генерации: 16:9 · Широкий экран');
  assert.ok(s2.generationFormatExplanation.includes('16:9'));
  assert.ok(s2.promptFormatRequirement.includes('цельная горизонтальная платформа'));
  assert.ok(s2.promptFormatRequirement.includes('Не квадратный блок'));
  assert.deepEqual(getPlatformVirtualDimensions('2x1').width, 512);

  const s3 = getPlatformSizeSpec('3x1');
  assert.equal(s3.generationFormatRatio, '4:1');
  assert.equal(s3.generationFormatName, 'Панорама');
  assert.equal(s3.generationFormatHint, 'Формат для генерации: 4:1 · Панорама');
  assert.ok(s3.generationFormatExplanation.includes('4:1'));
  assert.ok(s3.promptFormatRequirement.includes('единая длинная горизонтальная конструкция'));
  assert.ok(s3.promptFormatRequirement.includes('Не создавать повторяющиеся'));
  assert.deepEqual(getPlatformVirtualDimensions('3x1').width, 768);

  assert.equal(PLATFORM_SIZE_OPTIONS.length, 3);

  const p1 = buildLesson3PlatformPrompt({
    sizeId: '1x1',
    shapeId: 'block',
    styleId: 'stone',
    customIdea: '',
    brief: { world: 'Лесной мир' },
  });
  assert.ok(p1.includes('1:1'));
  assert.ok(p1.includes('Профиль'));
  assert.ok(p1.includes('компактный квадратный объект'));

  const p2 = buildLesson3PlatformPrompt({
    sizeId: '2x1',
    shapeId: 'bridge',
    styleId: 'wood',
    customIdea: '',
    brief: { world: 'Лесной мир' },
  });
  assert.ok(p2.includes('16:9'));
  assert.ok(p2.includes('Широкий экран'));
  assert.ok(p2.includes('Не квадратный блок'));

  const p3 = buildLesson3PlatformPrompt({
    sizeId: '3x1',
    shapeId: 'bridge',
    styleId: 'metal',
    customIdea: '',
    brief: { world: 'Космос' },
  });
  assert.ok(p3.includes('4:1'));
  assert.ok(p3.includes('Панорама'));
  assert.ok(p3.includes('единая длинная горизонтальная конструкция'));
});

test('Transparent margin trimming and proportional top-aligned platform fitting avoid stretching or shrinking in grid cells', () => {
  // Large 200x120 image where platform occupies only center 100x40
  const rgba = makeRgbaWithPaddedObject(200, 120, { x0: 50, y0: 40, x1: 150, y1: 80 });
  const trimmed = trimTransparentBordersFromRgba(rgba, 200, 120, 24, 1);

  assert.equal(trimmed.isEmpty, false);
  assert.equal(trimmed.x, 49);
  assert.equal(trimmed.y, 39);
  assert.equal(trimmed.width, 102);
  assert.equal(trimmed.height, 42);
  assert.ok(trimmed.emptyMarginRatio > 0.75);

  // Proportional fit inside 2x1 virtual box (512x256) preserves exact source aspect ratio
  const fit2x1 = computeProportionalPlatformFit(320, 180, 512, 256);
  assert.ok(fit2x1.drawW <= 512 + 1e-6);
  assert.ok(fit2x1.drawH <= 256 + 1e-6);
  assert.equal(fit2x1.offsetY, 0);
  assert.ok(Math.abs(fit2x1.drawW / fit2x1.drawH - 320 / 180) < 1e-6);
  assert.ok(Math.abs(fit2x1.offsetX - (512 - fit2x1.drawW) / 2) < 1e-6);

  // Tall 1x1 block fits proportionally inside square cell without stretching
  const fit1x1 = computeProportionalPlatformFit(120, 160, 256, 256);
  assert.equal(fit1x1.drawH, 256);
  assert.equal(fit1x1.drawW, 192);
  assert.equal(fit1x1.offsetX, 32);
  assert.equal(fit1x1.offsetY, 0);
});

test('Aspect mismatch checks warn clearly without ever changing the chosen platformSize', () => {
  // 16:9 image uploaded while child selected 1x1 -> warning mentions 1x1 and 1:1 Профиль
  const wideOn1x1 = evaluatePlatformAspectMismatch({
    trimmedWidth: 480,
    trimmedHeight: 270,
    expectedSize: '1x1',
  });
  assert.equal(wideOn1x1.mismatch, true);
  assert.ok(wideOn1x1.warning?.includes('1×1'));
  assert.ok(wideOn1x1.warning?.includes('1:1'));

  // 16:9 image uploaded for 2x1 -> matches cleanly (no mismatch)
  const wideOn2x1 = evaluatePlatformAspectMismatch({
    trimmedWidth: 480,
    trimmedHeight: 270,
    expectedSize: '2x1',
  });
  assert.equal(wideOn2x1.mismatch, false);
  assert.equal(wideOn2x1.warning, undefined);

  // 1:1 square image uploaded for 2x1 -> warns about 16:9 Широкий экран
  const squareOn2x1 = evaluatePlatformAspectMismatch({
    trimmedWidth: 256,
    trimmedHeight: 256,
    expectedSize: '2x1',
  });
  assert.equal(squareOn2x1.mismatch, true);
  assert.ok(squareOn2x1.warning?.includes('16:9'));

  // 16:9 image uploaded for 3x1 -> warns about 4:1 Панорама
  const wideOn3x1 = evaluatePlatformAspectMismatch({
    trimmedWidth: 480,
    trimmedHeight: 270,
    expectedSize: '3x1',
  });
  assert.equal(wideOn3x1.mismatch, true);
  assert.ok(wideOn3x1.warning?.includes('4:1'));

  // 4:1 panoramic image uploaded for 3x1 -> matches cleanly
  const panoOn3x1 = evaluatePlatformAspectMismatch({
    trimmedWidth: 800,
    trimmedHeight: 200,
    expectedSize: '3x1',
  });
  assert.equal(panoOn3x1.mismatch, false);

  // Technical pixel checker evaluates trimmed object bounds (ignores huge transparent padding)
  const paddedWide = makeRgbaWithPaddedObject(200, 200, { x0: 10, y0: 60, x1: 190, y1: 140 });
  const techOn2x1 = analyzeCharacterRasterPixels(paddedWide, 200, 200, 512, 512, {
    fileName: 'padded-wide.png',
    mimeType: 'image/png',
    mode: 'platform',
    expectedPlatformSize: '2x1',
  });
  assert.equal(techOn2x1.passed, true);
  assert.equal(techOn2x1.qualityWarning, undefined);
});

test('UI components, editor, and game runtime wire format hints, modal guide, and proportional rendering without clamp distortion', () => {
  const craftSrc = readSrc('src/components/mission-runner/steps/Lesson3CraftAssetStep.tsx');
  assert.ok(craftSrc.includes('Как выбрать формат?'));
  assert.ok(craftSrc.includes('PlatformFormatGuideModal'));
  assert.ok(craftSrc.includes('normalizePlatformImageFile'));
  assert.ok(craftSrc.includes('platformFormatInfo'));
  assert.ok(craftSrc.includes('defaultTab="grid"'));

  const modalSrc = readSrc('src/components/game-builder/CustomObjectCreatorModal.tsx');
  assert.ok(modalSrc.includes('Как выбрать формат?'));
  assert.ok(modalSrc.includes('PlatformFormatGuideModal'));
  assert.ok(modalSrc.includes('normalizePlatformImageFile'));
  assert.ok(modalSrc.includes('platformFormatInfo'));
  assert.ok(modalSrc.includes('defaultTab="grid"'));

  const guideSrc = readSrc('src/components/common/PlatformFormatGuideModal.tsx');
  assert.ok(guideSrc.includes('PLATFORM_SIZE_OPTIONS'));
  assert.ok(guideSrc.includes('generationFormatRatio'));
  assert.ok(guideSrc.includes('generationFormatName'));
  assert.ok(guideSrc.includes('generationFormatExplanation'));
  assert.ok(guideSrc.includes('promptFormatRequirement'));
  assert.ok(guideSrc.includes('разные настройки'));

  const helpSrc = readSrc('src/components/common/AssetBackgroundHelp.tsx');
  assert.ok(helpSrc.includes('Nano Banana'));
  assert.ok(helpSrc.includes('Как выбрать формат?'));

  const previewSrc = readSrc('src/components/game-builder/PlatformPreviewPanel.tsx');
  assert.ok(previewSrc.includes('computeProportionalPlatformFit'));
  assert.equal(previewSrc.includes('object-cover'), false);
  assert.equal(previewSrc.includes('cellPx * 0.72'), false);
  assert.equal(previewSrc.includes('cellPx * 1.18'), false);

  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  assert.ok(editorSrc.includes('computeProportionalPlatformFit'));
  assert.equal(editorSrc.includes('cellPx * 0.72'), false);
  assert.equal(editorSrc.includes('cellPx * 1.18'), false);

  assert.equal(STANDALONE_RUNNER_JS.includes('stile.h * 0.72'), false);
  assert.equal(STANDALONE_RUNNER_JS.includes('stile.h * 1.18'), false);
});
