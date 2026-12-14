import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import type { SpriteNormalizationMeta } from '../src/types/project.ts';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  clampCharacterSpriteSettings,
  getResolvedFrameNormalizationMeta,
  mergeExistingNormalizationMeta,
  upsertStateFrameNormalizationMeta,
} from '../src/utils/characterSprites.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function makeFreshMeta(overrides?: Partial<SpriteNormalizationMeta>): SpriteNormalizationMeta {
  return {
    naturalWidth: 256,
    naturalHeight: 256,
    virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
    bounds: {
      minX: 30,
      minY: 20,
      maxX: 220,
      maxY: 240,
      width: 191,
      height: 221,
      widthRatio: 191 / 256,
      heightRatio: 221 / 256,
      anchorXRatio: 0.5,
    },
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    updatedAt: '2026-12-14T10:00:00.000Z',
    ...overrides,
  };
}

test('mergeExistingNormalizationMeta preserves prior offsetX, offsetY, and scale when reopening attack pose modal repeatedly', () => {
  const fresh = makeFreshMeta();
  const firstAdjustment = makeFreshMeta({
    offsetX: 14,
    offsetY: -8,
    scale: 1.25,
    updatedAt: '2026-12-14T10:01:00.000Z',
  });

  const secondOpenMeta = mergeExistingNormalizationMeta(fresh, firstAdjustment);
  assert.ok(secondOpenMeta);
  assert.equal(secondOpenMeta.offsetX, 14);
  assert.equal(secondOpenMeta.offsetY, -8);
  assert.equal(secondOpenMeta.scale, 1.25);
  assert.equal(secondOpenMeta.bounds.minX, fresh.bounds.minX);
  assert.equal(secondOpenMeta.bounds.minY, fresh.bounds.minY);
  assert.equal(secondOpenMeta.bounds.width, fresh.bounds.width);
  assert.equal(secondOpenMeta.bounds.height, fresh.bounds.height);

  // User adjusts a third time from 1.25 -> 0.9 and offsetX 14 -> -6
  const thirdAdjustment = mergeExistingNormalizationMeta(fresh, {
    ...secondOpenMeta,
    offsetX: -6,
    offsetY: 4,
    scale: 0.9,
  });
  assert.ok(thirdAdjustment);
  assert.equal(thirdAdjustment.offsetX, -6);
  assert.equal(thirdAdjustment.offsetY, 4);
  assert.equal(thirdAdjustment.scale, 0.9);
});

test('clampCharacterSpriteSettings and getResolvedFrameNormalizationMeta preserve both idle and attack pose adjustments', () => {
  const editedIdleMeta = makeFreshMeta({
    offsetX: -4,
    offsetY: -10,
    scale: 1.1,
  });
  const editedAttackMeta = makeFreshMeta({
    offsetX: 18,
    offsetY: -12,
    scale: 1.35,
  });

  let settings = upsertStateFrameNormalizationMeta(undefined, 'idle', 0, editedIdleMeta);
  settings = upsertStateFrameNormalizationMeta(settings, 'attack', 0, editedAttackMeta);
  const clamped = clampCharacterSpriteSettings(settings);

  const resolvedIdle = getResolvedFrameNormalizationMeta(clamped, 'idle', 0);
  const resolvedAttack = getResolvedFrameNormalizationMeta(clamped, 'attack', 0);
  assert.ok(resolvedIdle);
  assert.equal(resolvedIdle.offsetX, -4);
  assert.equal(resolvedIdle.offsetY, -10);
  assert.equal(resolvedIdle.scale, 1.1);

  assert.ok(resolvedAttack);
  assert.equal(resolvedAttack.offsetX, 18);
  assert.equal(resolvedAttack.offsetY, -12);
  assert.equal(resolvedAttack.scale, 1.35);
});

test('Lesson3AttackStep simplifies action buttons, enables Idle & Attack re-editing, and wires modal-parity onion-skin editor', () => {
  const stepSrc = readSrc('src/components/mission-runner/steps/Lesson3AttackStep.tsx');
  const modalSrc = readSrc('src/components/common/SpriteNormalizationPreviewModal.tsx');
  const editorSrc = readSrc('src/components/common/UnifiedAssetTransformEditor.tsx');
  const visualsSrc = readSrc('src/components/mission-runner/steps/Lesson3AttackVisuals.tsx');

  // Essential controls only below cards
  assert.ok(stepSrc.includes('lesson3-upload-attack-btn'));
  assert.ok(stepSrc.includes('lesson3-edit-attack-pose-btn'));
  assert.ok(stepSrc.includes('lesson3-card-edit-idle-btn'));
  assert.ok(!stepSrc.includes('Посмотреть рядом'));
  assert.ok(!stepSrc.includes('Выбрать из библиотеки'));
  assert.ok(!stepSrc.includes('Скачать позу атаки'));

  // Modal receives idleNormMeta for exact preview parity
  assert.ok(stepSrc.includes('idleNormMeta={normModalTarget === \'attack\' ? effectiveIdleMeta : undefined}'));
  assert.ok(modalSrc.includes('idleNormMeta?: SpriteNormalizationMeta'));
  assert.ok(modalSrc.includes('measureHtmlImageOpaqueBounds(idleImg)'));
  assert.ok(visualsSrc.includes('measureHtmlImageOpaqueBounds(img)'));

  // Inline UnifiedAssetTransformEditor wired with heroPoseAlign + onion-skin explanation
  assert.ok(stepSrc.includes('heroPoseAlign={{'));
  assert.ok(editorSrc.includes('hero-animation-onion-skin-guide'));
  assert.ok(editorSrc.includes('Полупрозрачная поза:'));
});
