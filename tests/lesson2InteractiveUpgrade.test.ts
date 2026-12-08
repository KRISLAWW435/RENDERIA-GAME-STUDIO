import assert from 'node:assert/strict';
import test from 'node:test';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildDefaultPlatformerTilemap,
  buildStarterManualPlatformerTilemap,
  createDefaultRunnerGame,
  createNewProject,
} from '../src/storage/projectFactory.ts';
import type { TilemapLevelData } from '../src/types/project.ts';
import {
  LEVEL1_FREE_BUILD_MAX_ENEMIES,
  canPlaceEnemyOnLevel,
  evaluateLesson2QuestCondition,
  getLevel1MaxEnemies,
  getNormalizedLesson2QuestState,
  isLesson2FreeBuildUnlocked,
  verifyAndAdvanceLesson2Quest,
} from '../src/utils/lesson2MarkQuests.ts';
import {
  eraseTilemapCellByLayer,
  getTilemapDecorCells,
  getTilemapGameplayCells,
  placeDecorCellOnTilemap,
  placeGameplayCellsOnTilemap,
  validateDecorPlacement,
} from '../src/utils/tilemapLayers.ts';

function createRuntimeHarness(
  tm: TilemapLevelData,
  primaryGoal?: {
    type: 'portal' | 'collect_and_portal';
    targetCount?: number;
    label?: string;
  },
) {
  let nowMs = 1000;
  let rafCb: ((t: number) => void) | null = null;
  const listeners: Record<string, Array<(e: unknown) => void>> = {};

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  class MockImage {
    complete = true;
    naturalWidth = 64;
    naturalHeight = 64;
    private _src = '';
    set src(val: string) {
      this._src = val;
    }
    get src() {
      return this._src;
    }
  }

  const noop = () => {};
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    fillText: noop,
    drawImage: noop,
    measureText: (t: string) => ({ width: String(t || '').length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  };

  const winObj: Record<string, unknown> = {
    addEventListener(type: string, fn: (e: unknown) => void) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      listeners[type] = (listeners[type] || []).filter((f) => f !== fn);
    },
  };

  (globalThis as Record<string, unknown>).window = winObj;
  (globalThis as Record<string, unknown>).document = {
    hidden: false,
    addEventListener: noop,
    removeEventListener: noop,
    createElement: () => ({ width: 64, height: 64, getContext: () => mockCtx }),
  };
  (globalThis as Record<string, unknown>).Image = MockImage;
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
    rafCb = cb;
    return 1;
  }) as typeof requestAnimationFrame;
  globalThis.cancelAnimationFrame = noop;
  globalThis.performance = { now: () => nowMs } as Performance;

  const evalFn = new Function(`${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`);
  const engineNs = evalFn() as {
    createRunnerEngine: (opts: unknown) => {
      getState: () => {
        mode: string;
        playerX: number;
        playerY: number;
        lives: number;
        score: number;
        collectedCount: number;
        decorTiles: Array<{ col: number; row: number; ref: string }>;
        checkpointX: number;
        checkpointY: number;
        activeCheckpointId?: string | null;
        checkpointToastText?: string;
        portalHintText?: string;
        portalTransition?: { active: boolean; timer: number; duration: number } | null;
        checkpointSnapshot?: { collectedCount: number; score: number; activeCheckpointId?: string | null } | null;
      };
      destroy: () => void;
    };
  };

  const cfg = createDefaultRunnerGame('forest', 'Upgrade Test');
  if (primaryGoal) {
    cfg.gameRules!.primaryGoal = {
      type: primaryGoal.type,
      targetCount: primaryGoal.targetCount,
      label: primaryGoal.label || 'Goal',
    };
  }
  cfg.levels = [
    {
      ...cfg.levels[0],
      gameplayMode: 'platformer',
      primaryGoal: primaryGoal
        ? { type: primaryGoal.type, targetCount: primaryGoal.targetCount, label: primaryGoal.label || 'Goal' }
        : cfg.levels[0].primaryGoal,
      tilemap: tm,
    },
  ];

  const engine = engineNs.createRunnerEngine({
    canvas: { getContext: () => mockCtx, addEventListener: noop, removeEventListener: noop },
    config: cfg,
    assetUrls: {},
    initialState: 'playing',
  });

  const stepFrames = (count: number, stepMs = 20) => {
    for (let i = 0; i < count; i++) {
      nowMs += stepMs;
      if (rafCb) (rafCb as (t: number) => void)(nowMs);
    }
  };

  const cleanup = () => {
    engine.destroy();
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  };

  return { engine, stepFrames, cleanup };
}

test('Decor Layer Separation: placing decor over bomb preserves bomb and validates ground vs air support', () => {
  const tm = buildStarterManualPlatformerTilemap('forest', 'easy');
  // Place a bomb at (13, 9) standing on finish terrace ground row 10 (cols 12..16)
  const bombMap = placeGameplayCellsOnTilemap(
    tm,
    [{ col: 13, row: 9, ref: 'preset:obs:bomb', category: 'object', kind: 'hazard' }],
    [13],
    9,
  );

  // Place a bush decor at the same coordinate (13, 9) -> should succeed and KEEP bomb in cells
  const bushRes = placeDecorCellOnTilemap(
    bombMap,
    { col: 13, row: 9, ref: 'preset:tile:decor-plant', category: 'decor', kind: 'decor' },
    'Кустик',
  );
  assert.equal(bushRes.ok, true);
  assert.equal(
    getTilemapGameplayCells(bushRes.tilemap).some((c) => c.col === 13 && c.row === 9 && c.ref === 'preset:obs:bomb'),
    true,
    'Bomb in foreground layer must remain intact when decor is placed',
  );
  assert.equal(
    getTilemapDecorCells(bushRes.tilemap).some((c) => c.col === 13 && c.row === 9 && c.ref === 'preset:tile:decor-plant'),
    true,
    'Decor must live in independent decorCells layer',
  );

  // Ground decor in mid-air (no solid tile at row+1) must be rejected
  const midAirBush = validateDecorPlacement(bushRes.tilemap, 13, 5, 'preset:tile:decor-plant', 'Кустик');
  assert.equal(midAirBush.ok, false);

  // Ground decor inside a solid tile must be rejected
  const insideGround = validateDecorPlacement(bushRes.tilemap, 13, 10, 'preset:tile:decor-plant', 'Кустик');
  assert.equal(insideGround.ok, false);

  // Air decor (floating crystals) in mid-air must be allowed
  const midAirCrystal = validateDecorPlacement(bushRes.tilemap, 13, 5, 'preset:tile:decor-crystals', 'Кристаллы');
  assert.equal(midAirCrystal.ok, true);

  // Erasing at (13, 9) without layer deletes foreground bomb first, leaving decor intact; second erase removes decor
  const eraseFg = eraseTilemapCellByLayer(bushRes.tilemap, 13, 9);
  assert.equal(eraseFg.erasedLayer, 'foreground');
  assert.equal(getTilemapGameplayCells(eraseFg.tilemap).some((c) => c.col === 13 && c.row === 9), false);
  assert.equal(getTilemapDecorCells(eraseFg.tilemap).some((c) => c.col === 13 && c.row === 9), true);

  const eraseBg = eraseTilemapCellByLayer(eraseFg.tilemap, 13, 9);
  assert.equal(eraseBg.erasedLayer, 'decor');
  assert.equal(getTilemapDecorCells(eraseBg.tilemap).length, 0);
});

test('Portal Goal & 6-Step Sequence + Checkpoint Respawn on Hazard Damage', () => {
  const tm = buildDefaultPlatformerTilemap('forest', 'easy');
  tm.cells = tm.cells.filter((c) => c.row >= 10);
  for (let col = 0; col < tm.cols; col++) {
    if (!tm.cells.some((c) => c.col === col && c.row === 10)) {
      tm.cells.push({ col, row: 10, ref: 'preset:tile:grass', category: 'surface', kind: 'solid' });
    }
  }
  tm.spawn = { col: 2, row: 9 };
  tm.portal = { col: 18, row: 9 };
  tm.cells.push(
    { col: 5, row: 9, ref: 'preset:col:coin', category: 'object', kind: 'collectible' },
    { col: 7, row: 9, ref: 'preset:col:coin', category: 'object', kind: 'collectible' },
    { col: 9, row: 9, ref: 'preset:tile:obj-checkpoint', category: 'object', kind: 'checkpoint' },
    { col: 12, row: 9, ref: 'preset:obs:thorns', category: 'object', kind: 'hazard' },
  );
  tm.decorCells = [
    { col: 9, row: 9, ref: 'preset:tile:decor-plant', category: 'decor', kind: 'decor' },
  ];

  const { engine, stepFrames, cleanup } = createRuntimeHarness(tm, {
    type: 'collect_and_portal',
    targetCount: 2,
    label: 'Собери 2 монеты и дойди до финиша',
  });

  try {
    // Decor loaded cleanly
    assert.equal(engine.getState().decorTiles.length, 1);

    // Touching portal BEFORE collecting 2 coins must block completion and show exact remaining count
    engine.getState().playerX = 18 * 45 + 22;
    engine.getState().playerY = 450;
    stepFrames(2, 20);
    assert.equal(engine.getState().mode, 'playing');
    assert.ok(
      engine.getState().portalHintText?.includes('0/2'),
      `Expected 0/2 hint, got ${engine.getState().portalHintText}`,
    );

    // Collect both coins and activate checkpoint at col 9
    engine.getState().playerX = 5 * 45 + 22;
    engine.getState().playerY = 450;
    stepFrames(2, 20);
    engine.getState().playerX = 7 * 45 + 22;
    stepFrames(2, 20);
    engine.getState().playerX = 9 * 45 + 22;
    stepFrames(2, 20);

    const cpState = engine.getState();
    assert.equal(cpState.collectedCount, 2);
    assert.ok(cpState.activeCheckpointId);
    assert.equal(cpState.checkpointToastText, 'Контрольная точка сохранена');
    assert.equal(cpState.checkpointSnapshot?.collectedCount, 2);

    // Hit thorns at col 12 -> loses 1 life and respawns at activated checkpoint (NOT initial spawn), keeping collected coins & score
    const livesBeforeHit = cpState.lives;
    const scoreBeforeHit = cpState.score;
    engine.getState().playerX = 12 * 45 + 22;
    engine.getState().playerY = 450;
    stepFrames(2, 20);

    const afterDamage = engine.getState();
    assert.equal(afterDamage.lives, livesBeforeHit - 1);
    assert.equal(afterDamage.playerX, cpState.checkpointX, 'Hazard damage must respawn at active checkpoint');
    assert.equal(afterDamage.collectedCount, 2, 'Collected items must persist after respawn');
    assert.equal(afterDamage.score, scoreBeforeHit, 'Score must persist after respawn');

    // Now enter portal with 2/2 coins -> starts 6-step portal entry sequence, then reaches victory
    engine.getState().playerX = 18 * 45 + 22;
    engine.getState().playerY = 450;
    stepFrames(2, 20);
    assert.equal(engine.getState().portalTransition?.active, true);
    assert.equal(engine.getState().mode, 'playing');

    stepFrames(50, 20); // > 0.85s
    assert.equal(engine.getState().mode, 'victory');
  } finally {
    cleanup();
  }
});

test('Lesson 2 Free Build unlocks after 7/7 quests, caps ReCoins at 15, and raises Level 1 enemy cap to 3', () => {
  let proj = createNewProject('Алиса', 'Романова');
  proj.runnerGame = createDefaultRunnerGame('forest', 'Мой лес');
  const tm = buildDefaultPlatformerTilemap('forest', 'easy');
  tm.decorCells = [{ col: 3, row: 9, ref: 'preset:tile:decor-plant', category: 'decor', kind: 'decor' }];
  // Keep 1 enemy in tm
  tm.cells = tm.cells.filter((c) => c.kind !== 'enemy');
  tm.cells.push(
    { col: 7, row: 9, ref: 'preset:enm:slime', category: 'object', kind: 'enemy' },
    { col: 6, row: 9, ref: 'preset:obs:thorns', category: 'object', kind: 'hazard' },
    { col: 5, row: 9, ref: 'preset:col:coin', category: 'object', kind: 'collectible' },
  );
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: tm,
    primaryGoal: { type: 'portal', label: 'Дойти до финиша' },
  };
  proj.missions['mission-02'] = {
    missionId: 'mission-02',
    status: 'in_progress',
    steps: {},
    lesson2Quests: {
      ...getNormalizedLesson2QuestState(proj),
      goalConfigured: true,
      playtestLaunched: true,
      playtestMovedOrJumped: true,
      playtestReachedFinish: true,
    },
  };

  assert.equal(isLesson2FreeBuildUnlocked(proj), false);
  assert.equal(getLevel1MaxEnemies({ levelIndex: 0, isLesson2: true, freeBuildUnlocked: false }), 1);

  // q3_decor recognizes decorCells
  const decorCheck = evaluateLesson2QuestCondition(proj, 'q3_decor');
  assert.equal(decorCheck.ok, true);

  // Complete all 7 quests sequentially
  for (let i = 0; i < 7; i++) {
    const out = verifyAndAdvanceLesson2Quest(proj);
    assert.equal(out.result.ok, true, `Quest ${i + 1} failed: ${out.result.message}`);
    proj = out.nextProject;
  }

  assert.equal(isLesson2FreeBuildUnlocked(proj), true);
  const lesson2Coins = proj.coins.transactions
    .filter((t) => t.missionId === 'mission-02')
    .reduce((sum, t) => sum + t.amount, 0);
  assert.ok(lesson2Coins <= 15 && proj.coins.balance <= 15, 'Lesson 2 ReCoins must remain capped at 15');

  const maxEnemies = getLevel1MaxEnemies({
    levelIndex: 0,
    isLesson2: true,
    freeBuildUnlocked: true,
  });
  assert.equal(maxEnemies, LEVEL1_FREE_BUILD_MAX_ENEMIES);

  // Placing 2nd and 3rd enemies succeeds, 4th is blocked
  tm.cells.push({ col: 10, row: 9, ref: 'preset:enm:slime', category: 'object', kind: 'enemy' });
  const thirdCheck = canPlaceEnemyOnLevel(tm, [12], 9, {
    levelIndex: 0,
    isLesson2: true,
    freeBuildUnlocked: true,
  });
  assert.equal(thirdCheck.allowed, true);

  tm.cells.push({ col: 12, row: 9, ref: 'preset:enm:slime', category: 'object', kind: 'enemy' });
  const fourthCheck = canPlaceEnemyOnLevel(tm, [14], 9, {
    levelIndex: 0,
    isLesson2: true,
    freeBuildUnlocked: true,
  });
  assert.equal(fourthCheck.allowed, false);
});
