import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import type { GameBrief } from '../src/types/project.ts';
import {
  buildLesson3AttackPosePrompt,
  buildLesson3BonusPrompt,
  buildLesson3DecorPrompt,
  buildLesson3PanoramaPrompt,
  buildLesson3PlatformPrompt,
  buildLesson3ProjectilePrompt,
} from '../src/utils/lesson3Prompts.ts';
import {
  analyzeLesson3PromptAnatomy,
  getPromptFormulaOverview,
  splitPromptKeywords,
  type PromptAnatomyKind,
} from '../src/utils/promptAnatomy.ts';
import { buildMusicGenerationPrompt } from '../src/utils/soundPromptBuilder.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

const SAMPLE_BRIEF: Partial<GameBrief> = {
  title: 'Лесные искатели',
  world: 'Волшебный грибной лес',
  hero: 'Лисёнок Пиксель в зелёном плаще',
  visualStyle: 'яркий 2D-мультяшный стиль',
  moodPalette: 'изумрудный, золотой, тёплый янтарный',
  heroAppearance: {
    creatureType: 'Лисёнок',
    roleTrait: 'отважный исследователь',
    faceFeatures: ['большие добрые глаза'],
    hairOrHead: 'пушистые лисьи уши',
    clothing: 'зелёный плащ',
    accessories: ['маленький фонарик'],
    primaryColor: 'рыжий',
    secondaryColor: 'изумрудный',
    standoutDetail: 'светящийся хвост',
    moodExpression: 'дружелюбный и смелый',
    palette: 'рыжий и изумрудный',
  },
};

test('Visual Prompt Anatomy: lossless round-trip across all 7 Lesson 3 prompt builders with zero generic fallback', () => {
  const cases: Array<{ kind: PromptAnatomyKind; prompt: string }> = [
    {
      kind: 'attack',
      prompt: buildLesson3AttackPosePrompt({
        heroName: 'Пиксель',
        brief: SAMPLE_BRIEF,
        locomotionProfile: 'biped',
        attackType: 'melee',
        attackActionIdea: 'быстрый взмах светящейся палочкой вперёд',
      }),
    },
    {
      kind: 'projectile',
      prompt: buildLesson3ProjectilePrompt({
        heroName: 'Пиксель',
        brief: SAMPLE_BRIEF,
        idea: 'лесной жёлудь-искра',
      }),
    },
    {
      kind: 'platform',
      prompt: buildLesson3PlatformPrompt({
        styleId: 'stone',
        sizeId: '1x1',
        shapeId: 'block',
        customIdea: 'мшистые трещинки по краю',
        brief: SAMPLE_BRIEF,
      }),
    },
    {
      kind: 'platform',
      prompt: buildLesson3PlatformPrompt({
        styleId: 'crystal',
        sizeId: '2x1',
        shapeId: 'island',
        customIdea: '',
        brief: SAMPLE_BRIEF,
      }),
    },
    {
      kind: 'platform',
      prompt: buildLesson3PlatformPrompt({
        styleId: 'wood',
        sizeId: '3x1',
        shapeId: 'bridge',
        customIdea: '',
        brief: SAMPLE_BRIEF,
      }),
    },
    {
      kind: 'bonus',
      prompt: buildLesson3BonusPrompt({
        directionId: 'crystal',
        effectId: 'points',
        bonusTitle: 'Лесной изумруд',
        customIdea: 'светится мягким зелёным огоньком',
        brief: SAMPLE_BRIEF,
      }),
    },
    {
      kind: 'decor',
      prompt: buildLesson3DecorPrompt({
        directionId: 'flowers',
        formatId: 'square',
        placement: 'floating',
        decorTitle: 'Светящийся огонёк',
        customIdea: '',
        brief: SAMPLE_BRIEF,
      }),
    },
    {
      kind: 'decor',
      prompt: buildLesson3DecorPrompt({
        directionId: 'lanterns',
        formatId: 'vertical',
        placement: 'ground',
        decorTitle: 'Фонарь на пне',
        customIdea: 'с тёплым светлячком внутри',
        brief: SAMPLE_BRIEF,
      }),
    },
    {
      kind: 'decor',
      prompt: buildLesson3DecorPrompt({
        directionId: 'stones',
        formatId: 'horizontal',
        placement: 'background',
        decorTitle: 'Широкие лесные руины',
        customIdea: '',
        brief: SAMPLE_BRIEF,
      }),
    },
    {
      kind: 'panorama',
      prompt: buildLesson3PanoramaPrompt({
        presetId: '21:9',
        themeId: 'forest',
        customScene: 'далёкие светящиеся кроны деревьев и туман',
        brief: SAMPLE_BRIEF,
        sizing: {
          levelCols: 40,
          idealRenderWidthPx: 1260,
          idealRenderHeightPx: 540,
        },
      }),
    },
    {
      kind: 'music',
      prompt: buildMusicGenerationPrompt({
        primaryMood: 'adventure',
        secondaryMood: 'magic',
        style: 'fantasy',
        instruments: ['flute', 'bells'],
        tempo: 'medium',
        nuance: 'soft',
        target: 'level',
        description: 'лёгкая мелодия путешествия по лесу',
        worldName: 'Волшебный грибной лес',
        variantSeed: 0,
      }),
    },
  ];

  for (const { kind, prompt } of cases) {
    const segments = analyzeLesson3PromptAnatomy(prompt, kind);
    assert.ok(segments.length >= 3, `Expected >= 3 visual segments for ${kind}, got ${segments.length}`);

    // Lossless text contract: joining segment text reproduces exact trimmed prompt
    const reconstructed = segments.map((s) => s.text).join(' ');
    assert.equal(
      reconstructed,
      prompt.trim(),
      `Segment reconstruction must match original prompt cleanly for ${kind}`,
    );

    // Every segment should have a specific explanation (no fallback "Уточнение для нейросети")
    for (const seg of segments) {
      assert.notEqual(
        seg.roleLabel,
        'Уточнение для нейросети',
        `Unexpected generic fallback on ${kind} segment: "${seg.text}"`,
      );
      assert.ok(seg.whyText.trim().length > 15, `Missing whyText for ${kind}`);
    }

    assert.ok(getPromptFormulaOverview(kind).startsWith('Формула промпта:'));
  }
});

test('Visual Prompt Anatomy: keyword highlighting preserves text losslessly and spots key anchors', () => {
  const sample =
    'Создай спрайт, формат 1:1 «Профиль», строго вид сбоку (2D), отступ 12%, фон #FFFFFF, Без вокала и СТРОГО ЗАПРЕЩЕНО.';
  const tokens = splitPromptKeywords(sample);
  assert.equal(tokens.map((t) => t.text).join(''), sample);

  const highlighted = tokens.filter((t) => t.highlighted).map((t) => t.text);
  assert.ok(highlighted.includes('1:1'));
  assert.ok(highlighted.includes('«Профиль»'));
  assert.ok(highlighted.includes('строго вид сбоку'));
  assert.ok(highlighted.includes('2D'));
  assert.ok(highlighted.includes('12%'));
  assert.ok(highlighted.includes('#FFFFFF'));
  assert.ok(highlighted.includes('Без вокала'));
  assert.ok(highlighted.includes('СТРОГО ЗАПРЕЩЕНО'));
});

test('Visual Prompt Anatomy UI Contracts: all 7 Lesson 3 prompts use VisualPromptAnatomyBox and copy stays clean', () => {
  const guideCardSrc = readSrc('src/components/mission-runner/steps/Lesson3PromptGuideCard.tsx');
  assert.ok(guideCardSrc.includes('VisualPromptAnatomyBox'));

  const panoramaSrc = readSrc('src/components/mission-runner/steps/Lesson3PanoramaStep.tsx');
  assert.ok(panoramaSrc.includes('VisualPromptAnatomyBox'));
  assert.ok(panoramaSrc.includes('kind="panorama"'));
  assert.ok(panoramaSrc.includes('navigator.clipboard.writeText(promptText)'));

  const soundSrc = readSrc('src/components/mission-runner/steps/Lesson3SoundStep.tsx');
  assert.ok(soundSrc.includes('VisualPromptAnatomyBox'));
  assert.ok(soundSrc.includes('kind="music"'));
  assert.ok(soundSrc.includes('navigator.clipboard.writeText(musicIdea.generatedPrompt)'));

  const boxSrc = readSrc('src/components/mission-runner/steps/VisualPromptAnatomyBox.tsx');
  assert.ok(boxSrc.includes('select-none'));
  assert.ok(boxSrc.includes('Зачем пишем так:'));
  assert.ok(boxSrc.includes('По частям'));
  assert.ok(boxSrc.includes('Целым текстом'));
  assert.ok(boxSrc.includes('onCopy={handleManualCopy}'));
});
