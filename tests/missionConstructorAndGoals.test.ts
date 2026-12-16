import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  buildStarterManualPlatformerTilemap,
  createDefaultRunnerGame,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import {
  generateMarkReflectionFeedback,
  LESSON3_DESIGNER_PROMPTS,
  upsertDesignerReflection,
} from '../src/utils/markReflections.ts';
import {
  buildMissionBriefingItems,
  resolveNormalizedMissionConfig,
  serializePrimaryGoalConfig,
  validateLevelMission,
} from '../src/utils/missionConstructor.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function installNodeIdbStub() {
  const prevIdb = (globalThis as Record<string, unknown>).indexedDB;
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
  return () => {
    (globalThis as Record<string, unknown>).indexedDB = prevIdb;
  };
}

test('Mission TZ UI Contracts: no free-text goal options anywhere & mission bar/preview/blocker/reflections wired', () => {
  for (const file of [
    'src/components/mission-runner/steps/GameRulesStep.tsx',
    'src/components/mission-runner/steps/Lesson2GameSetupStep.tsx',
    'src/components/mission-runner/steps/GameBriefBuilder.tsx',
    'src/components/game-builder/TilemapEditor.tsx',
  ]) {
    const src = readSrc(file);
    assert.equal(src.includes('Выполнить особое задание'), false, `${file} must not contain free-text goal`);
    assert.equal(src.includes('Свой вариант цели'), false, `${file} must not contain Свой вариант цели`);
    assert.equal(src.includes('Своя цель'), false, `${file} must not contain Своя цель`);
  }

  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  assert.ok(editorSrc.includes('data-testid="editor-mission-bar"'));
  assert.ok(editorSrc.includes('data-testid="editor-mission-preview-modal"'));
  assert.ok(editorSrc.includes('data-testid="editor-mission-blocker-modal"'));
  assert.ok(editorSrc.includes('MissionConstructorPanel'));

  const l3Src = readSrc('src/components/mission-runner/steps/Lesson3Level2Step.tsx');
  assert.ok(l3Src.includes('level2-post-playtest-reflection'));
  const l3DoneSrc = readSrc('src/components/mission-runner/steps/Lesson3CompleteStep.tsx');
  assert.ok(l3DoneSrc.includes('MarkReflectionCard'));
  const portfolioSrc = readSrc('src/components/studio/PortfolioView.tsx');
  assert.ok(portfolioSrc.includes('Мои решения как геймдизайнера'));
});

test('Legacy custom goal migration converts cleanly to portal without crashes', () => {
  const proj = createNewProject('Тимур', 'Миграция');
  (proj.gameBrief as unknown as Record<string, unknown>).goalTemplateId = 'custom';
  proj.gameBrief.goal = 'Найти дракона';
  const rules = proj.runnerGame.gameRules!;
  (rules as unknown as Record<string, unknown>).goalTemplateId = 'custom';
  rules.customGoalNote = 'Своя старая цель';
  rules.primaryGoal = {
    type: 'custom' as never,
    customNote: 'Своя старая цель',
    label: 'Своя старая цель',
  };
  proj.runnerGame.levels[0].primaryGoal = {
    type: 'custom' as never,
    customNote: 'Старая цель уровня',
    label: 'Старая цель уровня',
  };

  const normalized = normalizeLoadedProject(proj);
  assert.equal(normalized.gameBrief.goalTemplateId, 'portal');
  assert.equal(normalized.runnerGame.gameRules?.goalTemplateId, 'portal');
  assert.equal(normalized.runnerGame.gameRules?.primaryGoal?.type, 'portal');
  assert.equal(normalized.runnerGame.levels[0].primaryGoal?.type, 'portal');

  const mission = resolveNormalizedMissionConfig(
    normalized.runnerGame.levels[0],
    normalized.runnerGame.gameRules,
  );
  assert.equal(mission.reachPortal, true);
  assert.equal(mission.label, 'Добраться до финишного портала');
});

test('Mission Constructor & Validation checks portal, specific collectible count, defeatable enemies, boss, checkpoints, and key', () => {
  const proj = createNewProject('Мила', 'Тест Миссии');
  const tm = buildStarterManualPlatformerTilemap('forest', 'easy');
  tm.cells = tm.cells.filter(
    (c) => c.kind !== 'collectible' && c.kind !== 'enemy' && c.kind !== 'checkpoint',
  );
  // Place 5 coins, 2 blue crystals, 1 defeatable enemy, 1 invincible hazard-like enemy, 1 checkpoint, 1 key, 1 boss
  tm.cells.push(
    { col: 4, row: 8, ref: 'preset:col:coin-gold', category: 'object', kind: 'collectible' },
    { col: 5, row: 8, ref: 'preset:col:coin-gold', category: 'object', kind: 'collectible' },
    { col: 6, row: 8, ref: 'preset:col:coin-gold', category: 'object', kind: 'collectible' },
    { col: 7, row: 8, ref: 'preset:col:coin-gold', category: 'object', kind: 'collectible' },
    { col: 8, row: 8, ref: 'preset:col:coin-gold', category: 'object', kind: 'collectible' },
    { col: 9, row: 8, ref: 'preset:col:gem-blue', category: 'object', kind: 'collectible' },
    { col: 10, row: 8, ref: 'preset:col:gem-blue', category: 'object', kind: 'collectible' },
    { col: 11, row: 9, ref: 'preset:enemy:slime-green', category: 'object', kind: 'enemy' },
    {
      col: 12,
      row: 9,
      ref: 'preset:enemy:saw-bot',
      category: 'object',
      kind: 'enemy',
      enemyConfig: { hp: 3, canDefeat: false } as never,
    },
  );

  // 1) Specific collectible deficit (asks for 3 blue gems while only 2 placed)
  const goalTooManyGems = serializePrimaryGoalConfig({
    reachPortal: true,
    collectCount: 3,
    collectObjectRef: 'preset:col:gem-blue',
    enemyGoalMode: 'count',
    defeatEnemyCount: 2, // only 1 is defeatable!
    defeatBoss: true,
    activateAllCheckpoints: true,
    collectKey: true,
    timerSeconds: 45,
  });

  const level = { ...proj.runnerGame.levels[0], tilemap: tm, primaryGoal: goalTooManyGems };
  const badRes = validateLevelMission(
    tm,
    level,
    proj.runnerGame.gameRules,
    proj.runnerGame.objectSettings,
    proj.assets,
  );
  assert.equal(badRes.valid, false);
  const codes = badRes.issues.map((i) => i.code);
  assert.ok(codes.includes('insufficient_specific_collectibles'));
  assert.ok(codes.includes('insufficient_enemies'));
  assert.ok(codes.includes('missing_boss'));
  assert.ok(codes.includes('missing_checkpoints'));
  assert.ok(codes.includes('missing_key'));

  // 2) Missing portal detection
  const noPortalTm = { ...tm, portal: undefined as never };
  const noPortalRes = validateLevelMission(noPortalTm, { ...level, primaryGoal: { type: 'portal', reachPortal: true, label: 'Добраться до финишного портала' } });
  assert.equal(noPortalRes.valid, false);
  assert.ok(noPortalRes.issues.some((i) => i.code === 'missing_portal'));

  // 3) Fix all deficits on the map -> valid!
  tm.cells.push(
    { col: 10, row: 7, ref: 'preset:col:gem-blue', category: 'object', kind: 'collectible' },
    { col: 6, row: 9, ref: 'preset:tile:checkpoint', category: 'object', kind: 'checkpoint' },
    { col: 7, row: 7, ref: 'preset:col:portal-key', category: 'object', kind: 'collectible' },
    { col: 13, row: 9, ref: 'preset:enemy:boss-forest', category: 'object', kind: 'enemy' },
  );
  proj.runnerGame.objectSettings = {
    ...(proj.runnerGame.objectSettings ?? {}),
    'preset:col:portal-key': { title: 'Ключ портала', effect: 'unlock_door' },
  };
  const validGoal = serializePrimaryGoalConfig(
    {
      reachPortal: true,
      collectCount: 3,
      collectObjectRef: 'preset:col:gem-blue',
      enemyGoalMode: 'all',
      defeatEnemyCount: 0,
      defeatBoss: true,
      activateAllCheckpoints: true,
      collectKey: true,
      timerSeconds: 50,
    },
    proj.runnerGame.objectSettings,
    proj.assets,
  );
  const goodRes = validateLevelMission(
    tm,
    { ...level, primaryGoal: validGoal },
    proj.runnerGame.gameRules,
    proj.runnerGame.objectSettings,
    proj.assets,
  );
  assert.equal(goodRes.valid, true);
  assert.equal(goodRes.capabilities.defeatableEnemyCount, 2); // slime + boss (saw-bot has canDefeat: false)
  assert.equal(goodRes.capabilities.bossCount, 1);
  assert.equal(goodRes.capabilities.checkpointCount, 1);
  assert.equal(goodRes.capabilities.keyCount, 1);

  const items = buildMissionBriefingItems(
    goodRes.normalized,
    proj.runnerGame.objectSettings,
    proj.assets,
    goodRes.capabilities,
  );
  assert.equal(items.map((i) => i.kind).includes('collect'), true);
  assert.equal(items.map((i) => i.kind).includes('defeat_all'), true);
  assert.equal(items.map((i) => i.kind).includes('defeat_boss'), true);
  assert.equal(items.map((i) => i.kind).includes('checkpoints'), true);
  assert.equal(items.map((i) => i.kind).includes('key'), true);
  assert.equal(items.map((i) => i.kind).includes('timer'), true);
  assert.equal(items[items.length - 1]?.kind, 'portal');
});

test('Runner Engine enforces multi-condition mission tasks, single-count enemy death, portal blocking, and timeout failure', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  let rafCb: ((now: number) => void) | null = null;
  let nowMs = 0;
  const mockCtx = new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      globalAlpha: 1,
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText: () => ({ width: 20 }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        return () => {};
      },
    },
  );

  try {
    const mockWin: Record<string, unknown> = { addEventListener() {}, removeEventListener() {} };
    (globalThis as Record<string, unknown>).window = mockWin;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ width: 64, height: 64, getContext: () => mockCtx }),
    };
    (globalThis as Record<string, unknown>).Image = class {
      complete = true;
      naturalWidth = 64;
      naturalHeight = 64;
      src = '';
    };
    globalThis.performance = { now: () => nowMs } as Performance;
    globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    }) as unknown as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = () => {};

    const evalEngine = new Function(
      'window',
      `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
    );
    const engineNs = evalEngine(mockWin) as {
      createRunnerEngine: (opts: unknown) => {
        startGame: (idx?: number) => void;
        attack: () => void;
        setControl: (k: 'left' | 'right' | 'jump', v: boolean) => void;
        destroy: () => void;
      };
    };

    const cfg = createDefaultRunnerGame('forest', 'Multi Mission Test');
    cfg.character.gameplay = {
      ...(cfg.character.gameplay || {}),
      attacks: ['stomp', 'melee', 'ranged'],
      attackDamage: 3,
      attackCooldown: 0.1,
      maxHp: 5,
    } as never;

    const tm = buildStarterManualPlatformerTilemap('forest', 'easy');
    tm.spawn = { col: 2, row: 9 };
    tm.portal = { col: 3, row: 9 }; // Portal right next to spawn!
    tm.cells = [];
    for (let c = 0; c <= 16; c++) {
      tm.cells.push(
        { col: c, row: 10, ref: 'preset:tile:forest-top', category: 'surface', kind: 'solid' },
        { col: c, row: 11, ref: 'preset:tile:forest-fill', category: 'surface', kind: 'solid' },
      );
    }
    // Put a required crystal at col 5, checkpoint at col 6, defeatable enemy at col 4, invincible bot at col 14
    tm.cells.push(
      {
        col: 4,
        row: 9,
        ref: 'preset:enemy:slime-green',
        category: 'object',
        kind: 'enemy',
        enemyConfig: { hp: 1, maxHp: 1, speed: 0, behavior: 'patrol' } as never,
      },
      {
        col: 14,
        row: 9,
        ref: 'preset:enemy:saw-bot',
        category: 'object',
        kind: 'enemy',
        enemyConfig: { hp: 3, maxHp: 3, canDefeat: false, speed: 0 } as never,
      },
      { col: 5, row: 9, ref: 'preset:col:gem-blue', category: 'object', kind: 'collectible' },
      { col: 6, row: 9, ref: 'preset:tile:checkpoint', category: 'object', kind: 'checkpoint' },
    );

    const missionGoal = serializePrimaryGoalConfig({
      reachPortal: true,
      collectCount: 1,
      collectObjectRef: 'preset:col:gem-blue',
      enemyGoalMode: 'all',
      defeatEnemyCount: 0,
      defeatBoss: false,
      activateAllCheckpoints: true,
      collectKey: false,
      timerSeconds: 12,
    });

    cfg.levels = [
      {
        ...cfg.levels[0],
        gameplayMode: 'platformer',
        tilemap: tm,
        primaryGoal: missionGoal,
      },
    ];

    type Snap = {
      mode: string;
      portalUnlocked: boolean;
      allSubtasksDone: boolean;
      defeatedEnemyCount: number;
      defeatableEnemyTotal: number;
      checkpointsActivated: number;
      checkpointsTotal: number;
      missionTasks: Array<{ kind: string; done: boolean; current: number; target: number }>;
      timeRemaining: number | null;
    };
    let latest: Snap = {
      mode: 'menu',
      portalUnlocked: false,
      allSubtasksDone: false,
      defeatedEnemyCount: 0,
      defeatableEnemyTotal: 0,
      checkpointsActivated: 0,
      checkpointsTotal: 0,
      missionTasks: [],
      timeRemaining: null,
    };

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls: {},
      initialState: 'menu',
      onStateChange: (s: Snap) => {
        latest = s;
      },
    });

    try {
      engine.startGame(0);
      if (rafCb) (rafCb as (t: number) => void)((nowMs += 16));
      assert.equal(latest.mode, 'playing');
      assert.equal(latest.portalUnlocked, false);
      assert.equal(latest.defeatableEnemyTotal, 1); // excludes canDefeat:false
      assert.equal(latest.checkpointsTotal, 1);

      // Move briefly right onto portal at col 3 BEFORE doing tasks -> must remain playing!
      engine.setControl('right', true);
      for (let i = 0; i < 6; i++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 30));
      }
      assert.equal(latest.mode, 'playing', 'Portal must stay locked before mission subtasks complete');
      assert.equal(latest.portalUnlocked, false);

      // Attack to defeat slime at col 4, keep moving right to collect gem (col 5) & touch checkpoint (col 6)
      engine.attack();
      for (let i = 0; i < 35; i++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 30));
      }
      engine.setControl('right', false);

      assert.equal(latest.defeatedEnemyCount, 1); // Counted strictly once
      assert.equal(latest.checkpointsActivated, 1);
      assert.equal(latest.allSubtasksDone, true);
      assert.equal(latest.portalUnlocked, true);

      // Walk back left to portal at col 3 -> victory!
      const getMode = () => latest.mode;
      engine.setControl('left', true);
      for (let i = 0; i < 90; i++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 30));
        if (getMode() === 'victory') break;
      }
      engine.setControl('left', false);
      assert.equal(getMode(), 'victory');

      // Second run: let timer expire -> gameover!
      engine.startGame(0);
      if (rafCb) (rafCb as (t: number) => void)((nowMs += 16));
      for (let i = 0; i < 300; i++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 50));
        if (getMode() === 'gameOver') break;
      }
      assert.equal(getMode(), 'gameOver');
    } finally {
      engine.destroy();
    }
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  }
});

test('HTML Export includes Mission Briefing & HUD without mutating primaryGoal; Mark reflections & ZIP export round-trip', async () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const mockCtx = new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      globalAlpha: 1,
      createLinearGradient: () => gradStub,
      createRadialGradient: () => gradStub,
      measureText: () => ({ width: 20 }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        return noop;
      },
    },
  );
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({
      width: 96,
      height: 96,
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/png;base64,AA==',
    }),
  };

  const restoreIdb = installNodeIdbStub();
  try {
    const proj = createNewProject('Егор', 'Миссия и Рефлексия');
    const goal = serializePrimaryGoalConfig({
      reachPortal: true,
      collectCount: 4,
      collectObjectRef: '',
      enemyGoalMode: 'count',
      defeatEnemyCount: 2,
      defeatBoss: false,
      activateAllCheckpoints: true,
      collectKey: true,
      timerSeconds: 60,
    });
    proj.runnerGame.levels[0].primaryGoal = goal;

    // 1. Add Mark Reflections across formats
    const feedback1 = generateMarkReflectionFeedback({
      trigger: 'mission_configured',
      selectedOptionId: 'balance',
      missionSummary: goal.label,
    });
    assert.ok(feedback1.length > 20);
    proj.designerReflections = upsertDesignerReflection(proj.designerReflections, {
      id: 'dr-1',
      trigger: 'mission_configured',
      missionId: 'mission-03',
      format: LESSON3_DESIGNER_PROMPTS.mission_configured.format,
      question: LESSON3_DESIGNER_PROMPTS.mission_configured.question,
      selectedOptionId: 'balance',
      selectedOptionLabel: LESSON3_DESIGNER_PROMPTS.mission_configured.options![3].label,
      markFeedback: feedback1,
      createdAt: new Date().toISOString(),
    });
    const feedback2 = generateMarkReflectionFeedback({
      trigger: 'level_completed',
      answerText: 'Финал с ключом и боссом у портала',
    });
    proj.designerReflections = upsertDesignerReflection(proj.designerReflections, {
      id: 'dr-2',
      trigger: 'level_completed',
      missionId: 'mission-03',
      format: 'short-text',
      question: LESSON3_DESIGNER_PROMPTS.level_completed.question,
      answerText: 'Финал с ключом и боссом у портала',
      markFeedback: feedback2,
      createdAt: new Date().toISOString(),
    });
    assert.equal(proj.designerReflections.length, 2);

    // 2. HTML Export preserves primaryGoal and renders briefing + HUD + stats
    const beforeGoalJson = JSON.stringify(proj.runnerGame.levels[0].primaryGoal);
    const exported = await buildStandaloneGameHtml(proj);
    assert.equal(JSON.stringify(proj.runnerGame.levels[0].primaryGoal), beforeGoalJson);
    assert.ok(exported.html.includes('ТВОЯ МИССИЯ'));
    assert.ok(exported.html.includes('id="missionBriefingModal"'));
    assert.ok(exported.html.includes('id="rgsMissionSubtasks"'));
    assert.ok(exported.html.includes('id="ovMissionStats"'));
    assert.ok(exported.html.includes('id="ovMissionList"'));

    // 3. ZIP Export writes learning/designer-reflections.json
    const { blob } = await buildProjectZipBlob(proj);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const reflJsonStr = await zip.file('learning/designer-reflections.json')?.async('string');
    assert.ok(reflJsonStr, 'learning/designer-reflections.json must exist in ZIP');
    const parsedRefl = JSON.parse(reflJsonStr!);
    assert.equal(parsedRefl.length, 2);
    assert.equal(parsedRefl[1].answerText, 'Финал с ключом и боссом у портала');
  } finally {
    restoreIdb();
    (globalThis as Record<string, unknown>).document = prevDoc;
  }
});
