import assert from 'node:assert/strict';
import test from 'node:test';

import { MISSION_02_V3 } from '../src/data/missionsV3.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  buildDefaultPlatformerTilemap,
  createDefaultRunnerGame,
  createNewProject,
  hasCustomizedLevels,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import { inspectProjectZip } from '../src/storage/zipImport.ts';
import type { TilemapLevelData } from '../src/types/project.ts';
import { analyzePlatformerPassability } from '../src/utils/platformerPassability.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

function installNodeDomStubs() {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevIdb = (globalThis as Record<string, unknown>).indexedDB;
  const prevReader = (globalThis as Record<string, unknown>).FileReader;

  const stubCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
    fillText() {},
    strokeText() {},
    measureText(text: string) {
      return { width: String(text || '').length * 14 };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
  });

  (globalThis as Record<string, unknown>).document = {
    createElement(tag: string) {
      if (tag === 'canvas') {
        return {
          width: 960,
          height: 540,
          getContext() {
            return stubCtx();
          },
          toDataURL() {
            return 'data:image/png;base64,iVBORw0KGgo=';
          },
        };
      }
      return {};
    },
  };

  (globalThis as Record<string, unknown>).indexedDB = {
    open() {
      const fakeReq: Record<string, unknown> = {
        result: {
          objectStoreNames: { contains: () => true },
          transaction() {
            const tx: Record<string, unknown> = {
              oncomplete: null,
              onerror: null,
              objectStore() {
                return {
                  get() {
                    const r: Record<string, unknown> = { result: undefined, onsuccess: null, onerror: null };
                    queueMicrotask(() => {
                      if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
                      if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                    });
                    return r;
                  },
                  index() {
                    return {
                      getAll() {
                        const r: Record<string, unknown> = { result: [], onsuccess: null, onerror: null };
                        queueMicrotask(() => {
                          if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
                          if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                        });
                        return r;
                      },
                    };
                  },
                };
              },
            };
            return tx;
          },
          close() {},
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => {
        if (typeof fakeReq.onsuccess === 'function') (fakeReq.onsuccess as () => void)();
      });
      return fakeReq;
    },
  };

  (globalThis as Record<string, unknown>).FileReader = class {
    result = '';
    onload: null | (() => void) = null;
    onloadend: null | (() => void) = null;
    onerror: null | (() => void) = null;
    async readAsDataURL(blob: Blob) {
      const buf = Buffer.from(await blob.arrayBuffer());
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${buf.toString('base64')}`;
      if (this.onload) this.onload();
      if (this.onloadend) this.onloadend();
    }
  };

  return () => {
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).indexedDB = prevIdb;
    (globalThis as Record<string, unknown>).FileReader = prevReader;
  };
}

function makeFlatTilemap(overrides?: Partial<TilemapLevelData>): TilemapLevelData {
  const cols = overrides?.cols ?? 48;
  const rows = overrides?.rows ?? 12;
  const tileSize = overrides?.tileSize ?? 45;
  const cells: TilemapLevelData['cells'] = [];
  for (let c = 0; c < cols; c++) {
    cells.push({
      col: c,
      row: rows - 2,
      ref: 'preset:tile:forest-grass-top',
      category: 'surface',
      kind: 'solid',
    });
    cells.push({
      col: c,
      row: rows - 1,
      ref: 'preset:tile:forest-dirt-fill',
      category: 'surface',
      kind: 'solid',
    });
  }
  return {
    cols,
    rows,
    tileSize,
    cells,
    spawn: { col: 2, row: rows - 3 },
    portal: { col: cols - 4, row: rows - 3 },
    moveSpeedPxSec: 280,
    jumpVelocityPxSec: 720,
    animFps: 10,
    difficultyPreset: 'easy',
    ...overrides,
  };
}

test('Lesson 2 Platformer: factory defaults, legacy compatibility, ZIP round-trip, and HTML export', async () => {
  const restore = installNodeDomStubs();
  try {
    // 1. Legacy project without gameplayMode preserves auto-runner on normalize
    const legacy = createNewProject('Рома', 'Тестов');
    legacy.runnerGame = createDefaultRunnerGame('forest', 'Автораннер');
    assert.equal(legacy.runnerGame.levels[0].gameplayMode, undefined);
    const normalizedLegacy = normalizeLoadedProject(structuredClone(legacy));
    assert.equal(normalizedLegacy.runnerGame.levels[0].gameplayMode, 'auto-runner');
    assert.equal(hasCustomizedLevels(legacy.runnerGame), false);

    // 2. Platformer project with tilemap preserves platformer mode & all fields through ZIP round-trip
    const platProj = createNewProject('Милана', 'Соколова');
    platProj.runnerGame = createDefaultRunnerGame('space', 'Космический Прыжок');
    const starterTilemap = buildDefaultPlatformerTilemap('space', 'medium', {
      collectibleRef: 'preset:col:space-cell',
      hazardRef: 'preset:obs:space-crate',
      enemyRef: 'preset:enm:space-bot',
    });
    platProj.runnerGame.levels[0] = {
      ...platProj.runnerGame.levels[0],
      gameplayMode: 'platformer',
      tilemap: starterTilemap,
    };

    assert.equal(hasCustomizedLevels(platProj.runnerGame), true);

    const { blob } = await buildProjectZipBlob(platProj);
    const parsed = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'platformer-l2.zip', { type: 'application/zip' }),
    );
    const restoredLvl = parsed.project.runnerGame.levels[0];
    assert.equal(restoredLvl.gameplayMode, 'platformer');
    assert.ok(restoredLvl.tilemap);
    assert.equal(restoredLvl.tilemap.cols, 48);
    assert.equal(restoredLvl.tilemap.rows, 12);
    assert.equal(restoredLvl.tilemap.moveSpeedPxSec, starterTilemap.moveSpeedPxSec);
    assert.equal(restoredLvl.tilemap.jumpVelocityPxSec, starterTilemap.jumpVelocityPxSec);
    assert.deepEqual(restoredLvl.tilemap.spawn, starterTilemap.spawn);
    assert.deepEqual(restoredLvl.tilemap.portal, starterTilemap.portal);
    assert.equal(restoredLvl.tilemap.cells.length, starterTilemap.cells.length);

    // 3. Standalone HTML export includes touch D-pad & platformer controls + bundled tile assets
    const htmlExport = await buildStandaloneGameHtml(platProj);
    assert.equal(htmlExport.html.includes('id="leftBtn"'), true);
    assert.equal(htmlExport.html.includes('id="rightBtn"'), true);
    assert.equal(htmlExport.html.includes('id="jumpBtn"'), true);
    assert.equal(htmlExport.html.includes('←/→ или A/D'), true);
    assert.equal(htmlExport.html.includes('preset:tile:stone'), true);
    assert.equal(htmlExport.html.includes('Пауза: P'), true);
  } finally {
    restore();
  }
});

test('Lesson 2 Platformer Passability Checker: starter template passable, impossible pits/walls detected, springs unlock high ledges, and grid never mutated', () => {
  // 1. Default starter platformer templates pass for every theme
  for (const themeId of ['forest', 'space', 'desert', 'ice', 'underwater', 'clouds', 'cyber'] as const) {
    const tm = buildDefaultPlatformerTilemap(themeId, 'easy');
    const beforeSnapshot = JSON.stringify(tm);
    const report = analyzePlatformerPassability(tm);
    assert.equal(report.status, 'passable', `Starter template for ${themeId} must be passable`);
    assert.equal(report.portalReachable, true);
    assert.equal(JSON.stringify(tm), beforeSnapshot, 'Passability checker must never mutate student tilemap');
  }

  // 2. Wide 7-tile pit blocks route -> unpassable
  const pitMap = makeFlatTilemap();
  pitMap.cells = pitMap.cells.filter((c) => !(c.col >= 20 && c.col <= 26));
  const pitReport = analyzePlatformerPassability(pitMap);
  assert.equal(pitReport.status, 'unpassable');
  assert.equal(pitReport.portalReachable, false);
  assert.ok(pitReport.stats.maxPitTiles >= 7);

  // 3. Tall 6-tile wall sealing off the portal -> unpassable
  const wallMap = makeFlatTilemap();
  for (let r = 4; r <= 9; r++) {
    wallMap.cells.push({
      col: 25,
      row: r,
      ref: 'preset:tile:forest-dirt-fill',
      category: 'surface',
      kind: 'solid',
    });
  }
  const wallReport = analyzePlatformerPassability(wallMap);
  assert.equal(wallReport.status, 'unpassable');
  assert.equal(wallReport.portalReachable, false);

  // 4. High cliff (4 tiles up: jump apex ~3.1 tiles) unreachable normally, becomes reachable with spring pad
  const highCliffNoSpring = makeFlatTilemap({
    portal: { col: 28, row: 5 },
    jumpVelocityPxSec: 700, // 700^2/(2*1850) = 132px = 2.94 tiles
  });
  for (let c = 26; c <= 31; c++) {
    highCliffNoSpring.cells.push({
      col: c,
      row: 6,
      ref: 'preset:tile:plat-floating',
      category: 'platform',
      kind: 'solid',
    });
  }
  // Remove ground past col 24 so portal is only on the upper cliff
  highCliffNoSpring.cells = highCliffNoSpring.cells.filter((c) => c.row < 10 || c.col <= 24);
  const noSpringRep = analyzePlatformerPassability(highCliffNoSpring);
  assert.equal(noSpringRep.portalReachable, false);
  assert.equal(noSpringRep.status, 'unpassable');

  const highCliffWithSpring = structuredClone(highCliffNoSpring);
  highCliffWithSpring.cells.push({
    col: 23,
    row: 9,
    ref: 'preset:tile:obj-spring',
    category: 'object',
    kind: 'spring',
  });
  const withSpringRep = analyzePlatformerPassability(highCliffWithSpring);
  assert.equal(withSpringRep.portalReachable, true);
  assert.equal(withSpringRep.status, 'passable');

  // 5. Portal over abyss -> unpassable
  const abyssPortalMap = makeFlatTilemap({ portal: { col: 44, row: 9 } });
  abyssPortalMap.cells = abyssPortalMap.cells.filter((c) => c.col !== 44);
  const abyssPortalRep = analyzePlatformerPassability(abyssPortalMap);
  assert.equal(abyssPortalRep.status, 'unpassable');
});

test('Lesson 2 Platformer Runtime Physics: movement, flip, runFrames/idle/jump/fall poses, AABB collision, spring, checkpoint, abyss respawn, collectible, portal', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const drawTags: string[] = [];
  const scaleCalls: Array<[number, number]> = [];
  let rafCb: ((now: number) => void) | null = null;
  let nowMs = 0;

  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    ellipse() {},
    arc() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale(sx: number, sy: number) {
      scaleCalls.push([sx, sy]);
    },
    drawImage(img: { _tag?: string }) {
      if (img && img._tag) drawTags.push(img._tag);
    },
    getImageData(_x: number, _y: number, w: number, h: number) {
      const data = new Uint8ClampedArray(w * h * 4);
      // Central 50% opaque character rectangle so getSpriteContentBounds returns tight bounds
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const i = (py * w + px) * 4;
          const opaque = px >= w * 0.25 && px <= w * 0.75 && py >= h * 0.1 && py <= h * 0.9;
          data[i + 3] = opaque ? 255 : 0;
        }
      }
      return { data };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(text: string) {
      return { width: String(text || '').length * 14 };
    },
    fillText() {},
    strokeText() {},
  };

  (globalThis as Record<string, unknown>).document = {
    createElement() {
      return {
        width: 128,
        height: 128,
        getContext: () => mockCtx,
      };
    },
  };
  (globalThis as Record<string, unknown>).Image = class {
    complete = true;
    naturalWidth = 128;
    naturalHeight = 128;
    _tag = '';
    set src(val: string) {
      this._tag = val;
    }
  };
  const mockGlobal: Record<string, unknown> = {
    addEventListener(evt: string, fn: (e: unknown) => void) {
      listeners[evt] = listeners[evt] || [];
      listeners[evt].push(fn);
    },
    removeEventListener(evt: string, fn: (e: unknown) => void) {
      listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn);
    },
  };
  (globalThis as Record<string, unknown>).window = mockGlobal;
  globalThis.performance = { now: () => nowMs } as Performance;
  globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
    rafCb = cb;
    return 1;
  }) as unknown as typeof requestAnimationFrame;
  globalThis.cancelAnimationFrame = (() => {}) as unknown as typeof cancelAnimationFrame;

  try {
    const evalEngine = new Function('window', `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`);
    const engineNs = evalEngine(mockGlobal) as {
      createRunnerEngine: (opts: unknown) => {
        startGame: () => void;
        setControl: (dir: 'left' | 'right', active: boolean) => void;
        getState: () => {
          mode: string;
          gameplayMode: string;
          playerX: number;
          playerY: number;
          playerVx: number;
          playerVy: number;
          facing: number;
          isGrounded: boolean;
          lives: number;
          score: number;
          collectedCount: number;
          checkpointX: number;
          checkpointY: number;
          spawnX: number;
          spawnY: number;
          portalTransition?: { active: boolean; timer: number; duration: number } | null;
        };
        destroy: () => void;
      };
    };

    const cfg = createDefaultRunnerGame('forest', 'Платформер Тест');
    cfg.character.poses = {
      idle: 'hero://idle',
      runA: 'hero://runA',
      runB: 'hero://runB',
      jump: 'hero://jump',
      fall: 'hero://fall',
    };
    cfg.character.runFrames = [
      'hero://rf1',
      'hero://rf2',
      'hero://rf3',
      'hero://rf4',
      'hero://rf5',
      'hero://rf6',
    ];
    cfg.gameRules!.primaryGoal = { type: 'portal', label: 'Дойти до портала' };

    const tm = makeFlatTilemap({
      spawn: { col: 2, row: 9 },
      portal: { col: 18, row: 9 },
      moveSpeedPxSec: 280,
      jumpVelocityPxSec: 720,
      animFps: 12,
    });
    // Pit at col 14..15; checkpoint at col 8; spring at col 10; coin at col 5; platform at col 6..7 row 7
    tm.cells = tm.cells.filter((c) => !(c.col >= 14 && c.col <= 15));
    tm.cells.push(
      { col: 5, row: 9, ref: 'preset:col:desert-coin', category: 'object', kind: 'collectible' },
      { col: 6, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
      { col: 7, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
      { col: 8, row: 9, ref: 'preset:tile:obj-checkpoint', category: 'object', kind: 'checkpoint' },
      { col: 10, row: 9, ref: 'preset:tile:obj-spring', category: 'object', kind: 'spring' },
    );

    cfg.levels = [
      {
        ...cfg.levels[0],
        gameplayMode: 'platformer',
        tilemap: tm,
      },
    ];

    const assetUrls: Record<string, string> = {
      'hero://idle': 'TAG_IDLE',
      'hero://runA': 'TAG_RUNA',
      'hero://runB': 'TAG_RUNB',
      'hero://jump': 'TAG_JUMP',
      'hero://fall': 'TAG_FALL',
      'hero://rf1': 'TAG_RF1',
      'hero://rf2': 'TAG_RF2',
      'hero://rf3': 'TAG_RF3',
      'hero://rf4': 'TAG_RF4',
      'hero://rf5': 'TAG_RF5',
      'hero://rf6': 'TAG_RF6',
    };

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls,
      initialState: 'playing',
    });

    const stepFrames = (count: number, stepMs = 16) => {
      for (let i = 0; i < count; i++) {
        nowMs += stepMs;
        if (rafCb) (rafCb as (t: number) => void)(nowMs);
      }
    };

    const st0 = engine.getState();
    assert.equal(st0.gameplayMode, 'platformer');
    assert.equal(st0.isGrounded, true);
    assert.equal(st0.playerY, 450); // row 9 bottom = 10 * 45

    // 1. Standing still draws Idle pose & keeps feet grounded
    drawTags.length = 0;
    stepFrames(3);
    assert.equal(engine.getState().playerVx, 0);
    assert.equal(engine.getState().isGrounded, true);
    assert.ok(drawTags.includes('TAG_IDLE'), 'Standing hero draws Idle pose');

    // 2. Holding Right moves hero forward, collects coin, triggers runFrames cycle, activates checkpoint
    const fireKey = (evt: 'keydown' | 'keyup', code: string) => {
      (listeners[evt] || []).forEach((fn) => fn({ code, preventDefault() {} }));
    };

    fireKey('keydown', 'KeyD');
    drawTags.length = 0;
    stepFrames(45, 25); // ~1.125s moving right across col 2 -> ~col 8
    fireKey('keyup', 'KeyD');
    const afterWalk = engine.getState();
    assert.equal(afterWalk.facing, 1);
    assert.ok(afterWalk.playerX > afterWalk.spawnX + 180, 'Holding KeyD moves hero right');
    assert.ok(afterWalk.collectedCount >= 1 && afterWalk.score >= 1, 'Collectible picked up on ground');
    const sawRunFrame = drawTags.some((t) => t.startsWith('TAG_RF'));
    assert.equal(sawRunFrame, true, 'Running draws video runFrames sequence');
    assert.ok(afterWalk.checkpointX > afterWalk.spawnX, 'Checkpoint updates respawn coordinates');

    // 3. Moving Left flips facing = -1 and calls ctx.scale(-1, 1)
    fireKey('keydown', 'KeyA');
    scaleCalls.length = 0;
    stepFrames(8, 25);
    fireKey('keyup', 'KeyA');
    assert.equal(engine.getState().facing, -1);
    assert.ok(
      scaleCalls.some(([sx, sy]) => sx === -1 && sy === 1),
      'Moving left must horizontally mirror sprite via ctx.scale(-1, 1)',
    );

    // 4. Jump & Fall pose transitions + solid landing back on ground
    // Settle velocity back to 0 cleanly
    stepFrames(15, 25);
    fireKey('keydown', 'Space');
    drawTags.length = 0;
    stepFrames(5, 20); // Rising phase
    fireKey('keyup', 'Space');
    assert.equal(engine.getState().isGrounded, false);
    assert.ok(engine.getState().playerVy < 0);
    assert.ok(drawTags.includes('TAG_JUMP'), 'Ascending hero draws Jump pose');

    drawTags.length = 0;
    stepFrames(25, 25); // Apex -> falling phase
    const sawFall = drawTags.includes('TAG_FALL');
    assert.equal(sawFall, true, 'Descending hero draws Fall pose');
    // Finish landing
    stepFrames(20, 25);
    assert.equal(engine.getState().isGrounded, true);
    assert.equal(engine.getState().playerY, 450, 'Hero lands cleanly on solid floor tile');

    // 5. Spring pad launches hero upward strongly
    const stBeforeSpring = engine.getState();
    stBeforeSpring.playerX = 10 * 45 + 22;
    stBeforeSpring.playerY = 450;
    stBeforeSpring.playerVy = 0;
    stepFrames(2, 16);
    assert.ok(
      engine.getState().playerVy < -800,
      `Spring pad should boost playerVy strongly (got ${engine.getState().playerVy})`,
    );

    // 6. Abyss fall decrements 1 life and respawns at checkpoint (NOT initial spawn!)
    const livesBeforeFall = engine.getState().lives;
    const savedCpX = engine.getState().checkpointX;
    engine.getState().playerX = 14.5 * 45; // Above pit col 14..15
    engine.getState().playerY = 620; // Below canvas (540) + 56 abyss threshold
    stepFrames(2, 20);
    const afterRespawn = engine.getState();
    assert.equal(afterRespawn.lives, livesBeforeFall - 1);
    assert.equal(afterRespawn.playerX, savedCpX, 'Respawns at last activated checkpoint');
    assert.equal(afterRespawn.mode, 'playing');

    // 7. Reaching finish portal triggers expressive 6-step portal transition then completes level -> victory
    engine.getState().playerX = 18 * 45 + 20;
    engine.getState().playerY = 450;
    stepFrames(2, 20);
    assert.equal(engine.getState().portalTransition?.active, true, 'Portal entry sequence starts on contact');
    stepFrames(50, 20);
    assert.equal(engine.getState().mode, 'victory');

    engine.destroy();
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  }
});

test('Lesson 2 Step Gating: m2-s6-game-setup requires rules setup and m2-s7-level-build requires all 7 quests + finish playthrough', () => {
  const proj = createNewProject('Даша', 'Белова');
  proj.runnerGame = createDefaultRunnerGame('forest', 'Тест Шлюза');
  const tm = buildDefaultPlatformerTilemap('forest', 'easy');
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: tm,
  };

  const step6 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s6-game-setup')!;
  const step7 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s7-level-build')!;
  assert.ok(step6 && step7);

  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, step6).canAdvance, false);
  proj.runnerGame.gameRules = { ...proj.runnerGame.gameRules!, gameSetupConfigured: true };
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, step6).canAdvance, true);

  let eval7 = evaluateStepRequirements(proj, MISSION_02_V3, step7);
  assert.equal(eval7.canAdvance, false, 'Must require quests + finish playthrough');

  proj.missions['mission-02'] = {
    missionId: 'mission-02',
    status: 'in_progress',
    steps: {
      [step7.id]: {
        stepId: step7.id,
        status: 'in_progress',
        completedChecklist: [],
        interactionData: { level1Victory: true },
        updatedAt: new Date().toISOString(),
      },
    },
    lesson2Quests: {
      completedIds: [
        'q1_route',
        'q2_platforms',
        'q3_decor',
        'q2_obstacle',
        'q4_collectible',
        'q5_enemy',
        'q6_playtest',
      ],
      playtestLaunched: true,
      playtestMovedOrJumped: true,
      playtestReachedFinish: true,
    },
  };
  eval7 = evaluateStepRequirements(proj, MISSION_02_V3, step7);
  assert.equal(eval7.canAdvance, true);
});

test('Lesson 2 Runtime State Machine: Idle, Run, multi-frame Jump, multi-frame Fall, and Land', () => {
  const tm = buildDefaultPlatformerTilemap('forest', 'easy');
  const lvl = createDefaultRunnerGame('forest', '4-Motion Engine').levels[0];
  lvl.gameplayMode = 'platformer';
  lvl.tilemap = tm;
  const cfg = {
    title: '4-Motion',
    subtitle: '',
    buttonText: 'PLAY',
    themeId: 'forest',
    startScreen: { title: '4-Motion', subtitle: '', buttonText: 'PLAY', layoutPreset: 'hero-right', titleStyle: 'bold', buttonStyle: 'pill', moodTags: [] },
    character: {
      presetId: 'fox',
      name: 'Fox',
      poses: {
        idle: 'hero://idle',
        runA: 'hero://rf1',
        runB: 'hero://rf2',
        jump: 'hero://jf1',
        fall: 'hero://ff1',
      },
      idleFrames: ['hero://idle1', 'hero://idle2'],
      runFrames: ['hero://rf1', 'hero://rf2', 'hero://rf3'],
      jumpFrames: ['hero://jf1', 'hero://jf2', 'hero://jf3'],
      fallFrames: ['hero://ff1', 'hero://ff2'],
      scale: 1,
      baselineOffset: 0,
    },
    levels: [lvl],
    audio: { enabled: false },
    lives: 3,
  };

  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  let rafCb: ((t: number) => void) | null = null;
  let nowMs = 0;
  const drawTags: string[] = [];

  class MockImage {
    src = '';
    complete = true;
    naturalWidth = 48;
    naturalHeight = 64;
    onload: (() => void) | null = null;
  }

  const mockCtx = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    arc() {},
    ellipse() {},
    fill() {},
    strokeText() {},
    fillText() {},
    measureText: (t: string) => ({ width: t.length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    drawImage(img: { src?: string }) {
      if (img && img.src) drawTags.push(img.src);
    },
    fillStyle: '#000',
    strokeStyle: '#000',
    font: '16px sans-serif',
    textAlign: 'left',
    lineWidth: 1,
    shadowBlur: 0,
    shadowColor: 'transparent',
  };

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  try {
    (globalThis as Record<string, unknown>).window = {
      addEventListener: (evt: string, fn: (e: unknown) => void) => {
        listeners[evt] = listeners[evt] || [];
        listeners[evt].push(fn);
      },
      removeEventListener: () => {},
    };
    (globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
    (globalThis as Record<string, unknown>).Image = MockImage;
    globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    }) as unknown as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = () => {};
    globalThis.performance = { now: () => nowMs } as unknown as Performance;

    const factoryFn = new Function('window', `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`);
    const engineNs = factoryFn((globalThis as Record<string, unknown>).window) as {
      createRunnerEngine: (opts: unknown) => {
        getState: () => { animState: string; isGrounded: boolean; facing: number; playerVy: number };
        destroy: () => void;
      };
    };

    const assetUrls = {
      'hero://idle1': 'TAG_IDLE1',
      'hero://idle2': 'TAG_IDLE2',
      'hero://rf1': 'TAG_RF1',
      'hero://rf2': 'TAG_RF2',
      'hero://rf3': 'TAG_RF3',
      'hero://jf1': 'TAG_JF1',
      'hero://jf2': 'TAG_JF2',
      'hero://jf3': 'TAG_JF3',
      'hero://ff1': 'TAG_FF1',
      'hero://ff2': 'TAG_FF2',
    };

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls,
      initialState: 'playing',
    });

    const stepFrames = (count: number, stepMs = 20) => {
      for (let i = 0; i < count; i++) {
        nowMs += stepMs;
        if (rafCb) (rafCb as (t: number) => void)(nowMs);
      }
    };
    const fireKey = (evt: 'keydown' | 'keyup', code: string) => {
      (listeners[evt] || []).forEach((fn) => fn({ code, preventDefault() {} }));
    };

    // Stationary on ground -> Idle only, never Run
    drawTags.length = 0;
    stepFrames(6, 30);
    assert.equal(engine.getState().animState, 'idle');
    assert.equal(drawTags.some((t) => t.startsWith('TAG_RF')), false, 'Run must NOT play when standing still');
    assert.equal(drawTags.some((t) => t.startsWith('TAG_IDLE')), true, 'Idle frames play when standing still');

    // Moving right -> Run
    fireKey('keydown', 'ArrowRight');
    drawTags.length = 0;
    stepFrames(10, 25);
    fireKey('keyup', 'ArrowRight');
    assert.equal(engine.getState().animState, 'run');
    assert.equal(drawTags.some((t) => t.startsWith('TAG_RF')), true);

    // Settle back to idle
    stepFrames(15, 25);
    assert.equal(engine.getState().animState, 'idle');

    // Jump -> multi-frame Jump (jf1..jf3) -> Fall (ff1..ff2) -> Land -> Idle
    fireKey('keydown', 'Space');
    drawTags.length = 0;
    stepFrames(10, 25); // ascending
    fireKey('keyup', 'Space');
    assert.equal(engine.getState().animState, 'jump');
    assert.equal(drawTags.some((t) => t.startsWith('TAG_JF')), true, 'Multi-frame jumpFrames draw while ascending');

    drawTags.length = 0;
    stepFrames(18, 25); // descending
    assert.equal(engine.getState().animState, 'fall');
    assert.equal(drawTags.some((t) => t.startsWith('TAG_FF')), true, 'Multi-frame fallFrames draw while falling');

    // Wait for landing frame then settle
    let sawLand = false;
    for (let k = 0; k < 25; k++) {
      stepFrames(1, 20);
      if (engine.getState().animState === 'land') {
        sawLand = true;
        break;
      }
    }
    assert.equal(sawLand, true, 'Hero enters Land state briefly upon touching ground');
    stepFrames(8, 25);
    assert.equal(engine.getState().animState, 'idle', 'Hero settles cleanly from Land into Idle');

    engine.destroy();
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  }
});
