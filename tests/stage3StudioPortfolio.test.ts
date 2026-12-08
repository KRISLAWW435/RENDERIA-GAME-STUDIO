import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { LESSON2_MAX_COINS } from '../src/data/rewardsConfig';
import {
  buildStarterManualPlatformerTilemap,
  createNewProject,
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
  isProjectGameCompleted,
  upsertProjectRecordInList,
} from '../src/utils/projectStatus';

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
  proj.activeStepId = 'm2-s6-level-build';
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
    if (q.id === 'q6_goal') {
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
                activeQuestId: 'q6_goal',
              }),
              goalConfigured: true,
            },
          },
        },
      };
    } else if (q.id === 'q6_playtest') {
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
  assert.equal(proj.missions['mission-02']?.steps?.['m2-s6-level-build']?.status, 'self_checked');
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
  assert.equal(studioSrc.includes('Редактировать'), true);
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
