import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getMissionById } from '../src/data/missionsCatalog';
import { LESSON2_MAX_COINS } from '../src/data/rewardsConfig';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';
import {
  buildStarterManualPlatformerTilemap,
  createNewProject,
  isMissionUnlocked,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import type { Project, TilemapLevelData } from '../src/types/project';
import {
  LESSON2_MARK_QUESTS,
  verifyAndAdvanceLesson2Quest,
} from '../src/utils/lesson2MarkQuests';
import {
  buildProjectSummaryHighlights,
  dedupeAndSortProjects,
  getPortfolioWorkStatus,
  getPortfolioWorkStatusLabel,
  getProjectDisplayTitle,
  getProjectEarnedCoinsForMission,
  getStudioProjectStatus,
  getStudioProjectStatusLabel,
  hasPlatformerWorkspace,
  isLesson2Completed,
  isMissionCompleted,
  isProjectGameCompleted,
  upsertProjectRecordInList,
} from '../src/utils/projectStatus';
import { evaluateStepRequirements } from '../src/utils/stepGating';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeCompletedPlayableTilemap(): TilemapLevelData {
  const tm = buildStarterManualPlatformerTilemap('forest', 'easy');
  const spawnCol = tm.spawn.col;
  const portalCol = tm.portal.col;
  // Bridge ground across spawn -> portal cleanly
  for (let col = spawnCol; col <= portalCol; col++) {
    if (!tm.cells.some((c) => c.col === col && c.row === 10)) {
      tm.cells.push({
        col,
        row: 10,
        ref: 'preset:tile:set:grass-dirt',
        category: 'surface',
        kind: 'solid',
      });
    }
  }
  // Elevated platforms (>= 2 elevated clusters)
  for (let col = 10; col <= 13; col++) {
    tm.cells.push({
      col,
      row: 8,
      ref: 'preset:tile:set:wood-plat',
      category: 'platform',
      kind: 'solid',
    });
  }
  for (let col = 20; col <= 23; col++) {
    tm.cells.push({
      col,
      row: 8,
      ref: 'preset:tile:set:wood-plat',
      category: 'platform',
      kind: 'solid',
    });
  }
  // Collectibles (>= 5 + high coin above platform at row 6)
  for (let i = 0; i < 5; i++) {
    tm.cells.push({
      col: 7 + i * 2,
      row: 9,
      ref: 'preset:collectible:coin',
      category: 'object',
      kind: 'collectible',
    });
  }
  tm.cells.push({
    col: 11,
    row: 6,
    ref: 'preset:collectible:gem',
    category: 'object',
    kind: 'collectible',
  });
  // Decor for q3_decor
  tm.cells.push({
    col: 4,
    row: 9,
    ref: 'preset:tile:decor-bush',
    category: 'decor',
    kind: 'decor',
  });
  // Hazard & 1 enemy on ground
  tm.cells.push({
    col: 15,
    row: 9,
    ref: 'preset:obstacle:spikes',
    category: 'object',
    kind: 'hazard',
  });
  tm.cells.push({
    col: 26,
    row: 9,
    ref: 'preset:enemy:slime',
    category: 'object',
    kind: 'enemy',
  });
  return tm;
}

function makeLesson2Project(): Project {
  const proj = createNewProject('Алиса', 'Романова');
  proj.gameBrief.title = 'Лесной забег';
  proj.gameBrief.world = 'Волшебный лес';
  proj.gameBrief.hero = 'Исследовательница Лиса';
  proj.activeMissionId = 'mission-02';
  proj.activeStepId = 'm2-s7-level-build';
  proj.runnerGame.gameRules = {
    ...proj.runnerGame.gameRules!,
    gameSetupConfigured: true,
  };
  proj.missions['mission-01'] = {
    missionId: 'mission-01',
    status: 'completed',
    completedAt: '2026-04-01T10:00:00.000Z',
    steps: {
      'm1-s5-mentor': {
        stepId: 'm1-s5-mentor',
        status: 'approved',
        completedChecklist: [],
        updatedAt: '2026-04-01T10:00:00.000Z',
      },
    },
  };
  proj.missions['mission-02'] = {
    missionId: 'mission-02',
    status: 'in_progress',
    steps: {
      'm2-s1-intro': {
        stepId: 'm2-s1-intro',
        status: 'self_checked',
        completedChecklist: [],
        updatedAt: '2026-04-01T10:05:00.000Z',
      },
      'm2-s6-game-setup': {
        stepId: 'm2-s6-game-setup',
        status: 'self_checked',
        completedChecklist: [],
        interactionData: { gameSetupConfigured: true },
        updatedAt: '2026-04-01T10:06:00.000Z',
      },
    },
  };
  const tm = makeCompletedPlayableTilemap();
  proj.runnerGame.startScreen.title = 'Лесной забег';
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: tm,
  };
  return proj;
}

function completeAllMandatoryLesson2Quests(initial: Project): Project {
  let proj = initial;
  for (const q of LESSON2_MARK_QUESTS) {
    if (q.id === 'q6_playtest') {
      proj = {
        ...proj,
        missions: {
          ...proj.missions,
          'mission-02': {
            ...proj.missions['mission-02']!,
            lesson2Quests: {
              ...(proj.missions['mission-02']?.lesson2Quests ?? {
                completedIds: [],
                needsRecheckIds: [],
                activeQuestId: 'q6_playtest',
              }),
              playtestLaunched: true,
              playtestMovedOrJumped: true,
              playtestReachedFinish: true,
            },
          },
        },
      };
    }
    const res = verifyAndAdvanceLesson2Quest(proj, q.id);
    assert.equal(res.result.ok, true, `Expected ${q.id} to pass: ${res.result.message}`);
    proj = res.nextProject;
  }
  return proj;
}

test('Stage 3A.1: Completing mandatory Lesson 2 quests transitions mission-02 to completed & unlocks free-build', () => {
  const startProj = makeLesson2Project();
  assert.equal(isLesson2Completed(startProj), false);

  const proj = completeAllMandatoryLesson2Quests(startProj);

  assert.equal(proj.missions['mission-02']?.status, 'completed');
  assert.ok(proj.missions['mission-02']?.completedAt);
  assert.equal(proj.missions['mission-02']?.lesson2Quests?.freeBuildUnlocked, true);
  assert.equal(proj.missions['mission-02']?.steps?.['m2-s7-level-build']?.status, 'self_checked');
  assert.equal(isLesson2Completed(proj), true);
  assert.equal(isProjectGameCompleted(proj), true);
  assert.equal(getStudioProjectStatusLabel(proj), 'Готова');
  assert.equal(getPortfolioWorkStatusLabel(proj), 'Завершена');

  // ReCoins earned for Lesson 2 stay strictly within cap
  const earnedM2 = getProjectEarnedCoinsForMission(proj, 'mission-02');
  assert.ok(earnedM2 > 0 && earnedM2 <= LESSON2_MAX_COINS);
});

test('Stage 3A.2: Completed status & ReCoins persist across reload & free-build edits without double-awarding', () => {
  const proj = completeAllMandatoryLesson2Quests(makeLesson2Project());
  const coinsAfterCompletion = proj.coins.balance;
  const txCountAfterCompletion = proj.coins.transactions.length;

  // Simulate page reload via JSON roundtrip + normalizeLoadedProject
  const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
  assert.equal(reloaded.missions['mission-02']?.status, 'completed');
  assert.equal(reloaded.missions['mission-02']?.lesson2Quests?.freeBuildUnlocked, true);
  assert.equal(isLesson2Completed(reloaded), true);

  // Even if the child continues editing in free-build mode (adds extra decorations/platforms),
  // status stays 'completed' and ReCoins are never awarded twice.
  const modified = structuredClone(reloaded);
  modified.runnerGame.levels[0].tilemap!.cells.push({
    col: 30,
    row: 8,
    ref: 'preset:tile:set:wood-plat',
    category: 'platform',
    kind: 'solid',
  });
  const afterFreeBuildCheck = verifyAndAdvanceLesson2Quest(modified);
  assert.equal(afterFreeBuildCheck.nextProject.missions['mission-02']?.status, 'completed');
  assert.equal(afterFreeBuildCheck.nextProject.coins.balance, coinsAfterCompletion);
  assert.equal(afterFreeBuildCheck.nextProject.coins.transactions.length, txCountAfterCompletion);
  assert.equal(afterFreeBuildCheck.coinsAwarded, 0);
});

test('Stage 3B & 3C: Multi-project helpers deduplicate, preserve older projects, and compute Studio/Portfolio statuses', () => {
  const older = createNewProject('Тимур', 'Иванов');
  older.projectId = 'proj-older';
  older.createdAt = '2026-04-01T08:00:00.000Z';
  older.updatedAt = '2026-04-01T09:00:00.000Z';
  older.gameBrief.title = 'Первая игра';
  older.runnerGame.startScreen.title = 'Первая игра';

  const completedBase = makeLesson2Project();
  completedBase.projectId = 'proj-ready';
  completedBase.createdAt = '2026-04-02T08:00:00.000Z';
  completedBase.updatedAt = '2026-04-02T10:00:00.000Z';
  const readyProject = completeAllMandatoryLesson2Quests(completedBase);

  assert.equal(getStudioProjectStatus(older), 'in_progress');
  assert.equal(getStudioProjectStatusLabel(older), 'В процессе');
  assert.equal(getPortfolioWorkStatus(older), 'in_progress');
  assert.equal(getPortfolioWorkStatusLabel(older), 'В процессе');

  assert.equal(getStudioProjectStatus(readyProject), 'ready');
  assert.equal(getStudioProjectStatusLabel(readyProject), 'Готова');
  assert.equal(getPortfolioWorkStatus(readyProject), 'completed');
  assert.equal(getPortfolioWorkStatusLabel(readyProject), 'Завершена');
  assert.equal(getProjectDisplayTitle(readyProject), 'Лесной забег');
  assert.equal(hasPlatformerWorkspace(readyProject), true);

  const summary = buildProjectSummaryHighlights(readyProject);
  assert.equal(summary.gameTitle, 'Лесной забег');
  assert.ok(summary.collectiblesCount >= 5);

  // Upserting an updated version of older keeps both older & readyProject without duplicates
  const updatedOlder: Project = {
    ...older,
    updatedAt: '2026-04-03T12:00:00.000Z',
    gameBrief: { ...older.gameBrief, title: 'Первая игра v2' },
    runnerGame: {
      ...older.runnerGame,
      startScreen: { ...older.runnerGame.startScreen, title: 'Первая игра v2' },
    },
  };
  const merged = upsertProjectRecordInList([older, readyProject], updatedOlder);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].projectId, 'proj-older');
  assert.equal(getProjectDisplayTitle(merged[0]), 'Первая игра v2');
  assert.equal(dedupeAndSortProjects([readyProject, merged[0], readyProject]).length, 2);
});

test('Stage 3 UI Contracts: Completion Screen, Studio Hub, Standalone Player, Portfolio Gallery & Detail View', () => {
  const completionSrc = readSrc('src/components/mission-runner/steps/LessonCompletionScreen.tsx');
  const questWidgetSrc = readSrc('src/components/game-builder/Lesson2MarkQuestWidget.tsx');
  const studioSrc = readSrc('src/components/studio/StudioDashboard.tsx');
  const playerSrc = readSrc('src/components/studio/StandaloneGamePlayer.tsx');
  const portfolioSrc = readSrc('src/components/studio/PortfolioView.tsx');
  const appSrc = readSrc('src/App.tsx');

  // Stage 3A: Completion screen & free build controls
  assert.equal(completionSrc.includes('Урок завершён'), true);
  assert.equal(completionSrc.includes('Продолжить создавать'), true);
  assert.equal(completionSrc.includes('В мою студию'), true);
  assert.equal(completionSrc.includes('ReCoins'), true);
  assert.equal(questWidgetSrc.includes('LessonCompletionScreen'), true);
  assert.equal(questWidgetSrc.includes('Свободное строительство'), true);

  // Stage 3B: Studio multi-project hub & Standalone Play Mode
  assert.equal(studioSrc.includes('Мои проекты'), true);
  assert.equal(studioSrc.includes('+ Новый проект'), true);
  assert.equal(studioSrc.includes('Играть'), true);
  assert.equal(studioSrc.includes('Редактировать'), false);
  assert.equal(studioSrc.includes('Персонаж и готовность'), true);
  assert.equal(studioSrc.includes('Созданные персонажи в твоих играх'), true);
  assert.equal(studioSrc.includes('Что уже готово'), true);
  assert.equal(playerSrc.includes('Выйти из игры'), true);
  assert.equal(playerSrc.includes('allowDebugToggles={false}'), true);

  // Stage 3C: Portfolio automatic gallery & Work detail view (poster hidden unless created)
  assert.equal(portfolioSrc.includes('Портфолио ребёнка'), true);
  assert.equal(portfolioSrc.includes('2D-игра'), true);
  assert.equal(portfolioSrc.includes('← Вернуться в портфолио'), true);
  assert.equal(portfolioSrc.includes('Скачать HTML-игру'), true);
  assert.equal(portfolioSrc.includes('Создать афишу PNG'), false);

  // Builder cleanup: no 'Все инструменты' tab and poster button gated on savedAssetId
  const builderSrc = readSrc('src/components/game-builder/GameBuilderView.tsx');
  assert.equal(builderSrc.includes('Все инструменты'), false);
  assert.equal(builderSrc.includes('Boolean(cfg.poster.savedAssetId)'), true);

  // App wiring: standalone play, completed mission reopening, synced existingProjects
  assert.equal(appSrc.includes('StandaloneGamePlayer'), true);
  assert.equal(appSrc.includes('handleContinueCreating'), true);
  assert.equal(appSrc.includes('handlePlayProject'), true);
  assert.equal(appSrc.includes('handleEditProject'), true);
  assert.equal(appSrc.includes('isLesson2Completed'), true);
});

test('Stage 3D: Lesson 2 stays in Free Build on completion, unlocks Lesson 3, completed lessons earn stars, and Standalone Play is edge-to-edge', () => {
  // 1. Before Lesson 2 is completed, Lesson 3 stays locked unless mentor unlocks it early
  const incompleteM2 = makeLesson2Project();
  assert.equal(isMissionUnlocked(incompleteM2, 'mission-03'), false);

  const mentorUnlockedM3: Project = {
    ...incompleteM2,
    missions: {
      ...incompleteM2.missions,
      'mission-03': {
        missionId: 'mission-03',
        status: 'in_progress',
        startedWithStarterKit: true,
        steps: {},
      },
    },
  };
  assert.equal(isMissionUnlocked(mentorUnlockedM3, 'mission-03'), true);

  // Completing Lesson 2 automatically unlocks Lesson 3 without requiring mentor override
  const completedM2 = completeAllMandatoryLesson2Quests(makeLesson2Project());
  assert.equal(completedM2.missions['mission-02']?.status, 'completed');
  assert.equal(isMissionUnlocked(completedM2, 'mission-03'), true);
  assert.equal(isMissionCompleted(completedM2, 'mission-02'), true);
  assert.equal(isMissionCompleted(completedM2, 'mission-03'), false);

  // StudioDashboard places completion stars on every completed lesson (1..4)
  const studioSrc = readSrc('src/components/studio/StudioDashboard.tsx');
  assert.equal(studioSrc.includes('lesson-star-${mission.id}'), true);
  assert.equal(studioSrc.includes('isMissionCompleted(project, mission.id)'), true);

  // 2. Lesson 2 completion exits fullscreen editor to Step 8 finish screen, and Continue Building returns to m2-s7-level-build Free Build
  const tilemapSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  assert.equal(tilemapSrc.includes('onLesson2CompletedGoToStep8'), true);

  const appSrc = readSrc('src/App.tsx');
  assert.equal(appSrc.includes('if (current && !isMissionUnlocked(current, missionId)) return;'), true);
  const appContinueIdx = appSrc.indexOf('const handleContinueCreating = () => {');
  assert.notEqual(appContinueIdx, -1);
  const appContinueEndIdx = appSrc.indexOf('const handleEditProject', appContinueIdx);
  const appContinueSlice = appSrc.slice(
    appContinueIdx,
    appContinueEndIdx > appContinueIdx ? appContinueEndIdx : appContinueIdx + 1400,
  );
  assert.equal(appContinueSlice.includes("current.activeMissionId === 'mission-02'"), true);
  assert.equal(appContinueSlice.includes("activeStepId: 'm2-s7-level-build'"), true);
  assert.equal(appContinueSlice.includes("setSection('mission')"), true);

  // 3. Studio Play Mode fills the full viewport edge-to-edge with no window-in-window or extra text
  const playerSrc = readSrc('src/components/studio/StandaloneGamePlayer.tsx');
  assert.equal(playerSrc.includes('fixed inset-0 z-50 w-screen h-[100dvh]'), true);
  assert.equal(playerSrc.includes('standaloneFullscreen'), true);
  assert.equal(playerSrc.includes('max-w-[1100px]'), false);
  assert.equal(playerSrc.includes('Автор:'), false);

  const stageSrc = readSrc('src/components/game-builder/PlayPreviewStage.tsx');
  assert.equal(stageSrc.includes('standaloneFullscreen?: boolean'), true);
  assert.equal(stageSrc.includes('w-[min(100vw,calc(100dvh*16/9))] h-[min(100dvh,calc(100vw*9/16))]'), true);
  assert.equal(stageSrc.includes('!editorPlaytestMinimal && !standaloneFullscreen'), true);
});

test('Stage 3E: Hero runtime prewarms frames and never flashes #20B5A7 rectangle while hero assets decode or switch frames', () => {
  const prevWin = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevPerf = globalThis.performance;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;

  const tealHeroRects: Array<{ x: number; y: number; w: number; h: number }> = [];
  const drawnHeroSrcs: string[] = [];
  let currentFill = '';
  let nowMs = 1000;
  let rafCb: ((t: number) => void) | null = null;
  const readyUrls = new Set<string>();

  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    set fillStyleValue(v: string) {
      currentFill = v;
    },
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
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
    scale() {},
    fillRect(x: number, y: number, w: number, h: number) {
      if (String(this.fillStyle || currentFill).toUpperCase() === '#20B5A7' && w > 25 && h > 50 && w < 120) {
        tealHeroRects.push({ x, y, w, h });
      }
    },
    strokeRect() {},
    drawImage(img: { src?: string }) {
      if (img?.src?.startsWith('blob:http://hero')) {
        drawnHeroSrcs.push(img.src);
      }
    },
    getImageData(_x: number, _y: number, w: number, h: number) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: (t: string) => ({ width: String(t || '').length * 10 }),
    fillText() {},
    strokeText() {},
  };

  try {
    const mockWin: Record<string, unknown> = {
      addEventListener() {},
      removeEventListener() {},
    };
    (globalThis as Record<string, unknown>).window = mockWin;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ width: 64, height: 64, getContext: () => mockCtx }),
    };
    (globalThis as Record<string, unknown>).Image = class {
      private _src = '';
      complete = false;
      naturalWidth = 0;
      naturalHeight = 0;
      set src(val: string) {
        this._src = val;
        if (readyUrls.has(val)) {
          this.complete = true;
          this.naturalWidth = 96;
          this.naturalHeight = 96;
        }
      }
      get src() {
        return this._src;
      }
      decode() {
        return Promise.resolve();
      }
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
        updateConfig: (cfg: unknown, urls: Record<string, string>) => void;
        startGame: () => void;
        destroy: () => void;
      };
    };

    const proj = makeLesson2Project();
    proj.runnerGame.character.poses = {
      idle: 'blob:hero-idle',
      runA: 'blob:hero-run-0',
      runB: 'blob:hero-run-1',
      jump: 'blob:hero-jump',
      fall: 'blob:hero-fall',
    };
    proj.runnerGame.character.idleFrames = ['blob:hero-idle-0', 'blob:hero-idle-1'];
    proj.runnerGame.character.runFrames = ['blob:hero-run-0', 'blob:hero-run-1'];

    // Start before IndexedDB blobs finish loading -> must NOT flash #20B5A7 box
    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      if (rafCb) (rafCb as (t: number) => void)((nowMs += 16));
      if (rafCb) (rafCb as (t: number) => void)((nowMs += 16));
      assert.equal(tealHeroRects.length, 0, 'Must not draw #20B5A7 hero box while blobs resolve');

      // Now blobs resolve, but ONLY idle-0 and run-0 are decoded initially (idle-1 / run-1 still decoding)
      readyUrls.add('blob:http://hero/idle');
      readyUrls.add('blob:http://hero/idle-0');
      readyUrls.add('blob:http://hero/run-0');
      engine.updateConfig(proj.runnerGame, {
        'blob:hero-idle': 'blob:http://hero/idle',
        'blob:hero-idle-0': 'blob:http://hero/idle-0',
        'blob:hero-idle-1': 'blob:http://hero/idle-1',
        'blob:hero-run-0': 'blob:http://hero/run-0',
        'blob:hero-run-1': 'blob:http://hero/run-1',
        'blob:hero-jump': 'blob:http://hero/jump',
        'blob:hero-fall': 'blob:http://hero/fall',
      });

      // Step across multiple animation ticks where clock lands on index 1 (still decoding!)
      for (let step = 0; step < 12; step++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 180));
      }

      assert.equal(tealHeroRects.length, 0, 'Must use nearest ready frame instead of blinking #20B5A7 box');
      assert.ok(drawnHeroSrcs.length > 0, 'Expected loaded hero sprite frames to draw cleanly');
    } finally {
      engine.destroy();
    }
  } finally {
    (globalThis as Record<string, unknown>).window = prevWin;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.performance = prevPerf;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
  }
});

test('Stage 3F: Completed Lesson 2 never shows unclosed mandatory tasks across StepGating, MissionRunner, Studio, and Portfolio cards show updated date', () => {
  const completedM2 = completeAllMandatoryLesson2Quests(makeLesson2Project());
  const mission2 = getMissionById('mission-02');
  const step6 = mission2.steps.find((s) => s.id === 'm2-s6-game-setup');
  const step7 = mission2.steps.find((s) => s.id === 'm2-s7-level-build');
  const step8 = mission2.steps.find((s) => s.id === 'm2-s8-finish-play');
  assert.ok(step6 && step7 && step8);

  // Even without manual step flags, completed Lesson 2 must report zero missing mandatory tasks
  const eval6 = evaluateStepRequirements(completedM2, mission2, step6);
  assert.equal(eval6.canAdvance, true);
  assert.deepEqual(eval6.missingItems, []);
  assert.equal(eval6.checklistItems.every((i) => i.done), true);

  const eval7 = evaluateStepRequirements(completedM2, mission2, step7);
  assert.equal(eval7.canAdvance, true);
  assert.deepEqual(eval7.missingItems, []);

  const eval8 = evaluateStepRequirements(completedM2, mission2, step8);
  assert.equal(eval8.canAdvance, true);
  assert.deepEqual(eval8.missingItems, []);

  // Gallery cards in PortfolioView must render both created and updated dates
  const portfolioSrc = readSrc('src/components/studio/PortfolioView.tsx');
  assert.equal(portfolioSrc.includes('Обновлена: {updatedLabel}'), true);

  // StudioDashboard and MissionRunner must use isLesson2Completed consistently for progress & badges
  const studioSrc = readSrc('src/components/studio/StudioDashboard.tsx');
  assert.equal(studioSrc.includes('isLesson2Completed(project)'), true);
  assert.equal(studioSrc.includes('activeMissionCompleted'), true);

  const runnerSrc = readSrc('src/components/mission-runner/MissionRunner.tsx');
  assert.equal(runnerSrc.includes('isLesson2Completed(project)'), true);
  assert.equal(runnerSrc.includes('isCurrentMissionCompleted'), true);

  const unifiedSrc = readSrc('src/components/game-builder/UnifiedStudioView.tsx');
  assert.equal(unifiedSrc.includes('{!lesson2Done && ('), true);
});

