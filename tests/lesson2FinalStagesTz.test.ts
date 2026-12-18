import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { MISSION_02_V3 } from '../src/data/missionsV3.ts';
import { LESSON2_MAX_COINS } from '../src/data/rewardsConfig.ts';
import {
  createDefaultRunnerGame,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import {
  LESSON2_MARK_QUESTS,
  evaluateLesson2QuestCondition,
  getNormalizedLesson2QuestState,
  verifyAndAdvanceLesson2Quest,
} from '../src/utils/lesson2MarkQuests.ts';
import { isLesson2Completed } from '../src/utils/projectStatus.ts';
import type { TilemapLevelData } from '../src/types/project.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeFlatAndRaisedTilemap(): TilemapLevelData {
  const cells: TilemapLevelData['cells'] = [];
  for (let col = 0; col <= 18; col++) {
    cells.push({
      col,
      row: 10,
      ref: 'preset:tile:set:grass-dirt',
      category: 'surface',
      kind: 'solid',
    });
  }
  cells.push(
    { col: 7, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
    { col: 8, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
    { col: 4, row: 9, ref: 'preset:tile:decor-bush', category: 'decor', kind: 'decor' },
    { col: 6, row: 9, ref: 'preset:obs:forest-thorns', category: 'object', kind: 'hazard' },
    { col: 5, row: 8, ref: 'preset:col:forest-berry', category: 'object', kind: 'collectible' },
    { col: 11, row: 8, ref: 'preset:col:forest-berry', category: 'object', kind: 'collectible' },
    { col: 13, row: 9, ref: 'preset:enemy:slime-patrol', category: 'object', kind: 'enemy' },
  );
  return {
    cols: 30,
    rows: 12,
    tileSize: 45,
    spawn: { col: 2, row: 9 },
    portal: { col: 16, row: 9 },
    moveSpeedPxSec: 265,
    jumpVelocityPxSec: 730,
    difficultyPreset: 'easy',
    cells,
  };
}

test('Step 6 (m2-s6-game-setup): defaults, no raw px/s speed labels, no collect item count input on Step 6, and preview modal present', () => {
  const game = createDefaultRunnerGame('forest', 'Тестовая игра');
  assert.equal(game.lives, 3);
  assert.equal(game.gameRules?.timerMode ?? 'off', 'off');

  const step6 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s6-game-setup');
  assert.ok(step6);
  assert.equal(step6.interactionType, 'game-rules');
  assert.equal(step6.title, 'Настрой свою игру');

  const setupSrc = readSrc('src/components/mission-runner/steps/Lesson2GameSetupStep.tsx');
  assert.equal(setupSrc.includes("type: 'portal'"), true);
  assert.equal(setupSrc.includes("goalTemplateId: 'portal'"), true);
  assert.equal(setupSrc.includes('levelClearBonusPoints: 100'), true);
  assert.equal(setupSrc.includes('Подготовим правила твоей игры!'), true);
  assert.equal(setupSrc.includes('Всё готово! Перейти к созданию уровня'), true);
  assert.equal(setupSrc.includes('GameUiStageOverlay'), true);
  assert.equal(setupSrc.includes('lesson2-game-setup-step'), true);
  assert.equal(setupSrc.includes('Точное число предметов зададим позже на карте'), true);
  assert.equal(setupSrc.includes('px/с'), false);
  assert.equal(setupSrc.includes('Сколько сокровищ собрать'), false);
});

test('Step 7 (m2-s7-level-build): Lesson 2 editor hides Hero/Goal/UI-Theme tabs and exposes compact Game Rules modal with collectible targetCount', () => {
  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  assert.equal(editorSrc.includes('!simplifiedLesson2 && ('), true);
  assert.equal(editorSrc.includes('data-testid="editor-compact-rules-btn"'), true);
  assert.equal(editorSrc.includes('data-testid="editor-compact-rules-modal"'), true);
  assert.equal(editorSrc.includes('rulesModalOpen'), true);

  const settingsSidebarSrc = readSrc('src/components/game-builder/EditorSettingsSidebar.tsx');
  const heroTabIdx = settingsSidebarSrc.indexOf('data-testid="editor-tab-hero"');
  const goalTabIdx = settingsSidebarSrc.indexOf('data-testid="editor-tab-goal"');
  const uiThemeIdx = settingsSidebarSrc.indexOf('data-testid="editor-ui-theme-btn"');
  assert.ok(heroTabIdx > 0 && goalTabIdx > 0 && uiThemeIdx > 0);
  // Each of those controls appears inside a !simplifiedLesson2 guard block
  assert.equal(settingsSidebarSrc.slice(Math.max(0, heroTabIdx - 1500), heroTabIdx).includes('!simplifiedLesson2'), true);
  assert.equal(settingsSidebarSrc.slice(Math.max(0, goalTabIdx - 1500), goalTabIdx).includes('!simplifiedLesson2'), true);
  assert.equal(settingsSidebarSrc.slice(Math.max(0, uiThemeIdx - 7000), uiThemeIdx).includes('!simplifiedLesson2'), true);

  const studioSrc = readSrc('src/components/game-builder/UnifiedStudioView.tsx');
  assert.equal(studioSrc.includes("STUDIO_TABS.filter((tab) => tab.id === 'level')"), true);
});

test('Strict Step 7 completion & Quest 7 finish validation: requires Step 6 setup and actual victory, and validates collect_and_portal count', () => {
  const proj = createNewProject('Роман', 'Смирнов');
  proj.activeMissionId = 'mission-02';
  proj.activeStepId = 'm2-s7-level-build';
  proj.runnerGame = createDefaultRunnerGame('forest', 'Путь героя');
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: makeFlatAndRaisedTilemap(),
    primaryGoal: { type: 'collect_and_portal', targetCount: 4, label: 'Собрать 4 сокровища и дойти до финиша' },
  };
  proj.missions['mission-02'] = {
    missionId: 'mission-02',
    status: 'in_progress',
    steps: {},
    lesson2Quests: {
      completedIds: ['q1_route', 'q2_platforms', 'q3_decor', 'q2_obstacle', 'q4_collectible', 'q5_enemy'],
      playtestLaunched: true,
      playtestMovedOrJumped: true,
      playtestReachedFinish: true,
    },
  };

  // Only 2 collectibles on map, targetCount = 4 -> q6_playtest fails with clear explanation
  const tooFewCollectibles = evaluateLesson2QuestCondition(proj, 'q6_playtest');
  assert.equal(tooFewCollectibles.ok, false);
  assert.ok(tooFewCollectibles.message.includes('4') && tooFewCollectibles.message.includes('2'));

  // Adjust targetCount to 2 -> passes q6_playtest, awards coins, unlocks freeBuild
  proj.runnerGame.levels[0].primaryGoal = {
    type: 'collect_and_portal',
    targetCount: 2,
    label: 'Собрать 2 сокровища и дойти до финиша',
  };
  const q7Res = verifyAndAdvanceLesson2Quest(proj, 'q6_playtest');
  assert.equal(q7Res.result.ok, true);
  assert.equal(q7Res.allCompleted, true);
  assert.equal(q7Res.nextProject.missions['mission-02']?.lesson2Quests?.freeBuildUnlocked, true);

  // Without Step 6 gameSetupConfigured, isLesson2Completed stays false!
  assert.equal(isLesson2Completed(q7Res.nextProject), false);

  // Once Step 6 is marked configured, isLesson2Completed flips true cleanly
  q7Res.nextProject.runnerGame.gameRules = {
    ...q7Res.nextProject.runnerGame.gameRules!,
    gameSetupConfigured: true,
  };
  assert.equal(isLesson2Completed(q7Res.nextProject), true);

  // Legacy completed save missing Step 6 or finish playthrough must NOT be migrated into false completion
  const halfMigrated = normalizeLoadedProject({
    ...createNewProject('Аня', 'Тест'),
    activeMissionId: 'mission-02',
    missions: {
      'mission-02': {
        missionId: 'mission-02',
        status: 'in_progress',
        steps: {},
        lesson2Quests: {
          completedIds: LESSON2_MARK_QUESTS.map((q) => q.id),
          playtestLaunched: true,
          playtestMovedOrJumped: true,
          playtestReachedFinish: false,
        },
      },
    },
  });
  assert.equal(getNormalizedLesson2QuestState(halfMigrated).completedIds.includes('q6_playtest'), false);
  assert.equal(isLesson2Completed(halfMigrated), false);
});

test('Step 8 (m2-s8-finish-play): celebratory finish screen copy, 3 action buttons, ReCoins summary, and Studio Free Build routing', () => {
  const step8 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s8-finish-play');
  assert.ok(step8);
  assert.equal(step8.interactionType, 'reward');
  assert.equal(step8.requiresMentorApproval, false);

  const finishSrc = readSrc('src/components/mission-runner/steps/Lesson2FinishStep.tsx');
  assert.equal(finishSrc.includes('data-testid="lesson2-finish-step"'), true);
  assert.equal(finishSrc.includes('Урок завершён'), true);
  assert.equal(finishSrc.includes('Твой первый уровень готов!'), true);
  assert.equal(
    finishSrc.includes(
      'Отличная работа! Ты оживил своего героя, придумал правила игры и построил собственный игровой уровень. Теперь у тебя есть настоящее игровое приключение! Поздравляю с завершением второго урока!',
    ),
    true,
  );
  assert.equal(finishSrc.includes('{earnedLessonCoins} / {LESSON2_MAX_COINS} ReCoins'), true);
  assert.equal(finishSrc.includes('data-testid="lesson2-finish-play-btn"'), true);
  assert.equal(finishSrc.includes('data-testid="lesson2-finish-continue-btn"'), true);
  assert.equal(finishSrc.includes('data-testid="lesson2-finish-studio-btn"'), true);
  assert.equal(finishSrc.includes('Играть в свою игру'), true);
  assert.equal(finishSrc.includes('Продолжить улучшать игру'), true);
  assert.equal(finishSrc.includes('Вернуться в мою студию'), true);

  // Studio reopen routes completed Lesson 2 directly to m2-s7-level-build (Free Build)
  const appSrc = readSrc('src/App.tsx');
  assert.equal(appSrc.includes("activeStepId !== 'm2-s8-finish-play'"), true);
  assert.equal(appSrc.includes("mission.steps.find((s) => s.id === 'm2-s7-level-build')"), true);
});
