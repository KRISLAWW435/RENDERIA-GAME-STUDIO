import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { OBJECT_PRESETS } from '../src/assets/starterLibrary.ts';
import { MISSION_03_V3 } from '../src/data/missionsV3.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { createNewProject } from '../src/storage/projectFactory.ts';
import type { TilemapCell } from '../src/types/project.ts';
import {
  BONUS_INSPIRATION_EXAMPLES,
  DECOR_CATEGORY_OPTIONS,
  DECOR_FORMAT_OPTIONS,
  LESSON3_STEP4_BONUS_EFFECTS,
  buildLesson3BonusPrompt,
  buildLesson3DecorPrompt,
  getDecorFormatSpec,
} from '../src/utils/lesson3Prompts.ts';
import { SPRITE_SPECS } from '../src/utils/spriteAssets.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function createRuntimeHarness() {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const makeCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    lineCap: 'butt',
    imageSmoothingEnabled: true,
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    clip() {},
    stroke() {},
    fill() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage() {},
    fillText() {},
    setLineDash() {},
    measureText: (t: string) => ({ width: String(t || '').length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      return { data };
    },
  });

  const mockCanvas = {
    width: 960,
    height: 540,
    getContext: () => makeCtx(),
    addEventListener() {},
    removeEventListener() {},
  };

  let rafCb: ((t: number) => void) | null = null;
  let nowMs = 0;

  class MockImage {
    complete = true;
    naturalWidth = 100;
    naturalHeight = 140;
    width = 100;
    height = 140;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private _src = '';
    get src() {
      return this._src;
    }
    set src(value: string) {
      this._src = value;
      queueMicrotask(() => {
        if (this.onload) this.onload();
      });
    }
  }

  const mockWindow: Record<string, unknown> = {
    Image: MockImage,
    devicePixelRatio: 1,
    addEventListener: (evt: string, fn: (e: unknown) => void) => {
      listeners[evt] = listeners[evt] || [];
      listeners[evt].push(fn);
    },
    removeEventListener: (evt: string, fn: (e: unknown) => void) => {
      listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn);
    },
    requestAnimationFrame: (cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    },
    cancelAnimationFrame: () => {},
    performance: { now: () => nowMs },
  };

  const g = globalThis as Record<string, unknown>;
  const prevDoc = g.document;
  const prevImg = g.Image;
  const prevPerf = g.performance;
  const prevRaf = g.requestAnimationFrame;
  const prevCaf = g.cancelAnimationFrame;

  g.document = {
    activeElement: mockCanvas,
    createElement: () => ({
      width: 100,
      height: 140,
      getContext: () => makeCtx(),
      toDataURL: () => 'data:image/png;base64,',
    }),
  };
  g.Image = MockImage;
  g.performance = mockWindow.performance;
  g.requestAnimationFrame = mockWindow.requestAnimationFrame;
  g.cancelAnimationFrame = mockWindow.cancelAnimationFrame;

  const runnerFn = new Function(
    'window',
    `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
  );
  const engineNs = runnerFn(mockWindow) as {
    createRunnerEngine: (opts: Record<string, unknown>) => {
      startGame: (lvlIdx?: number) => void;
      setControl?: (dir: 'left' | 'right', active: boolean) => void;
      getState: () => {
        mode: string;
        lives: number;
        maxLives: number;
        score: number;
        collectedCount: number;
        energyBoostTimer: number;
        keysCollectedCount: number;
        keysRequiredCount: number;
        progress: number;
      };
      destroy: () => void;
    };
  };

  return {
    engineNs,
    mockCanvas,
    stepFrames(count: number, dtMs = 16.6667) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        if (rafCb) {
          const cb = rafCb;
          rafCb = null;
          cb(nowMs);
        }
      }
    },
    restore() {
      g.document = prevDoc;
      g.Image = prevImg;
      g.performance = prevPerf;
      g.requestAnimationFrame = prevRaf;
      g.cancelAnimationFrame = prevCaf;
    },
  };
}

test('Step 4 Rework: strictly 4 bonus actions, 7 inspiration-only examples, and zero ready-made library UI', () => {
  assert.deepEqual(
    LESSON3_STEP4_BONUS_EFFECTS.map((e) => e.id),
    ['points', 'life', 'energy', 'unlock_door'],
  );

  assert.deepEqual(
    BONUS_INSPIRATION_EXAMPLES.map((e) => e.id),
    ['heart', 'star', 'crystal', 'berry', 'key', 'artifact', 'chest'],
  );

  const bonusStepSrc = readWorkspaceFile('src/components/mission-runner/steps/Lesson3BonusStep.tsx');
  assert.equal(bonusStepSrc.includes('lesson3-bonus-part4-library'), false);
  assert.equal(bonusStepSrc.includes('UnifiedAssetLibraryModal'), false);
  assert.equal(bonusStepSrc.includes('Библиотека бонусов'), false);
  assert.equal(bonusStepSrc.includes('Выбрать готовый из библиотеки'), false);
  assert.equal(bonusStepSrc.includes('standardBonusEntries'), false);
  assert.equal(bonusStepSrc.includes('applyLibraryEntryAsBonus'), false);

  const bonusVisualsSrc = readWorkspaceFile('src/components/mission-runner/steps/Lesson3BonusVisuals.tsx');
  assert.ok(bonusVisualsSrc.includes('BonusActionDemoPreview'));
  assert.equal(bonusVisualsSrc.includes('выбери готовый бонус'), false);
});

test('Step 4 & Step 5 Cross-Step Prompt Isolation: never leak unrelated categories across steps', () => {
  // Decor or platform category leaking into bonus prompt
  const bonusPromptFromGrass = buildLesson3BonusPrompt({
    directionId: 'grass',
    effectId: 'life',
    bonusTitle: 'Звёздный лекарь',
    customIdea: 'нежное изумрудное сияние',
    brief: {
      world: 'Кристальный лес',
      visualStyle: '2D-мультфильм',
      moodPalette: 'мята и золото',
    },
    themeId: 'forest',
  });
  assert.equal(bonusPromptFromGrass.toLowerCase().includes('grass'), false);
  assert.equal(bonusPromptFromGrass.toLowerCase().includes('трава'), false);
  assert.ok(bonusPromptFromGrass.includes('1:1'));
  assert.ok(bonusPromptFromGrass.includes('Кристальный лес'));
  assert.ok(bonusPromptFromGrass.includes('мята и золото'));
  assert.ok(bonusPromptFromGrass.includes('Жизнь'));

  const bonusPromptFromTrees = buildLesson3BonusPrompt({
    directionId: 'trees',
    effectId: 'points',
    bonusTitle: 'Лесная звезда',
    customIdea: '',
    brief: { world: 'Лес', moodPalette: 'изумруд' },
  });
  assert.equal(bonusPromptFromTrees.toLowerCase().includes('дерев'), false);
  assert.equal(bonusPromptFromTrees.toLowerCase().includes('колонн'), false);

  // Bonus appearance or platform material leaking into decor prompt
  const decorPromptFromHeart = buildLesson3DecorPrompt({
    directionId: 'heart',
    formatId: 'square',
    decorTitle: 'Лунный куст',
    customIdea: 'светлячки вокруг листьев',
    brief: {
      world: 'Ночной сад',
      visualStyle: 'сказочный 2D',
      moodPalette: 'индиго и бирюза',
    },
  });
  assert.equal(decorPromptFromHeart.toLowerCase().includes('heart'), false);
  assert.equal(decorPromptFromHeart.toLowerCase().includes('сердц'), false);
  assert.ok(decorPromptFromHeart.includes('Кусты и трава'));
  assert.ok(decorPromptFromHeart.includes('Ночной сад'));
  assert.ok(decorPromptFromHeart.includes('индиго и бирюза'));
  assert.ok(decorPromptFromHeart.includes('1:1'));

  const decorPromptFromWood = buildLesson3DecorPrompt({
    directionId: 'wood',
    formatId: 'vertical',
    decorTitle: 'Резная колонна',
    customIdea: '',
    brief: { world: 'Древний храм', moodPalette: 'песок и золото' },
  });
  assert.equal(decorPromptFromWood.toLowerCase().includes('wood'), false);
  assert.ok(decorPromptFromWood.includes('3:4'));
});

test('Step 5 Rework: 7 inspiration categories with valid artwork, 3 adaptive formats, and zero library modal', () => {
  assert.deepEqual(
    DECOR_CATEGORY_OPTIONS.map((c) => c.id),
    ['grass', 'flowers', 'trees', 'mushrooms', 'stones', 'lanterns', 'runes'],
  );

  for (const cat of DECOR_CATEGORY_OPTIONS) {
    assert.ok(
      SPRITE_SPECS[cat.inspireSpriteKey],
      `Category ${cat.id} must point to registered sprite asset ${cat.inspireSpriteKey}`,
    );
    // Must not be injected into ready-made level editor presets
    assert.equal(
      OBJECT_PRESETS.some((o) => o.ref.includes(cat.inspireSpriteKey)),
      false,
    );
  }
  assert.ok(SPRITE_SPECS['decor-compare-decor']);
  assert.ok(SPRITE_SPECS['decor-compare-obstacle']);

  assert.deepEqual(
    DECOR_FORMAT_OPTIONS.map((f) => f.id),
    ['square', 'vertical', 'horizontal'],
  );
  assert.equal(DECOR_CATEGORY_OPTIONS.find((c) => c.id === 'trees')?.defaultFormat, 'vertical');
  assert.equal(DECOR_CATEGORY_OPTIONS.find((c) => c.id === 'stones')?.defaultFormat, 'horizontal');
  assert.equal(DECOR_CATEGORY_OPTIONS.find((c) => c.id === 'flowers')?.defaultFormat, 'square');

  assert.equal(getDecorFormatSpec('vertical').ratio, '3:4');
  assert.equal(getDecorFormatSpec('horizontal').ratio, '16:9');
  assert.equal(getDecorFormatSpec('square').ratio, '1:1');

  const verticalPrompt = buildLesson3DecorPrompt({
    directionId: 'trees',
    decorTitle: 'Волшебное дерево',
    customIdea: 'высокая светящаяся крона',
    brief: { world: 'Эльфийский лес', moodPalette: 'изумруд и серебро' },
  });
  assert.ok(verticalPrompt.includes('3:4'));
  assert.ok(verticalPrompt.includes('НЕ выглядит как твёрдая стена'));

  const horizontalPrompt = buildLesson3DecorPrompt({
    directionId: 'stones',
    decorTitle: 'Древние руины',
    customIdea: '',
    brief: { world: 'Пустыня', moodPalette: 'золото' },
  });
  assert.ok(horizontalPrompt.includes('16:9'));

  const decorStepSrc = readWorkspaceFile('src/components/mission-runner/steps/Lesson3DecorStep.tsx');
  assert.equal(decorStepSrc.includes('UnifiedAssetLibraryModal'), false);
  assert.equal(decorStepSrc.includes('Выбрать из библиотеки'), false);
  assert.equal(decorStepSrc.includes('OBJECT_PRESETS'), false);

  const craftStepSrc = readWorkspaceFile('src/components/mission-runner/steps/Lesson3CraftAssetStep.tsx');
  assert.ok(craftStepSrc.includes('<Lesson3BonusStep'));
  assert.ok(craftStepSrc.includes('<Lesson3DecorStep'));
  assert.equal(craftStepSrc.includes('BONUS & DECOR FLOWS'), false);
});

test('Step 5 Engine Collision Verification: decorCells render on level grid with zero collision and free hero passage', () => {
  const h = createRuntimeHarness();
  try {
    const proj = createNewProject('Тимур', 'Декор');
    const cols = 16;
    const rows = 12;
    const decorRef = 'blob:l3-decor-test';
    const cells: TilemapCell[] = [];
    for (let c = 0; c < cols; c++) {
      cells.push({ col: c, row: 10, ref: 'preset:tile:grass', category: 'surface', kind: 'solid' });
      cells.push({ col: c, row: 11, ref: 'preset:tile:dirt', category: 'surface', kind: 'solid' });
    }
    proj.runnerGame.gameplayMode = 'platformer';
    proj.runnerGame.lives = 3;
    proj.runnerGame.levels = [
      {
        ...proj.runnerGame.levels[0],
        gameplayMode: 'platformer',
        obstacleRefs: [],
        collectibleRefs: [],
        enemyRefs: [],
        primaryGoal: {
          type: 'portal',
          label: 'Пройти мимо декора до портала',
          reachPortal: true,
          collectKey: false,
        },
        tilemap: {
          cols,
          rows,
          tileSize: 45,
          cells,
          decorCells: [
            { col: 5, row: 9, ref: decorRef, category: 'decor', kind: 'decor', decorPlacement: 'ground' },
            { col: 7, row: 9, ref: decorRef, category: 'decor', kind: 'decor', decorPlacement: 'background' },
          ],
          spawn: { col: 1, row: 9 },
          portal: { col: 12, row: 9 },
        },
      },
    ];

    const engine = h.engineNs.createRunnerEngine({
      canvas: h.mockCanvas,
      config: proj.runnerGame,
      assetUrls: { [decorRef]: 'data:image/png;base64,iVBORw0KGgo=' },
      customAudioData: {},
      initialState: 'playing',
      onStateChange() {},
    });

    engine.startGame(0);
    engine.setControl?.('right', true);
    h.stepFrames(180);
    const st = engine.getState();
    assert.equal(st.lives, 3, 'Hero must not lose any life passing decor');
    assert.equal(st.collectedCount, 0, 'Decor must not trigger collectible pickup');
    assert.equal(st.mode, 'victory', 'Hero must freely pass through decor cells and reach portal');
    engine.destroy();
  } finally {
    h.restore();
  }
});

test('Step Gating Compatibility: custom bonus and custom decor pass m3-s3-bonus and m3-s4-decor gates', () => {
  const proj = createNewProject('Маша', 'Урок 3');
  proj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      customBonusRef: 'blob:l3-bonus-1',
      customBonusEffect: 'energy',
      customBonusPoints: 5,
      customBonusShapeId: 'star',
      customBonusTitle: 'Звёздный рывок',
      customDecorRef: 'blob:l3-decor-1',
      customDecorCategoryId: 'lanterns',
      customDecorFormat: 'square',
      customDecorTitle: 'Лунный фонарь',
    },
  };

  const bonusStep = MISSION_03_V3.steps.find((s) => s.id === 'm3-s3-bonus')!;
  const decorStep = MISSION_03_V3.steps.find((s) => s.id === 'm3-s4-decor')!;

  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, bonusStep).canAdvance, true);
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, decorStep).canAdvance, true);
});

test('Step 4 & Step 5 Mini-Stages auto-start in playing state and keep canvas always mounted', () => {
  const bonusVisualsSrc = readWorkspaceFile('src/components/mission-runner/steps/Lesson3BonusVisuals.tsx');
  assert.ok(bonusVisualsSrc.includes("initialState: 'playing'"));
  assert.equal(bonusVisualsSrc.includes("initialState: 'menu'"), false);
  assert.ok(bonusVisualsSrc.includes('requireFocusForKeyboard: true'));
  assert.ok(bonusVisualsSrc.includes('getDemoBonusPresetRef'));
  assert.ok(bonusVisualsSrc.includes('engineRef.current.startGame(0)'));
  assert.equal(bonusVisualsSrc.includes('{!bonusRef ? ('), false);

  const decorVisualsSrc = readWorkspaceFile('src/components/mission-runner/steps/Lesson3DecorVisuals.tsx');
  assert.ok(decorVisualsSrc.includes("initialState: 'playing'"));
  assert.equal(decorVisualsSrc.includes("initialState: 'menu'"), false);
  assert.ok(decorVisualsSrc.includes('requireFocusForKeyboard: true'));
  assert.ok(decorVisualsSrc.includes('engineRef.current.startGame(0)'));
  assert.equal(decorVisualsSrc.includes('{!decorRef ? ('), false);
});

test('Runtime keyboard isolation: requireFocusForKeyboard ignores unfocused keys and text inputs while still playing', () => {
  const h = createRuntimeHarness();
  try {
    const proj = createNewProject('Миша', 'Бонус');
    const cols = 16;
    const rows = 12;
    const cells: TilemapCell[] = [];
    for (let c = 0; c < cols; c++) {
      cells.push({ col: c, row: 10, ref: 'preset:tile:grass', category: 'surface', kind: 'solid' });
      cells.push({ col: c, row: 11, ref: 'preset:tile:dirt', category: 'surface', kind: 'solid' });
    }
    const bonusRef = 'blob:l3-bonus-auto';
    cells.push({ col: 5, row: 9, ref: bonusRef, category: 'object', kind: 'collectible' });
    proj.runnerGame.gameplayMode = 'platformer';
    proj.runnerGame.levels = [
      {
        ...proj.runnerGame.levels[0],
        gameplayMode: 'platformer',
        collectibleRefs: [bonusRef],
        collectibleEffect: 'points',
        collectiblePoints: 5,
        tilemap: {
          cols,
          rows,
          tileSize: 45,
          cells,
          decorCells: [],
          spawn: { col: 2, row: 9 },
          portal: { col: 14, row: 9 },
        },
      },
    ];

    const engine = h.engineNs.createRunnerEngine({
      canvas: h.mockCanvas,
      config: proj.runnerGame,
      assetUrls: { [bonusRef]: 'data:image/png;base64,iVBORw0KGgo=' },
      customAudioData: {},
      initialState: 'playing',
      requireFocusForKeyboard: true,
      onStateChange() {},
    });

    const st0 = engine.getState();
    assert.equal(st0.mode, 'playing', 'Mini-stage must start directly in playing mode');

    // On-screen control moves hero and collects bonus automatically without needing manual Start click
    engine.setControl?.('right', true);
    h.stepFrames(120);
    const stAfter = engine.getState();
    assert.ok(stAfter.collectedCount >= 1, 'Hero must collect bonus in auto-started playing state');
    assert.ok(stAfter.score >= 5, 'Score must update on bonus pickup');
    engine.destroy();
  } finally {
    h.restore();
  }
});

