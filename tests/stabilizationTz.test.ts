import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
  ensureLesson3CampaignLevels,
  getMaxColsForLevel,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import type { TilemapCell, TilemapLevelData } from '../src/types/project.ts';
import { buildPlaytestRouteFeedback } from '../src/utils/cellProperties.ts';
import {
  BUILTIN_ENEMY_CATALOG,
  getBuiltinEnemySvgDataUrl,
  getEnemyCapabilities,
} from '../src/utils/enemyCatalog.ts';
import {
  getNormalizedLesson2QuestState,
  syncLesson2QuestIntegrity,
  verifyAndAdvanceLesson2Quest,
} from '../src/utils/lesson2MarkQuests.ts';
import { buildLevelEditorCatalog } from '../src/utils/levelEditorLibrary.ts';
import { analyzePlatformerPassability } from '../src/utils/platformerPassability.ts';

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
    naturalWidth = 96;
    naturalHeight = 96;
    width = 96;
    height = 96;
    src = '';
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
      width: 96,
      height: 96,
      getContext: () => makeCtx(),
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
      jump: () => void;
      getState: () => {
        mode: string;
        playerX: number;
        playerY: number;
        playerVx: number;
        playerVy: number;
        isGrounded: boolean;
        ridingPlatformId: string | null;
        standingPlatformType: string;
        lives: number;
        solidTiles: Array<Record<string, unknown>>;
        enemies: Array<Record<string, unknown>>;
      };
      destroy: () => void;
    };
  };

  return {
    engineNs,
    mockCanvas,
    stepFrames(count: number, dtMs = 20) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        rafCb?.(nowMs);
      }
    },
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      for (const fn of listeners[type] || []) {
        fn({ code, key: code, preventDefault() {} });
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

function buildRuntimeConfigWithTilemap(tilemap: TilemapLevelData) {
  const proj = createNewProject('Тест', 'Стабилизации');
  const lvl = proj.runnerGame.levels[0];
  return {
    title: proj.runnerGame.startScreen.title,
    subtitle: proj.runnerGame.startScreen.subtitle,
    buttonText: proj.runnerGame.startScreen.buttonText,
    buttonSkin: proj.runnerGame.startScreen.buttonSkin,
    titleColor: proj.runnerGame.startScreen.titleColor,
    titleStyle: proj.runnerGame.startScreen.titleStyle,
    titleScale: proj.runnerGame.startScreen.titleScale,
    heroScale: proj.runnerGame.startScreen.heroScale,
    buttonScale: proj.runnerGame.startScreen.buttonScale,
    layoutPreset: proj.runnerGame.startScreen.layoutPreset,
    lives: 3,
    character: proj.runnerGame.character,
    startScreen: proj.runnerGame.startScreen,
    audio: { ...proj.runnerGame.audio, enabled: false },
    objectSettings: proj.runnerGame.objectSettings,
    levels: [{ ...lvl, gameplayMode: 'platformer', tilemap }],
  };
}

function makeFlatTilemap(
  cols: number,
  extraCells: TilemapCell[] = [],
  floorOverrides: Record<number, Partial<TilemapCell>> = {},
): TilemapLevelData {
  const rows = 12;
  const cells: TilemapCell[] = [];
  for (let c = 0; c < cols; c++) {
    const ov = floorOverrides[c] || {};
    cells.push({
      col: c,
      row: 10,
      ref: 'preset:tile:set:forest',
      category: 'surface',
      kind: 'solid',
      ...ov,
    });
  }
  cells.push(...extraCells);
  return {
    cols,
    rows,
    tileSize: 45,
    spawn: { col: 2, row: 9 },
    portal: { col: cols - 3, row: 9 },
    cells,
  };
}

test('Stage 1.1: passability validates real hero collider at spawn and reports specific causes without false positives', () => {
  const starter = buildDefaultPlatformerTilemap('forest', 'easy');
  const starterReport = analyzePlatformerPassability(starter);
  assert.equal(starterReport.issues.some((i) => i.toLowerCase().includes('старт')), false);
  assert.notEqual(starterReport.status, 'unpassable');

  // Missing floor under hero -> concrete floor error
  const noFloor = makeFlatTilemap(24);
  noFloor.cells = noFloor.cells.filter((c) => c.col !== 2);
  const noFloorReport = analyzePlatformerPassability(noFloor);
  assert.equal(noFloorReport.status, 'unpassable');
  assert.ok(noFloorReport.issues.some((i) => i.toLowerCase().includes('опор')));
  const noFloorFeedback = buildPlaytestRouteFeedback(noFloorReport, true);
  assert.ok(noFloorFeedback.message.toLowerCase().includes('платформ'));

  // Low ceiling above spawn blocking full hero collider height
  const lowCeiling = makeFlatTilemap(24, [
    { col: 2, row: 8, ref: 'preset:tile:set:forest', category: 'surface', kind: 'solid' },
  ]);
  const ceilingReport = analyzePlatformerPassability(lowCeiling);
  assert.equal(ceilingReport.status, 'unpassable');
  assert.ok(ceilingReport.issues.some((i) => i.toLowerCase().includes('полный рост')));
  const ceilingFeedback = buildPlaytestRouteFeedback(ceilingReport, true);
  assert.ok(ceilingFeedback.message.toLowerCase().includes('над точкой старта'));

  // Hazard at spawn
  const spikeSpawn = makeFlatTilemap(24, [
    { col: 2, row: 9, ref: 'preset:obs:forest-thorns', category: 'object', kind: 'hazard' },
  ]);
  const spikeReport = analyzePlatformerPassability(spikeSpawn);
  assert.equal(spikeReport.status, 'unpassable');
  const spikeFeedback = buildPlaytestRouteFeedback(spikeReport, true);
  assert.ok(spikeFeedback.message.toLowerCase().includes('опасн'));

  // Enemy at spawn
  const enemySpawn = makeFlatTilemap(24, [
    { col: 2, row: 9, ref: 'preset:enemy:slime', category: 'object', kind: 'enemy' },
  ]);
  const enemyReport = analyzePlatformerPassability(enemySpawn);
  assert.equal(enemyReport.status, 'unpassable');
  const enemyFeedback = buildPlaytestRouteFeedback(enemyReport, true);
  assert.ok(enemyFeedback.message.toLowerCase().includes('враг'));
});

test('Stage 1.2: completed 7/7 Mark quests lock into completion mode and never revert to Quest 1 / recheck', () => {
  const proj = createNewProject('Квест', 'Марка');
  proj.runnerGame.levels = ensureLesson3CampaignLevels(proj.runnerGame);
  proj.runnerGame.gameRules = { ...proj.runnerGame.gameRules!, gameSetupConfigured: true };
  proj.missions['mission-02'] = {
    missionId: 'mission-02',
    status: 'completed',
    steps: {},
    lesson2Quests: {
      activeQuestId: 'q1_route',
      completedIds: [
        'q1_route',
        'q2_platforms',
        'q3_decor',
        'q2_obstacle',
        'q4_collectible',
        'q5_enemy',
        'q6_playtest',
      ],
      needsRecheckIds: ['q1_route', 'q3_decor'],
      playtestLaunched: true,
      playtestMovedOrJumped: true,
      playtestReachedFinish: true,
      freeBuildUnlocked: true,
      editorOnboardingCompleted: true,
    },
  };

  const normalized = getNormalizedLesson2QuestState(proj);
  assert.equal(normalized.completedIds.length, 7);
  assert.deepEqual(normalized.needsRecheckIds, []);
  assert.equal(normalized.freeBuildUnlocked, true);
  assert.equal(normalized.activeQuestId, 'q6_playtest');

  // Even if player later deletes decor or edits map, 7/7 completion never degrades back to recheck
  proj.runnerGame.levels[0].tilemap!.cells = proj.runnerGame.levels[0].tilemap!.cells.filter(
    (c) => c.kind !== 'decor',
  );
  const qAfter = syncLesson2QuestIntegrity(proj);
  assert.equal(qAfter.completedIds.length, 7);
  assert.deepEqual(qAfter.needsRecheckIds, []);
  assert.equal(qAfter.freeBuildUnlocked, true);

  const afterVerify = verifyAndAdvanceLesson2Quest(proj, 'q1_route');
  const qVerify = getNormalizedLesson2QuestState(afterVerify.nextProject);
  assert.equal(qVerify.completedIds.length, 7);
  assert.deepEqual(qVerify.needsRecheckIds, []);
  assert.equal(qVerify.activeQuestId, 'q6_playtest');

  // Also persists cleanly across load/save normalization
  const reloaded = normalizeLoadedProject(afterVerify.nextProject);
  const qReloaded = getNormalizedLesson2QuestState(reloaded);
  assert.equal(qReloaded.completedIds.length, 7);
  assert.deepEqual(qReloaded.needsRecheckIds, []);
  assert.equal(qReloaded.freeBuildUnlocked, true);
});

test('Stage 2: Level 1 width starts compact (<=48) and caps strictly at 64 while Level 2+ allows up to 120', () => {
  assert.equal(getMaxColsForLevel(0), 64);
  assert.equal(getMaxColsForLevel(1), 120);

  const proj = createNewProject('Длина', 'Уровня');
  proj.runnerGame.levels = ensureLesson3CampaignLevels(proj.runnerGame);
  assert.equal(proj.runnerGame.levels[0].tilemap!.cols, 48);

  // Oversized imported Level 1 gets clamped to 64 on load; Level 2 up to 120 stays intact
  proj.runnerGame.levels[0].tilemap!.cols = 96;
  proj.runnerGame.levels[0].tilemap!.portal = { col: 90, row: 9 };
  proj.runnerGame.levels[1].tilemap!.cols = 112;
  const loaded = normalizeLoadedProject(proj);
  assert.equal(loaded.runnerGame.levels[0].tilemap!.cols, 64);
  assert.ok(loaded.runnerGame.levels[0].tilemap!.portal.col < 64);
  assert.equal(loaded.runnerGame.levels[1].tilemap!.cols, 112);
});

test('Stage 3 & 4: Enemy roster includes >= 2 new enemies, distinct SVGs, capability gating, and 2D/guard AI + per-cell config', () => {
  // New enemies exist & built-in SVGs are distinct
  const guardDog = BUILTIN_ENEMY_CATALOG.find((e) => e.ref === 'preset:enemy:guard-dog');
  const miniDragon = BUILTIN_ENEMY_CATALOG.find((e) => e.ref === 'preset:enemy:mini-dragon');
  assert.ok(guardDog && miniDragon);
  assert.equal(guardDog.canFly, false);
  assert.equal(miniDragon.canFly, true);

  const golemSvg = getBuiltinEnemySvgDataUrl('preset:enemy:golem');
  const titanSvg = getBuiltinEnemySvgDataUrl('preset:enemy:boss-titan');
  const cyberSvg = getBuiltinEnemySvgDataUrl('preset:enemy:boss-cyberlord');
  assert.ok(golemSvg.startsWith('data:image/svg+xml'));
  assert.ok(titanSvg.startsWith('data:image/svg+xml'));
  assert.ok(cyberSvg.startsWith('data:image/svg+xml'));
  assert.notEqual(golemSvg, titanSvg);
  assert.notEqual(titanSvg, cyberSvg);

  // Ground enemies never expose flying behaviors
  assert.equal(getEnemyCapabilities('preset:enemy:slime').allowedBehaviors.includes('fly'), false);
  assert.equal(getEnemyCapabilities('preset:enemy:guard-dog').allowedBehaviors.includes('fly'), false);
  assert.equal(getEnemyCapabilities('preset:enemy:bat').allowedBehaviors.includes('fly'), true);

  // Runtime test: Bat 2D fly + chase + return, Guard Dog anchor + chase + return, per-cell enemyConfig
  const tm = makeFlatTilemap(40, [
    {
      col: 10,
      row: 7,
      ref: 'preset:enemy:bat',
      category: 'object',
      kind: 'enemy',
      enemyConfig: {
        name: 'Тестовая мышь',
        behavior: 'fly',
        speed: 140,
        detectRadius: 220,
        patrolSpan: 180,
      },
    },
    {
      col: 22,
      row: 9,
      ref: 'preset:enemy:guard-dog',
      category: 'object',
      kind: 'enemy',
      enemyConfig: {
        name: 'Верный пёс',
        behavior: 'guard',
        speed: 130,
        detectRadius: 180,
        patrolSpan: 220,
      },
    },
    {
      col: 30,
      row: 9,
      ref: 'preset:enemy:slime',
      category: 'object',
      kind: 'enemy',
      enemyConfig: {
        name: 'Быстрый слизень',
        speed: 190,
        hp: 4,
      },
    },
  ]);

  const harness = createRuntimeHarness();
  try {
    const engine = harness.engineNs.createRunnerEngine({
      canvas: harness.mockCanvas,
      config: buildRuntimeConfigWithTilemap(tm),
    });
    engine.startGame(0);

    const st0 = engine.getState();
    assert.equal(st0.enemies.length, 3);
    const bat = st0.enemies[0];
    const dog = st0.enemies[1];
    const fastSlime = st0.enemies[2];

    // Per-cell enemyConfig honored
    assert.equal(fastSlime.name, 'Быстрый слизень');
    assert.equal(fastSlime.speed, 190);
    assert.equal(fastSlime.hp, 4);

    // Phase 1: Hero far away at col 2 -> Bat patrols X+Y, Guard Dog stays near baseX
    const dogBaseX = Number(dog.baseX);
    const batStartX = Number(bat.x);
    const ysBat: number[] = [];
    for (let f = 0; f < 30; f++) {
      harness.stepFrames(1, 20);
      ysBat.push(Number(bat.y));
    }
    const batMinYPatrol = Math.min(...ysBat);
    const batMaxYPatrol = Math.max(...ysBat);
    assert.ok(batMaxYPatrol - batMinYPatrol > 2, 'Bat should hover/bob in Y while patrolling');
    assert.notEqual(Number(bat.x), batStartX);
    assert.ok(Math.abs(Number(dog.x) - dogBaseX) <= 3, 'Guard dog should stay anchored at post when hero is far');

    // Phase 2: Move hero near Bat -> Bat dives in 2D toward hero
    st0.playerX = Number(bat.x) + 95;
    st0.playerY = 450; // standing on floor below Bat
    const batYBeforeChase = Number(bat.y);
    harness.stepFrames(25, 20);
    assert.ok(Number(bat.y) > batYBeforeChase + 10, 'Bat should descend in Y to chase hero below');

    // Phase 3: Move hero away from Bat and near Guard Dog -> Bat returns upward smoothly; Dog engages!
    st0.playerX = Number(dog.baseX) - 90;
    st0.playerY = 450;
    const batYRightAfterLoss = Number(bat.y);
    harness.stepFrames(1, 20);
    const batStepAfterLoss = Math.abs(Number(bat.y) - batYRightAfterLoss);
    assert.ok(batStepAfterLoss < 15, 'Bat return must be smooth velocity-based, not a snap teleport');

    harness.stepFrames(25, 20);
    assert.ok(Number(dog.x) < dogBaseX - 15, 'Guard dog should rush toward hero inside detectRadius');

    // Phase 4: Move hero far away -> Guard Dog returns smoothly toward baseX
    st0.playerX = 90;
    harness.stepFrames(50, 20);
    assert.ok(Math.abs(Number(dog.x) - dogBaseX) <= 5, 'Guard dog should return smoothly to post');
    engine.destroy();
  } finally {
    harness.restore();
  }
});

test('Stage 5: Library tooltips exist on all tabs and all 7 platform physics types + decor work at runtime', () => {
  const proj = createNewProject('Платформы', 'Подсказки');
  const catalog = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: false,
    assets: proj.assets,
    objectSettings: proj.runnerGame.objectSettings,
  });
  for (const tabKey of ['blocks', 'decor', 'bonuses', 'hazards', 'enemies'] as const) {
    assert.ok(catalog[tabKey].length > 0, `Expected items in ${tabKey}`);
    for (const item of catalog[tabKey]) {
      assert.ok(item.tooltipText && item.tooltipText.length > 25, `Missing tooltip on ${item.ref}`);
    }
  }

  // Test 1: Breakable & Disappearing & Decor
  const tmBreak = makeFlatTilemap(
    24,
    [{ col: 2, row: 9, ref: 'preset:tile:decor-flower', category: 'decor', kind: 'decor' }],
    {
      3: { platformConfig: { type: 'breakable', breakDelaySec: 0.25, respawnDelaySec: 0.6 } },
      4: { platformConfig: { type: 'disappearing', fadeDelaySec: 0.25, respawnDelaySec: 0.6 } },
    },
  );
  const h1 = createRuntimeHarness();
  try {
    const engine = h1.engineNs.createRunnerEngine({
      canvas: h1.mockCanvas,
      config: buildRuntimeConfigWithTilemap(tmBreak),
    });
    engine.startGame(0);
    const st = engine.getState();

    // Decor at col 2 does not block horizontal walk
    h1.dispatchKey('keydown', 'ArrowRight');
    h1.stepFrames(15, 20);
    h1.dispatchKey('keyup', 'ArrowRight');
    assert.ok(st.playerX > 125, 'Hero should pass freely through decor');

    // Stand on breakable tile (col 3) -> breaks after ~0.3s, hero falls, then respawns after ~0.6s
    const breakTile = st.solidTiles.find((t) => t.col === 3 && t.row === 10)!;
    st.playerX = 3.5 * 45;
    st.playerY = 10 * 45;
    st.playerVx = 0;
    st.playerVy = 10;
    h1.stepFrames(20, 20); // 0.4s -> breaks
    assert.equal(breakTile.isSolidActive, false, 'Breakable platform should deactivate after delay');
    assert.ok(st.playerY > 10 * 45 + 5, 'Hero should fall when breakable platform breaks');

    // Step 0.7s more -> platform respawns
    h1.stepFrames(40, 20);
    assert.equal(breakTile.isSolidActive, true, 'Breakable platform should respawn');

    // Stand on disappearing tile (col 4) -> disappears then respawns
    const fadeTile = st.solidTiles.find((t) => t.col === 4 && t.row === 10)!;
    st.playerX = 4.5 * 45;
    st.playerY = 10 * 45;
    st.playerVx = 0;
    st.playerVy = 10;
    h1.stepFrames(20, 20);
    assert.equal(fadeTile.isSolidActive, false, 'Disappearing platform should vanish');
    h1.stepFrames(40, 20);
    assert.equal(fadeTile.isSolidActive, true, 'Disappearing platform should reappear');
    engine.destroy();
  } finally {
    h1.restore();
  }

  // Test 2: Slippery, Sticky, Bouncy, and Moving
  const tmPhys = makeFlatTilemap(
    30,
    [
      // Floating moving platform at row 8, col 21
      {
        col: 21,
        row: 8,
        ref: 'preset:tile:cloud-moving',
        category: 'platform',
        kind: 'solid',
        platformConfig: { type: 'moving', direction: 'horizontal', distanceCells: 3, speedPxSec: 90 },
      },
    ],
    {
      // Slippery zone cols 4..9
      4: { platformConfig: { type: 'slippery', intensity: 0.85 } },
      5: { platformConfig: { type: 'slippery', intensity: 0.85 } },
      6: { platformConfig: { type: 'slippery', intensity: 0.85 } },
      7: { platformConfig: { type: 'slippery', intensity: 0.85 } },
      8: { platformConfig: { type: 'slippery', intensity: 0.85 } },
      9: { platformConfig: { type: 'slippery', intensity: 0.85 } },
      // Sticky zone cols 12..16
      12: { platformConfig: { type: 'sticky', holdDurationSec: 0.8, intensity: 0.8 } },
      13: { platformConfig: { type: 'sticky', holdDurationSec: 0.8, intensity: 0.8 } },
      14: { platformConfig: { type: 'sticky', holdDurationSec: 0.8, intensity: 0.8 } },
      // Bouncy tile col 18
      18: { platformConfig: { type: 'bouncy', bounceMultiplier: 1.5 } },
    },
  );

  const h2 = createRuntimeHarness();
  try {
    const engine = h2.engineNs.createRunnerEngine({
      canvas: h2.mockCanvas,
      config: buildRuntimeConfigWithTilemap(tmPhys),
    });
    engine.startGame(0);
    const st = engine.getState();

    // Measure slide distance after releasing key on normal vs slippery
    st.playerX = 1.5 * 45;
    st.playerY = 10 * 45;
    st.playerVx = 250;
    st.isGrounded = true;
    h2.stepFrames(12, 20);
    assert.equal(st.playerVx, 0, 'Normal platform should stop hero promptly');

    st.playerX = 4.5 * 45;
    st.playerY = 10 * 45;
    st.playerVy = 10;
    h2.stepFrames(2, 20); // land on slippery
    st.playerVx = 250;
    h2.stepFrames(12, 20);
    assert.ok(st.playerVx > 120, 'Slippery platform should keep hero sliding after key release');

    // Measure speed on sticky platform
    st.playerX = 12.5 * 45;
    st.playerY = 10 * 45;
    st.playerVx = 0;
    st.playerVy = 10;
    h2.stepFrames(2, 20);
    h2.dispatchKey('keydown', 'ArrowRight');
    h2.stepFrames(20, 20);
    h2.dispatchKey('keyup', 'ArrowRight');
    assert.ok(st.playerVx < 180, `Sticky platform should cap speed (got ${st.playerVx})`);

    // Land on bouncy platform
    st.playerX = 18.5 * 45;
    st.playerY = 10 * 45 - 6;
    st.playerVx = 0;
    st.playerVy = 120;
    st.isGrounded = false;
    h2.stepFrames(4, 20);
    assert.ok(st.playerVy < -600 && !st.isGrounded, 'Bouncy platform must launch hero upward');

    // Moving platform moves and carries hero
    const ridingCfg = buildRuntimeConfigWithTilemap(tmPhys);
    const engMove = h2.engineNs.createRunnerEngine({ canvas: h2.mockCanvas, config: ridingCfg });
    engMove.startGame(0);
    const stm = engMove.getState();
    stm.playerX = 21.5 * 45;
    stm.playerY = 8 * 45 - 6;
    stm.playerVx = 0;
    stm.playerVy = 120;
    stm.isGrounded = false;
    h2.stepFrames(4, 20);
    assert.ok(stm.ridingPlatformId, 'Hero should ride moving platform');
    const xAfterLand = stm.playerX;
    h2.stepFrames(15, 20);
    assert.notEqual(stm.playerX, xAfterLand, 'Moving platform should carry hero');
    engMove.destroy();
    engine.destroy();
  } finally {
    h2.restore();
  }
});
